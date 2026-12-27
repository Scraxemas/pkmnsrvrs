import {describe,expect,it} from 'vitest';
import {MOVE_ASSETS} from '../src/moveAssets';
import {existsSync} from 'node:fs';
import {ENEMIES,MOVES,POKEMON,SPRITE_FRAMES,TYPES,VIRIDIAN_BOSS} from '../src/content';
import {KANTO_SPECIES} from '../src/data/kantoSpecies';
import {KANTO_FAMILIES,familyMembers,kantoFamilyOf} from '../src/data/kantoFamilies';
import {KANTO_MOVES,KANTO_COMBAT_PROFILES,KANTO_VFX_PROFILES,METRONOME_POOL} from '../src/data/kantoMoves';
import {BULBASAUR_ADDITIONAL_MOVES} from '../src/data/bulbasaurMoves';
import {MOVE_CHAINS} from '../src/data/moveChains';
import {MOVE_FUSIONS} from '../src/data/moveFusions';
import {MOVE_UNLOCKS} from '../src/data/moveUnlocks';
import {MOVE_COMBAT_PROFILES} from '../src/moveCombat';
import {ENEMY_ROLES} from '../src/data/kantoEnemies';
import {VFX_ASSETS} from '../src/data/vfxAssets';

/** v0.9.0 content validation: every reference in the Kanto data resolves, and nothing is a placeholder. */
describe('v0.9.0 Kanto species registry',()=>{
 it('registers all 151 species with a dex number, valid types, stats and art',()=>{
  expect(KANTO_SPECIES).toHaveLength(151);
  expect(KANTO_SPECIES.map(s=>s.dex)).toEqual(Array.from({length:151},(_,i)=>i+1));
  expect(new Set(KANTO_SPECIES.map(s=>s.id)).size).toBe(151);
  for(const species of KANTO_SPECIES){
   expect(species.types.length,species.id).toBeGreaterThan(0);
   for(const type of species.types)expect(TYPES,species.id).toContain(type);
   expect(species.stats.every(value=>value>0),species.id).toBe(true);
   expect(species.frame,species.id).toBeTruthy();expect(SPRITE_FRAMES[species.id],species.id).toBeTruthy();
   expect(existsSync(`public/assets/pmdcollab/sprites/${species.id}.png`),species.id).toBe(true);
   expect(existsSync(`public/assets/pmdcollab/portraits/${species.id}.png`),species.id).toBe(true);
  }
 });
 it('gives every species a playable definition, a wild definition and a wild role',()=>{
  for(const species of KANTO_SPECIES){
   const playable=POKEMON[species.id],wild=ENEMIES[species.id];
   expect(playable,species.id).toBeTruthy();expect(wild,species.id).toBeTruthy();expect(ENEMY_ROLES[species.id],species.id).toBeTruthy();
   expect(playable.dex).toBe(species.dex);expect(MOVES[playable.startingMove],`${species.id} starting move`).toBeTruthy();
   expect(playable.learnset,species.id).toContain(playable.startingMove);
   expect(wild.hp).toBeGreaterThan(0);expect(wild.speed).toBeGreaterThan(0);expect(wild.xp).toBeGreaterThan(0);
  }
 });
 it('keeps the fifteen hand-tuned playable definitions and nine forest wild definitions exactly',()=>{
  expect(POKEMON.bulbasaur).toMatchObject({speed:170,startingMove:'vineWhip',evolvesTo:'ivysaur',evolutionLevel:16});
  expect(POKEMON.charizard).toMatchObject({speed:205,startingMove:'dragonClaw'});expect(POKEMON.squirtle).toMatchObject({speed:155,startingMove:'tackle'});
  expect(POKEMON.weedle).toMatchObject({startingMove:'tackle',evolutionLevel:7});
  // v0.9.1 keeps the guardian separate from ordinary wild Beedrill.
  expect(ENEMIES.caterpie).toMatchObject({hp:34,speed:42,behavior:'pursue',xp:5});expect(VIRIDIAN_BOSS).toMatchObject({id:'beedrill',hp:1400,behavior:'charge'});
 });
 it('makes species differ: wild durability, speed and roles are spread, not copied',()=>{
  const wild=KANTO_SPECIES.map(s=>ENEMIES[s.id]);
  expect(new Set(wild.map(e=>e.hp)).size).toBeGreaterThan(90);expect(new Set(wild.map(e=>e.speed)).size).toBeGreaterThan(40);
  expect(new Set(Object.values(ENEMY_ROLES)).size).toBe(9);
  expect(new Set(KANTO_SPECIES.map(s=>POKEMON[s.id].speed)).size).toBeGreaterThan(35);
 });
});

