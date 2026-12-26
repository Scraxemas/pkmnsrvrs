import {afterEach,describe,expect,it} from 'vitest';
import {MOVES,POKEMON} from '../src/content';
import {makeState,spawnSpecies,stateHash,tick,type Entity,type SimState} from '../src/simulation';
import {blocksProjectile,collides,generateMap} from '../src/worldgen';
import {setTerrain,TERRAIN} from '../src/terrain';
import {aggregateItems} from '../src/items';
import {resolveProfileProjectileImpact} from '../src/moveCombat';
import {bodyExtent,bodyRadius,ENEMY_BODY_RADII,LEGACY_BODY_RADIUS,presentationScale,speciesBodyRadius} from '../src/hitboxes';
import {applyKnockback,KNOCKBACK_IMMUNITY_SECONDS,knockbackScale} from '../src/knockback';
import {projectileHeight} from '../src/projectileArc';
import {ENEMY_PROJECTILE_TERRAIN,launchPlayerProjectiles,MIN_LOB_SECONDS,PLAYER_PROJECTILE_PROFILES,stepPlayerProjectiles} from '../src/playerProjectiles';
import {MoveVfxRenderer} from '../src/moveVfx';

const dt=1/30,idle={x:0,y:0};
function state(){const s=makeState(POKEMON.venusaur,711,generateMap(711,'cave'));Object.assign(s.player,{x:400,y:400});s.moveSlots=[];return s;}
function foe(s:SimState,species:string,dx:number,dy=0,extra:Partial<Entity>={}){
 spawnSpecies(s,species,1,!!extra.elite,!!extra.boss,{x:s.player.x+dx,y:s.player.y+dy});const e=s.enemies.at(-1)!;
 Object.assign(e,{x:s.player.x+dx,y:s.player.y+dy,hp:1000,maxHp:1000,speed:0,baseSpeed:0,types:['Normal'],...extra});return e;
}
const run=(s:SimState,n:number)=>{const events:SimState['attacks']=[];for(let i=0;i<n;i++){tick(s,dt,idle,[]);events.push(...s.attacks.map(a=>({...a,at:s.time}) as any));}return events;};
const restore:(()=>void)[]=[];afterEach(()=>{while(restore.length)restore.pop()!();});
function override<T extends object,K extends keyof T>(target:T,key:K,value:T[K]){const had=key in target,old=target[key];(target as any)[key]=value;restore.push(()=>{if(had)(target as any)[key]=old;else delete (target as any)[key];});}

