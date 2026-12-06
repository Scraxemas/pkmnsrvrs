import {ENEMIES,POKEMON} from '../content';
import {ENCOUNTER_PHASES,encounterPhaseAt,type EncounterPhase} from '../encounters';
import type {KantoPokemonDef} from '../data/kantoRoster';
import {stageSpecies,type StageDef} from './kantoStages';
import {beginStageBoss,spawnSpecies,type SimState} from '../simulation';
import {weightedSpecies} from '../encounters';

/** Wild Pokémon that attack from a distance; a phase caps how many may be alive at once. */
export const isRangedRole=(species:string)=>{const role=ENEMIES[species]?.behavior;return role==='ranged'||role==='lob'||role==='support';};
/**
 * Short stages never reach the forest's late-run density: a 20 minute gym peaks at the forest's "pressure"
 * phase and an 8 minute trail at "midgame", because the player has had less time to grow.
 */
export const stageIntensity=(duration:number)=>Math.min(1,Math.pow(duration/1800,.75));
/** The encounter phase for a stage: the forest's pacing numbers with the stage's own residents. */
export function stageEncounterPhase(def:StageDef,elapsed:number,duration:number):EncounterPhase{
 const progress=Math.max(0,Math.min(1,duration>0?elapsed/duration:0)),pacing=encounterPhaseAt(progress*stageIntensity(def.duration),1);
 const [early,mid,late]=def.waves,mixed=progress<.3?[[early,1]] as const:progress<.45?[[early,.6],[mid,.4]] as const:progress<.65?[[mid,.75],[early,.25]] as const:progress<.8?[[mid,.5],[late,.5]] as const:[[late,.75],[mid,.25]] as const;
 const weights=new Map<string,number>();
 for(const [pool,share] of mixed)pool.forEach((id,index)=>weights.set(id,(weights.get(id)??0)+share*100/pool.length*(index===0?1.5:1)));
 // Every stage starts with a breather: nothing shoots in the first tenth, like the forest's opening.
 return{...pacing,species:[...weights].map(([id,weight])=>({id,weight})),maxRanged:Math.max(pacing.maxRanged,progress>.1?2:0),projectileCap:Math.max(pacing.projectileCap,progress>.1?6:0)};
}
/** The resident that replaces a ranged pick once the ranged cap is reached (the first melee resident). */
/** Wild Pokémon that blow themselves up next to the player. */
export const isVolatileRole=(species:string)=>ENEMIES[species]?.behavior==='explode';
/**
 * How many self-destructing residents may be alive at once. None during the opening tenth (a level 1 partner
 * cannot outfight a stream of them, as the headless balance runs showed), then two, growing to ten.
 */
export const volatileCap=(progress:number)=>progress<.1?0:2+Math.floor(Math.min(1,progress)*8);
export const meleeFallback=(def:StageDef)=>def.waves.flat().find(id=>!isRangedRole(id)&&!isVolatileRole(id))??def.waves.flat().find(id=>!isRangedRole(id))??def.waves[0][0];
export const FOREST_SPECIES:readonly string[]=[...new Set([...ENCOUNTER_PHASES.flatMap(phase=>phase.species.map(entry=>entry.id)),'pidgeotto','butterfree','beedrill','kakuna','weedle'])];
/** Every form the player's Pokémon can become during a run. */
export function familyLine(id:string):string[]{
 const seen=new Set<string>(),queue=[id];
 while(queue.length){const current=queue.pop()!;if(seen.has(current)||!POKEMON[current])continue;seen.add(current);const def=POKEMON[current] as KantoPokemonDef;if(def.evolvesTo)queue.push(def.evolvesTo);for(const stone of def.stoneEvolutions??[])queue.push(stone.to);}
 return [...seen];
}
/** The only species a run can show: the player's line and the stage's residents and bosses. Everything else stays unloaded. */
export const runSpecies=(pokemon:string,def?:StageDef):Set<string>=>new Set([...familyLine(pokemon),...(def?stageSpecies(def):FOREST_SPECIES)]);

/** Elite arrivals as fractions of the run (the forest uses the same marks). */
export const ELITE_MARKS:readonly number[]=[5/30,8/30,11/30,15/30,19/30,23/30,27/30];
/** The run-pacing fields the director reads and advances; the game scene itself satisfies this. */
export interface StageDirector {duration:number;fast:boolean;nextSpawn:number;miniIndex:number;bossWarningShown:boolean;}
export type DirectorEvent='warning'|'elite'|'squad'|'boss';
/**
 * One step of a stage's pacing: sets the encounter caps, spawns residents, sends elites (gyms send trainer
 * squads: pairs), warns before the boss and brings the first boss step in when the timer ends. Pure
 * simulation: the scene only turns the returned events into banners and sound.
 */
export function directStage(state:SimState,def:StageDef,director:StageDirector):DirectorEvent[]{
 const events:DirectorEvent[]=[],phase=stageEncounterPhase(def,state.time,director.duration);state.encounterPhase=phase.id;state.maxRangedEnemies=phase.maxRanged;state.maxEnemyProjectiles=phase.projectileCap;
 if(state.bossSpawned)return events;
 if(state.time>=director.nextSpawn&&state.enemies.length<phase.maxAlive){
  const roll=((state.seed>>>8)%100000)/100000;let species=weightedSpecies(phase,roll);
  if(isRangedRole(species)&&state.enemies.filter(e=>isRangedRole(e.species)).length>=phase.maxRanged)species=meleeFallback(def);
  let count=director.fast?2:Math.min(1+Math.floor(state.time/360),5);
  if(isVolatileRole(species)){const room=volatileCap(state.time/director.duration)-state.enemies.filter(e=>!e.elite&&isVolatileRole(e.species)).length;if(room<=0)species=meleeFallback(def);else count=Math.min(count,room);}
  spawnSpecies(state,species,count);director.nextSpawn=state.time+phase.spawnInterval*(director.fast?.55:1);
 }
 if(!director.bossWarningShown&&state.time>=director.duration-(director.fast?5:30)){director.bossWarningShown=true;events.push('warning');}
 if(def.elites.length&&director.miniIndex<ELITE_MARKS.length&&state.time/director.duration>=ELITE_MARKS[director.miniIndex]){
  const squad=def.mode==='gym'?2:1;for(let i=0;i<squad;i++)spawnSpecies(state,def.elites[(director.miniIndex+i)%def.elites.length],1,true);
  events.push(squad>1?'squad':'elite');director.miniIndex++;
 }
 if(state.time>=director.duration&&beginStageBoss(state))events.push('boss');
 return events;
}
