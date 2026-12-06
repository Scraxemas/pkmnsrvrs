import {ENEMIES,POKEMON} from '../content';
import {ENCOUNTER_PHASES,encounterPhaseAt,type EncounterPhase} from '../encounters';
import type {KantoPokemonDef} from '../data/kantoRoster';
import {stageSpecies,type StageDef} from './kantoStages';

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
export const meleeFallback=(def:StageDef)=>def.waves.flat().find(id=>!isRangedRole(id))??def.waves[0][0];
export const FOREST_SPECIES:readonly string[]=[...new Set([...ENCOUNTER_PHASES.flatMap(phase=>phase.species.map(entry=>entry.id)),'pidgeotto','butterfree','beedrill','kakuna','weedle'])];
/** Every form the player's Pokémon can become during a run. */
export function familyLine(id:string):string[]{
 const seen=new Set<string>(),queue=[id];
 while(queue.length){const current=queue.pop()!;if(seen.has(current)||!POKEMON[current])continue;seen.add(current);const def=POKEMON[current] as KantoPokemonDef;if(def.evolvesTo)queue.push(def.evolvesTo);for(const stone of def.stoneEvolutions??[])queue.push(stone.to);}
 return [...seen];
}
/** The only species a run can show: the player's line and the stage's residents and bosses. Everything else stays unloaded. */
export const runSpecies=(pokemon:string,def?:StageDef):Set<string>=>new Set([...familyLine(pokemon),...(def?stageSpecies(def):FOREST_SPECIES)]);
