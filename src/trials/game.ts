import {applyKnockback} from '../knockback';
import {grantMoveBuff} from '../combatRuntime';
import {POKEMON} from '../content';
import {restoreHp} from '../itemCombat';
import {hasLineOfSight} from '../navigation';
import {dropExperience} from '../pickupSystem';
import {RNG} from '../random';
import {setEncounterLimits,spawnSpecies,type SimState} from '../simulation';
import {stageDef} from '../stages/kantoStages';
import {meleeFallback,spawnWave,stageEncounterPhase} from '../stages/stageEncounters';
import {collides} from '../worldgen';
import {SURVIVAL_BONUS,TRIAL_SECONDS,type TrialCourse,type TrialPerk,type TrialPhase} from './data';

export interface TrialTarget {id:number;x:number;y:number;radius:number;progress:number}
export const COMBO_SECONDS=6;
export const WAVE_RADIUS=156;
export interface TrialState {
 course:TrialCourse;perk:TrialPerk;phase:TrialPhase;targets:TrialTarget[];
 score:number;chain:number;lastPoints:number;combo:number;comboUntil:number;bestCombo:number;collected:number;
 rng:RNG;nextId:number;nextSpawn:number;nextElite:number;nextTargetCheck:number;finished:boolean;
}
const OBJECTIVES={
 shards:{count:3,radius:30,points:40,xp:4,heal:2,buff:'helpingHand',strength:.25},
 gates:{count:1,radius:44,points:60,xp:6,heal:3,buff:'trailblaze',strength:.2},
 beacon:{count:1,radius:70,points:100,xp:10,heal:7,buff:'protect',strength:.45},
} as const;
const WAVES=[
 {interval:1.2,count:1,cap:24,ranged:2,shots:6},
 {interval:.95,count:1,cap:36,ranged:4,shots:9},
 {interval:1.25,count:2,cap:52,ranged:6,shots:12},
];
const minute=(time:number)=>Math.min(2,Math.floor(time/60));
// Keep the extra speed local to the run. Evolution replaces the active form with a catalogue entry.
function swift(state:SimState){
 const base=POKEMON[state.pokemonId];
 if(state.pokemon.speed===base.speed)state.pokemon={...state.pokemon,speed:base.speed*1.2};
}

export function startTrial(state:SimState,course:TrialCourse,perk:TrialPerk):TrialState{
 setEncounterLimits(state,'opening',0,0);
 if(perk==='swift')swift(state);
 if(perk==='power')state.powerBonus*=1.25;
 if(perk==='guard'){const extra=Math.round(state.maxHp*.5);state.maxHp+=extra;state.hp+=extra;}
 const trial:TrialState={
  course,perk,phase:course.phases[0],targets:[],score:0,chain:0,lastPoints:0,combo:1,comboUntil:0,bestCombo:1,collected:0,
  rng:new RNG(state.world.seed^0x76a321f),nextId:1,nextSpawn:1.2,nextElite:45,nextTargetCheck:0,finished:false,
 };
 fillTargets(state,trial);
 return trial;
}

// Use the stage's encounter pools and opening protections without scheduling campaign bosses.
export function scheduleTrial(state:SimState,trial:TrialState){
 if(trial.perk==='swift')swift(state);
 if(trial.finished||state.hp<=0||state.time>=TRIAL_SECONDS||state.time<trial.nextSpawn)return;
 const def=stageDef(trial.course.id)!,wave=WAVES[minute(state.time)];
 const phase=stageEncounterPhase(def,state.time,TRIAL_SECONDS);
 phase.maxAlive=wave.cap;
 if(state.time>=TRIAL_SECONDS*.1){phase.maxRanged=wave.ranged;phase.projectileCap=wave.shots;}
 setEncounterLimits(state,phase.id,phase.maxRanged,phase.projectileCap);
 spawnWave(state,phase,wave.count,meleeFallback(def),state.time/TRIAL_SECONDS);
 trial.nextSpawn=state.time+wave.interval;
}

/** Prefer an open, directly traversable path. Shorter searches help when backed into a corner.
 * Target rolls use their own stream, so movement never consumes combat or draft randomness. */
