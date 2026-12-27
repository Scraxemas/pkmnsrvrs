import {MOVES,MoveDef,POKEMON} from './content';
import {KANTO_COMBAT_PROFILES,METRONOME_POOL} from './data/kantoMoves';
import {NATIONAL_COMBAT_PROFILES} from './national/moves';
import type {AttackEvent,Entity,MoveSlot,SimState,Status} from './simulation';
import {ItemModifiers} from './items';
import {moveDamage,restoreHp,staggerEnemy,successfulMove} from './itemCombat';
import {moveRankStats} from './moveEffects';
import {seededRoll} from './random';
import {collides} from './worldgen';
import {bodyExtent,bodyRadius} from './hitboxes';
import {BuffKind,buffStrength,grantMoveBuff,spendHealingBudget} from './combatRuntime';
import {isPlayerProjectileMove,launchPlayerProjectiles,type PlayerProjectile} from './playerProjectiles';

export type CombatPattern='single'|'line'|'radial'|'multishot'|'homing'|'explosion'|'cyclone'|'columns'|'charge'|'drain'|'cloud'|'beam'|'support'|'chain'|'cone';
export type EnemyDebuffKind=Status['kind'];
export interface MoveCombatProfile {
 pattern:CombatPattern;effect?:EnemyDebuffKind;duration?:number;targets?:number;radius?:number;
 healRatio?:number;healFlat?:number;poisonBonus?:number;sizeBonus?:number;recoil?:number;
 chargeSeconds?:number;recoverySeconds?:number;support?:BuffKind;strength?:number;
 terrain?:'poison'|'grass'|'roots'|'petals'|'hazard'|'storm';strikes?:number;advance?:number;
 cleanse?:boolean;clearShots?:boolean;call?:'foe'|'equipped';desperation?:boolean;attractXp?:boolean;
}

/** Composable mechanics, independent of species/learnsets and of the visual registry. */
export const MOVE_COMBAT_PROFILES:Readonly<Record<string,MoveCombatProfile>>={
 ...KANTO_COMBAT_PROFILES,
 ...NATIONAL_COMBAT_PROFILES,
 vineWhip:{pattern:'line',radius:24},powerWhip:{pattern:'line',targets:3,radius:34,healFlat:1},
 magicalLeaf:{pattern:'homing',targets:3},leafStorm:{pattern:'cyclone',targets:20,recoverySeconds:2},
 bulletSeed:{pattern:'multishot',targets:3,strikes:3},seedBomb:{pattern:'explosion',radius:56,targets:12},
 acidSpray:{pattern:'line',effect:'defenseBreak',duration:4,targets:3,radius:22},
 venoshock:{pattern:'explosion',radius:30,targets:5,poisonBonus:1.85},
 sludgeBomb:{pattern:'explosion',radius:70,targets:16,effect:'poison',duration:5,poisonBonus:1.25},
 poisonPowder:{pattern:'cloud',effect:'poison',terrain:'poison'},toxic:{pattern:'cloud',effect:'toxic',duration:7,targets:12},
 leechSeed:{pattern:'drain',effect:'seeded',healFlat:8},megaDrain:{pattern:'drain',healRatio:.2},gigaDrain:{pattern:'drain',healRatio:.25},
 tackle:{pattern:'charge'},takeDown:{pattern:'charge',targets:4,radius:30,recoil:.015,advance:44},
 bodySlam:{pattern:'radial',targets:16,effect:'slow',duration:2.5},
 razorLeaf:{pattern:'line',radius:14},petalDance:{pattern:'cyclone',targets:14,terrain:'petals',duration:2.5},
 petalBlizzard:{pattern:'cyclone',targets:24,terrain:'petals',duration:3.5},
 energyBall:{pattern:'explosion',targets:6,radius:38},sunnyDay:{pattern:'support',support:'sunlight',strength:.12,duration:5},
 solarBeam:{pattern:'beam',targets:24,radius:40,chargeSeconds:.7,support:'sunlight',strength:.15,duration:4},
 sludgeWave:{pattern:'radial',targets:24,effect:'toxic',duration:8,poisonBonus:1.3},
 synthesis:{pattern:'support',healFlat:14},grassyTerrain:{pattern:'support',terrain:'grass',duration:6},
 ingrain:{pattern:'support',support:'ingrain',strength:.13,terrain:'roots',duration:7},
 grassKnot:{pattern:'explosion',targets:5,radius:40,sizeBonus:1,effect:'rooted',duration:1.5},
 grassyGlide:{pattern:'charge',targets:3,radius:22,advance:28},
 trailblaze:{pattern:'charge',targets:3,radius:24,advance:36,support:'trailblaze',strength:.12,duration:3},
 grassPledge:{pattern:'columns',targets:5,radius:30},frenzyPlant:{pattern:'columns',targets:18,radius:80,chargeSeconds:.6,recoverySeconds:1.2},
 poisonJab:{pattern:'line',targets:3,radius:22,effect:'poison',duration:4},
 earthPower:{pattern:'columns',targets:3,radius:32,effect:'defenseBreak',duration:3},
 earthquake:{pattern:'radial',targets:24},growl:{pattern:'cloud',effect:'weaken',duration:3.5,targets:16},
 growth:{pattern:'support',support:'growth',strength:.13,duration:4},
 sleepPowder:{pattern:'cloud',effect:'sleep',duration:2.5,targets:12},
 sweetScent:{pattern:'cloud',effect:'exposed',duration:4,targets:16},
 worrySeed:{pattern:'homing',effect:'worried',duration:5,targets:4},
 protect:{pattern:'support',support:'protect',strength:.42,duration:.6},
 swordsDance:{pattern:'support',support:'swordsDance',strength:.2,duration:3.5},
 helpingHand:{pattern:'support',support:'helpingHand',strength:.1,duration:4},
};

