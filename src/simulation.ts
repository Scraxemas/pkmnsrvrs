import { ENEMIES, ITEMS, MOVES, MoveDef, POKEMON, PokemonDef, PokemonType } from './content';
import { Facing, facingFromVector } from './direction';
import { buildFlowField, FlowField, flowDirection, hasLineOfSight } from './navigation';
import { blocksProjectile, collides, generateMap, StageMap, syncWorldChunks, markWorldDiscovery, chunkAtWorld } from './worldgen';
import {startingStats} from './playerStats';
import {aggregateItems,ItemModifiers,itemApplicable,itemOfferWeight} from './items';
import {freshItemRuntime,hurtPlayer,ItemFeedback,ItemRuntime,moveDamage,restoreHp,staggerEnemy,successfulMove} from './itemCombat';
import {CollectedPickup,dropConsumable,dropExperience,stepPickups} from './pickupSystem';
import {rankEffect,moveRankStats} from './moveEffects';
import {moveCapacity} from './moveProgression';
import {ProgressionNotice,transformStarterMove} from './moveEvolution';
import {canLearnMove,canEvolveMove,canFuseMove,hasLineageConflict,moveProgressionOptions} from './moveEligibility';
import {kantoFamilyOf} from './data/kantoFamilies';
import type {KantoPokemonDef} from './data/kantoRoster';
import {resolveBossSpecies,stageDef,type BossSpec,type BossStep,type BossStyle} from './stages/kantoStages';
import {BOSS_KITS,bossHealth,bossShare,stageScaleAt} from './stages/bossKits';
import {zoneLive} from './stages/layout';
import {ordinaryPredecessor} from './data/moveChains';
import {fusionForResult} from './data/moveFusions';
import {MOVE_UNLOCKS} from './data/moveUnlocks';
import {RNG,seededRoll} from './random';
import {CombatRuntime,buffStrength,freshCombatRuntime} from './combatRuntime';
import {MOVE_COMBAT_PROFILES,activateProfileMove,resolveProfileProjectileImpact,stepEnemyMoveStatuses,stepMoveRuntime} from './moveCombat';
import {PlayerProjectile,enemyProjectileTerrain,isPlayerProjectileMove,launchPlayerProjectiles,projectileEndEvent,stepPlayerProjectiles} from './playerProjectiles';
import {bodyRadius} from './hitboxes';
import {applyKnockback} from './knockback';
import {NpcMotion,resolveNpcMovement} from './npcMovement';
export {RNG} from './random';
export {rankEffect} from './moveEffects';
export interface Status { kind:'poison'|'toxic'|'burn'|'slow'|'seeded'|'sleep'|'weaken'|'exposed'|'worried'|'defenseBreak'|'rooted'|'paralysis'|'freeze'|'confusion'; remaining:number; tick:number; sourcePower:number;elapsed?:number; }
export interface Entity extends NpcMotion { id:number; species:string; name:string; types:PokemonType[]; x:number; y:number; vx:number; vy:number; facing:Facing; hp:number; maxHp:number; speed:number; baseSpeed:number; elite:boolean; boss:boolean; behavior:string; xp:number; lungeUntil?:number; bossStyle?:BossStyle; attackIndex?:number; chargeX?:number; chargeY?:number; minion?:string; statuses:Status[]; aiCooldown:number; attackWindup:number; phase:number; blockedFor:number; avoidSign:1|-1;steeringX?:number;steeringY?:number;steeringUntil?:number;staggerUntil?:number;staggerImmuneUntil?:number;controlImmuneUntil?:number;knockbackImmuneUntil?:number; }
export interface EnemyProjectile { id:number;x:number;y:number;vx:number;vy:number;radius:number;damage:number;ttl:number;type:PokemonType;source:string;sourceEntityId?:number; }
export interface Pickup { id:number; x:number; y:number; value:number; kind:'xp'|'ball'|'consumable'; tier?:1|2|3;consumableId?:string;attracted?:boolean;attractionSpeed?:number;attractedAt?:number; }
export interface AttackEvent { id:number; moveId:string; kind:MoveDef['kind']; type:PokemonType; x:number;y:number;tx:number;ty:number;radius:number;hits:number[];damage:number;critical?:boolean;impacts?:{x:number;y:number}[];animationEligible?:boolean;signature?:boolean;phase?:'charge'|'fire'|'pulse'|'impact';projectileCount?:number;projectileIds?:number[];contact?:'enemy'|'terrain'|'range'|'land'; }
export interface PlayerStatus {kind:'poison'|'slow';remaining:number;tick:number;power:number;}
export interface GroundHazard {id:number;kind:'spikes'|'powder'|'blast';x:number;y:number;radius:number;damage:number;slow:number;armedAt:number;expiresAt:number;}
export interface MoveSlot { id:string; rank:number;starter?:boolean;evolutionPower?:number;nextAttackAt?:number;cooldownDuration?:number; }
export interface HeldItem { id:string; rank:number; }
export type Vitamin='hpUp'|'protein'|'iron'|'calcium'|'zinc'|'carbos';
export type Mastery='overcharge'|'multicast'|'expansion'|'sustain'|'efficiency';
/** Set for v0.9.0 stages: scaling for the stage tier and the bosses still to come. */
export interface StageRuntime {id:string;tier:number;duration:number;hpScale:number;damageScale:number;queue:BossStep[];steps:number;nextBossAt?:number;}
export interface SimState {stage?:StageRuntime;discoveredTms:string[];fusionHistory:string[];moveHistory:string[];combatRuntime:CombatRuntime;}
export interface SimState {nextNavigationAt?:number;}
export interface SimState {playerProjectiles:PlayerProjectile[];}
export interface SimState { time:number;level:number;xp:number;nextXp:number;hp:number;maxHp:number;player:{x:number;y:number;vx:number;vy:number;facing:Facing};pokemonId:string;pokemon:PokemonDef;world:StageMap;navigation:FlowField;navigationRebuilds:number;enemies:Entity[];projectiles:EnemyProjectile[];pickups:Pickup[];attacks:AttackEvent[];defeated:number;seed:number;bossSpawned:boolean;moveSlots:MoveSlot[];items:HeldItem[];vitamins:Record<Vitamin,number>;masteries:Partial<Record<Mastery,number>>;evolvedAt:string[];powerBonus:number;cooldownBonus:number;rangeBonus:number;eventId:number;collisionChecks:number;encounterPhase:string;maxRangedEnemies:number;maxEnemyProjectiles:number;itemRuntime:ItemRuntime;playerStatuses:PlayerStatus[];hazards:GroundHazard[];feedback:ItemFeedback[];collectedPickups:CollectedPickup[];totalExp:number;unlockedMoveSlots:number;moveUpgradeCredits:number;progressionNotices:ProgressionNotice[]; }
const vitaminBase=():Record<Vitamin,number>=>({hpUp:0,protein:0,iron:0,calcium:0,zinc:0,carbos:0});
export function xpForLevel(level:number){return level>=100?Number.POSITIVE_INFINITY:Math.floor(12+level*4+level*level*.22);}
/**
 * A partner whose starting move deals no damage (Caterpie's String Shot, Abra's Teleport, Ditto's Transform)
 * could never defeat anything, level up or learn a move. It also begins with the first damaging move of its
 * own learnset, so the approved starting move stays and the run is winnable.
 */
