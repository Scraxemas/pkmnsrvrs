import type {MoveDef,PokemonDef} from '../content';
import {playerSpeed} from '../data/kantoRoster';
import {SPECIES,movesForDex} from './speciesData';

const colours=[0,0x454454,0x509ada,0xbd845d,0x989baf,0x69bc69,0xf793ae,0xa572c4,0xf05c51,0xe4e5eb,0xf5c94b];

/** Pick a dependable damaging move even for species with only support moves. */
export function openingMove(types:readonly string[],known:readonly string[],moves:Record<string,MoveDef>){
 const attacks=known.filter(id=>moves[id]?.damageClass!=='Status'&&moves[id]?.power>0);
 return attacks.find(id=>types.includes(moves[id].type)&&moves[id].power>=40)
  ??attacks.find(id=>types.includes(moves[id].type))??attacks[0]??'tackle';
}

export function buildNationalPokemon(moves:Record<string,MoveDef>){
 const result:Record<string,PokemonDef&{genus:string;legendary:boolean;mythical:boolean}>={};
 for(const [dex,id,name,genus,types,stats,colour,legendary,mythical] of SPECIES){
  const [hp,attack,defense,specialAttack,specialDefense,speed]=stats;
  const learned=movesForDex(dex);
  const startingMove=openingMove(types,learned,moves);
  result[id]={id,dex,name,genus,types,legendary:!!legendary,mythical:!!mythical,
   stats:{hp,attack,defense,specialAttack,specialDefense,speed},speed:playerSpeed(speed),
   startingMove,learnset:learned.includes(startingMove)?learned:[startingMove,...learned],
   color:colours[colour],description:genus};
 }
 return result;
}