const distance=(a:{x:number;y:number},b:{x:number;y:number})=>Math.hypot(a.x-b.x,a.y-b.y);
/** Profiles set a base target budget; count upgrades still add real targets. */
export function combatTargetLimit(move:MoveDef,rank:number,multicast=0){
 const profile=MOVE_COMBAT_PROFILES[move.id],fx=moveRankStats(move,rank),firstCount=move.ranks[0]?.count??1;
 // Piercing attacks spend the rank's pierce budget, including instant beams.
 let count=move.kind==='piercing'?fx.pierce:profile?.targets===undefined?fx.count:profile.targets+Math.max(0,fx.count-firstCount);
 if(move.kind==='cloud')count=Math.max(count,fx.targetCount);
 if(profile?.pattern==='multishot')count=Math.max(profile.strikes??1,fx.count);
 return Math.min(24,Math.max(1,Math.round(count+multicast*.5)));
}
export function applyEnemyStatus(state:SimState,target:Entity,kind:EnemyDebuffKind,power:number,duration:number){
 if(target.hp<=0)return false;
 if(kind==='sleep'||kind==='rooted'||kind==='freeze'){
  if(state.time<(target.controlImmuneUntil??0))return false;
  if(target.boss){duration=Math.min(.35,duration);target.controlImmuneUntil=state.time+2.5;}
  else if(target.elite){duration=Math.min(1,duration);target.controlImmuneUntil=state.time+1.8;}
 }
 if(kind==='poison'&&target.statuses.some(status=>status.kind==='toxic'))return false;
 if(kind==='toxic')target.statuses=target.statuses.filter(status=>status.kind!=='poison');
 const old=target.statuses.find(status=>status.kind===kind);
 if(old){old.remaining=Math.max(old.remaining,Math.min(15,duration));old.sourcePower=Math.max(old.sourcePower,power);}
 else if(target.statuses.length<10)target.statuses.push({kind,remaining:Math.min(15,duration),tick:0,sourcePower:power,elapsed:0});
 return true;
}

function eventFor(state:SimState,slot:MoveSlot,move:MoveDef,range:number,targets:Entity[],damage=0,phase:AttackEvent['phase']='fire'):AttackEvent{
 const target=targets[0]??state.player,signature=!!slot.starter||move.id===state.pokemon.startingMove;
 return{id:++state.eventId,moveId:move.id,kind:move.kind,type:move.type,x:state.player.x,y:state.player.y,tx:target.x,ty:target.y,radius:range,hits:targets.map(target=>target.id),impacts:targets.map(target=>({x:target.x,y:target.y})),damage,phase,signature,animationEligible:phase!=='pulse'&&move.damageClass!=='Status'};
}