function place(state:SimState,trial:TrialState,radius:number):TrialTarget|undefined{
 const {player,world}=state;
 const start=trial.rng.next()*Math.PI*2;
 for(let i=0;i<48;i++){
  const angle=start+i*2.39996323; // golden angle spreads candidates around the player
  const distance=i<32?160+trial.rng.next()*120:105+trial.rng.next()*65;
  const x=player.x+Math.cos(angle)*distance,y=player.y+Math.sin(angle)*distance;
  if(trial.targets.some(t=>Math.hypot(t.x-x,t.y-y)<100))continue;
  if(world.zones?.some(z=>Math.hypot(z.x-x,z.y-y)<z.radius+radius))continue;
  if(state.hazards.some(h=>Math.hypot(h.x-x,h.y-y)<h.radius+radius))continue;
  if(state.enemies.some(e=>Math.hypot(e.x-x,e.y-y)<radius+20))continue;
  if(collides(world,x,y,i<32?radius:20)||!hasLineOfSight(world,player.x,player.y,x,y,18))continue;
  return {id:trial.nextId++,x,y,radius,progress:0};
 }
}

function fillTargets(state:SimState,trial:TrialState){
 const {count,radius}=OBJECTIVES[trial.phase];
 while(trial.targets.length<count){
  const target=place(state,trial,radius);
  if(!target)break;
  trial.targets.push(target);
 }
 trial.nextTargetCheck=state.time+.4;
}

/** Every fourth objective in the chain buys space. It never scores free KOs. */
function shockwave(state:SimState){
 const {x,y}=state.player;
 state.projectiles=state.projectiles.filter(p=>Math.hypot(p.x-x,p.y-y)>WAVE_RADIUS);
 for(const enemy of state.enemies){
  const dx=enemy.x-x,dy=enemy.y-y;
  if(Math.hypot(dx,dy)<=WAVE_RADIUS)applyKnockback(state,enemy,dx,dy,76);
 }
}

function award(state:SimState,trial:TrialState){
 const reward=OBJECTIVES[trial.phase];
 trial.chain++;
 trial.combo=Math.min(4,trial.chain);
 if(trial.chain%4===0)shockwave(state);
 trial.bestCombo=Math.max(trial.bestCombo,trial.combo);
 trial.comboUntil=state.time+COMBO_SECONDS;
 trial.collected++;
 trial.lastPoints=reward.points*trial.combo;
 trial.score+=trial.lastPoints;
 grantMoveBuff(state,reward.buff,trial.phase,reward.strength,4);
 restoreHp(state,reward.heal,trial.phase);
 dropExperience(state,state.player.x,state.player.y,reward.xp);
}

/** After the regular simulation tick, resolve the player's actual movement and health. */
export function stepTrial(state:SimState,trial:TrialState,events:string[],dt:number){
 if(trial.finished)return;
 for(const event of events){
  if(event==='enemy-defeated')trial.score+=10;
  if(event==='elite-defeated')trial.score+=110;
 }
 if(state.hp<=0||state.time>=TRIAL_SECONDS){
  if(state.hp>0)trial.score+=SURVIVAL_BONUS;
  trial.finished=true;
  return;
 }
 if(state.time>=trial.comboUntil){trial.combo=1;trial.chain=0;}
 const phase=trial.course.phases[minute(state.time)];
 if(phase!==trial.phase){
  trial.phase=phase;trial.targets=[];fillTargets(state,trial);
  events.push('trial-phase');
 }
 if(state.time>=trial.nextElite){
  const elites=stageDef(trial.course.id)!.elites,before=state.enemies.length;
  spawnSpecies(state,elites[minute(state.time)%elites.length],1,true);
  if(state.enemies.length>before)events.push('trial-elite');
  trial.nextElite+=60;
 }
 for(let i=trial.targets.length-1;i>=0;i--){
  const target=trial.targets[i],d=Math.hypot(target.x-state.player.x,target.y-state.player.y);
  if(d>520){trial.targets.splice(i,1);continue;}
  if(d>target.radius){target.progress=0;continue;}
  if(trial.phase==='beacon'){
   target.progress=Math.min(1,target.progress+dt/1.5);
   if(target.progress<1-1e-9)continue;
  }
  award(state,trial);trial.targets.splice(i,1);
  events.push('trial-target');
 }
 if(events.includes('trial-target')||state.time>=trial.nextTargetCheck)fillTargets(state,trial);
}