describe('species collision hitboxes',()=>{
 it('measures species bodies, scaled only by the presentation size elites and bosses are drawn at',()=>{
  expect(speciesBodyRadius('caterpie')).toBe(13);expect(speciesBodyRadius('kakuna')).toBe(10.5);expect(speciesBodyRadius('beedrill')).toBe(20.5);
  const plain={species:'beedrill',boss:false,elite:false};
  expect(bodyRadius(plain)).toBe(20.5);
  expect(bodyRadius({...plain,elite:true})).toBeCloseTo(20.5*1.18,6);expect(bodyRadius({...plain,boss:true})).toBeCloseTo(20.5*1.38,6);
  expect(presentationScale({boss:true,elite:false})).toBe(1.38);expect(presentationScale({boss:false,elite:true})).toBe(1.18);
  expect(speciesBodyRadius('missingno')).toBe(LEGACY_BODY_RADIUS);
  for(const [species,radius] of Object.entries(ENEMY_BODY_RADII)){expect(radius,species).toBeGreaterThanOrEqual(8);expect(radius,species).toBeLessThanOrEqual(30);}
  expect(bodyExtent({species:'beedrill',boss:false,elite:false})).toBe(6.5);expect(bodyExtent({species:'kakuna',boss:false,elite:false})).toBe(-3.5);
 });

 it.each([['beedrill',true],['kakuna',false],['caterpie',false]] as const)('a shot passing 20 units off-centre %s strikes it: %s',(species,hit)=>{
  const s=state(),far=foe(s,'caterpie',320),side=foe(s,species,160,20);
  launchPlayerProjectiles(s,{id:'ember',rank:1},MOVES.ember,[far],500);
  const hits=run(s,40).filter(a=>a.contact==='enemy').flatMap(a=>a.hits);
  expect(hits[0]).toBe(hit?side.id:far.id);expect(side.hp<1000).toBe(hit);
 });

 it('lets a boss be struck at the edge of its drawn body, not only at its centre',()=>{
  const s=state(),far=foe(s,'caterpie',360),boss=foe(s,'beedrill',180,26,{boss:true});
  launchPlayerProjectiles(s,{id:'ember',rank:1},MOVES.ember,[far],500);
  expect(run(s,40).find(a=>a.contact==='enemy')!.hits).toEqual([boss.id]);
 });

 it('admits large bodies whose edge, not centre, is inside a blast and excludes small ones',()=>{
  const s=state(),mods=aggregateItems([]),aim=foe(s,'caterpie',200,300);
  launchPlayerProjectiles(s,{id:'energyBall',rank:1},MOVES.energyBall,[aim],300);const p=s.playerProjectiles[0];
  const probe=resolveProfileProjectileImpact(s,p,undefined,-9999,-9999,mods,'range')!;const R=probe.radius;
  const cx=s.player.x+100,cy=s.player.y,large=foe(s,'beedrill',100+R+5,0),small=foe(s,'caterpie',100,-(R+5)),inside=foe(s,'kakuna',100,R-4);
  const event=resolveProfileProjectileImpact(s,p,undefined,cx,cy,mods,'range')!;
  expect(event.hits).toContain(large.id);expect(event.hits).toContain(inside.id);expect(event.hits).not.toContain(small.id);
 });

 it('keeps a legacy radius-14 body exactly where its area membership used to be',()=>{
  expect(bodyExtent({species:'missingno',boss:false,elite:false})).toBe(0);
 });
});

describe('unified projectile terrain rules',()=>{
 it('lets player and enemy shots cross water, stops both at cliffs, and leaves walking collision alone',()=>{
  const s=state(),wx=8*64+32,wy=6*64+32;setTerrain(s.world.terrain,8,6,TERRAIN.water);
  expect(collides(s.world,wx,wy,14)).toBe(true);
  expect(blocksProjectile(s.world,wx,wy,6)).toBe(false);expect(blocksProjectile(s.world,wx,wy,6,'grounded')).toBe(true);
  s.projectiles.push({id:900,x:wx,y:wy,vx:0,vy:0,radius:6,damage:5,ttl:2,type:'Normal',source:'pidgey'});
  tick(s,dt,idle,[]);expect(s.projectiles.map(p=>p.id)).toEqual([900]);
  setTerrain(s.world.terrain,8,6,TERRAIN.cliff);tick(s,dt,idle,[]);expect(s.projectiles).toEqual([]);
 });

 it('supports a per-source override for enemy shots and a per-shot override for player shots',()=>{
  const s=state(),wx=8*64+32,wy=6*64+32;setTerrain(s.world.terrain,8,6,TERRAIN.water);
  override(ENEMY_PROJECTILE_TERRAIN as Record<string,'flying'|'grounded'>,'pidgey','grounded');
  s.projectiles.push({id:901,x:wx,y:wy,vx:0,vy:0,radius:6,damage:5,ttl:2,type:'Normal',source:'pidgey'});tick(s,dt,idle,[]);expect(s.projectiles).toEqual([]);
  const target=foe(s,'caterpie',300);launchPlayerProjectiles(s,{id:'ember',rank:1},MOVES.ember,[target],500);s.playerProjectiles[0].terrain='grounded';
  const stop=run(s,30).find(a=>a.projectileIds?.length&&a.phase==='impact')!;expect(stop.contact).toBe('terrain');expect(stop.x).toBeLessThan(8*64);expect(target.hp).toBe(1000);
 });
});

