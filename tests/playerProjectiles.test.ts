import {describe,expect,it} from 'vitest';
import {MOVES,POKEMON} from '../src/content';
import {beginBossEncounter,makeState,spawnSpecies,stateHash,tick,type SimState} from '../src/simulation';
import {blocksProjectile,collides,generateMap} from '../src/worldgen';
import {setTerrain,TERRAIN} from '../src/terrain';
import {projectileVisual} from '../src/moveVfx';
import {PROJECTILE_VISUALS} from '../src/projectileVisuals';
import {VFX_ASSETS} from '../src/data/vfxAssets';
import {bodyRadius} from '../src/hitboxes';
import {launchPlayerProjectiles,PLAYER_PROJECTILE_CAP,PLAYER_PROJECTILE_PROFILES,segmentCircleEntry,stepPlayerProjectiles} from '../src/playerProjectiles';

const dt=1/30,idle={x:0,y:0};
function state(){const s=makeState(POKEMON.charmander,711,generateMap(711,'cave'));Object.assign(s.player,{x:400,y:400});s.moveSlots=[];return s;}
function enemy(s:SimState,dx=240,dy=0,hp=1000){spawnSpecies(s,'caterpie');const e=s.enemies.at(-1)!;Object.assign(e,{x:s.player.x+dx,y:s.player.y+dy,hp,maxHp:hp,speed:0,baseSpeed:0,types:['Normal']});return e;}
function cast(s:SimState,id='ember',rank=1){s.moveSlots=[{id,rank,nextAttackAt:s.time+dt/2}];tick(s,dt,idle);s.moveSlots[0].nextAttackAt=Infinity;return s.attacks.find(a=>a.phase==='fire')!;}
function finish(s:SimState){for(let i=0;i<180&&s.playerProjectiles.length;i++)tick(s,dt,idle,[]);expect(s.playerProjectiles).toEqual([]);}

