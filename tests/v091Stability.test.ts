import {describe,expect,it} from 'vitest';
import {readFileSync} from 'node:fs';
import {MOVES,POKEMON} from '../src/content';
import {activate} from '../src/moveCombat';
import {aggregateItems} from '../src/items';
import {hurtPlayer} from '../src/itemCombat';
import {stageDef,KANTO_STAGES} from '../src/stages/kantoStages';
import {buildStageMap,stageMapMetrics} from '../src/stages/layout';
import {isRangedRole,isVolatileRole,runSpecies,spawnOpening,spawnWave,stageEncounterPhase} from '../src/stages/stageEncounters';
import {enterStage,levelRecovery,makeState,spawnSpecies,stateHash} from '../src/simulation';
import {collides} from '../src/worldgen';
function start(stage:string,seed=1337){
 const def=stageDef(stage)!;
 const state=makeState(POKEMON.bulbasaur,seed,buildStageMap(seed,def.id,def.theme,def.layout));
 enterStage(state,stage);
 return state;
}
describe('v0.9.1 normal play',()=>{
 it('starts on a consistent origin with normal timers',()=>{
  const launcher=readFileSync('Launch Pokemon Survivors.bat','utf8');
  expect(launcher).toContain('--host 127.0.0.1 --port 5173 --strictPort --open "/"');
  expect(launcher).not.toContain('fast=');
  expect(runSpecies('bulbasaur').has('pikachu')).toBe(true);
 });
 for(const def of KANTO_STAGES)it(def.id+' has safe, reproducible spawns and traversable maps',()=>{
  const a=start(def.id),b=start(def.id);
  spawnOpening(a,def);spawnOpening(b,def);
  expect(stateHash(a)).toBe(stateHash(b));
  expect(a.enemies.length).toBeGreaterThan(0);
  expect(a.enemies.every(e=>!isRangedRole(e.species)&&!isVolatileRole(e.species))).toBe(true);
  for(let seed=1;seed<=10;seed++){
   const world=buildStageMap(seed,def.id,def.theme,def.layout);
   const m=stageMapMetrics(world);
   expect(m.reachable).toBe(1);expect(m.landmarksReachable).toBe(true);
   expect(world.landmarks.length).toBe(def.layout.landmarks?.length??0);
   expect(collides(world,world.playerStart.x,world.playerStart.y,14)).toBe(false);
  }
 });
 it('limits the entire batch by ranged, explosive and total headroom',()=>{
  const s=start('mtMoon'),phase=stageEncounterPhase(stageDef('mtMoon')!,1700,1800);
  phase.maxAlive=6;phase.maxRanged=2;phase.species=[{id:'pidgey',weight:1}];
  spawnSpecies(s,'pidgey',1);
  spawnWave(s,phase,5,'zubat',.9);
  expect(s.enemies).toHaveLength(2);
  phase.species=[{id:'geodude',weight:1}];spawnWave(s,phase,5,'zubat',.1);
  expect(s.enemies.filter(e=>e.species==='geodude')).toHaveLength(2);
  phase.species=[{id:'zubat',weight:1}];spawnWave(s,phase,5,'zubat',.9);
  expect(s.enemies).toHaveLength(6);
 });
 it('Power Whip restores one HP per successful sweep, even on multiple hits',()=>{
  const s=makeState(POKEMON.venusaur,1337),mods=aggregateItems([]);
  const sweep=()=>activate(s,s.moveSlots[0],MOVES.powerWhip,mods);
  s.hp=s.maxHp-10;
  sweep();expect(s.hp).toBe(s.maxHp-10);
  spawnSpecies(s,'caterpie',3);
  s.enemies.forEach((e,i)=>Object.assign(e,{x:s.player.x+30+i*20,y:s.player.y}));
  expect(sweep()?.hits.length).toBeGreaterThan(1);
  expect(s.hp).toBe(s.maxHp-9);
 });
 it('softens overlapping hits only during the pre-boss waves',()=>{
  const s=start('mtMoon'),mods=aggregateItems([]);
  s.time=800;
  expect(hurtPlayer(s,10,'contact',mods)).toBe(10);
  expect(hurtPlayer(s,10,'contact',mods)).toBe(10);
  expect(hurtPlayer(s,10,'contact',mods)).toBe(0);
  expect(hurtPlayer(s,10,'ranged',mods)).toBe(10);
  s.time+=.1;expect(hurtPlayer(s,10,'ranged',mods)).toBe(0);
  s.time+=.2;expect(hurtPlayer(s,10,'ranged',mods)).toBe(10);
  expect(levelRecovery(s)).toBeGreaterThan(3);
  s.bossSpawned=true;expect(hurtPlayer(s,10,'ranged',mods)).toBe(10);
  expect(levelRecovery(s)).toBe(3);
 });
});
