import {existsSync} from 'node:fs';
import {join} from 'node:path';
import {describe,expect,it} from 'vitest';
import {assetFor,CAMPAIGN_MOVES,CAMPAIGN_POKEMON,MOVES,POKEMON,SPRITE_FRAMES} from '../src/content';
import {NEW_MOVES} from '../src/national/moveData';
import {legalLoadout,nationalPartner,nativeMoves,recommendedMoves} from '../src/national/roster';
import {moveProgressionOptions,moveUnlockRequirements} from '../src/moveEligibility';
import {makeState,upgradeOptions} from '../src/simulation';
import {moveCapacity} from '../src/moveProgression';

describe('National Dex selection',()=>{
 it('has a usable default build, learnset and local portrait for every National number',()=>{
  const partners=Object.values(POKEMON).sort((a,b)=>a.dex-b.dex);
  expect(partners.map(p=>p.dex)).toEqual(Array.from({length:1025},(_,n)=>n+1));
  expect(partners.filter(p=>SPRITE_FRAMES[p.id].portraitOnly)).toHaveLength(53);
  for(const p of partners){
   const recommended=recommendedMoves(p.id);
   expect(legalLoadout(p.id,recommended),p.id).toBe(true);
   expect(nativeMoves(p.id).length,p.id).toBeGreaterThan(0);
   const partner=nationalPartner(p.id,recommended);
   expect(partner.learnset.every(id=>Object.hasOwn(MOVES,id)),p.id).toBe(true);
   expect(partner.startingMove).toBe(recommended[0]);
   expect(partner.speed).toBeGreaterThan(0);
   expect(moveCapacity(partner,1)).toBe(5);
   expect(existsSync(join('public',assetFor(p.id,'portrait'))),p.id).toBe(true);
  }
 });
 it('accepts every move on a custom partner, including special formats',()=>{
  expect(Object.keys(MOVES)).toHaveLength(971);
  expect(NEW_MOVES).toHaveLength(681);
  expect(NEW_MOVES.filter(m=>m.number>=20001)).toHaveLength(33);
  expect(NEW_MOVES.filter(m=>m.number>10000&&m.number<20000)).toHaveLength(18);
  for(const id of Object.keys(MOVES)){
   const kit=id==='tackle'?[id]:[id,'tackle'];
   expect(nationalPartner('pecharunt',kit).learnset.includes(id),id).toBe(true);
  }
 });
 it('leaves campaign defaults, evolution rules and learnsets untouched',()=>{
  expect(Object.keys(CAMPAIGN_MOVES)).toHaveLength(290);
  expect(Object.keys(CAMPAIGN_POKEMON)).toHaveLength(151);
  const original=structuredClone(CAMPAIGN_POKEMON.bulbasaur);
  const partner=nationalPartner('bulbasaur',['nihilLight','shadowBolt','gMaxWildfire','malignantChain']);
  expect(partner.evolvesTo).toBeUndefined();
  expect(partner.learnset).toContain('nihilLight');
  expect(partner.national).toBe(true);
  expect(POKEMON.bulbasaur).toEqual(original);
  expect(original.evolvesTo).toBe('ivysaur');
 });
 it('offers identical move evolutions and seeded drafts with and without campaign TMs',()=>{
  const p=nationalPartner('bulbasaur',['poisonPowder','tackle']);
  const withTm=moveUnlockRequirements('toxic',p.id);
  expect(withTm.length).toBeGreaterThan(0);
  const options=[[],withTm].map(discoveredTms=>{
   const state=makeState(p,137,undefined,{discoveredTms});
   state.moveSlots[0].rank=5;
   expect(moveProgressionOptions(state).evolutions).toContain('toxic');
   return upgradeOptions(state,6,'move');
  });
  expect(options[0]).toEqual(options[1]);
 });
 it('rejects missing, duplicate, over-capacity, status-only and unknown picks',()=>{
  for(const invalid of [[],['tackle','tackle'],['tackle','ember','scratch','nihilLight','shadowBolt'],['poisonPowder'],['tackle','__proto__']]){
   expect(legalLoadout('bulbasaur',invalid)).toBe(false);
  }
  expect(()=>nationalPartner('constructor',['tackle'])).toThrow();
 });
});
