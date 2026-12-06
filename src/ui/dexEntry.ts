import {ENEMIES,POKEMON} from '../content';
import type {KantoPokemonDef} from '../data/kantoRoster';
import {KANTO_STAGES} from '../stages/kantoStages';
import {FOREST_SPECIES} from '../stages/stageEncounters';

/**
 * Pokédex field records, written from this game's own data: what the species is (its category), how it
 * fights for the player, how it behaves in the wild and where it lives. No official Pokédex text is used.
 */
const ROLE:Record<string,string>={
 pursue:'walks straight at its target',fast:'darts in quickly and is fragile',defend:'is slow and very hard to knock out',ranged:'keeps its distance and shoots',
 charge:'winds up and then rushes in a straight line',lob:'lobs shots that land in a marked circle',ambush:'waits, then lunges once you are close',explode:'runs in and bursts after a short fuse',support:'hangs back and restores its allies',
};
/** Where a species can be met, most common places first; bosses are listed as such. */
export function speciesHabitats(id:string):string[]{
 const places:string[]=[];if(FOREST_SPECIES.includes(id)||id==='pikachu')places.push('Viridian Forest');
 for(const def of KANTO_STAGES)if(def.waves.some(wave=>wave.includes(id))||def.elites.includes(id))places.push(def.name);
 for(const def of KANTO_STAGES)if(def.bosses.some(step=>step.some(boss=>boss.species===id))&&!places.includes(def.name))places.push(`${def.name} (boss)`);
 return places;
}
export function dexEntry(id:string):string{
 const pokemon=POKEMON[id] as KantoPokemonDef|undefined,wild=ENEMIES[id];if(!pokemon)return'Field notes are not available yet.';
 const places=speciesHabitats(id),where=places.length?`Found in ${places.slice(0,4).join(', ')}${places.length>4?` and ${places.length-4} more places`:''}.`:'';
 return[`The ${pokemon.genus??'Pokémon'}.`,pokemon.description,wild?`In the wild it ${ROLE[wild.behavior]??'fights at close range'}.`:'',where].filter(Boolean).join(' ');
}