function targetsFor(state:SimState,profile:MoveCombatProfile,move:MoveDef,rank:number,range:number,mods:ItemModifiers,aim?:{x:number;y:number}){
 const fx=moveRankStats(move,rank),origin=state.player;
 const candidates=state.enemies.filter(enemy=>enemy.hp>0&&distance(enemy,origin)<=range+bodyExtent(enemy)).sort((a,b)=>distance(a,origin)-distance(b,origin)||a.id-b.id);
 if(!candidates.length)return[];
 const primary=aim??candidates[0],dx=primary.x-origin.x,dy=primary.y-origin.y,length=Math.hypot(dx,dy)||1;
 const limit=combatTargetLimit(move,rank,state.masteries.multicast??0);
 if(profile.pattern==='line'||profile.pattern==='beam'||profile.pattern==='charge'){
  const width=(profile.radius??14)+mods.impact;
  return candidates.filter(enemy=>((enemy.x-origin.x)*dx+(enemy.y-origin.y)*dy)/length>=-10&&Math.abs((enemy.x-origin.x)*dy-(enemy.y-origin.y)*dx)/length<=width+bodyExtent(enemy)).slice(0,limit);
 }
 if(profile.pattern==='cone'){
  // A wedge in front of the user: about 40 degrees either side of the aim, widened by the profile radius.
  const spread=(profile.radius??44)+mods.impact;
  return candidates.filter(enemy=>{const along=((enemy.x-origin.x)*dx+(enemy.y-origin.y)*dy)/length,cross=Math.abs((enemy.x-origin.x)*dy-(enemy.y-origin.y)*dx)/length;return along>=-6&&cross<=spread*.35+along*.72+bodyExtent(enemy);}).slice(0,limit);
 }
 if(profile.pattern==='chain'){
  // Each jump goes to the closest foe not yet struck, within a short hop of the previous one.
  const picked=[candidates[0]];
  while(picked.length<limit){const last=picked[picked.length-1];let best:Entity|undefined,bestDistance=150+mods.impact;for(const enemy of state.enemies){if(enemy.hp<=0||picked.includes(enemy))continue;const gap=distance(enemy,last);if(gap<bestDistance||(gap===bestDistance&&best&&enemy.id<best.id)){best=enemy;bestDistance=gap;}}if(!best)break;picked.push(best);}
  return picked;
 }
 if(profile.pattern==='explosion')return candidates.filter(enemy=>distance(enemy,candidates[0])<=(profile.radius??40)*Math.sqrt(fx.area)+mods.impact+bodyExtent(enemy)).slice(0,limit);
 if(profile.pattern==='columns'){
  const centers=candidates.slice(0,Math.min(limit,6)),radius=(profile.radius??30)*Math.sqrt(fx.area);
  return candidates.filter(enemy=>centers.some(center=>distance(enemy,center)<=radius+bodyExtent(enemy))).slice(0,Math.min(24,limit+(profile.radius!>=60?6:0)));
 }
 return candidates.slice(0,limit);
}

function createTerrain(state:SimState,slot:MoveSlot,move:MoveDef,profile:MoveCombatProfile,range:number,mods:ItemModifiers){
 const runtime=state.combatRuntime,old=runtime.terrains.find(zone=>zone.moveId===move.id),fx=moveRankStats(move,slot.rank);
 const duration=Math.min(12,profile.duration?profile.duration*fx.duration:fx.statusSeconds);
 const data={moveId:move.id,kind:profile.terrain!,x:state.player.x,y:state.player.y,radius:Math.min(330,range),remaining:duration,tick:0,strength:profile.terrain==='poison'?(8+slot.rank*2)*(1+(mods.typeDamage[move.type]??0))*(1+mods.damage):profile.terrain==='grass'?.45+slot.rank*.12:profile.terrain==='roots'?.65+slot.rank*.15:move.power*.12,rank:slot.rank,followPlayer:profile.terrain==='roots'||profile.terrain==='petals'||profile.terrain==='storm'};
 if(old)Object.assign(old,data);else if(runtime.terrains.length<6)runtime.terrains.push({id:++state.eventId,...data});
}

function advancePlayer(state:SimState,tx:number,ty:number,amount:number){
 const dx=tx-state.player.x,dy=ty-state.player.y,length=Math.hypot(dx,dy)||1;
 for(let moved=0;moved<amount;moved+=6){const step=Math.min(6,amount-moved),x=state.player.x+dx/length*step,y=state.player.y+dy/length*step;if(collides(state.world,x,y,14))break;state.player.x=x;state.player.y=y;}
}

