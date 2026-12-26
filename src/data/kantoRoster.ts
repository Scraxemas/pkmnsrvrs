import type {EnemyDef,PokemonDef,PokemonType,Stats} from '../content';
import {KANTO_SPECIES,type KantoSpecies} from './kantoSpecies';
import {KANTO_FAMILIES,familyLearnset,kantoFamilyOf} from './kantoFamilies';
import {ENEMY_ROLES,type EnemyRole} from './kantoEnemies';

/** Level at which a stone can be used, and the level that stands in for a trade. */
export const STONE_LEVEL=22,TRADE_LEVEL=38,MAX_EVOLUTION_LEVEL=40;
export const SPECIES_BY_ID=new Map<string,KantoSpecies>(KANTO_SPECIES.map(species=>[species.id,species]));
const stats=(s:KantoSpecies):Stats=>({hp:s.stats[0],attack:s.stats[1],defense:s.stats[2],specialAttack:s.stats[3],specialDefense:s.stats[4],speed:s.stats[5]});
const total=(s:KantoSpecies)=>s.stats.reduce((sum,value)=>sum+value,0);
/** World pixels per second for a player-controlled species, from its base Speed. */
export const playerSpeed=(baseSpeed:number)=>Math.round(Math.max(140,Math.min(232,142+baseSpeed*.6)));
export interface StoneEvolution {to:string;item:string;level:number;}
export type KantoPokemonDef=PokemonDef&{stoneEvolutions?:StoneEvolution[];genus:string;legendary:boolean;mythical:boolean};

function levelFor(child:KantoSpecies){const rule=child.evolution;return rule?.method==='level'?Math.min(MAX_EVOLUTION_LEVEL,rule.level):rule?.method==='trade'?TRADE_LEVEL:undefined;}
/** Complete playable definitions for all 151 species. Hand-tuned entries in `existing` keep their values and gain the wider family learnset. */
export function buildKantoPokemon(existing:Readonly<Record<string,PokemonDef>>):Record<string,KantoPokemonDef>{
 const children=new Map<string,KantoSpecies[]>();
 for(const species of KANTO_SPECIES)if(species.evolvesFrom)children.set(species.evolvesFrom,[...(children.get(species.evolvesFrom)??[]),species]);
 const out:Record<string,KantoPokemonDef>={};
 for(const species of KANTO_SPECIES){
  const family=kantoFamilyOf(species.id),old=existing[species.id],next=children.get(species.id)??[];
  const stage=family?Math.max(0,family.stages.indexOf(species.id)):0,branch=!!family?.branches?.includes(species.id);
  const levelChild=next.find(child=>levelFor(child)!==undefined),parentLevel=species.evolvesFrom?levelFor(species)??0:0;
  const stones=next.filter(child=>child.evolution?.method==='stone').map(child=>({to:child.id,item:(child.evolution as {item:string}).item,level:Math.max(STONE_LEVEL,parentLevel+6)}));
  const learnset=family?familyLearnset(family,species.id):old?.learnset??['tackle'];
  const stages=family?(family.branches?2:family.stages.length):1;
  const generated:KantoPokemonDef={
   id:species.id,dex:species.dex,name:species.name,types:species.types as PokemonType[],stats:stats(species),speed:playerSpeed(species.stats[5]),
   startingMove:family?(family.branchMoves?.[species.id]?.[0]??family.signature[stage]):'tackle',learnset,
   ...(levelChild?{evolvesTo:levelChild.id,evolutionLevel:levelFor(levelChild)}:{}),
   ...(family?{moveProgression:{stage:(branch?2:stage+1) as 1|2|3,stages:stages as 1|2|3}}:{}),
   description:family?.archetype??'',color:species.color,genus:species.genus,legendary:species.legendary,mythical:species.mythical,
  };
  // Hand-tuned values win; only the learnset is widened to the family's full pool.
  out[species.id]=Object.assign(generated,old??{},{learnset:[...new Set([...(old?.learnset??[]),...learnset])]},stones.length?{stoneEvolutions:stones}:{});
 }
 return out;
}

const ROLE_BEHAVIOR:Record<EnemyRole,EnemyDef['behavior']>={swarm:'pursue',fast:'fast',tank:'defend',ranged:'ranged',charger:'charge',lobber:'lob',ambusher:'ambush',exploder:'explode',support:'support'};
const ROLE_HP:Record<EnemyRole,number>={swarm:1,fast:.8,tank:1.7,ranged:.9,charger:1.15,lobber:1.1,ambusher:.85,exploder:1,support:1.4};
const ROLE_SPEED:Record<EnemyRole,number>={swarm:1,fast:1.3,tank:.5,ranged:.95,charger:1.05,lobber:.8,ambusher:.9,exploder:1.05,support:.8};
/** Wild definitions for all 151 species. Durability follows the base stat total, speed the base Speed. */
export function buildKantoEnemies(existing:Readonly<Record<string,EnemyDef>>):Record<string,EnemyDef>{
 const out:Record<string,EnemyDef>={};
 for(const species of KANTO_SPECIES){
  const role=ENEMY_ROLES[species.id]??'swarm',bst=total(species);
  out[species.id]=existing[species.id]??{id:species.id,name:species.name,types:species.types as PokemonType[],hp:Math.round((18+bst*bst/1900)*ROLE_HP[role]),speed:Math.round((26+species.stats[5]*.5)*ROLE_SPEED[role]),behavior:ROLE_BEHAVIOR[role],xp:Math.max(4,Math.round(bst*bst/9000+1)),color:species.color};
 }
 return out;
}
export const kantoSpriteFrames=()=>Object.fromEntries(KANTO_SPECIES.filter(species=>species.frame).map(species=>[species.id,species.frame!]));
export const PLAYABLE_BASE_FORMS:readonly string[]=KANTO_FAMILIES.map(entry=>entry.base);
