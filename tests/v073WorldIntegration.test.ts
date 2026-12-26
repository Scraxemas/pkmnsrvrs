import {describe,expect,it} from 'vitest';
import {MOVES,POKEMON} from '../src/content';
import {beginBossEncounter,makeState,spawnSpecies,stateHash,tick,type Entity,type SimState} from '../src/simulation';
import {blocksProjectile,chunkAtWorld,collides,setWorldTerrain,syncWorldChunks} from '../src/worldgen';
import {TERRAIN} from '../src/terrain';
import {launchPlayerProjectiles,PLAYER_PROJECTILE_PROFILES} from '../src/playerProjectiles';

/** v0.7.3: the projectile overhaul inside the v0.7.x endless streamed forest (default world, no cave fixtures). */
const dt=1/30,idle={x:0,y:0};
function forest(seed=7301){const s=makeState(POKEMON.venusaur,seed);s.moveSlots=[];return s;}
function foe(s:SimState,x:number,y:number):Entity{
 spawnSpecies(s,'caterpie',1,false,false,{x,y});const e=s.enemies.at(-1)!;
 Object.assign(e,{x,y,hp:1000,maxHp:1000,speed:0,baseSpeed:0,types:['Normal']});return e;
}
const run=(s:SimState,n:number)=>{const out:SimState['attacks']=[];for(let i=0;i<n;i++){tick(s,dt,idle,[]);out.push(...s.attacks);}return out;};
/** A solid tree or rock in the resident forest with clear ground on its west side, and the player placed there. */
function besideSolid(s:SimState){
 for(const d of s.world.decorations){
  if(!d.solid||d.collisionRadius<10)continue;
  const px=d.x-d.collisionRadius-150,py=d.y;
  if(collides(s.world,px,py,14)||blocksProjectile(s.world,px+40,py,8))continue;
  let clear=true;for(let x=px;x<d.x-d.collisionRadius-12;x+=6)if(blocksProjectile(s.world,x,py,6)){clear=false;break;}
  if(!clear)continue;
  const beyond=d.x+d.collisionRadius+90;if(collides(s.world,beyond,py,14))continue;
  Object.assign(s.player,{x:px,y:py});return{d,beyond};
 }
 throw new Error('no isolated solid decoration in the resident forest');
}