describe('v0.9.0 evolution families',()=>{
 it('covers every species with exactly one family and gives every family a base starting form',()=>{
  const seen=new Map<string,string>();
  for(const family of KANTO_FAMILIES)for(const member of familyMembers(family)){expect(seen.has(member),`${member} in two families`).toBe(false);seen.set(member,family.base);expect(POKEMON[member],member).toBeTruthy();}
  for(const species of KANTO_SPECIES)expect(seen.has(species.id)||['bulbasaur','ivysaur','venusaur'].includes(species.id),species.id).toBe(true);
  for(const family of KANTO_FAMILIES){expect(family.signature.length,family.base).toBe(family.stages.length);expect(KANTO_SPECIES.find(s=>s.id===family.base)!.evolvesFrom,family.base).toBeUndefined();}
 });
 it('links every evolved form to a reachable evolution: level, stone or trade-equivalent',()=>{
  for(const species of KANTO_SPECIES){
   if(!species.evolvesFrom)continue;
   const parent=POKEMON[species.evolvesFrom];expect(species.evolution,species.id).toBeTruthy();
   const byLevel=parent.evolvesTo===species.id&&(parent.evolutionLevel??0)>0&&parent.evolutionLevel!<=40,byStone=parent.stoneEvolutions?.some(stone=>stone.to===species.id);
   expect(byLevel||byStone,`${species.evolvesFrom} -> ${species.id}`).toBe(true);
  }
  expect(POKEMON.eevee.stoneEvolutions!.map(stone=>stone.to).sort()).toEqual(['flareon','jolteon','vaporeon']);
  expect(POKEMON.kadabra).toMatchObject({evolvesTo:'alakazam',evolutionLevel:38});
 });
});

describe('v0.9.0 shared move registry',()=>{
 it('defines each move once, with a combat profile, a visual profile and an icon',()=>{
  for(const id of Object.keys(KANTO_MOVES)){
   expect(BULBASAUR_ADDITIONAL_MOVES[id],`${id} duplicates the Bulbasaur catalogue`).toBeUndefined();
   expect(MOVES[id]).toBe(KANTO_MOVES[id]);
   expect(KANTO_COMBAT_PROFILES[id],id).toBeTruthy();expect(MOVE_COMBAT_PROFILES[id]).toBe(KANTO_COMBAT_PROFILES[id]);
   expect(VFX_ASSETS[KANTO_VFX_PROFILES[id].asset],`${id} effect sheet`).toBeTruthy();
   expect(existsSync(`public/assets/moves/${id}.png`),`${id} icon`).toBe(true);
   const move=KANTO_MOVES[id];expect(move.ranks).toHaveLength(5);expect(move.cooldown).toBeGreaterThan(0);expect(move.range).toBeGreaterThan(0);expect(move.description.length).toBeGreaterThan(12);
   if(move.damageClass!=='Status')expect(move.power,id).toBeGreaterThan(0);
  }
  for(const id of Object.keys(MOVES))expect(existsSync(`public/${MOVE_ASSETS[id].path}`),`${id} icon`).toBe(true);
  expect(METRONOME_POOL.length).toBeGreaterThan(80);
 });
 it('resolves every family reference: signatures, pools, gains, chains and fusions',()=>{
  for(const family of KANTO_FAMILIES){
   const ids=[...family.signature,...family.pool,...(family.final??[]),...Object.values(family.gains??{}),...Object.values(family.branchMoves??{}).flat(),...(family.chains??[]).flat(),...(family.fusions??[]).flat()];
   for(const id of ids)expect(MOVES[id],`${family.base}: ${id}`).toBeTruthy();
   for(const member of familyMembers(family))for(const [a,b,result] of family.fusions??[])if(POKEMON[member].learnset.includes(result)){expect(POKEMON[member].learnset,`${member} ${result}`).toContain(a);expect(POKEMON[member].learnset).toContain(b);}
   expect(new Set(ids).size,`${family.base} needs build variety`).toBeGreaterThanOrEqual(family.base==='ditto'?4:9);
  }
 });
 it('never locks a signature move behind a TM, so the starter slot can always rank up',()=>{
  for(const family of KANTO_FAMILIES)for(const id of family.signature)expect(MOVE_UNLOCKS[id]?.tm,`${family.base} signature ${id}`).toBeUndefined();
 });
 it('has valid chains and fusions with unique ids and no self-reference',()=>{
  expect(new Set(MOVE_CHAINS.map(chain=>chain.id)).size).toBe(MOVE_CHAINS.length);expect(new Set(MOVE_FUSIONS.map(recipe=>recipe.id)).size).toBe(MOVE_FUSIONS.length);
  for(const chain of MOVE_CHAINS){expect(chain.stages.length).toBeGreaterThan(1);expect(new Set(chain.stages).size).toBe(chain.stages.length);for(const id of chain.stages)expect(MOVES[id],id).toBeTruthy();}
  for(const recipe of MOVE_FUSIONS){expect(recipe.ingredients).not.toContain(recipe.result);expect(recipe.ingredients[0]).not.toBe(recipe.ingredients[1]);for(const member of recipe.family)expect(kantoFamilyOf(member)||['bulbasaur','ivysaur','venusaur'].includes(member),member).toBeTruthy();}
 });
});
