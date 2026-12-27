import {MOVES,POKEMON,type PokemonDef} from '../content';
import {movesForDex} from './speciesData';
import {openingMove} from './species';

export function nativeMoves(id:string){return movesForDex(POKEMON[id]?.dex);}
export function recommendedMoves(id:string){
 const p=POKEMON[id],known=nativeMoves(id);
 const first=openingMove(p.types,known,MOVES);
 const second=known.find(move=>MOVES[move].damageClass==='Status')
  ??known.find(move=>move!==first&&MOVES[move].type!==MOVES[first].type);
 return second?[first,second]:[first];
}
export function legalLoadout(id:string,moves:string[]){
 return Object.hasOwn(POKEMON,id)&&Array.isArray(moves)&&moves.length>=1&&moves.length<=4&&
  new Set(moves).size===moves.length&&moves.every(move=>typeof move==='string'&&Object.hasOwn(MOVES,move))&&
  moves.some(move=>MOVES[move].damageClass!=='Status'&&MOVES[move].power>0);
}

/** A National partner stays in its selected form. Work on a copy for one run. */
export function nationalPartner(id:string,moves:string[]):PokemonDef {
 if(!legalLoadout(id,moves))throw Error('Select a partner and at least one damaging move.');
 const {evolvesTo,evolutionLevel,stoneEvolutions,...p}=POKEMON[id];
 return {...p,national:true,startingMove:moves[0],learnset:[...new Set([...moves,...nativeMoves(id)])]};
}