/** Damage and its side effects happen together, at a strike or physical contact. */
function resolveProfileHits(state:SimState,slot:MoveSlot,move:MoveDef,profile:MoveCombatProfile,targets:Entity[],mods:ItemModifiers,damageScale=1,multishot=true){
 const fx=moveRankStats(move,slot.rank);let dealt=0,critical=false,applied=false;
 const poisoned=(target:Entity)=>target.statuses.some(status=>status.kind==='poison'||status.kind==='toxic');
 for(const target of targets){
  if(target.hp<=0)continue;
  if(move.damageClass!=='Status'||profile.pattern==='drain'){
   const damageMove=move.damageClass==='Status'?{...move,damageClass:'Special' as const}:move;
   const hit=moveDamage(state,damageMove,target,slot.rank,mods),strikes=multishot&&profile.pattern==='multishot'?Math.max(profile.strikes??1,fx.count)/Math.max(1,targets.length):profile.pattern!=='multishot'?profile.strikes??1:1;
   const synergy=profile.poisonBonus&&poisoned(target)?profile.poisonBonus:1;
   const size=profile.sizeBonus?1+Math.min(profile.sizeBonus,target.boss?1:target.elite?.6:target.maxHp/2000):1;
   const desperation=profile.desperation?1+Math.max(0,1-state.hp/state.maxHp):1;
   const amount=Math.max(0,Math.round(hit.amount*Math.max(1,strikes)*damageScale*synergy*size*desperation));target.hp-=amount;dealt+=amount;critical||=hit.critical;if(amount>0)staggerEnemy(state,target,mods);
  }
  const effect=profile.effect??move.status;
  if(effect){
   // The original Kanto profiles guarantee selected effects. Additional moves carry
   // their own on-hit odds in the rank data, including guaranteed status casts.
   const guaranteed=NATIONAL_COMBAT_PROFILES[move.id]?fx.statusChance>=1:['toxic','weaken','sleep','exposed','worried','defenseBreak','rooted'].includes(effect);
   if(guaranteed||seededRoll(state)<fx.statusChance){
    const power=move.damageClass==='Status'&&move.power===0?(8+slot.rank*2)*(1+(mods.typeDamage[move.type]??0))*(1+mods.damage):moveDamage(state,{...move,damageClass:'Special'},target,slot.rank,mods,true).amount;
    const seconds=(profile.duration?profile.duration*fx.duration:fx.statusSeconds)*(1+mods.duration);
    applied=applyEnemyStatus(state,target,effect,power,seconds)||applied;
   }
  }
  if(profile.pattern==='radial'||profile.pattern==='charge'||profile.pattern==='beam'||profile.pattern==='cone'){
   const dx=target.x-state.player.x,dy=target.y-state.player.y,length=Math.hypot(dx,dy)||1,push=target.boss?3:profile.pattern==='charge'?22:12,x=target.x+dx/length*push,y=target.y+dy/length*push;if(!collides(state.world,x,y,14)){target.x=x;target.y=y;}
  }
 }
 if((dealt>0||applied)&&(profile.healRatio||profile.healFlat)){const amount=(profile.healFlat??dealt*(profile.healRatio??0))*(1+mods.drain);restoreHp(state,spendHealingBudget(state,amount),move.id);}
 if(profile.recoil&&dealt>0){const recoil=Math.min(Math.max(0,state.hp-1),state.maxHp*profile.recoil);state.hp-=recoil;if(recoil)state.feedback.push({kind:'recoil',...state.player,value:recoil,source:move.id});}
 successfulMove(state,mods,dealt>0,applied);return{dealt,critical};
}

/**
 * Resolve only contacts reported by the authoritative projectile simulation.
 * `target` is the body that was struck; an explosive that stops on terrain or at the end of
 * its range passes no target and detonates where it stopped (`end`).
 */
