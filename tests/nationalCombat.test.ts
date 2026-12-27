import {describe,it,expect} from 'vitest';
import {MOVES,POKEMON,CAMPAIGN_MOVES} from '../src/content';
import {generateMap} from '../src/worldgen';
import {makeState,spawnSpecies,tick,type SimState} from '../src/simulation';
import {activate,MOVE_COMBAT_PROFILES,stepMoveRuntime} from '../src/moveCombat';
import {MOVE_VFX_PROFILES} from '../src/moveVfx';
import {VFX_ASSETS} from '../src/data/vfxAssets';
import {describeUpgrade} from '../src/upgrades';
import {aggregateItems} from '../src/items';
import {moveRankStats} from '../src/moveEffects';
import {NEW_MOVES} from '../src/national/moveData';
import {NATIONAL_MOVES} from '../src/national/moves';

const world=generateMap(91,'cave');
const mods=aggregateItems([]);
function cast(id:string,rank=1,prepare?:(state:SimState)=>void){
 const state=makeState(POKEMON.bulbasaur,91,world);
 state.moveSlots=[{id,rank}];
 state.hp=state.maxHp*.4;
 spawnSpecies(state,'rattata');
 const target=state.enemies[0];
 Object.assign(target,{x:state.player.x+42,y:state.player.y,hp:10000,maxHp:10000,speed:0,baseSpeed:0});
 prepare?.(state);
 const event=activate(state,state.moveSlots[0],MOVES[id],mods);
 expect(event,id).toBeDefined();
 for(let i=0;i<60&&(state.combatRuntime.charges.length||state.playerProjectiles.length);i++){
  tick(state,1/30,{x:0,y:0},[]);
 }
 expect(state.combatRuntime.charges.length+state.playerProjectiles.length,id).toBe(0);
 return {state,target,event:event!};
}

describe('National moves',()=>{
 it('registers every move once without replacing campaign profiles or creating blank upgrades',()=>{
  expect(NEW_MOVES).toHaveLength(681);
  expect(Object.keys(NATIONAL_MOVES)).toHaveLength(NEW_MOVES.length);
  const state=makeState(POKEMON.bulbasaur,91,world);
  for(const {id} of NEW_MOVES){
   const move=MOVES[id],vfx=MOVE_VFX_PROFILES[id];
   expect(CAMPAIGN_MOVES[id],id).toBeUndefined();
   expect(move,id).toBe(NATIONAL_MOVES[id]);
   expect(move.description,id).not.toMatch(/undefined|NaN/);
   expect(move.ranks,id).toHaveLength(5);
   expect(MOVE_COMBAT_PROFILES[id],id).toBeDefined();
   expect(VFX_ASSETS[vfx.asset],id).toBeDefined();
   if(vfx.impact)expect(VFX_ASSETS[vfx.impact],id).toBeDefined();
   for(let rank=1;rank<=5;rank++){
    state.moveSlots=[{id,rank:rank-1}];
    const stats=moveRankStats(move,rank);
    expect(Object.values(stats).every(Number.isFinite),id).toBe(true);
    expect(stats.rangeUnits*stats.cooldownSeconds,id).toBeGreaterThan(0);
    const {benefit}=describeUpgrade(state,{kind:'move',id,label:''});
    expect(benefit.trim().length,id+' rank '+rank).toBeGreaterThan(0);
    expect(benefit,id).not.toMatch(/undefined|NaN/);
   }
  }
 });
 it('fires every new move at ranks 1 and 5 and resolves a hit, buff, field or heal',()=>{
  for(const {id,damageClass} of NEW_MOVES){
   for(const rank of [1,5]){
    const {target,state}=cast(id,rank);
    expect(Number.isFinite(state.hp+target.hp),id).toBe(true);
    if(damageClass!=='Status')expect(target.hp,id).toBeLessThan(target.maxHp);
    else expect(target.statuses.length>0||state.combatRuntime.buffs.length>0||state.combatRuntime.terrains.length>0||
      state.hp>state.maxHp*.4||target.hp<target.maxHp,id).toBe(true);
   }
  }
 },30_000);
 it('resolves proxy attacks once, even for support-only sets or a delayed copied attack',()=>{
  expect(cast('assist').event.moveId).toBe('tackle');
  const delayed=cast('instruct',4,s=>s.moveSlots.push({id:'nihilLight',rank:1}));
  expect(delayed.event.phase).toBe('charge');
  expect(delayed.target.hp).toBeLessThan(delayed.target.maxHp);
 });
 it('keeps the protection radius local and cures existing ailments',()=>{
  const {state}=cast('wideGuard',1,s=>{
   s.projectiles=[10,400].map((offset,id)=>({id,x:s.player.x+offset,y:s.player.y,vx:0,vy:0,radius:3,damage:4,ttl:5,type:'Bug',source:'caterpie'}));
  });
  expect(state.projectiles.map(p=>p.id)).toEqual([1]);
  const cured=cast('jungleHealing',1,s=>s.playerStatuses.push({kind:'poison',remaining:2,tick:0,power:3}));
  expect(cured.state.playerStatuses).toEqual([]);
 });
 it('uses the terrain pulse simulation and scales desperation attacks with lost HP',()=>{
  const {state,target}=cast('spikes');
  expect(target.hp).toBe(target.maxHp);
  stepMoveRuntime(state,1,mods);
  expect(target.hp).toBeLessThan(target.maxHp);
  expect(cast('flail').target.hp).toBeLessThan(cast('flail',1,s=>{s.hp=s.maxHp;}).target.hp);
 });
 it('pulls only nearby XP with Happy Hour and applies nonlethal recoil to Struggle',()=>{
  const {state}=cast('happyHour',1,s=>{
   s.pickups=[45,450,60].map((offset,id)=>({id,x:s.player.x+offset,y:s.player.y,value:1,kind:id===2?'ball':'xp'}));
  });
  expect(state.pickups.map(p=>!!p.attracted)).toEqual([true,false,false]);
  const struggle=cast('struggle',1,s=>{s.hp=2;});
  expect(struggle.state.hp).toBe(1);
  expect(struggle.event.radius).toBeLessThan(150);
 });
});