export function startingSlots(p:PokemonDef):MoveSlot[]{
 const slots:MoveSlot[]=[{id:p.startingMove,rank:1,starter:true}],start=MOVES[p.startingMove];
 if(start&&(start.damageClass==='Status'||!(start.power>0))){
  const hits=(id:string)=>id!==p.startingMove&&!!MOVES[id]&&MOVES[id].damageClass!=='Status'&&MOVES[id].power>0;
  // Abra knows nothing but Teleport, so it borrows the first damaging move of its evolved form (Kadabra's Confusion).
  let backup=p.learnset.find(hits);for(let next=p.evolvesTo?POKEMON[p.evolvesTo]:undefined,guard=0;!backup&&next&&guard<3;next=next.evolvesTo?POKEMON[next.evolvesTo]:undefined,guard++)backup=[next.startingMove,...next.learnset].find(hits);
  if(backup)slots.push({id:backup,rank:1});
 }
 return slots;
}
export function makeState(p:PokemonDef,seed=1,world:StageMap=generateMap(seed,'forest'),options:{discoveredTms?:readonly string[]}={}):SimState {const hp=startingStats(p).hp,player={...world.playerStart,vx:0,vy:0,facing:'south' as Facing};return {time:0,level:1,xp:0,nextXp:xpForLevel(1),hp,maxHp:hp,player,pokemonId:p.id,pokemon:p,world,navigation:buildFlowField(world,player.x,player.y,64),navigationRebuilds:1,enemies:[],projectiles:[],playerProjectiles:[],pickups:[],attacks:[],defeated:0,seed,bossSpawned:false,moveSlots:startingSlots(p),items:[],vitamins:vitaminBase(),masteries:{},evolvedAt:[],powerBonus:1,cooldownBonus:1,rangeBonus:1,eventId:0,collisionChecks:0,encounterPhase:'unconfigured',maxRangedEnemies:99,maxEnemyProjectiles:40,itemRuntime:freshItemRuntime(),playerStatuses:[],hazards:[],feedback:[],collectedPickups:[],totalExp:0,unlockedMoveSlots:moveCapacity(p,1),moveUpgradeCredits:0,progressionNotices:[],discoveredTms:[...new Set(options.discoveredTms??[])].sort(),fusionHistory:[],moveHistory:[p.startingMove],combatRuntime:freshCombatRuntime(hp)};}
export function setEncounterLimits(state:SimState,phase:string,maxRangedEnemies:number,maxEnemyProjectiles:number){state.encounterPhase=phase;state.maxRangedEnemies=maxRangedEnemies;state.maxEnemyProjectiles=maxEnemyProjectiles;}
export function spawnSpecies(state:SimState,species:string,count=1,elite=false,boss=false,position?:{x:number;y:number}){
 const def=ENEMIES[species]??ENEMIES.caterpie,rng=new RNG(state.seed);
 syncWorldChunks(state.world,state.player.x,state.player.y);
 for(let i=0;i<count;i++){
  let point:{x:number;y:number}|undefined;
  for(let tries=0;tries<48;tries++){
   const angle=rng.next()*Math.PI*2,distance=520+rng.next()*260;
   let x=position?.x??state.player.x+Math.cos(angle)*distance,y=position?.y??state.player.y+Math.sin(angle)*distance;
   if(!state.world.stream){x=Math.max(32,Math.min(state.world.width-32,x));y=Math.max(32,Math.min(state.world.height-32,y));}
   if(!collides(state.world,x,y,18)&&(position||Math.hypot(x-state.player.x,y-state.player.y)>420)){point={x,y};break;}
   if(position)break;
  }
  // A failed search must not leave an enemy embedded in the last obstacle.
  if(!point)continue;
  const hp=def.hp*(boss?1:elite?1.8:1)*(1+state.time/1600)*(boss?1:state.stage?.hpScale??1);
  state.enemies.push({id:++state.eventId,species:def.id,name:def.name,types:def.types,...point,vx:0,vy:0,facing:'south',hp,maxHp:hp,speed:def.speed,baseSpeed:def.speed,elite,boss,behavior:def.behavior,xp:boss?100:elite?Math.round(def.xp*2):def.xp,statuses:[],aiCooldown:1+rng.next(),attackWindup:0,phase:1,blockedFor:0,avoidSign:rng.next()<.5?-1:1});
 }
 state.seed=rng.seed;
}
/** Puts a run on a v0.9.0 stage: scaling for its tier and its boss steps. */
export function enterStage(state:SimState,id:string){const def=stageDef(id);if(!def)return false;const scale=stageScaleAt(def.tier,state.time/def.duration);state.stage={id,tier:def.tier,duration:def.duration,hpScale:scale.hp,damageScale:scale.damage,queue:def.bosses.map(step=>[...step]),steps:def.bosses.length};return true;}
function safeArrival(state:SimState,index=0){
 const {x,y}=state.player;
 for(const distance of [320,400,480,560,260])for(let n=0;n<32;n++){
  const angle=n*Math.PI/16+(state.seed%17)*.019+index*2.1,candidate={x:x+Math.cos(angle)*distance,y:y+Math.sin(angle)*distance};
  if(!collides(state.world,candidate.x,candidate.y,60))return candidate;
 }
 return undefined;
}
function spawnBossStep(state:SimState,step:BossStep){
 const stage=state.stage!,before=state.enemies.length;
 step.forEach((spec:BossSpec,index)=>{
  const arrival=safeArrival(state,index);if(!arrival)return;
  const species=resolveBossSpecies(spec,state.pokemonId,state.pokemon.types),count=state.enemies.length;
  spawnSpecies(state,species,1,false,true,arrival);const boss=state.enemies[count];if(!boss)return;
  const hp=bossHealth(stage.tier)*bossShare(stage.steps,step.length)*(1+state.time/1600);
  Object.assign(boss,{name:spec.title,hp,maxHp:hp,bossStyle:spec.style,attackIndex:0,minion:spec.minion,behavior:'boss',speed:Math.max(46,Math.min(84,boss.speed)),baseSpeed:Math.max(46,Math.min(84,boss.speed)),aiCooldown:1.6+index*.7,
   ...(spec.species==='mimic'?{types:[...state.pokemon.types]}:{})});
 });
 return state.enemies.length>before;
}
/** Stage bosses arrive beside the player, like the forest's, one step at a time. */
export function beginStageBoss(state:SimState){
 const stage=state.stage;if(!stage||state.bossSpawned||!stage.queue.length||!safeArrival(state))return false;
 const {x,y}=state.player;state.enemies=[];state.projectiles=[];state.playerProjectiles=[];state.hazards=[];
 state.world.bossArena={x:x-300,y:y-300,width:600,height:600};state.navigation=buildFlowField(state.world,x,y,state.navigation.cellSize);state.navigationRebuilds++;
 state.bossSpawned=spawnBossStep(state,stage.queue.shift()!);return state.bossSpawned;
}
/** Per-tick stage rules: environmental zones, and the next boss step once the current one has fallen. */
function stepStage(state:SimState,dt:number,events:string[],mods:ItemModifiers){
 const stage=state.stage;
 if(stage){const scale=stageScaleAt(stage.tier,state.time/stage.duration);stage.hpScale=scale.hp;stage.damageScale=scale.damage;}
 for(const zone of state.world.zones??[]){
  if(zone.kind==='slow'||Math.hypot(zone.x-state.player.x,zone.y-state.player.y)>=zone.radius)continue;
  if(zone.kind==='burn'||zoneLive(zone,state.time))hurtPlayer(state,zone.damage*(stage?.damageScale??1)*dt,'terrain',mods);
 }
 if(!stage||!state.bossSpawned||state.enemies.some(enemy=>enemy.boss)||!stage.queue.length)return;
 if(stage.nextBossAt===undefined){stage.nextBossAt=state.time+2.2;return;}
 if(state.time<stage.nextBossAt)return;
 stage.nextBossAt=undefined;state.projectiles=[];state.hazards=[];
 if(spawnBossStep(state,stage.queue.shift()!))events.push('boss-arrive');
}
function stageBossAI(state:SimState,e:Entity,events:string[],dx:number,dy:number,d:number,previousWindup:number){
 const phase=e.hp/e.maxHp>.66?1:e.hp/e.maxHp>.33?2:3;
 if(phase!==e.phase){e.phase=phase;e.attackWindup=0;e.attackIndex=0;e.aiCooldown=Math.max(.5,e.aiCooldown);events.push(`boss-phase:${phase}`);return;}
 if(state.time<(e.lungeUntil??0))return;
 if(previousWindup>0&&e.attackWindup===0){
  const kit=BOSS_KITS[e.bossStyle!][phase-1],attack=kit[(e.attackIndex??0)%kit.length],aim=Math.atan2(dy,dx),n=attack[1]??0,speed=126+phase*16;e.attackIndex=(e.attackIndex??0)+1;
  switch(attack[0]){
   case'volley':for(let i=0;i<n;i++)fireEnemyProjectile(state,e,aim+(i-(n-1)/2)*.2,speed);break;
   case'ring':for(let i=0;i<n;i++)fireEnemyProjectile(state,e,aim+i*Math.PI*2/n,speed-14);break;
   case'spiral':for(let i=0;i<n;i++)fireEnemyProjectile(state,e,(e.attackIndex??0)*.37+i*Math.PI*2/n,speed-24);break;
   case'spikes':for(let i=0;i<n;i++){const angle=state.time*.7+i*Math.PI*2/n;createGroundHazard(state,'spikes',state.player.x+Math.cos(angle)*78,state.player.y+Math.sin(angle)*78);}break;
   case'blasts':for(let i=0;i<n;i++){const angle=state.time*.9+i*Math.PI*2/Math.max(1,n-1);createGroundHazard(state,'blast',state.player.x+(i?Math.cos(angle)*96:0),state.player.y+(i?Math.sin(angle)*96:0));}break;
   case'slam':createGroundHazard(state,'blast',e.x,e.y,118);break;
   case'summon':if(state.enemies.length<70)spawnSpecies(state,e.minion??stageDef(state.stage?.id??'')?.waves[0][0]??'rattata',n+phase-1);break;
   case'charge':e.chargeX=dx/d;e.chargeY=dy/d;e.lungeUntil=state.time+.85;break;
   case'blink':{for(let i=0;i<24;i++){const angle=aim+Math.PI+(i-12)*.26,x=state.player.x+Math.cos(angle)*240,y=state.player.y+Math.sin(angle)*240;if(!collides(state.world,x,y,40)){e.x=x;e.y=y;break;}}
    const back=Math.atan2(state.player.y-e.y,state.player.x-e.x);for(let i=0;i<3;i++)fireEnemyProjectile(state,e,back+(i-1)*.22,speed);events.push('boss-blink');break;}
  }
  e.aiCooldown=(2.5-phase*.35)*(attack[0]==='summon'?1.4:attack[0]==='charge'?1.2:1);events.push('boss-attack');
 }else if(e.aiCooldown<=0&&e.attackWindup===0){e.attackWindup=phase===3?.5:.72;events.push('boss-windup');}
}
/** At 30:00 the boss arrives near the player, wherever they explored. */
export function beginBossEncounter(state:SimState){
 if(state.bossSpawned)return false;
 const {x,y}=state.player;
 syncWorldChunks(state.world,x,y);
 // Keep the player exactly where they are; inspect a wide ring for a safe
 // arrival. Do not force players to visit a nest, arena, or finite map edge.
 let arrival:{x:number;y:number}|undefined;
 for(const distance of [320,400,480,560]){
  if(arrival)break;
  for(let n=0;n<32;n++){
   const angle=n*Math.PI/16+(state.seed%17)*.019;
   const candidate={x:x+Math.cos(angle)*distance,y:y+Math.sin(angle)*distance};
   if(!collides(state.world,candidate.x,candidate.y,85)){arrival=candidate;break;}
  }
 }
 if(!arrival)return false;
 state.enemies=[];state.projectiles=[];state.playerProjectiles=[];state.hazards=[];
 state.world.bossArena={x:x-300,y:y-300,width:600,height:600};
 state.navigation=buildFlowField(state.world,x,y,state.navigation.cellSize);state.navigationRebuilds++;
 spawnSpecies(state,'beedrill',1,false,true,arrival);
 state.bossSpawned=state.enemies.some(e=>e.boss);return state.bossSpawned;
}
export function discoverNearbyForest(state:SimState):string[]{
 const stream=state.world.stream;if(!stream)return [];
 const discovered:string[]=[];
 for(const landmark of state.world.landmarks){
  if(Math.hypot(landmark.x-state.player.x,landmark.y-state.player.y)>landmark.radius+80)continue;
  if(!['entrance','pikachu-hollow','beedrill-nest','pewter-exit'].includes(landmark.id)&&
   !['campsite:','ancient-tree:','tm-cache:'].some(prefix=>landmark.id.startsWith(prefix)))continue;
  if(landmark.id==='pikachu-hollow'&&!stream.persistent.discoveries.includes('pikachu-encounter')){
   const before=state.enemies.length;spawnSpecies(state,'pikachu',1,true,false,{x:landmark.x,y:landmark.y});
   if(state.enemies.length>before)markWorldDiscovery(state.world,'pikachu-encounter');
  }
  if(markWorldDiscovery(state.world,landmark.id)){
   discovered.push(landmark.id);
   if(['campsite:','ancient-tree:','tm-cache:'].some(prefix=>landmark.id.startsWith(prefix)))
    state.pickups.push({id:++state.eventId,x:state.player.x+20,y:state.player.y+20,kind:'ball',tier:landmark.id.startsWith('tm-cache:')?2:1,value:1});
  }
 }
 return discovered;
}
export function spawn(state:SimState,count:number,elite=false,boss=false){spawnSpecies(state,boss?'beedrill':elite?'pidgeotto':'caterpie',count,elite,boss);}
export function reachablePickupPosition(state:Pick<SimState,'navigation'|'world'|'player'>,x:number,y:number){
 const field=state.navigation,valid=(px:number,py:number)=>{const cx=Math.floor((px-field.originX)/field.cellSize),cy=Math.floor((py-field.originY)/field.cellSize);return cx>=0&&cy>=0&&cx<field.cols&&cy<field.rows&&!collides(state.world,px,py,10)&&field.distances[cy*field.cols+cx]>=0;};
 if(valid(x,y))return{x,y};
 const cx=Math.floor(x/field.cellSize),cy=Math.floor(y/field.cellSize);
 for(let radius=1;radius<=10;radius++)for(let oy=-radius;oy<=radius;oy++)for(let ox=-radius;ox<=radius;ox++){
  if(Math.abs(ox)!==radius&&Math.abs(oy)!==radius)continue;const px=(cx+ox+.5)*field.cellSize,py=(cy+oy+.5)*field.cellSize;if(valid(px,py))return{x:px,y:py};
 }
 return{x:state.player.x,y:state.player.y};
}
function applyStatus(e:Entity,kind:Status['kind'],power:number,duration:number){const old=e.statuses.find(s=>s.kind===kind);if(old){old.remaining=Math.max(old.remaining,duration);old.sourcePower=Math.max(old.sourcePower,power);}else e.statuses.push({kind,remaining:duration,tick:0,sourcePower:power});}
function activate(state:SimState,slot:MoveSlot,move:MoveDef,mods:ItemModifiers):AttackEvent|undefined {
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
/** Knockback after damage: along the flight for direct hits, outward from the centre for blasts. Survivors only. */
function pushVictims(state:SimState,p:PlayerProjectile,event:AttackEvent,x:number,y:number){
 if(!p.knockback||!event.hits.length)return;
 for(const id of event.hits){
  const victim=state.enemies.find(e=>e.id===id);if(!victim||victim.hp<=0)continue;
  const rx=victim.x-x,ry=victim.y-y,radial=p.detonates&&Math.hypot(rx,ry)>1;
  applyKnockback(state,victim,radial?rx:p.vx,radial?ry:p.vy,p.knockback);
 }
}
function resolveLegacyProjectileImpact(state:SimState,p:PlayerProjectile,target:Entity,x:number,y:number,mods:ItemModifiers):AttackEvent {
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
function processStatuses(state:SimState,e:Entity,dt:number,mods:ItemModifiers){stepEnemyMoveStatuses(state,e,dt,mods);}
export function syncMoveCapacity(state:SimState){const capacity=moveCapacity(state.pokemon,state.level);for(let slot=state.unlockedMoveSlots+1;slot<=capacity;slot++)state.progressionNotices.push({kind:'slot',slot});state.unlockedMoveSlots=Math.max(state.unlockedMoveSlots,capacity);}
/** Called by level evolution today; item/branch triggers can pass their explicit target to the same transition. */
export function evolveTo(state:SimState,next:string,events:string[]=[]){if(!POKEMON[next]||state.evolvedAt.includes(next)||next===state.pokemonId)return;const previous=state.pokemonId,oldMax=state.maxHp,oldBase=startingStats(state.pokemon).hp;state.pokemon=POKEMON[next];state.pokemonId=next;state.evolvedAt.push(next);
 // Evolution adds the difference between the two forms' base HP. Everything earned during the run (HP Up, rewards, any later source) is kept, and max HP never drops.
 state.maxHp=oldMax+Math.max(0,startingStats(state.pokemon).hp-oldBase);if(state.hp>0)state.hp=Math.min(state.maxHp,state.hp+(state.maxHp-oldMax));const notices=transformStarterMove(state.moveSlots,previous,next);grantEvolutionMove(state,next);state.progressionNotices.push(...notices);for(const notice of notices)if(notice.kind==='move'){state.moveUpgradeCredits+=notice.refund;for(const id of [notice.from,notice.to])if(!state.moveHistory.includes(id))state.moveHistory.push(id);}syncMoveCapacity(state);events.push(`evolution:${next}`);}
/** A family's evolution move (Metapod's Harden, Butterfree's Gust) is learned on evolving, if a slot is free and nothing conflicts. */
function grantEvolutionMove(state:SimState,species:string){
 const move=kantoFamilyOf(species)?.gains?.[species];
 if(!move||!MOVES[move]||state.moveSlots.some(slot=>slot.id===move)||hasLineageConflict(state,move)||state.moveSlots.length>=moveCapacity(state.pokemon,state.level))return;
 state.moveSlots.push({id:move,rank:1});if(!state.moveHistory.includes(move))state.moveHistory.push(move);
}
/** Stone and branching evolutions the current form may choose now (level reached, not yet used). */
export function stoneEvolutionOptions(state:SimState){return((state.pokemon as KantoPokemonDef).stoneEvolutions??[]).filter(option=>state.level>=option.level&&POKEMON[option.to]&&!state.evolvedAt.includes(option.to));}
function evolve(state:SimState,events:string[]){const next=state.pokemon.evolvesTo,threshold=state.pokemon.evolutionLevel;if(next&&threshold&&state.level>=threshold)evolveTo(state,next,events);syncMoveCapacity(state);}
/** The original forest shooters keep their v0.5 shot types; every other species fires its primary type. */
const LEGACY_SHOT_TYPES:Readonly<Record<string,PokemonType>>={pidgey:'Flying',pidgeotto:'Flying',beedrill:'Poison',butterfree:'Bug',weedle:'Bug',kakuna:'Bug',caterpie:'Bug',metapod:'Bug'};
function fireEnemyProjectile(state:SimState,e:Entity,angle:number,speed=120){const cap=Math.max(state.maxEnemyProjectiles,e.boss?24:0);if(state.projectiles.length>=cap)return false;const debuff=(e.statuses.some(status=>status.kind==='weaken')?.75:1)*(e.statuses.some(status=>status.kind==='worried')?.85:1);state.projectiles.push({id:++state.eventId,x:e.x,y:e.y,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed,radius:e.boss?8:5,damage:(e.boss?12:6)*debuff*(state.stage?.damageScale??1),ttl:5,type:LEGACY_SHOT_TYPES[e.species]??e.types[0],source:e.species,sourceEntityId:e.id});return true;}
function moveEnemy(state:SimState,e:Entity,dirX:number,dirY:number,distance:number,dt:number){
 const resolved=resolveNpcMovement(e,dirX,dirY,dt>0?distance/dt:0,dt,state.time,(x,y)=>collides(state.world,x,y,14));
 state.collisionChecks+=resolved.checks;
 // Facing follows stable steering intent, including while stationary against a
 // wall. Crowd corrections and a rejected collision step cannot turn the sprite.
 if(distance>0)e.facing=facingFromVector(resolved.headingX,resolved.headingY,e.facing);
}

/** Tuning for the v0.9.0 wild behaviours (lobbers, ambushers, exploders and supports). */
export const LOB_RADIUS=44,LOB_DAMAGE_PER_SECOND=30,LOB_WARNING=.85,LOB_ACTIVE=.4,EXPLODE_TRIGGER=52,EXPLODE_RADIUS=74,EXPLODE_DAMAGE=16,EXPLODE_FUSE=.7,AMBUSH_RANGE=170,SUPPORT_RANGE=150,SUPPORT_HEAL=.1;
export function createGroundHazard(state:SimState,kind:GroundHazard['kind'],x:number,y:number,radius=LOB_RADIUS){
 if(state.hazards.length>=24)return;
 // A blast is a lobbed shot: a clearly warned circle that lands once, hard, and is gone.
 if(kind==='blast'){state.hazards.push({id:++state.eventId,kind,x,y,radius,damage:LOB_DAMAGE_PER_SECOND*(state.stage?.damageScale??1),slow:0,armedAt:state.time+LOB_WARNING,expiresAt:state.time+LOB_WARNING+LOB_ACTIVE});return;}
 state.hazards.push({id:++state.eventId,kind,x,y,radius:kind==='spikes'?36:42,damage:kind==='spikes'?8:4,slow:kind==='spikes'?.3:0,armedAt:state.time+.75,expiresAt:state.time+6});
}
function enemyAI(state:SimState,e:Entity,dt:number,events:string[],mods:ItemModifiers){
 if(state.world.stream&&!chunkAtWorld(state.world,e.x,e.y)){e.vx=e.vy=0;return;}
 processStatuses(state,e,dt,mods);if(e.hp<=0)return;if(state.time<(e.staggerUntil??0)||e.statuses.some(status=>status.kind==='sleep'||status.kind==='freeze')){e.vx=e.vy=0;return;}
 const dx=state.player.x-e.x,dy=state.player.y-e.y,d=Math.hypot(dx,dy)||1;e.aiCooldown-=dt;const previousWindup=e.attackWindup;e.attackWindup=Math.max(0,e.attackWindup-dt);
 if(e.boss&&e.bossStyle)stageBossAI(state,e,events,dx,dy,d,previousWindup);
 else if(e.boss){
  const phase=e.hp/e.maxHp>.66?1:e.hp/e.maxHp>.33?2:3;
  const phaseChanged=phase!==e.phase;
  if(phaseChanged){
   // Discard a pending volley on phase transition. It must never be released
   // at the new phase's damage/shot count without a fresh, visible telegraph.
   e.phase=phase;e.attackWindup=0;e.aiCooldown=Math.max(.35,e.aiCooldown);
   events.push(`boss-phase:${phase}`);
  }
  if(!phaseChanged&&previousWindup>0&&e.attackWindup===0){
   const shots=phase===1?3:phase===2?6:8,base=Math.atan2(dy,dx);
   for(let i=0;i<shots;i++)fireEnemyProjectile(state,e,base+(i-(shots-1)/2)*.18,130+phase*18);
   if(phase>=2)for(let i=0;i<(phase===3?3:2);i++){
    const angle=state.time*.7+i*Math.PI;
    createGroundHazard(state,'spikes',state.player.x+Math.cos(angle)*75,state.player.y+Math.sin(angle)*75);
   }
   if(phase===3&&state.enemies.length<90)spawnSpecies(state,'weedle',2);
   e.aiCooldown=2.2-phase*.35;events.push('boss-attack');
  }else if(!phaseChanged&&e.aiCooldown<=0&&e.attackWindup===0){
   e.attackWindup=phase===3?.5:.75;events.push('boss-windup');
  }
 }
 else if(e.behavior==='ranged'){
  if(previousWindup>0&&e.attackWindup===0){if(fireEnemyProjectile(state,e,Math.atan2(dy,dx),e.species==='pidgey'?125:105)){events.push(`enemy-shot:${e.id}`);if(e.species==='butterfree')createGroundHazard(state,'powder',state.player.x+45,state.player.y);}e.aiCooldown=e.species==='pidgey'?2.6:3.1;}
  else if(e.aiCooldown<=0&&e.attackWindup===0&&hasLineOfSight(state.world,e.x,e.y,state.player.x,state.player.y)){e.attackWindup=e.species==='pidgey'?.42:.58;events.push(`enemy-windup:${e.id}`);}
 }
 else if(e.behavior==='lob'){
  if(previousWindup>0&&e.attackWindup===0){createGroundHazard(state,'blast',state.player.x,state.player.y);events.push(`enemy-lob:${e.id}`);e.aiCooldown=3.4;}
  else if(e.aiCooldown<=0&&e.attackWindup===0&&d<340){e.attackWindup=.6;events.push(`enemy-windup:${e.id}`);}
 }
 else if(e.behavior==='explode'){
  if(previousWindup>0&&e.attackWindup===0){
   // The fuse always finishes: stepping out of the marked radius is the counterplay.
   if(d<EXPLODE_RADIUS)hurtPlayer(state,EXPLODE_DAMAGE*(state.stage?.damageScale??1),'terrain',mods,e);
   events.push(`enemy-blast:${e.id}`);e.xp=Math.max(1,Math.round(e.xp*.3));e.hp=0;e.vx=e.vy=0;return;
  }
  if(e.attackWindup===0&&d<EXPLODE_TRIGGER){e.attackWindup=EXPLODE_FUSE;events.push(`enemy-windup:${e.id}`);}
 }
 else if(e.behavior==='support'&&e.aiCooldown<=0){
  let healed=0;for(const ally of state.enemies)if(ally!==e&&!ally.boss&&ally.hp>0&&ally.hp<ally.maxHp&&Math.hypot(ally.x-e.x,ally.y-e.y)<SUPPORT_RANGE){ally.hp=Math.min(ally.maxHp,ally.hp+ally.maxHp*SUPPORT_HEAL);healed++;}
  e.aiCooldown=healed?4:1.5;if(healed)events.push(`enemy-support:${e.id}`);
 }
 else if(e.behavior==='ambush'&&e.aiCooldown<=0&&d<AMBUSH_RANGE&&state.time>=(e.lungeUntil??0)){e.lungeUntil=state.time+.8;e.aiCooldown=2.6;events.push(`enemy-lunge:${e.id}`);}
 let movement=e.speed,dirX=dx/d,dirY=dy/d;
 if(e.behavior==='ambush')movement*=state.time<(e.lungeUntil??0)?2.3:.5;
 if(e.behavior==='explode'&&e.attackWindup>0)movement=0;
 if((e.behavior==='ranged'&&d<180)||(e.behavior==='lob'&&d<150)||(e.behavior==='support'&&d<130)){movement=-e.speed*.35;}
 else {
  // Share the flow field and amortize local LOS/steering decisions across the
  // crowd. Retaining the heading also prevents grid-boundary route flicker.
  if(state.time>=(e.steeringUntil??0)){
   if(d>260||!hasLineOfSight(state.world,e.x,e.y,state.player.x,state.player.y)){const flow=flowDirection(state.navigation,e.x,e.y);if(flow.distance>=0){dirX=flow.x;dirY=flow.y;}}
   e.steeringX=dirX;e.steeringY=dirY;e.steeringUntil=state.time+.2+(e.id%7)*.015;
  }else {dirX=e.steeringX??dirX;dirY=e.steeringY??dirY;}
 }
 if(e.bossStyle&&state.time<(e.lungeUntil??0)){dirX=e.chargeX??dirX;dirY=e.chargeY??dirY;movement=e.speed*3.4;}
 else if(e.boss&&e.attackWindup>0)movement*=.2;if(e.behavior==='defend'&&d>125&&!e.statuses.some(status=>status.kind==='worried'))movement*=.3;if(e.behavior==='charge'&&e.aiCooldown>.8)movement*=1.8;
 // A confused foe wanders away from the player instead of closing in.
 if(e.statuses.some(status=>status.kind==='confusion'))movement=-Math.abs(movement);
 if(movement<0){dirX=-dirX;dirY=-dirY;movement=-movement;}
 moveEnemy(state,e,dirX,dirY,movement*dt,dt);
 if(d<(e.bossStyle?38:24))hurtPlayer(state,Math.max(1,8-state.vitamins.iron*.15)*(e.bossStyle?1.8:1)*(state.stage?.damageScale??1)*dt,'contact',mods,e);
}

function separateEnemies(state:SimState,dt:number){
 const size=48,cells=new Map<string,Entity[]>(),pushes=new Map<number,{x:number;y:number}>();
 for(const e of state.enemies){const key=`${Math.floor(e.x/size)},${Math.floor(e.y/size)}`;(cells.get(key)??(cells.set(key,[]),cells.get(key)!)).push(e);pushes.set(e.id,{x:0,y:0});}
 for(const a of state.enemies){const cx=Math.floor(a.x/size),cy=Math.floor(a.y/size);for(let oy=-1;oy<=1;oy++)for(let ox=-1;ox<=1;ox++)for(const b of cells.get(`${cx+ox},${cy+oy}`)??[]){
  if(b.id<=a.id)continue;let dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);state.collisionChecks++;
  if(d>=28)continue;if(d<.001){dx=((a.id*17+b.id*13)%3)-1;dy=((a.id*7+b.id*19)%3)-1;d=Math.hypot(dx,dy)||1;}
  const force=(28-d)*(1-Math.exp(-7.45*dt)),px=dx/d*force,py=dy/d*force,ap=pushes.get(a.id)!,bp=pushes.get(b.id)!;ap.x-=px;ap.y-=py;bp.x+=px;bp.y+=py;
 }}
 for(const e of state.enemies){const p=pushes.get(e.id)!,length=Math.hypot(p.x,p.y),limit=180*dt,scale=length>limit?limit/length:1,mx=p.x*scale,my=p.y*scale,oldX=e.x,oldY=e.y;state.collisionChecks++;
  if(!collides(state.world,e.x+mx,e.y+my,14)){e.x+=mx;e.y+=my;}else{if(!collides(state.world,e.x+mx,e.y,14))e.x+=mx;if(!collides(state.world,e.x,e.y+my,14))e.y+=my;}
  e.vx+=(e.x-oldX)/dt;e.vy+=(e.y-oldY)/dt;
 }
}
function updateProjectiles(state:SimState,dt:number,mods:ItemModifiers){for(const p of state.projectiles){p.x+=p.vx*dt;p.y+=p.vy*dt;p.ttl-=dt;state.collisionChecks++;if(Math.hypot(p.x-state.player.x,p.y-state.player.y)<p.radius+14){const damage=hurtPlayer(state,p.damage*(1-state.vitamins.zinc*.025),p.source==='butterfree'?'powderProjectile':'ranged',mods);if(damage>0&&p.source==='butterfree'){const old=state.playerStatuses.find(status=>status.kind==='poison');if(old)old.remaining=3;else state.playerStatuses.push({kind:'poison',remaining:3,tick:0,power:2});}p.ttl=0;}if(p.ttl>0&&blocksProjectile(state.world,p.x,p.y,p.radius,enemyProjectileTerrain(p.source)))p.ttl=0;}state.projectiles=state.projectiles.filter(p=>p.ttl>0);}
export function playerMovementFactor(state:SimState,mods=aggregateItems(state.items)){
 let slow=1;for(const hazard of state.hazards)if(hazard.kind==='spikes'&&state.time>=hazard.armedAt&&state.time<hazard.expiresAt&&Math.hypot(hazard.x-state.player.x,hazard.y-state.player.y)<hazard.radius)slow=Math.min(slow,1-hazard.slow*(1-mods.terrainGuard));
 for(const zone of state.world.zones??[])if(zone.kind==='slow'&&Math.hypot(zone.x-state.player.x,zone.y-state.player.y)<zone.radius)slow=Math.min(slow,1-zone.slow*(1-mods.terrainGuard));
 if(state.playerStatuses.some(status=>status.kind==='slow'&&status.remaining>0))slow*=.8;return(1+mods.movement)*(1+state.vitamins.carbos*.015)*slow*(1+buffStrength(state,'trailblaze'));
}
export function processGroundEffects(state:SimState,dt:number,mods=aggregateItems(state.items)){
 state.hazards=state.hazards.filter(hazard=>state.time<hazard.expiresAt);
 for(const hazard of state.hazards)if(state.time>=hazard.armedAt&&Math.hypot(hazard.x-state.player.x,hazard.y-state.player.y)<hazard.radius)hurtPlayer(state,hazard.damage*dt,hazard.kind==='powder'?'powder':'terrain',mods);
 for(const status of state.playerStatuses){status.remaining-=dt;status.tick+=dt;while(status.tick>=.5){status.tick-=.5;if(status.kind==='poison')hurtPlayer(state,status.power*.5,'poison',mods);}}
 state.playerStatuses=state.playerStatuses.filter(status=>status.remaining>0);
}
export function stateHash(state:SimState){let h=2166136261;const text=JSON.stringify({seed:state.seed,time:state.time,level:state.level,xp:state.xp,totalExp:state.totalExp,hp:state.hp,maxHp:state.maxHp,player:state.player,enemies:state.enemies,projectiles:state.projectiles,playerProjectiles:state.playerProjectiles,pickups:state.pickups,items:state.items,moves:state.moveSlots,vitamins:state.vitamins,masteries:state.masteries,itemRuntime:state.itemRuntime,statuses:state.playerStatuses,hazards:state.hazards,moveUpgradeCredits:state.moveUpgradeCredits,unlockedMoveSlots:state.unlockedMoveSlots,discoveredTms:state.discoveredTms,fusionHistory:state.fusionHistory,moveHistory:state.moveHistory,combatRuntime:state.combatRuntime});for(let i=0;i<text.length;i++){h^=text.charCodeAt(i);h=Math.imul(h,16777619);}return(h>>>0).toString(16).padStart(8,'0');}
export function moveCooldown(state:SimState,slot:MoveSlot,mods=aggregateItems(state.items)){return Math.max(.15,moveRankStats(MOVES[slot.id],slot.rank).cooldownSeconds*state.cooldownBonus*(1-mods.cooldown)*(1-(state.masteries.efficiency??0)*.06));}
export function tick(state:SimState,dt:number,input:{x:number;y:number},legacyMoves?:MoveDef[]):string[]{state.time+=dt;state.attacks=[];state.feedback=[];state.collectedPickups=[];state.progressionNotices=[];state.collisionChecks=0;const events:string[]=[],mods=aggregateItems(state.items);const oldPlayerX=state.player.x,oldPlayerY=state.player.y,len=Math.max(1,Math.hypot(input.x,input.y)),speed=state.pokemon.speed*playerMovementFactor(state,mods),nx=state.player.x+input.x/len*speed*dt,ny=state.player.y+input.y/len*speed*dt;state.collisionChecks+=2;if(!collides(state.world,nx,state.player.y,14))state.player.x=nx;if(!collides(state.world,state.player.x,ny,14))state.player.y=ny;state.player.vx=(state.player.x-oldPlayerX)/dt;state.player.vy=(state.player.y-oldPlayerY)/dt;if(Math.hypot(state.player.vx,state.player.vy)>.01)state.player.facing=facingFromVector(state.player.vx,state.player.vy,state.player.facing);
 const changed=syncWorldChunks(state.world,state.player.x,state.player.y);
 if(changed){
  // Combat actors are transient. Keep the simulation local as terrain unloads.
  const local=(p:{x:number;y:number})=>Math.abs(p.x-state.player.x)<1600&&Math.abs(p.y-state.player.y)<1600;
  state.enemies=state.enemies.filter(e=>e.boss||e.species==='pikachu'||local(e));state.projectiles=state.projectiles.filter(local);state.playerProjectiles=state.playerProjectiles.filter(local);state.pickups=state.pickups.filter(p=>p.kind==='ball'||local(p));state.hazards=state.hazards.filter(local);
 }
 const field=state.navigation,targetChanged=Math.floor(state.player.x/field.cellSize)!==field.targetGridX||Math.floor(state.player.y/field.cellSize)!==field.targetGridY;
 if(field.worldRevision!==(state.world.stream?.revision??0)||(targetChanged&&state.time>=(state.nextNavigationAt??0))){state.navigation=buildFlowField(state.world,state.player.x,state.player.y,field.cellSize);state.navigationRebuilds++;state.nextNavigationAt=state.time+.25;}
 for(const id of discoverNearbyForest(state))events.push('forest-discovery:'+id);
 stepMoveRuntime(state,dt,mods);for(const e of state.enemies)enemyAI(state,e,dt,events,mods);separateEnemies(state,dt);
 stepPlayerProjectiles(state,dt,{
  contact:(p,target,x,y)=>{const impact=MOVE_COMBAT_PROFILES[p.moveId]?resolveProfileProjectileImpact(state,p,target,x,y,mods):resolveLegacyProjectileImpact(state,p,target,x,y,mods);if(impact){state.attacks.push(impact);pushVictims(state,p,impact,x,y);}},
  end:(p,x,y,reason)=>{const blast=p.detonates&&MOVE_COMBAT_PROFILES[p.moveId]?resolveProfileProjectileImpact(state,p,undefined,x,y,mods,reason):undefined;if(blast)pushVictims(state,p,blast,x,y);state.attacks.push(blast??projectileEndEvent(state,p,x,y,reason));},
 });
 updateProjectiles(state,dt,mods);processGroundEffects(state,dt,mods);stepPickups(state,dt,mods,events);
 const slots:MoveSlot[]=legacyMoves?legacyMoves.map(move=>({id:move.id,rank:1})):state.moveSlots;for(const slot of slots){const move=MOVES[slot.id];if(!move)continue;const cooldown=moveCooldown(state,slot,mods),previousTime=state.time-dt;if(slot.nextAttackAt===undefined)slot.nextAttackAt=(Math.floor(previousTime/cooldown)+1)*cooldown;else if(slot.cooldownDuration&&Math.abs(slot.cooldownDuration-cooldown)>1e-9)slot.nextAttackAt=previousTime+Math.max(0,slot.nextAttackAt-previousTime)/slot.cooldownDuration*cooldown;slot.cooldownDuration=cooldown;if(state.time+1e-9<slot.nextAttackAt)continue;slot.nextAttackAt+=Math.max(1,Math.floor((state.time-slot.nextAttackAt)/cooldown)+1)*cooldown;const attack=activate(state,slot,move,mods);if(attack)state.attacks.push(attack);}
 const dead=state.enemies.filter(enemy=>enemy.hp<=0);for(const enemy of dead){state.defeated++;const position=reachablePickupPosition(state,enemy.x,enemy.y);dropExperience(state,position.x,position.y,enemy.xp);if(enemy.boss||enemy.elite)state.pickups.push({id:++state.eventId,...position,value:1,kind:'ball',tier:enemy.boss?3:2});if(!enemy.boss)dropConsumable(state,position.x,position.y,enemy.elite);events.push(`defeated:${enemy.species}`);events.push(enemy.boss?(state.stage?'boss-step-defeated':'boss-defeated'):enemy.elite?'elite-defeated':'enemy-defeated');}
 // A stage is won once, when its last boss of its last step falls (two bosses can fall on the same tick).
 if(state.stage&&!state.stage.queue.length&&dead.some(enemy=>enemy.boss)&&!state.enemies.some(enemy=>enemy.boss&&enemy.hp>0))events.push('boss-defeated');
state.enemies=state.enemies.filter(enemy=>enemy.hp>0);
 stepStage(state,dt,events,mods);
 const regen=mods.regen+(state.masteries.sustain??0)*.2;if(regen)restoreHp(state,regen*dt,'leftovers');while(state.level<100&&state.xp>=state.nextXp){state.xp-=state.nextXp;state.level++;state.nextXp=xpForLevel(state.level);state.maxHp+=Math.max(1,Math.round(state.pokemon.stats.hp*.025));if(state.hp>0)state.hp=Math.min(state.maxHp,state.hp+3);events.push(state.level%20===0?'mastery-up':'level-up');evolve(state,events);}return events;}
export type Upgrade={kind:'move'|'moveEvolution'|'moveFusion'|'evolution'|'item'|'vitamin'|'mastery'|'heal';id:string;label:string};
export function upgradeOptions(state:SimState,count=3,mode:'all'|'move'='all'):Upgrade[]{
 const pool:{upgrade:Upgrade;weight:number;improvement:boolean}[]=[],equipped=state.moveSlots.map(slot=>MOVES[slot.id]).filter(Boolean);
 const add=(upgrade:Upgrade,weight:number,improvement=false)=>{if(isUpgradeAvailable(state,upgrade)&&!pool.some(entry=>entry.upgrade.kind===upgrade.kind&&entry.upgrade.id===upgrade.id))pool.push({upgrade,weight,improvement});};
 for(const slot of state.moveSlots)add({kind:'move',id:slot.id,label:`${MOVES[slot.id].name} Rank ${slot.rank+1}`},2.4,true);
 if(state.moveSlots.length<moveCapacity(state.pokemon,state.level))for(const id of state.pokemon.learnset)add({kind:'move',id,label:`Learn ${MOVES[id].name}`},MOVE_UNLOCKS[id]?.rarity==='rare'?.12:2);
 const progression=moveProgressionOptions(state);
 for(const id of progression.evolutions)add({kind:'moveEvolution',id,label:`Evolve into ${MOVES[id].name}`},1.4,true);
 for(const id of progression.fusions)add({kind:'moveFusion',id,label:`Fuse into ${MOVES[id].name}`},.65,true);
 if(mode==='all'){
  // A stone evolution is a choice, never forced: it leads the draft whenever it is available.
  for(const option of stoneEvolutionOptions(state))add({kind:'evolution',id:option.to,label:`Evolve into ${POKEMON[option.to].name}`},9,true);
  for(const item of Object.values(ITEMS)){const held=state.items.find(slot=>slot.id===item.id);add({kind:'item',id:item.id,label:held?`${item.name} Rank ${held.rank+1}`:`Equip ${item.name}`},itemOfferWeight(item,!!held,state.hp/state.maxHp,equipped),!!held);}
  for(const id of Object.keys(state.vitamins) as Vitamin[])add({kind:'vitamin',id,label:id.replace(/([A-Z])/g,' $1')},.65);
  if(!pool.length)add({kind:'heal',id:'heal',label:'Restore 30% HP'},1);
 }
 const out:Upgrade[]=[];
 // Branches are shown side by side (Eevee's three stones), ahead of everything else.
 for(const entry of pool.filter(entry=>entry.upgrade.kind==='evolution')){if(out.length>=count)break;out.push(entry.upgrade);pool.splice(pool.indexOf(entry),1);}
 while(pool.length&&out.length<count){const improvements=pool.filter(entry=>entry.improvement&&entry.upgrade.kind!=='evolution'),eligible=!out.some(entry=>entry.kind!=='evolution')&&improvements.length?improvements:pool;let roll=seededRoll(state)*eligible.reduce((sum,entry)=>sum+entry.weight,0),selected=eligible.find(entry=>(roll-=entry.weight)<0)??eligible[eligible.length-1];out.push(selected.upgrade);pool.splice(pool.indexOf(selected),1);}return out;
}
export function canSpendMoveCredit(state:SimState){const progression=moveProgressionOptions(state);return state.pokemon.learnset.some(id=>canLearnMove(state,id))||progression.evolutions.length>0||progression.fusions.length>0;}
export function isUpgradeAvailable(state:SimState,u:Upgrade){if(u.kind==='move')return canLearnMove(state,u.id);if(u.kind==='moveEvolution')return canEvolveMove(state,u.id);if(u.kind==='moveFusion')return canFuseMove(state,u.id);if(u.kind==='evolution')return stoneEvolutionOptions(state).some(option=>option.to===u.id);if(u.kind==='item'){const held=state.items.find(i=>i.id===u.id),item=ITEMS[u.id];return!!item&&(held?held.rank<item.maxRank:state.items.length<4)&&itemApplicable(item,state.pokemon,state.moveSlots,MOVES,state.level);}if(u.kind==='vitamin')return u.id in state.vitamins&&state.vitamins[u.id as Vitamin]<10;if(u.kind==='mastery')return['overcharge','multicast','expansion','sustain','efficiency'].includes(u.id)&&(state.masteries[u.id as Mastery]??0)<3;return u.kind==='heal';}
/** Never trust a generated/stored card: availability is revalidated at acceptance. */
export function applyUpgrade(state:SimState,u:Upgrade){
 if(!isUpgradeAvailable(state,u))return false;
 if(u.kind==='move'){
  const slot=state.moveSlots.find(s=>s.id===u.id);if(slot)slot.rank++;else state.moveSlots.push({id:u.id,rank:1});
  if(!state.moveHistory.includes(u.id))state.moveHistory.push(u.id);
 }else if(u.kind==='moveEvolution'){
  const previous=ordinaryPredecessor(u.id,state.pokemonId)!,slot=state.moveSlots.find(s=>s.id===previous.id)!;
  const from=slot.id;slot.id=u.id;slot.rank=Math.min(5,slot.rank);
  state.moveHistory.push(...[from,u.id].filter(id=>!state.moveHistory.includes(id)));
  state.progressionNotices.push({kind:'move',from,to:u.id,rank:slot.rank,refund:0});
 }else if(u.kind==='moveFusion'){
  const recipe=fusionForResult(u.id,state.pokemonId)!,indices=recipe.ingredients.map(id=>state.moveSlots.findIndex(slot=>slot.id===id));
  const ingredients=indices.map(index=>state.moveSlots[index]),rank=Math.min(5,Math.max(...ingredients.map(slot=>slot.rank))),index=Math.min(...indices);
  const slot:MoveSlot={id:u.id,rank,...(ingredients.some(ingredient=>ingredient.starter)?{starter:true}:{})};
  for(const at of [...indices].sort((a,b)=>b-a))state.moveSlots.splice(at,1);
  state.moveSlots.splice(index,0,slot);state.fusionHistory.push(u.id);
  state.moveHistory.push(...[...recipe.ingredients,u.id].filter(id=>!state.moveHistory.includes(id)));
  state.progressionNotices.push({kind:'move',from:recipe.ingredients[0],to:u.id,rank,refund:0,fusion:recipe.ingredients});
 }else if(u.kind==='evolution'){
  evolveTo(state,u.id);
 }else if(u.kind==='item'){
  const held=state.items.find(i=>i.id===u.id);if(held)held.rank++;else state.items.push({id:u.id,rank:1});
 }else if(u.kind==='vitamin'){
  state.vitamins[u.id as Vitamin]++;if(u.id==='hpUp'){state.maxHp+=5;state.hp=Math.min(state.maxHp,state.hp+5);}
 }else if(u.kind==='mastery')state.masteries[u.id as Mastery]=(state.masteries[u.id as Mastery]??0)+1;
 else state.hp=Math.min(state.maxHp,state.hp+state.maxHp*.3);
 return true;
}
export function masteryOptions(state:SimState):Upgrade[]{return (['overcharge','multicast','expansion','sustain','efficiency'] as Mastery[]).filter(id=>(state.masteries[id]??0)<3).slice(0,3).map(id=>({kind:'mastery',id,label:`${id[0].toUpperCase()+id.slice(1)} Mastery`}));}
export function rewardRoll(state:SimState,tier:1|2|3){const rng=new RNG(state.seed),n=tier===3?(rng.next()<.15?5:3):tier===2?(rng.next()<.25?3:1):1;state.seed=rng.seed;return upgradeOptions(state,n);}