export function resolveProfileProjectileImpact(state:SimState,projectile:PlayerProjectile,target:Entity|undefined,x:number,y:number,mods:ItemModifiers,end?:'terrain'|'range'|'land'):AttackEvent|undefined {
 const move=MOVES[projectile.moveId],profile=MOVE_COMBAT_PROFILES[projectile.moveId];if(!move||!profile)return;
 if(target?target.hp<=0:profile.pattern!=='explosion')return;
 const slot:MoveSlot={id:move.id,rank:projectile.rank,starter:projectile.signature},fx=moveRankStats(move,slot.rank);
 const radius=profile.pattern==='explosion'?(profile.radius??40)*Math.sqrt(fx.area)+mods.impact:projectile.radius;
 const nearby=profile.pattern==='explosion'?state.enemies.filter(enemy=>enemy!==target&&enemy.hp>0&&Math.hypot(enemy.x-x,enemy.y-y)<=radius+bodyExtent(enemy)).sort((a,b)=>Math.hypot(a.x-x,a.y-y)-Math.hypot(b.x-x,b.y-y)||a.id-b.id):[];
 const targets=(target?[target,...nearby]:nearby).slice(0,profile.pattern==='explosion'?combatTargetLimit(move,slot.rank,state.masteries.multicast??0):1);
 const result=targets.length?resolveProfileHits(state,slot,move,profile,targets,mods,projectile.damageScale,false):{dealt:0,critical:false};
 const event=eventFor(state,slot,move,radius,targets,result.dealt,'impact');
 Object.assign(event,{x,y,tx:x,ty:y,critical:result.critical,animationEligible:false,projectileIds:[projectile.id],contact:end??'enemy'});return event;
}

// Both equipped and copied moves use the same activation and projectile paths.
function applyStatus(e:Entity,kind:Status['kind'],power:number,duration:number){const old=e.statuses.find(s=>s.kind===kind);if(old){old.remaining=Math.max(old.remaining,duration);old.sourcePower=Math.max(old.sourcePower,power);}else e.statuses.push({kind,remaining:duration,tick:0,sourcePower:power});}
export function activate(state:SimState,slot:MoveSlot,move:MoveDef,mods:ItemModifiers):AttackEvent|undefined {
 if(state.hp<=0)return;
 if(MOVE_COMBAT_PROFILES[move.id])return activateProfileMove(state,slot,move,mods);
 const fx=moveRankStats(move,slot.rank),range=fx.rangeUnits*state.rangeBonus*(1+(state.masteries.expansion??0)*.12),candidates=state.enemies.filter(e=>e.hp>0&&Math.hypot(e.x-state.player.x,e.y-state.player.y)<=range).sort((a,b)=>Math.hypot(a.x-state.player.x,a.y-state.player.y)-Math.hypot(b.x-state.player.x,b.y-state.player.y));if(!candidates.length)return;
 const limit=move.kind==='cloud'?fx.targetCount:8;let count=Math.max(1,Math.round((move.kind==='piercing'?fx.pierce:fx.count)+(state.masteries.multicast??0)*.5));if(move.kind==='spin'||move.kind==='cloud')count=candidates.length;
 const primary=candidates[0],dx=primary.x-state.player.x,dy=primary.y-state.player.y,length=Math.hypot(dx,dy)||1;
 const aiming=move.kind==='piercing'?candidates.filter(e=>((e.x-state.player.x)*dx+(e.y-state.player.y)*dy)/length>=0&&Math.abs((e.x-state.player.x)*dy-(e.y-state.player.y)*dx)/length<=mods.impact+bodyRadius(e)):candidates;
 const targets=aiming.slice(0,Math.min(count,limit));
 if(mods.impact>8&&['projectile','piercing','spread','fixed'].includes(move.kind)){
  const primary=targets[0],dx=primary.x-state.player.x,dy=primary.y-state.player.y,length=Math.hypot(dx,dy)||1;
  for(const candidate of candidates){if(targets.length>=8)break;if(targets.includes(candidate))continue;const along=((candidate.x-state.player.x)*dx+(candidate.y-state.player.y)*dy)/length,cross=Math.abs((candidate.x-state.player.x)*dy-(candidate.y-state.player.y)*dx)/length;
   if(targets.some(target=>Math.hypot(candidate.x-target.x,candidate.y-target.y)<=mods.impact+bodyRadius(candidate))||(move.kind==='piercing'&&along>=0&&cross<=mods.impact+bodyRadius(candidate)))targets.push(candidate);
  }
 }
 if(isPlayerProjectileMove(move.id))return launchPlayerProjectiles(state,slot,move,targets,range,{count:Math.min(count,limit)});
 let dealt=0,critical=false,applied=false;
 for(const target of targets){
  if(move.damageClass!=='Status'||move.kind==='drain'){const hit=moveDamage(state,move,target,slot.rank,mods),amount=hit.amount*(move.kind==='spin'?fx.count:1);target.hp-=amount;dealt+=amount;critical||=hit.critical;if(amount>0)staggerEnemy(state,target,mods);if(move.kind==='drain')restoreHp(state,move.power*(1+mods.drain),'bigRoot');}
  if(move.status&&seededRoll(state)<fx.statusChance){applied=true;applyStatus(target,move.status,moveDamage(state,{...move,damageClass:'Special'},target,slot.rank,mods,true).amount,fx.statusSeconds*(1+mods.duration));}
  if(move.kind==='charge'||move.kind==='piercing'||move.kind==='spin'){const dx=target.x-state.player.x,dy=target.y-state.player.y,d=Math.hypot(dx,dy)||1,push=move.kind==='spin'?18:10,nx=target.x+dx/d*push,ny=target.y+dy/d*push;if(!collides(state.world,nx,ny,14)){target.x=nx;target.y=ny;}}
 }
 successfulMove(state,mods,dealt>0,applied);const target=targets[0];return{id:++state.eventId,moveId:move.id,kind:move.kind,type:move.type,x:state.player.x,y:state.player.y,tx:target.x,ty:target.y,radius:range,hits:targets.map(e=>e.id),impacts:targets.map(e=>({x:e.x,y:e.y})),damage:dealt,critical,phase:'fire',animationEligible:move.damageClass!=='Status',signature:!!slot.starter||move.id===state.pokemon.startingMove};
}
export function resolveLegacyProjectileImpact(state:SimState,p:PlayerProjectile,target:Entity,x:number,y:number,mods:ItemModifiers):AttackEvent {
 const move=MOVES[p.moveId],fx=moveRankStats(move,p.rank),targets=[target];
 if(mods.impact>8)targets.push(...state.enemies.filter(e=>e!==target&&e.hp>0&&Math.hypot(e.x-target.x,e.y-target.y)<=mods.impact+bodyRadius(e)).sort((a,b)=>a.id-b.id).slice(0,7));
 let dealt=0,critical=false,applied=false;
 for(const victim of targets){
  if(victim.hp<=0)continue;
  const hit=moveDamage(state,move,victim,p.rank,mods),amount=hit.amount*p.damageScale;victim.hp-=amount;dealt+=amount;critical||=hit.critical;if(amount>0)staggerEnemy(state,victim,mods);
  if(move.status&&seededRoll(state)<fx.statusChance){applied=true;applyStatus(victim,move.status,moveDamage(state,{...move,damageClass:'Special'},victim,p.rank,mods,true).amount,fx.statusSeconds*(1+mods.duration));}
 }
 successfulMove(state,mods,dealt>0,applied);
 return{id:++state.eventId,moveId:move.id,kind:move.kind,type:move.type,x,y,tx:x,ty:y,radius:p.radius,hits:targets.map(e=>e.id),impacts:targets.map(e=>({x:e.x,y:e.y})),damage:dealt,critical,phase:'impact',animationEligible:false,signature:p.signature,projectileIds:[p.id],contact:'enemy'};
}