describe('authoritative projectile contacts',()=>{
 it.each(Object.keys(PLAYER_PROJECTILE_PROFILES))('%s causes no damage, status, death, rewards or healing when fired',id=>{
  const s=state(),e=enemy(s,160);s.hp=50;s.items=[{id:'shellBell',rank:5},{id:'lifeOrb',rank:5}];
  const launch=cast(s,id);expect(launch).toBeDefined();expect(launch.hits).toEqual([]);expect(launch.damage).toBe(0);expect(launch.projectileIds!.length).toBeGreaterThan(0);
  expect(e.hp).toBe(1000);expect(e.statuses).toEqual([]);expect(s.hp).toBe(50);expect(s.defeated).toBe(0);expect(s.pickups).toEqual([]);expect(s.feedback).toEqual([]);
 });

 it('awards a lethal hit exactly once, only when the swept flight reaches the victim',()=>{
  const s=state(),e=enemy(s,240,0,1);cast(s);let contact=false;
  for(let i=0;i<60&&!contact;i++){
   tick(s,dt,idle,[]);const event=s.attacks.find(a=>a.phase==='impact'&&a.hits.includes(e.id));contact=!!event;
   if(!contact){expect(e.hp).toBe(1);expect(s.enemies).toContain(e);expect(s.defeated).toBe(0);expect(s.pickups).toEqual([]);}
   else{expect(event!.animationEligible).toBe(false);expect(Math.hypot(event!.x-e.x,event!.y-e.y)).toBeCloseTo(PLAYER_PROJECTILE_PROFILES.ember.radius+bodyRadius(e),3);}
  }
  expect(contact).toBe(true);expect(s.defeated).toBe(1);expect(s.enemies).toEqual([]);expect(s.playerProjectiles).toEqual([]);expect(s.pickups.some(p=>p.kind==='xp')).toBe(true);
  for(let i=0;i<30;i++)tick(s,dt,idle,[]);expect(s.defeated).toBe(1);
 });

 it('lets a target dodge a straight shot instead of resolving a launch-selected ID later',()=>{
  const s=state(),e=enemy(s);cast(s);e.y+=110;finish(s);expect(e.hp).toBe(1000);expect(e.statuses).toEqual([]);expect(s.defeated).toBe(0);
 });

 it('homes on the current position of a moved target',()=>{
  const s=state(),e=enemy(s,180);cast(s,'magicalLeaf');e.y+=75;tick(s,dt,idle,[]);
  expect(s.playerProjectiles[0].vy).toBeGreaterThan(0);expect(s.playerProjectiles[0].y).toBeGreaterThan(s.player.y);
  finish(s);expect(e.hp).toBeLessThan(1000);
 });

 it('retargets a homing shot when its original victim dies without awarding a second kill',()=>{
  const s=state(),original=enemy(s,180);cast(s,'magicalLeaf');original.hp=0;
  const replacement=enemy(s,140,70);finish(s);
  expect(replacement.hp).toBeLessThan(1000);expect(s.defeated).toBe(1);expect(s.enemies).toContain(replacement);
 });

 it('hits a nearer interceptor before the original aim target',()=>{
  const s=state(),far=enemy(s),near=enemy(s,100);s.enemies=[far];cast(s);s.enemies.push(near);finish(s);
  expect(near.hp).toBeLessThan(1000);expect(far.hp).toBe(1000);
 });

 it('sweeps fast piercing shots in nearest-contact order and hits each enemy once',()=>{
  const s=state(),far=enemy(s,300),near=enemy(s,80),middle=enemy(s,200),order:number[]=[];
  launchPlayerProjectiles(s,{id:'razorLeaf',rank:5},MOVES.razorLeaf,[far],1000,{maxHits:3});
  const p=s.playerProjectiles[0];p.speed=10000;p.vx=10000;s.time+=dt;
  stepPlayerProjectiles(s,dt,(_p,e)=>order.push(e.id));expect(order).toEqual([near.id,middle.id,far.id]);expect(s.playerProjectiles).toEqual([]);
  s.time+=dt;stepPlayerProjectiles(s,dt,(_p,e)=>order.push(e.id));expect(order).toHaveLength(3);
 });

 it('does not repeatedly hit the same body while a piercing projectile overlaps it',()=>{
  const s=state(),e=enemy(s,30),hits:number[]=[];
  launchPlayerProjectiles(s,{id:'razorLeaf',rank:5},MOVES.razorLeaf,[e],150,{maxHits:3});const p=s.playerProjectiles[0];p.speed=30;p.vx=30;p.expiresAt=10;
  for(let i=0;i<180;i++){s.time+=dt;stepPlayerProjectiles(s,dt,(_p,target)=>hits.push(target.id));}
  expect(hits).toEqual([e.id]);
 });

 it('blocks a shot at impassable terrain before the enemy behind it',()=>{
  const s=state(),e=enemy(s);setTerrain(s.world.terrain,9,6,TERRAIN.cliff);cast(s);let wallHit=false;
  for(let i=0;i<60&&s.playerProjectiles.length;i++){tick(s,dt,idle,[]);wallHit||=s.attacks.some(a=>a.phase==='impact'&&!a.hits.length);}
  expect(wallHit).toBe(true);expect(e.hp).toBe(1000);expect(s.playerProjectiles).toEqual([]);
 });

 it('bounds active and queued flights and clears them when the finale transfers arenas',()=>{
  const s=state(),e=enemy(s);
  for(let i=0;i<20;i++)launchPlayerProjectiles(s,{id:'ember',rank:5},MOVES.ember,[e],1000,{count:24});
  expect(s.playerProjectiles).toHaveLength(PLAYER_PROJECTILE_CAP);expect(e.hp).toBe(1000);
  expect(launchPlayerProjectiles(s,{id:'ember',rank:5},MOVES.ember,[e],1000).projectileIds).toEqual([]);
  expect(beginBossEncounter(s)).toBe(true);expect(s.playerProjectiles).toEqual([]);
 });

 it('retires distant flights when exploration unloads their terrain',()=>{
  const s=makeState(POKEMON.charmander,1337),e=enemy(s,180);cast(s);expect(s.playerProjectiles.length).toBeGreaterThan(0);
  Object.assign(s.player,{x:-50000,y:50000});tick(s,dt,idle,[]);expect(s.playerProjectiles).toEqual([]);expect(s.defeated).toBe(0);
 });

 it('respects individual launch times for a staggered volley',()=>{
  const s=state(),e=enemy(s,10),contacts:{at:number;launch:number}[]=[];
  launchPlayerProjectiles(s,{id:'bulletSeed',rank:5},MOVES.bulletSeed,[e],300,{count:3});
  for(let i=0;i<10;i++){s.time+=dt;stepPlayerProjectiles(s,dt,(p)=>contacts.push({at:s.time,launch:p.launchAt}));}
  expect(contacts).toHaveLength(3);expect(contacts.every(c=>c.at>=c.launch)).toBe(true);expect(new Set(contacts.map(c=>c.at)).size).toBe(3);
 });

 it.each([20,30,60,144])('resolves contact at the same flight time at %i Hz',hz=>{
  const s=state(),e=enemy(s),step=1/hz;launchPlayerProjectiles(s,{id:'ember',rank:1},MOVES.ember,[e],300);let time=0;
  while(!time&&s.time<1){s.time+=step;stepPlayerProjectiles(s,step,()=>{time=s.time;});}
  const reach=PLAYER_PROJECTILE_PROFILES.ember.radius+bodyRadius(e);expect(time).toBeGreaterThanOrEqual((240-reach)/600-1e-9);expect(time).toBeLessThanOrEqual((240-reach)/600+step+1e-9);
 });

 it('includes flight state in deterministic replay hashes',()=>{
  const a=state(),b=state();enemy(a);enemy(b);cast(a);cast(b);expect(stateHash(a)).toBe(stateHash(b));
  a.playerProjectiles[0].remainingRange--;expect(stateHash(a)).not.toBe(stateHash(b));a.playerProjectiles[0].remainingRange++;
  for(let i=0;i<60;i++){tick(a,dt,idle,[]);tick(b,dt,idle,[]);}expect(stateHash(a)).toBe(stateHash(b));
 });

 it('keeps a 400-enemy projectile-heavy battle inside the existing simulation budget',()=>{
  const s=makeState(POKEMON.venusaur,991);spawnSpecies(s,'caterpie',400);
  for(const e of s.enemies)Object.assign(e,{hp:1e8,maxHp:1e8,speed:0,baseSpeed:0});
  s.moveSlots=['bulletSeed','magicalLeaf','acidSpray','seedBomb','sludgeBomb'].map(id=>({id,rank:5,nextAttackAt:.01}));s.rangeBonus=4;
  let peak=0;const start=performance.now();
  for(let i=0;i<300;i++){tick(s,dt,idle);peak=Math.max(peak,s.playerProjectiles.length);}
  const elapsed=performance.now()-start;console.info(`400 enemies + projectile moves / 10 simulated seconds: ${elapsed.toFixed(1)}ms, peak flights=${peak}`);
  expect(peak).toBeGreaterThan(10);expect(peak).toBeLessThanOrEqual(PLAYER_PROJECTILE_CAP);expect(elapsed).toBeLessThan(5000);
 });

 it('handles swept-circle tangencies and initial overlap',()=>{
  expect(segmentCircleEntry(0,0,100,0,50,10,10)).toBeCloseTo(.5);
  expect(segmentCircleEntry(0,0,100,0,50,11,10)).toBeUndefined();
  expect(segmentCircleEntry(0,0,0,0,0,0,10)).toBe(0);
 });
});