describe('lobbed trajectories',()=>{
 it('makes Seed Bomb and Sludge Bomb lobbed and leaves Energy Ball a straight explosive',()=>{
  expect(PLAYER_PROJECTILE_PROFILES.seedBomb.trajectory).toBe('lobbed');expect(PLAYER_PROJECTILE_PROFILES.sludgeBomb.trajectory).toBe('lobbed');
  expect(PLAYER_PROJECTILE_PROFILES.energyBall.trajectory).toBeUndefined();
  const s=state(),e=foe(s,'caterpie',200);launchPlayerProjectiles(s,{id:'energyBall',rank:1},MOVES.energyBall,[e],400);expect(s.playerProjectiles[0].lobbed).toBe(false);
 });

 it.each(['seedBomb','sludgeBomb'])('%s flies over enemies underneath and detonates where it lands',id=>{
  const s=state(),aim=foe(s,'caterpie',300),under=foe(s,'beedrill',150);
  launchPlayerProjectiles(s,{id,rank:1},MOVES[id],[aim],500);const p=s.playerProjectiles[0];
  const landX=aim.x,landY=aim.y;expect(p.lobbed).toBe(true);expect(p.landX).toBe(landX);expect(p.landY).toBe(landY);
  expect(p.flightTime).toBeCloseTo(Math.max(MIN_LOB_SECONDS,300/PLAYER_PROJECTILE_PROFILES[id].speed),9);
  const events:any[]=run(s,60),impacts=events.filter(a=>a.phase==='impact');
  expect(impacts).toHaveLength(1);expect(impacts[0]).toMatchObject({contact:'land',x:landX,y:landY});
  expect(impacts[0].hits).toContain(aim.id);expect(impacts[0].hits).not.toContain(under.id);expect(under.hp).toBe(1000);
  expect(impacts[0].at).toBeGreaterThanOrEqual(p.flightTime-1e-9);expect(impacts[0].at).toBeLessThanOrEqual(p.flightTime+dt+1e-9);
  expect(events.filter(a=>a.at<p.flightTime&&a.damage>0)).toEqual([]);
 });

 it('commits to its landing point at release: a target that walks away is missed',()=>{
  const s=state(),aim=foe(s,'caterpie',260);launchPlayerProjectiles(s,{id:'seedBomb',rank:1},MOVES.seedBomb,[aim],500);
  aim.y+=250;const land=run(s,60).find(a=>a.contact==='land')!;expect(land.x).toBe(s.player.x+260);expect(land.hits).toEqual([]);expect(aim.hp).toBe(1000);
 });

 it('arcs over a cliff a straight shot cannot pass, and pulls a landing point off blocking terrain',()=>{
  const over=state();setTerrain(over.world.terrain,8,6,TERRAIN.cliff);const behind=foe(over,'caterpie',300);
  launchPlayerProjectiles(over,{id:'seedBomb',rank:1},MOVES.seedBomb,[behind],500);
  expect(run(over,60).find(a=>a.contact==='land')!.hits).toContain(behind.id);
  const blocked=state(),onCliff=foe(blocked,'caterpie',280);setTerrain(blocked.world.terrain,10,6,TERRAIN.cliff);
  launchPlayerProjectiles(blocked,{id:'sludgeBomb',rank:1},MOVES.sludgeBomb,[onCliff],500);const p=blocked.playerProjectiles[0];
  expect(p.landX).toBeLessThan(10*64);expect(blocksProjectile(blocked.world,p.landX,p.landY,p.radius)).toBe(false);
  expect(run(blocked,60).filter(a=>a.contact==='terrain')).toEqual([]);
 });

 it('clamps the landing point to the move range',()=>{
  const s=state(),aim=foe(s,'caterpie',500);launchPlayerProjectiles(s,{id:'seedBomb',rank:1},MOVES.seedBomb,[aim],300);
  expect(s.playerProjectiles[0].landX).toBeCloseTo(s.player.x+300,6);
 });

 it('can opt in to interception by bodies underneath without changing other lobbed moves',()=>{
  override(PLAYER_PROJECTILE_PROFILES.seedBomb as any,'interceptable',true);
  const s=state(),aim=foe(s,'caterpie',300),under=foe(s,'beedrill',150);launchPlayerProjectiles(s,{id:'seedBomb',rank:1},MOVES.seedBomb,[aim],500);
  const first=run(s,60).find(a=>a.phase==='impact')!;expect(first.contact).toBe('enemy');expect(first.hits).toContain(under.id);
 });

 it('keeps visual elevation separate from the ground position: zero at release and landing, peak at mid-flight',()=>{
  const p={lobbed:true,originX:0,originY:0,landX:200,landY:0,arcHeight:60};
  expect(projectileHeight(p,0,0)).toBe(0);expect(projectileHeight(p,100,0)).toBeCloseTo(60,9);expect(projectileHeight(p,200,0)).toBe(0);
  expect(projectileHeight({...p,lobbed:false},100,0)).toBe(0);
  expect(projectileHeight({...p,landX:2},1,0,.5)).toBeCloseTo(60,9);
  const s=state(),aim=foe(s,'caterpie',240);launchPlayerProjectiles(s,{id:'seedBomb',rank:1},MOVES.seedBomb,[aim],400);const flight=s.playerProjectiles[0];
  for(let i=0;i<8;i++){tick(s,dt,idle,[]);if(!s.playerProjectiles.length)break;expect(flight.y).toBeCloseTo(s.player.y,9);expect(flight.x).toBeGreaterThan(s.player.x);}
 });

 it('lands on the same simulated step at 20, 30, 60 and 144 Hz (within one step)',()=>{
  for(const hz of [20,30,60,144]){
   const s=state(),aim=foe(s,'caterpie',300),step=1/hz;launchPlayerProjectiles(s,{id:'sludgeBomb',rank:1},MOVES.sludgeBomb,[aim],500);
   const flightTime=s.playerProjectiles[0].flightTime;let landed=0;
   while(!landed&&s.time<3){s.time+=step;stepPlayerProjectiles(s,step,{contact:()=>{},end:(_p,_x,_y,reason)=>{if(reason==='land')landed=s.time;}});}
   expect(landed,`${hz} Hz`).toBeGreaterThanOrEqual(flightTime-1e-9);expect(landed,`${hz} Hz`).toBeLessThanOrEqual(flightTime+step+1e-9);
  }
 });

 it('replays lobbed and knockback combat to identical hashes',()=>{
  const go=()=>{const s=makeState(POKEMON.venusaur,5150);spawnSpecies(s,'caterpie',80);spawnSpecies(s,'beedrill',2,true);s.moveSlots=['seedBomb','sludgeBomb','energyBall'].map(id=>({id,rank:5,nextAttackAt:.05}));s.rangeBonus=2;const hashes:string[]=[];for(let i=0;i<300;i++){tick(s,dt,{x:Math.sin(i/25),y:Math.cos(i/40)});if(i%50===0)hashes.push(stateHash(s));}return{hashes,defeated:s.defeated};};
  const a=go(),b=go();expect(b).toEqual(a);expect(a.defeated).toBeGreaterThan(0);
 });

 it('draws a lobbed body above a ground shadow and landing ring, under reduced motion too',()=>{
  const views:any[]=[];const object=(kind:string)=>{const o:any={kind,texture:{setFilter:()=>o},values:{}};for(const key of ['setTexture','setVisible','setActive','setAlpha','setTint','setOrigin','setName','setData','setDisplaySize','setRotation','setPosition','setDepth','setFrame','setFillStyle','setStrokeStyle','setSize'])o[key]=(...args:any[])=>{o.values[key]=args;return o;};o.destroy=()=>{};views.push(o);return o;};
  const scene={textures:{exists:()=>true},add:{sprite:()=>object('sprite'),ellipse:()=>object('ellipse')},cameras:{main:{worldView:{contains:()=>true,centerX:0,centerY:0,width:1280}}}} as any;
  const renderer=new MoveVfxRenderer(scene);
  const flight={id:1,moveId:'seedBomb',x:100,y:0,previousX:100,previousY:0,launchAt:0,originX:0,originY:0,vx:1,vy:0,lobbed:true,landX:200,landY:0,arcHeight:60,flightTime:.5};
  for(const reduced of [false,true]){
   renderer.syncProjectiles([flight],1,.25,reduced);
   const body=views.find(v=>v.kind==='sprite'&&v.values.setName?.[0]==='player-projectile'),shadow=views.find(v=>v.values.setName?.[0]==='projectile-shadow'),ring=views.find(v=>v.values.setName?.[0]==='projectile-landing');
   expect(body.values.setPosition).toEqual([100,-14-60]);expect(shadow.values.setPosition).toEqual([100,0]);expect(shadow.values.setVisible).toEqual([true]);expect(ring.values.setPosition).toEqual([200,0]);
  }
  renderer.syncProjectiles([],1,1);expect(views.filter(v=>v.kind==='ellipse').every(v=>v.values.setVisible[0]===false)).toBe(true);
  expect(renderer.diagnostics.shadowActive).toBe(0);
 });
});