/** Called only by a real ready activation, never by the visual renderer. */
export function activateProfileMove(state:SimState,slot:MoveSlot,move:MoveDef,mods:ItemModifiers,releasing=false,aim?:{x:number;y:number},copiedBy?:string):AttackEvent|undefined{
 const profile=MOVE_COMBAT_PROFILES[move.id];if(!profile)return;
 if(profile.call){
  // Only copy direct attacks. This prevents cycles with Transform, Mimic and
  // other caller moves, even with a support-only custom loadout.
  const nearest=state.enemies.filter(e=>e.hp>0).sort((a,b)=>distance(a,state.player)-distance(b,state.player)||a.id-b.id)[0];
  if(!nearest)return;
  const candidate=profile.call==='foe'?POKEMON[nearest.species]?.startingMove:
   state.moveSlots.find(s=>MOVES[s.id]?.damageClass!=='Status')?.id;
  const selected=candidate?MOVES[candidate]:undefined;
  const attack=selected&&selected.damageClass!=='Status'?selected:MOVES.tackle;
  const proxy:MoveSlot={...slot,id:attack.id};
  if(MOVE_COMBAT_PROFILES[attack.id])return activateProfileMove(state,proxy,attack,mods,false,aim,move.id);
  return activate(state,proxy,attack,mods);
 }
 if(move.id==='metronome'||move.id==='transform'){
  // Both call another registered move at this slot's rank. The choice uses the simulation RNG, so replays match.
  const nearest=state.enemies.filter(enemy=>enemy.hp>0).sort((a,b)=>distance(a,state.player)-distance(b,state.player)||a.id-b.id)[0];
  const called=move.id==='metronome'?METRONOME_POOL[Math.min(METRONOME_POOL.length-1,Math.floor(seededRoll(state)*METRONOME_POOL.length))]:nearest&&POKEMON[nearest.species]?.startingMove;
  if(!nearest||!called||!MOVES[called]||called===move.id)return;
  const proxy:MoveSlot={id:called,rank:slot.rank,starter:slot.starter,evolutionPower:slot.evolutionPower};
  return MOVE_COMBAT_PROFILES[called]
   ?activateProfileMove(state,proxy,MOVES[called],mods,false,aim,move.id)
   :activate(state,proxy,MOVES[called],mods);
 }
 const origin={x:state.player.x,y:state.player.y};
 const fx=moveRankStats(move,slot.rank),range=fx.rangeUnits*state.rangeBonus*(1+(state.masteries.expansion??0)*.12);
 const targets=targetsFor(state,profile,move,slot.rank,range,mods,aim);
 if(profile.pattern!=='support'&&!targets.length){
  if(releasing&&aim){const event=eventFor(state,slot,move,range,[]);event.tx=aim.x;event.ty=aim.y;event.animationEligible=false;return event;}
  if(!profile.clearShots||!state.projectiles.some(shot=>distance(state.player,shot)<=range))return;
 }
 if(profile.chargeSeconds&&!releasing){
  if(state.combatRuntime.charges.some(charge=>charge.moveId===move.id&&charge.copiedBy===copiedBy))return;
  if(state.combatRuntime.charges.length>=5)return;
  const target=targets[0];state.combatRuntime.charges.push({moveId:move.id,rank:slot.rank,fireAt:state.time+profile.chargeSeconds*(1-buffStrength(state,'sunlight')),tx:target.x,ty:target.y,signature:!!slot.starter,copiedBy});
  const event=eventFor(state,slot,move,range,targets,0,'charge');event.hits=[];event.animationEligible=true;return event;
 }
 if(profile.clearShots)state.projectiles=state.projectiles.filter(shot=>distance(state.player,shot)>range);
 if(profile.cleanse)state.playerStatuses=[];
 if(profile.attractXp)for(const pickup of state.pickups){
  if(pickup.kind==='xp'&&!pickup.attracted&&distance(state.player,pickup)<=range){
   pickup.attracted=true;pickup.attractionSpeed=30;pickup.attractedAt=state.time;
  }
 }
 if(profile.support)grantMoveBuff(state,profile.support,move.id,(profile.strength??.1)+slot.rank*.015,(profile.duration??3)*fx.duration);
 if(profile.terrain)createTerrain(state,slot,move,profile,range,mods);
 if(profile.pattern==='support'){
  if(profile.healFlat){const daylight=1+buffStrength(state,'sunlight');restoreHp(state,spendHealingBudget(state,(profile.healFlat+slot.rank*1.8)*daylight),move.id);}
  return eventFor(state,slot,move,range,[]);
 }
 if(isPlayerProjectileMove(move.id)){
  const limit=combatTargetLimit(move,slot.rank,state.masteries.multicast??0),count=profile.pattern==='multishot'?Math.max(targets.length,profile.strikes??1,fx.count):profile.pattern==='homing'||profile.pattern==='drain'?targets.length:1;
  return launchPlayerProjectiles(state,slot,move,targets,range,{count,maxHits:profile.pattern==='line'?limit:1});
 }
 const {dealt,critical}=resolveProfileHits(state,slot,move,profile,targets,mods);
 if(profile.advance&&targets[0])advancePlayer(state,targets[0].x,targets[0].y,profile.advance);
 if(profile.recoverySeconds)grantMoveBuff(state,'leafRecovery',move.id,.25,profile.recoverySeconds);
 const event=eventFor(state,slot,move,range,targets,dealt);event.critical=critical;
 if(profile.advance){event.x=origin.x;event.y=origin.y;}
 if(profile.pattern==='multishot')event.projectileCount=Math.max(targets.length,profile.strikes??1,fx.count);
 else if(profile.pattern==='homing')event.projectileCount=targets.length;
 if(releasing)event.animationEligible=false;return event;
}