describe('v0.5.1 projectile behaviour and edge cases',()=>{
 const tickN=(s:SimState,n:number)=>{const events:typeof s.attacks=[];for(let i=0;i<n;i++){tick(s,dt,idle,[]);events.push(...s.attacks);}return events;};
 const ends=(events:SimState['attacks'])=>events.filter(a=>a.phase==='impact'&&a.contact!=='enemy');

 it('flies over water but stops at cliffs, while walking collision still treats water as solid',()=>{
  const s=state();setTerrain(s.world.terrain,8,6,TERRAIN.water);
  expect(collides(s.world,8*64+32,6*64+32,6)).toBe(true);expect(blocksProjectile(s.world,8*64+32,6*64+32,6)).toBe(false);
  const e=enemy(s,240,0,1);cast(s);tickN(s,60);expect(e.hp).toBeLessThanOrEqual(0);expect(s.defeated).toBe(1);
  setTerrain(s.world.terrain,8,6,TERRAIN.cliff);expect(blocksProjectile(s.world,8*64+32,6*64+32,6)).toBe(true);
 });

 it('detonates an explosive at a wall, damaging bodies in the real blast radius only',()=>{
  const s=state();setTerrain(s.world.terrain,9,6,TERRAIN.cliff);
  const aim=enemy(s,300),nearWall=enemy(s,150,25),far=enemy(s,40,150);
  launchPlayerProjectiles(s,{id:'energyBall',rank:1},MOVES.energyBall,[aim],400);
  const events=tickN(s,60),blast=events.find(a=>a.contact==='terrain');
  expect(blast).toBeDefined();expect(blast!.hits).toContain(nearWall.id);expect(blast!.hits).not.toContain(aim.id);expect(blast!.damage).toBeGreaterThan(0);
  expect(nearWall.hp).toBeLessThan(1000);expect(aim.hp).toBe(1000);expect(far.hp).toBe(1000);expect(s.playerProjectiles).toEqual([]);
 });

 it('detonates an explosive at the end of its range when its target stepped aside',()=>{
  const s=state(),aim=enemy(s,150),bystander=enemy(s,200+0,40);
  launchPlayerProjectiles(s,{id:'energyBall',rank:1},MOVES.energyBall,[aim],200);aim.y+=300;
  const events=tickN(s,60),blast=events.find(a=>a.contact==='range');
  expect(blast).toBeDefined();expect(blast!.x).toBeCloseTo(s.player.x+200,3);expect(blast!.hits).toEqual([bystander.id]);
  expect(bystander.hp).toBeLessThan(1000);expect(aim.hp).toBe(1000);
 });

 it('lets a non-explosive shot that misses expire once, harmlessly, at its range',()=>{
  const s=state(),e=enemy(s,150);launchPlayerProjectiles(s,{id:'ember',rank:1},MOVES.ember,[e],200);e.y+=300;
  const events=tickN(s,60),stops=ends(events);
  expect(stops).toHaveLength(1);expect(stops[0]).toMatchObject({contact:'range',hits:[],damage:0});expect(stops[0].x).toBeCloseTo(s.player.x+200,3);
  expect(events.some(a=>a.damage>0)).toBe(false);expect(e.hp).toBe(1000);expect(s.playerProjectiles).toEqual([]);
 });

 it('steers a homing shot with a bounded, rising turn rate and still converges on a sidestepping target',()=>{
  const s=state(),e=enemy(s,200);launchPlayerProjectiles(s,{id:'magicalLeaf',rank:1},MOVES.magicalLeaf,[e],600);const p=s.playerProjectiles[0];
  e.y-=200;const before=Math.atan2(p.vy,p.vx);tick(s,dt,idle,[]);const turned=Math.abs(Math.atan2(p.vy,p.vx)-before);
  expect(turned).toBeGreaterThan(0);expect(turned).toBeLessThanOrEqual(PLAYER_PROJECTILE_PROFILES.magicalLeaf.turnRate!*(1+dt*3)*dt+1e-9);
  const events=tickN(s,90);expect(events.some(a=>a.contact==='enemy'&&a.hits.includes(e.id))).toBe(true);expect(e.hp).toBeLessThan(1000);
 });

 it('keeps flying straight and throttles retargeting when a homing shot has no live target',()=>{
  const s=state(),e=enemy(s,200);launchPlayerProjectiles(s,{id:'leechSeed',rank:1},MOVES.leechSeed,[e],300);s.enemies=[];
  const p=s.playerProjectiles[0],vx=p.vx,vy=p.vy;tick(s,dt,idle,[]);expect(p.vx).toBe(vx);expect(p.vy).toBe(vy);expect(p.retargetAt).toBeGreaterThan(s.time);
  const checks=s.collisionChecks;expect(checks).toBeGreaterThan(0);finish(s);expect(s.hp).toBe(s.maxHp);
 });

 it('releases queued volley shots from the user\'s current position toward the target\'s current position',()=>{
  const s=state(),e=enemy(s,200);launchPlayerProjectiles(s,{id:'bulletSeed',rank:5},MOVES.bulletSeed,[e],400,{count:3});
  const [first,second]=s.playerProjectiles;expect(first.released).toBe(true);expect(second.released).toBe(false);
  tick(s,dt,{x:0,y:1},[]);tick(s,dt,{x:0,y:1},[]);tick(s,dt,{x:0,y:1},[]);
  expect(second.released).toBe(true);expect(second.originY).toBeGreaterThan(first.originY);
  const toTarget=Math.atan2(e.y-second.originY,e.x-second.originX);expect(Math.atan2(second.vy,second.vx)).toBeCloseTo(toTarget,6);
 });

 it('retires every flight when the user is defeated, with no posthumous kills or lifesteal',()=>{
  const s=state(),e=enemy(s,30,0,1);s.items=[{id:'shellBell',rank:5}];launchPlayerProjectiles(s,{id:'leechSeed',rank:5},MOVES.leechSeed,[e],300);
  s.hp=0;tick(s,dt,idle,[]);expect(s.playerProjectiles).toEqual([]);expect(e.hp).toBe(1);expect(s.defeated).toBe(0);expect(s.hp).toBe(0);
 });

 it('lets the second of two simultaneous shots pass a body the first one killed and strike the enemy behind it',()=>{
  const s=state(),front=enemy(s,120,0,1),back=enemy(s,220);
  launchPlayerProjectiles(s,{id:'ember',rank:1},MOVES.ember,[front],400);launchPlayerProjectiles(s,{id:'ember',rank:1},MOVES.ember,[front],400);
  const events=tickN(s,60).filter(a=>a.contact==='enemy');
  expect(events.map(a=>a.hits[0])).toEqual([front.id,back.id]);expect(s.defeated).toBe(1);expect(back.hp).toBeLessThan(1000);
 });

 it('resolves a point-blank overlap at the muzzle on the first flight step',()=>{
  const s=state(),e=enemy(s,4);launchPlayerProjectiles(s,{id:'ember',rank:1},MOVES.ember,[e],300);
  const contacts:{x:number;y:number}[]=[];s.time+=dt;stepPlayerProjectiles(s,dt,(_p,_t,x,y)=>contacts.push({x,y}));
  expect(contacts).toEqual([{x:s.player.x,y:s.player.y}]);expect(s.playerProjectiles).toEqual([]);
 });

 it('caps piercing contacts in a dense crowd and never strikes one body twice',()=>{
  const s=state(),crowd=Array.from({length:12},(_,i)=>enemy(s,40+i*32,i===0?0:i%2?4:-4));
  launchPlayerProjectiles(s,{id:'razorLeaf',rank:5},MOVES.razorLeaf,[crowd[0]],500,{maxHits:5});
  const hits=tickN(s,60).filter(a=>a.contact==='enemy').flatMap(a=>a.hits);
  expect(hits).toHaveLength(5);expect(new Set(hits).size).toBe(5);expect(hits).toEqual(crowd.slice(0,5).map(e=>e.id));
 });

 it('broad phase finds exactly the same first contacts as an exhaustive sweep',()=>{
  for(let seed=1;seed<=40;seed++){
   const s=state();let r=seed*9301;const rand=()=>(r=(r*16807)%2147483647)/2147483647;
   const bodies=Array.from({length:60},()=>enemy(s,(rand()-.3)*600,(rand()-.5)*600));
   const angle=rand()*Math.PI*2,speed=300+rand()*9000,radius=4+rand()*6,target={...bodies[0],x:s.player.x+Math.cos(angle)*100,y:s.player.y+Math.sin(angle)*100} as typeof bodies[0];
   launchPlayerProjectiles(s,{id:'ember',rank:1},MOVES.ember,[target],2000);const p=s.playerProjectiles[0];p.speed=speed;p.radius=radius;p.vx=Math.cos(angle)*speed;p.vy=Math.sin(angle)*speed;p.expiresAt=99;
   const ax=p.x,ay=p.y,travel=Math.min(p.remainingRange,speed*dt),bx=ax+Math.cos(angle)*travel,by=ay+Math.sin(angle)*travel;
   const brute=bodies.map(e=>({e,t:segmentCircleEntry(ax,ay,bx,by,e.x,e.y,radius+bodyRadius(e))})).filter(c=>c.t!==undefined).sort((a,b)=>a.t!-b.t!||a.e.id-b.e.id)[0]?.e.id;
   let got:number|undefined;s.time+=dt;stepPlayerProjectiles(s,dt,{contact:(_p,e)=>{got??=e.id;},end:()=>{}});
   expect(got,`seed ${seed}`).toBe(brute);
  }
 });

 it('captures move identity and rank at launch even if the slot is upgraded or replaced mid-flight',()=>{
  const a=state(),b=state(),ea=enemy(a,200),eb=enemy(b,200);
  for(const s of [a,b])launchPlayerProjectiles(s,{id:'ember',rank:1},MOVES.ember,[s.enemies[0]],400);
  b.moveSlots=[{id:'flamethrower' in MOVES?'flamethrower':'dragonRage',rank:5,nextAttackAt:Infinity}];
  tickN(a,30);tickN(b,30);expect(ea.hp).toBe(eb.hp);expect(eb.hp).toBeLessThan(1000);
 });

 it('replays a crowded projectile run to identical state hashes',()=>{
  const run=()=>{const s=makeState(POKEMON.venusaur,4242);spawnSpecies(s,'caterpie',120);s.moveSlots=['bulletSeed','magicalLeaf','sludgeBomb','razorLeaf','leechSeed'].map(id=>({id,rank:4,nextAttackAt:.05}));const hashes:string[]=[];for(let i=0;i<240;i++){tick(s,dt,{x:Math.sin(i/20),y:Math.cos(i/31)});if(i%40===0)hashes.push(stateHash(s));}return{hashes,defeated:s.defeated,flights:s.playerProjectiles.length};};
  const first=run(),second=run();expect(second).toEqual(first);expect(first.defeated).toBeGreaterThan(0);
 });

 it('starts every run with no flights',()=>{
  const s=makeState(POKEMON.charmander,1);expect(s.playerProjectiles).toEqual([]);
 });
});