describe('configurable knockback',()=>{
 it('scales by rank of presentation: bosses resist most, elites half',()=>{
  const s=state(),normal=foe(s,'caterpie',100,-120),elite=foe(s,'caterpie',100,0,{elite:true}),boss=foe(s,'beedrill',100,120,{boss:true});
  expect(applyKnockback(s,normal,1,0,20)).toBeCloseTo(20,9);expect(applyKnockback(s,elite,1,0,20)).toBeCloseTo(10,9);expect(applyKnockback(s,boss,1,0,20)).toBeCloseTo(3,9);
  expect(knockbackScale(boss)).toBe(.15);
 });

 it('grants a short immunity so repeated hits cannot pin a target',()=>{
  const s=state(),e=foe(s,'caterpie',100);expect(applyKnockback(s,e,1,0,10)).toBeGreaterThan(0);
  expect(applyKnockback(s,e,1,0,10)).toBe(0);s.time+=KNOCKBACK_IMMUNITY_SECONDS+.01;expect(applyKnockback(s,e,1,0,10)).toBeGreaterThan(0);
 });

 it('never pushes a body into or through blocking terrain',()=>{
  const s=state();setTerrain(s.world.terrain,8,6,TERRAIN.water);setTerrain(s.world.terrain,8,7,TERRAIN.cliff);
  for(const dy of [0,64]){const e=foe(s,'caterpie',90,dy);const moved=applyKnockback(s,e,1,0,200);expect(moved).toBeLessThan(200);expect(collides(s.world,e.x,e.y,14)).toBe(false);expect(e.x).toBeLessThan(8*64);}
 });

 it('pushes along the flight for direct hits, radially for blasts, and not at all for moves without knockback',()=>{
  const s=state(),plain=foe(s,'caterpie',200,-150);launchPlayerProjectiles(s,{id:'ember',rank:1},MOVES.ember,[plain],400);const before={x:plain.x,y:plain.y};run(s,30);
  expect(plain.hp).toBeLessThan(1000);expect({x:plain.x,y:plain.y}).toEqual(before);
  const t=state(),direct=foe(t,'caterpie',200);launchPlayerProjectiles(t,{id:'energyBall',rank:1},MOVES.energyBall,[direct],400);const x0=direct.x;run(t,30);
  expect(direct.hp).toBeLessThan(1000);expect(direct.x-x0).toBeCloseTo(PLAYER_PROJECTILE_PROFILES.energyBall.knockback!,6);
  const u=state(),centre=foe(u,'caterpie',260),left=foe(u,'caterpie',260,-30),right=foe(u,'caterpie',260,30);
  launchPlayerProjectiles(u,{id:'seedBomb',rank:1},MOVES.seedBomb,[centre],400);run(u,40);
  expect(left.y).toBeLessThan(u.player.y-30);expect(right.y).toBeGreaterThan(u.player.y+30);expect(centre.x).toBeGreaterThan(u.player.x+260);
 });

 it('bounds total displacement under sustained fire',()=>{
  const s=state(),e=foe(s,'caterpie',200,0,{hp:1e9,maxHp:1e9}),x0=e.x;
  for(let i=0;i<90;i++){launchPlayerProjectiles(s,{id:'energyBall',rank:1},MOVES.energyBall,[e],600);tick(s,dt,idle,[]);}
  const cap=PLAYER_PROJECTILE_PROFILES.energyBall.knockback!*(3/KNOCKBACK_IMMUNITY_SECONDS+1);
  expect(e.x-x0).toBeGreaterThan(0);expect(e.x-x0).toBeLessThanOrEqual(cap+1e-6);
 });
});
