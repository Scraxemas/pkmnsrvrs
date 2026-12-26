import {describe,expect,it} from 'vitest';
import {POKEMON} from '../src/content';
import {forestGuardianBearing} from '../src/forestObjectives';
import {beginBossEncounter,createGroundHazard,makeState,tick} from '../src/simulation';
import {chunkAtWorld,collides,syncWorldChunks} from '../src/worldgen';

const dt=1/30,idle={x:0,y:0};

describe('Viridian guardian pursuit',()=>{
 it.each([1337,90,4242])('retains one guardian, phase and loot through eviction and return on seed %i',seed=>{
  const state=makeState(POKEMON.squirtle,seed);
  state.time=1800;
  expect(beginBossEncounter(state)).toBe(true);
  const boss=state.enemies.find(e=>e.boss)!;
  boss.phase=2;boss.hp=boss.maxHp*.5;
  const hp=boss.hp,home={...state.player},size=state.world.chunkSize;
  for(const [cx,cy] of [[3,0],[0,-3],[-3,0],[0,3],[0,0]]){
   Object.assign(state.player,{x:home.x+cx*size,y:home.y+cy*size});
   // Spawn scheduling may load the next chunks before tick sees the player move.
   if(cy!==0)syncWorldChunks(state.world,state.player.x,state.player.y);
   boss.attackWindup=dt/2;boss.aiCooldown=0;
   const events=tick(state,dt,idle,[]);
   expect(events).not.toContain('boss-attack');
   expect(state.enemies.filter(e=>e.boss)).toHaveLength(1);
   expect(state.enemies.find(e=>e.boss)).toBe(boss);
   expect(boss).toMatchObject({hp,phase:2,attackWindup:0});
   expect(chunkAtWorld(state.world,boss.x,boss.y)).toBeDefined();
   expect(collides(state.world,boss.x,boss.y,14)).toBe(false);
   const d=Math.hypot(boss.x-state.player.x,boss.y-state.player.y);
   expect(d).toBeGreaterThan(320);
   expect(d).toBeLessThan(1024);
   expect(beginBossEncounter(state)).toBe(false);
   const before={x:boss.x,y:boss.y};
   for(let i=0;i<90;i++)tick(state,dt,idle,[]);
   expect(Math.hypot(boss.x-before.x,boss.y-before.y)).toBeGreaterThan(32);
   expect(state.hp).toBe(state.maxHp);
   for(let i=0;i<450&&boss.attackWindup===0;i++)tick(state,dt,idle,[]);
   expect(boss.attackWindup).toBeGreaterThan(0);
   expect(Math.hypot(boss.x-state.player.x,boss.y-state.player.y)).toBeLessThanOrEqual(320);
  }
  boss.hp=0;
  expect(tick(state,dt,idle,[]).filter(e=>e==='boss-defeated')).toHaveLength(1);
  expect(tick(state,dt,idle,[])).not.toContain('boss-defeated');
  expect(state.pickups.filter(p=>p.kind==='ball'&&p.tier===3)).toHaveLength(1);
  expect(beginBossEncounter(state)).toBe(false);
 });

 it('retires old volleys and spikes before collision, without deleting other threats',()=>{
  const state=makeState(POKEMON.squirtle,1337);
  beginBossEncounter(state);
  const boss=state.enemies[0],{x,y}=state.player;
  boss.x=x+1100;boss.y=y;boss.phase=3;boss.hp=boss.maxHp*.25;
  boss.attackWindup=dt/2;boss.aiCooldown=0;
  state.projectiles.push({id:++state.eventId,x,y,vx:0,vy:0,radius:8,damage:12,ttl:1,type:'Poison',source:boss.species,sourceEntityId:boss.id});
  createGroundHazard(state,'spikes',x,y);
  createGroundHazard(state,'powder',x+200,y);
  state.hazards[0].armedAt=state.time;
  expect(tick(state,dt,idle,[])).not.toContain('boss-attack');
  expect(state.hp).toBe(state.maxHp);
  expect(state.hazards.map(h=>h.kind)).toEqual(['powder']);
  expect(state.projectiles).toHaveLength(0);
  // The guardian must telegraph again when it gets back in range.
  const events:string[]=[];
  for(let i=0;i<600&&!events.includes('boss-attack');i++)events.push(...tick(state,dt,idle,[]));
  expect(events).toContain('boss-windup');
  expect(events.indexOf('boss-attack')).toBeGreaterThan(events.indexOf('boss-windup'));
 });

 it('shows an eight-way bearing only for an offscreen guardian',()=>{
  const player={x:-7000,y:4000},view={contains:(x:number,y:number)=>Math.abs(x-player.x)<640&&Math.abs(y-player.y)<360};
  expect(forestGuardianBearing(player,{x:-7000,y:4100},view)).toBe('');
  expect(forestGuardianBearing(player,{x:-7000,y:3500},view)).toBe(' · NORTH');
  expect(forestGuardianBearing(player,{x:-7700,y:4600},view)).toBe(' · SOUTHWEST');
 });
});