describe('v0.7.3 projectiles in the endless streamed forest',()=>{
 it('stops a straight shot at a solid forest tree or rock exactly where walking is blocked',()=>{
  const s=forest(),{d,beyond}=besideSolid(s),behind=foe(s,beyond,d.y);
  expect(collides(s.world,d.x,d.y,14)).toBe(true);expect(blocksProjectile(s.world,d.x,d.y,6)).toBe(true);
  launchPlayerProjectiles(s,{id:'ember',rank:1},MOVES.ember,[behind],1200);
  const stop=run(s,60).find(a=>a.projectileIds?.length&&a.phase==='impact')!;
  expect(stop.contact).toBe('terrain');expect(stop.x).toBeLessThan(d.x);
  expect(Math.hypot(stop.x-d.x,stop.y-d.y)).toBeGreaterThanOrEqual(d.collisionRadius+PLAYER_PROJECTILE_PROFILES.ember.radius-1);
  expect(behind.hp).toBe(1000);
 });

 it('lets a lobbed bomb arc over that same tree and detonate on the enemy behind it',()=>{
  const s=forest(),{d,beyond}=besideSolid(s),behind=foe(s,beyond,d.y);
  launchPlayerProjectiles(s,{id:'seedBomb',rank:1},MOVES.seedBomb,[behind],1200);
  const land=run(s,90).find(a=>a.contact==='land')!;
  expect(land).toBeDefined();expect(land.hits).toContain(behind.id);expect(behind.hp).toBeLessThan(1000);
 });

 it('treats v0.7.2 landmark set pieces as non-blocking for shots, as they are for walking',()=>{
  const s=forest(),pieces=s.world.landmarks.filter(l=>/^(campsite|ancient-tree|tm-cache):/.test(l.id));
  expect(pieces.length).toBeGreaterThan(0);
  let checked=0;
  for(const l of pieces){
   const solidNearby=s.world.decorations.some(d=>d.solid&&Math.hypot(d.x-l.x,d.y-l.y)<d.collisionRadius+8);
   if(solidNearby||!chunkAtWorld(s.world,l.x,l.y))continue;
   expect(blocksProjectile(s.world,l.x,l.y,6),l.id).toBe(collides(s.world,l.x,l.y,6));expect(blocksProjectile(s.world,l.x,l.y,6),l.id).toBe(false);checked++;
  }
  expect(checked).toBeGreaterThan(0);
 });

 it('never finds water or cliffs in the open forest, even from rejected legacy terrain edits',()=>{
  const s=forest(),{x,y}=s.player,tx=Math.floor(x/32),ty=Math.floor(y/32);
  expect(setWorldTerrain(s.world,tx,ty,TERRAIN.water)).toBe(false);expect(setWorldTerrain(s.world,tx,ty,TERRAIN.cliff)).toBe(false);
  for(let dx=-600;dx<=600;dx+=40)for(let dy=-600;dy<=600;dy+=40)expect(blocksProjectile(s.world,x+dx,y+dy,1,'grounded')).toBe(blocksProjectile(s.world,x+dx,y+dy,1,'flying'));
 });

 it('keeps flights alive across a chunk boundary while the world re-streams around the moving player',()=>{
  const s=forest(),size=s.world.chunkSize,cx=Math.floor(s.player.x/size);
  // Stand 120 units west of a chunk edge, on clear ground, and fire east across it.
  let y=s.player.y,x=(cx+1)*size-120;
  for(let tries=0;tries<200&&([0,60,120,180,240,300].some(o=>blocksProjectile(s.world,x+o,y,8))||collides(s.world,x,y,14));tries++)y+=17;
  Object.assign(s.player,{x,y});syncWorldChunks(s.world,x,y);
  const target=foe(s,x+260,y),before=s.world.stream!.revision;
  launchPlayerProjectiles(s,{id:'ember',rank:1},MOVES.ember,[target],600);
  const events:SimState['attacks']=[];
  for(let i=0;i<30&&!events.some(a=>a.phase==='impact');i++){tick(s,dt,{x:1,y:0},[]);events.push(...s.attacks);}
  const impact=events.find(a=>a.phase==='impact')!;
  expect(impact.contact).toBe('enemy');expect(impact.hits).toEqual([target.id]);expect(impact.x).toBeGreaterThan((cx+1)*size);
  expect(s.world.stream!.revision).toBeGreaterThanOrEqual(before);
 });

 it('stops shots at unloaded space and retires flights left far behind by exploration',()=>{
  const s=forest(),size=s.world.chunkSize,{x,y}=s.player;
  expect(blocksProjectile(s.world,x+size*2.5,y,6)).toBe(true);
  const e=foe(s,x+200,y);launchPlayerProjectiles(s,{id:'magicalLeaf',rank:1},MOVES.magicalLeaf,[e],600);
  Object.assign(s.player,{x:x+size*4,y});tick(s,dt,idle,[]);expect(s.playerProjectiles).toEqual([]);expect(e.hp).toBe(1000);
 });

 it('clears player flights when the v0.6 boss arrives beside the player, without moving the player',()=>{
  const s=forest(),e=foe(s,s.player.x+220,s.player.y),before={x:s.player.x,y:s.player.y};
  launchPlayerProjectiles(s,{id:'sludgeBomb',rank:1},MOVES.sludgeBomb,[e],600);expect(s.playerProjectiles.length).toBe(1);
  expect(beginBossEncounter(s)).toBe(true);
  expect(s.playerProjectiles).toEqual([]);expect(s.player).toMatchObject(before);expect(s.enemies.filter(x=>x.boss)).toHaveLength(1);
 });

 it('lets boss volleys and player projectiles coexist deterministically in the open forest',()=>{
  const go=()=>{const s=forest(4242);spawnSpecies(s,'caterpie',40);spawnSpecies(s,'pidgey',6);s.moveSlots=['seedBomb','razorLeaf','magicalLeaf','energyBall'].map(id=>({id,rank:4,nextAttackAt:.05}));
   s.time=1;beginBossEncounter(s);const hashes:string[]=[];let enemyShots=0,contacts=0;
   for(let i=0;i<360;i++){tick(s,dt,{x:Math.sin(i/30),y:Math.cos(i/47)});enemyShots=Math.max(enemyShots,s.projectiles.length);contacts+=s.attacks.filter(a=>a.contact==='enemy'||a.contact==='land').length;if(s.hp<=0)s.hp=s.maxHp;if(i%60===0)hashes.push(stateHash(s));}
   return{hashes,enemyShots,contacts,defeated:s.defeated};};
  const a=go(),b=go();expect(b).toEqual(a);expect(a.contacts).toBeGreaterThan(0);expect(a.enemyShots).toBeGreaterThan(0);
 });
});