/** Bounded, authoritative timed effects. Pulses are explicitly ineligible for character attack animation. */
export function stepMoveRuntime(state:SimState,dt:number,mods:ItemModifiers){
 const runtime=state.combatRuntime;
 for(const buff of runtime.buffs)buff.remaining-=dt;runtime.buffs=runtime.buffs.filter(buff=>buff.remaining>0);
 for(const zone of runtime.terrains){
  zone.remaining-=dt;zone.tick+=dt;if(zone.followPlayer){zone.x=state.player.x;zone.y=state.player.y;}
  if(zone.tick<1||zone.remaining<=0)continue;zone.tick-=1;
  const move=MOVES[zone.moveId];if(!move)continue;
  if(zone.kind==='grass'||zone.kind==='roots'){
   if(distance(zone,state.player)<=zone.radius)restoreHp(state,spendHealingBudget(state,zone.strength*(1+mods.drain)),zone.moveId);
   const pulse=eventFor(state,{id:move.id,rank:zone.rank},move,zone.radius,[],0,'pulse');
   Object.assign(pulse,{x:zone.x,y:zone.y,tx:zone.x,ty:zone.y});state.attacks.push(pulse);
   continue;
  }
  const targets=state.enemies.filter(enemy=>enemy.hp>0&&distance(enemy,zone)<=zone.radius+bodyExtent(enemy)).slice(0,24);let damage=0;
  const zoneMove=move.damageClass==='Status'?{...move,damageClass:'Special' as const,power:Math.max(move.power,20)}:move,zoneEffect=MOVE_COMBAT_PROFILES[zone.moveId]?.effect;
  for(const target of targets){
   if(zone.kind==='poison'){
    applyEnemyStatus(state,target,'poison',zone.strength,Math.min(4,zone.remaining+1)*(1+mods.duration));
    if(zoneEffect&&zoneEffect!=='poison')applyEnemyStatus(state,target,zoneEffect,zone.strength,1.2*(1+mods.duration));
   }else{
    const amount=moveDamage(state,zoneMove,target,zone.rank,mods).amount*.22;
    target.hp-=amount;damage+=amount;
    if(zoneEffect&&(zone.kind==='hazard'||zone.kind==='storm'))applyEnemyStatus(state,target,zoneEffect,amount,1.2*(1+mods.duration));
   }
  }
  if(targets.length){const event=eventFor(state,{id:move.id,rank:zone.rank},move,zone.radius,targets,damage,'pulse');event.x=zone.x;event.y=zone.y;state.attacks.push(event);}
 }
 runtime.terrains=runtime.terrains.filter(zone=>zone.remaining>0);
 const ready=runtime.charges.filter(charge=>charge.fireAt<=state.time);runtime.charges=runtime.charges.filter(charge=>charge.fireAt>state.time);
 for(const charge of ready){
  const owner=state.moveSlots.find(slot=>slot.id===(charge.copiedBy??charge.moveId));
  if(!owner)continue;
  // A copied attack is released at the copied rank even if Transform ranks up mid-charge.
  const slot=charge.copiedBy?{id:charge.moveId,rank:charge.rank,starter:charge.signature}:owner;
  const event=activateProfileMove(state,slot,MOVES[charge.moveId],mods,true,{x:charge.tx,y:charge.ty});
  if(event)state.attacks.push(event);
 }
}