describe('v0.5.1 projectile performance and presentation contracts',()=>{
 it('saturates the 256-flight cap against 600 enemies with a bounded broad phase',()=>{
  const s=makeState(POKEMON.venusaur,991);spawnSpecies(s,'caterpie',600);
  for(const e of s.enemies)Object.assign(e,{hp:1e9,maxHp:1e9,speed:0,baseSpeed:0});s.moveSlots=[];
  const targets=[...s.enemies].sort((a,b)=>Math.hypot(a.x-s.player.x,a.y-s.player.y)-Math.hypot(b.x-s.player.x,b.y-s.player.y)).slice(0,24);
  let peakChecks=0,peak=0;const start=performance.now();
  for(let i=0;i<90;i++){
   for(const id of ['bulletSeed','razorLeaf','magicalLeaf','sludgeBomb'])launchPlayerProjectiles(s,{id,rank:5},MOVES[id],targets,900,{count:24,maxHits:id==='razorLeaf'?5:1});
   tick(s,dt,idle,[]);peak=Math.max(peak,s.playerProjectiles.length);peakChecks=Math.max(peakChecks,s.collisionChecks);
  }
  const elapsed=performance.now()-start;
  console.info(`256-flight cap vs 600 enemies / 3 simulated seconds: ${elapsed.toFixed(1)}ms (${(elapsed/90).toFixed(2)}ms per tick), peak flights=${peak}, peak collision checks/tick=${peakChecks} (exhaustive would be ≥${256*600})`);
  expect(peak).toBe(PLAYER_PROJECTILE_CAP);expect(peakChecks).toBeLessThan(256*600/4);expect(elapsed).toBeLessThan(6000);
 });

 it('never draws a burst frame in flight, and every move has a distinct silhouette independent of tint',()=>{
  const signatures=new Set<string>();
  for(const id of Object.keys(PLAYER_PROJECTILE_PROFILES)){
   const visual=projectileVisual(id)!;expect(visual,id).toBeDefined();expect(PROJECTILE_VISUALS[id],id).toBeDefined();
   for(const frame of visual.body.frames)expect(frame,`${id} flight frame`).toBeLessThan(2);
   expect(visual.impact.frames.every(frame=>frame>=2),`${id} contact frames`).toBe(true);
   for(const sprite of [visual.body,visual.impact,visual.trail,visual.launch,visual.secondary].filter(Boolean))expect(VFX_ASSETS[sprite!.asset],id).toBeDefined();
   signatures.add(JSON.stringify([visual.body.asset,visual.body.frames,visual.body.size,visual.orient,visual.trail?.asset??null]));
   expect(!!visual.blast,`${id} blast flag`).toBe(!!PLAYER_PROJECTILE_PROFILES[id].detonates);
  }
  expect(signatures.size).toBe(Object.keys(PLAYER_PROJECTILE_PROFILES).length);
 });

 it('gives future projectile moves a flight-only fallback without a hand-made entry',()=>{
  const fallback=projectileVisual('hydroPump')!;expect(fallback.body.frames).toEqual([1]);expect(fallback.impact.frames).toEqual([2,3]);
 });
});