export function stepEnemyMoveStatuses(state:SimState,enemy:Entity,dt:number,mods:ItemModifiers){
 enemy.speed=enemy.baseSpeed;
 for(const status of enemy.statuses){
  const active=Math.min(dt,Math.max(0,status.remaining));status.remaining-=dt;status.tick+=active;status.elapsed=(status.elapsed??0)+active;
  if(status.kind==='slow')enemy.speed*=.65;
  if(status.kind==='worried')enemy.speed*=.85;
  if(status.kind==='rooted')enemy.speed*=enemy.boss?.7:.15;
  if(status.kind==='sleep'||status.kind==='freeze')enemy.speed=0;
  if(status.kind==='paralysis')enemy.speed*=.45;
  if(status.kind==='confusion')enemy.speed*=.7;
  while(status.tick>=.5){status.tick-=.5;
   if(['poison','toxic','burn','seeded'].includes(status.kind)){
    const ramp=status.kind==='toxic'?1+Math.min(3,(status.elapsed??0)*.3):1;
    enemy.hp-=status.sourcePower*.18*ramp*(1+mods.sustained);
    if(status.kind==='seeded')restoreHp(state,spendHealingBudget(state,status.sourcePower*.08*(1+mods.drain)),'leechSeed');
   }
  }
 }
 enemy.statuses=enemy.statuses.filter(status=>status.remaining>0);
}
