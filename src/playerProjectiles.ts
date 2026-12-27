import {KANTO_PROJECTILE_PROFILES} from './data/kantoMoves';
import {NATIONAL_PROJECTILE_PROFILES} from './national/moves';
import {MOVES,type MoveDef} from './content';
import type {AttackEvent,Entity,MoveSlot,SimState} from './simulation';
import {blocksProjectile,type ProjectileTerrain} from './worldgen';
import {bodyRadius,MAX_BODY_RADIUS} from './hitboxes';
export {projectileHeight} from './projectileArc';

/**
 * Gameplay flight data, independent of artwork, effect duration or reduced motion.
 * - speed/radius: ground-plane units per second and collision radius of the flying body.
 * - trajectory: 'straight' bodies sweep the ground plane and can be intercepted; 'lobbed' bodies arc
 *   through the air to a landing point chosen at release and only act where they land.
 * - arcHeight: peak visual height of a lobbed body (presentation only; collision stays on the ground plane).
 * - guidance: 'homing' projectiles steer toward a live target with a bounded turn rate.
 * - turnRate: base radians per second; it rises with flight age so a homing shot converges.
 * - detonates: explosive bodies resolve their blast where they stop (enemy, terrain, range end or landing).
 * - volleySpacing: seconds between shots of one multi-projectile activation.
 * - terrain: which terrain stops the body in flight (default 'flying': over water, blocked by solids).
 * - knockback: ground units pushed per contact; absent means no knockback.
 * - interceptable: lobbed bodies only; lets enemies under the arc catch it (off by default).
 */
export interface ProjectileProfile {
 speed:number;radius:number;trajectory?:'straight'|'lobbed';arcHeight?:number;guidance?:'straight'|'homing';turnRate?:number;
 detonates?:boolean;volleySpacing?:number;terrain?:ProjectileTerrain;knockback?:number;interceptable?:boolean;
}
export const PLAYER_PROJECTILE_PROFILES:Readonly<Record<string,ProjectileProfile>>={
 ...KANTO_PROJECTILE_PROFILES,
 ...NATIONAL_PROJECTILE_PROFILES,
 ember:{speed:600,radius:6},dragonRage:{speed:560,radius:9,knockback:12},bubble:{speed:260,radius:8,volleySpacing:.05},
 razorLeaf:{speed:600,radius:5},magicalLeaf:{speed:440,radius:6,guidance:'homing',turnRate:7},
 bulletSeed:{speed:700,radius:4,volleySpacing:.035},
 seedBomb:{speed:380,radius:8,trajectory:'lobbed',arcHeight:62,detonates:true,knockback:18},
 acidSpray:{speed:500,radius:5},
 sludgeBomb:{speed:340,radius:9,trajectory:'lobbed',arcHeight:74,detonates:true,knockback:10},
 energyBall:{speed:420,radius:9,detonates:true,knockback:14},
 leechSeed:{speed:500,radius:5,guidance:'homing',turnRate:6},worrySeed:{speed:430,radius:5,guidance:'homing',turnRate:6},
};
/**
 * Terrain rule for enemy projectiles, keyed by the firing species. Unlisted sources use the shared
 * 'flying' rule (over water, stopped by cliffs and solid props), the same default as player shots.
 */
export const ENEMY_PROJECTILE_TERRAIN:Readonly<Record<string,ProjectileTerrain>>={};
export const enemyProjectileTerrain=(source:string):ProjectileTerrain=>ENEMY_PROJECTILE_TERRAIN[source]??'flying';
/** Simulation-wide flight budget. Launches beyond it are dropped, never queued without bound. */
export const PLAYER_PROJECTILE_CAP=256;
/** Shortest airtime for a lobbed body, so a point-blank throw still reads as a throw. */
export const MIN_LOB_SECONDS=.32;
const MAX_VOLLEY=24,DEFAULT_VOLLEY_SPACING=.035,DEFAULT_TURN_RATE=6,RETARGET_INTERVAL=.1,GRID_CELL=64,LANDING_STEP=8;
export const isPlayerProjectileMove=(id:string)=>!!PLAYER_PROJECTILE_PROFILES[id];

/**
 * Captured at launch: move identity, rank, signature flag, flight profile, range, pierce budget,
 * launch time and (for lobbed bodies) the landing point. Evaluated at contact: target typing/defence,
 * held items, masteries, buffs, critical and status rolls (seeded), blast membership and knockback.
 * See docs/V073_PLAYER_PROJECTILES.md.
 */
export interface PlayerProjectile {
 id:number;moveId:string;rank:number;signature:boolean;
 originX:number;originY:number;x:number;y:number;previousX:number;previousY:number;
 vx:number;vy:number;speed:number;radius:number;homing:boolean;targetId:number;
 launchAt:number;expiresAt:number;remainingRange:number;maxHits:number;hitIds:number[];damageScale:number;
 released:boolean;turnRate:number;detonates:boolean;retargetAt:number;
 terrain:ProjectileTerrain;knockback:number;
 lobbed:boolean;landX:number;landY:number;arcHeight:number;flightTime:number;
}
export type ProjectileEnd='terrain'|'range'|'land';
export interface ProjectileHandlers {
 /** A swept contact with a live enemy. The only path that may apply damage or effects. */
 contact:(p:PlayerProjectile,target:Entity,x:number,y:number)=>void;
 /** The body stopped without an enemy contact; explosives detonate here. */
 end?:(p:PlayerProjectile,x:number,y:number,reason:ProjectileEnd)=>void;
}

/** Landing point: the target's ground position at release, within range, pulled back off blocking terrain. */
function landingPoint(state:SimState,fromX:number,fromY:number,toX:number,toY:number,range:number,radius:number){
 let dx=toX-fromX,dy=toY-fromY;const length=Math.hypot(dx,dy);
 if(length>range){dx*=range/length;dy*=range/length;}
 const distance=Math.hypot(dx,dy);
 for(let back=0;back<=distance;back+=LANDING_STEP){
  const f=distance?(distance-back)/distance:0,x=fromX+dx*f,y=fromY+dy*f;
  if(!blocksProjectile(state.world,x,y,radius))return{x,y};
 }
 return{x:fromX,y:fromY};
}
function aimLob(state:SimState,p:PlayerProjectile,target:{x:number;y:number},range:number){
 const land=landingPoint(state,p.x,p.y,target.x,target.y,range,p.radius),distance=Math.hypot(land.x-p.x,land.y-p.y);
 p.landX=land.x;p.landY=land.y;p.flightTime=Math.max(MIN_LOB_SECONDS,distance/p.speed);p.remainingRange=distance;
 const length=distance||1;p.vx=(land.x-p.x)/length*p.speed;p.vy=(land.y-p.y)/length*p.speed;
 p.expiresAt=p.launchAt+p.flightTime+1;
}

export function launchPlayerProjectiles(state:SimState,slot:MoveSlot,move:MoveDef,targets:Entity[],range:number,options:{count?:number;maxHits?:number}={}):AttackEvent {
 const profile=PLAYER_PROJECTILE_PROFILES[move.id],primary=targets[0]??state.player;
 const signature=!!slot.starter||move.id===state.pokemon.startingMove,ids:number[]=[];
 const count=Math.min(MAX_VOLLEY,Math.max(1,Math.floor(options.count??1))),spacing=profile?.volleySpacing??DEFAULT_VOLLEY_SPACING;
 if(profile&&targets.length)for(let i=0;i<count&&state.playerProjectiles.length<PLAYER_PROJECTILE_CAP;i++){
  const target=targets[i%targets.length],dx=target.x-state.player.x,dy=target.y-state.player.y,length=Math.hypot(dx,dy)||1;
  const launchAt=state.time+i*spacing,homing=profile.guidance==='homing',lobbed=profile.trajectory==='lobbed';
  const p:PlayerProjectile={id:++state.eventId,moveId:move.id,rank:slot.rank,signature,originX:state.player.x,originY:state.player.y,x:state.player.x,y:state.player.y,previousX:state.player.x,previousY:state.player.y,vx:dx/length*profile.speed,vy:dy/length*profile.speed,speed:profile.speed,radius:profile.radius,homing,targetId:target.id,launchAt,expiresAt:launchAt+range/profile.speed+1,remainingRange:range,maxHits:Math.max(1,Math.min(MAX_VOLLEY,Math.floor(options.maxHits??1))),hitIds:[],damageScale:1,released:i===0,turnRate:homing?profile.turnRate??DEFAULT_TURN_RATE:0,detonates:!!profile.detonates,retargetAt:0,terrain:profile.terrain??'flying',knockback:profile.knockback??0,lobbed,landX:0,landY:0,arcHeight:lobbed?profile.arcHeight??60:0,flightTime:0};
  if(lobbed)aimLob(state,p,target,range);
  state.playerProjectiles.push(p);ids.push(p.id);
 }
 return{id:++state.eventId,moveId:move.id,kind:move.kind,type:move.type,x:state.player.x,y:state.player.y,tx:primary.x,ty:primary.y,radius:range,hits:[],impacts:[],damage:0,phase:'fire',signature,animationEligible:move.damageClass!=='Status',projectileCount:ids.length,projectileIds:ids};
}

/** A purely presentational terminal event: no hits, no damage. */
export function projectileEndEvent(state:SimState,p:PlayerProjectile,x:number,y:number,reason:ProjectileEnd):AttackEvent {
 const move=MOVES[p.moveId];
 return{id:++state.eventId,moveId:p.moveId,kind:move?.kind??'projectile',type:move?.type??'Normal',x,y,tx:x,ty:y,radius:p.radius,hits:[],impacts:[],damage:0,phase:'impact',animationEligible:false,signature:p.signature,projectileIds:[p.id],contact:reason};
}

/** Earliest entry along a swept segment, including a segment already in contact. */
export function segmentCircleEntry(ax:number,ay:number,bx:number,by:number,cx:number,cy:number,radius:number):number|undefined {
 const fx=ax-cx,fy=ay-cy,c=fx*fx+fy*fy-radius*radius;if(c<=0)return 0;
 const dx=bx-ax,dy=by-ay,a=dx*dx+dy*dy;if(a<1e-12)return;
 const b=2*(fx*dx+fy*dy),disc=b*b-4*a*c;if(disc<0)return;
 const t=(-b-Math.sqrt(disc))/(2*a);if(t>=0&&t<=1)return t;
}

/** Sub-step terrain sweep (≤6 units apart, refined by bisection) so fast shots cannot skip a wall. */
function terrainEntry(state:SimState,p:PlayerProjectile,ax:number,ay:number,bx:number,by:number){
 const steps=Math.max(1,Math.ceil(Math.hypot(bx-ax,by-ay)/6));
 for(let i=0;i<=steps;i++){
  const t=i/steps;state.collisionChecks++;
  if(!blocksProjectile(state.world,ax+(bx-ax)*t,ay+(by-ay)*t,p.radius,p.terrain))continue;
  let low=Math.max(0,(i-1)/steps),high=t;
  for(let n=0;n<6;n++){const mid=(low+high)/2;if(blocksProjectile(state.world,ax+(bx-ax)*mid,ay+(by-ay)*mid,p.radius,p.terrain))high=mid;else low=mid;}
  return high;
 }
 return Infinity;
}

/** Uniform broad phase rebuilt once per step; every enemy lives in exactly one cell. */
class EnemyGrid {
 private cells=new Map<number,Entity[]>();private spare:Entity[][]=[];maxBody=0;
 private key(cx:number,cy:number){return(cx+32768)*65536+(cy+32768);}
 rebuild(enemies:readonly Entity[]){
  for(const list of this.cells.values()){list.length=0;this.spare.push(list);}this.cells.clear();this.maxBody=0;
  for(const e of enemies){if(e.hp<=0)continue;this.maxBody=Math.max(this.maxBody,bodyRadius(e));const k=this.key(Math.floor(e.x/GRID_CELL),Math.floor(e.y/GRID_CELL));let list=this.cells.get(k);if(!list){list=this.spare.pop()??[];this.cells.set(k,list);}list.push(e);}
 }
 query(minX:number,minY:number,maxX:number,maxY:number,out:Entity[]){
  out.length=0;const x0=Math.floor(minX/GRID_CELL),x1=Math.floor(maxX/GRID_CELL),y0=Math.floor(minY/GRID_CELL),y1=Math.floor(maxY/GRID_CELL);
  if((x1-x0+1)*(y1-y0+1)>this.cells.size*4){for(const list of this.cells.values())for(const e of list)if(e.x>=minX&&e.x<=maxX&&e.y>=minY&&e.y<=maxY)out.push(e);return out;}
  for(let cx=x0;cx<=x1;cx++)for(let cy=y0;cy<=y1;cy++){const list=this.cells.get(this.key(cx,cy));if(list)for(const e of list)out.push(e);}
  return out;
 }
}
const grid=new EnemyGrid(),candidates:Entity[]=[],contacts:{enemy:Entity;t:number}[]=[];

function steer(p:PlayerProjectile,target:Entity,dt:number,age:number){
 const current=Math.atan2(p.vy,p.vx),desired=Math.atan2(target.y-p.y,target.x-p.x);
 let delta=desired-current;while(delta>Math.PI)delta-=Math.PI*2;while(delta<-Math.PI)delta+=Math.PI*2;
 // Rising authority converges on circling targets without an instant, unnatural snap.
 const limit=p.turnRate*(1+age*3)*dt,heading=current+Math.max(-limit,Math.min(limit,delta));
 p.vx=Math.cos(heading)*p.speed;p.vy=Math.sin(heading)*p.speed;
}

function release(state:SimState,p:PlayerProjectile,byId:Map<number,Entity>){
 // Queued volley shots leave from the user's current body, aimed at the target's current position.
 p.released=true;p.originX=p.x=p.previousX=state.player.x;p.originY=p.y=p.previousY=state.player.y;
 const target=byId.get(p.targetId);
 if(p.lobbed){aimLob(state,p,target&&target.hp>0?target:{x:p.landX,y:p.landY},Infinity);return;}
 if(!target||target.hp<=0)return;
 const dx=target.x-p.x,dy=target.y-p.y,length=Math.hypot(dx,dy);if(length>1e-6){p.vx=dx/length*p.speed;p.vy=dy/length*p.speed;}
}

/** Collects enemies whose body circle the swept segment enters before `limit`, nearest first. */
function sweepEnemies(state:SimState,p:PlayerProjectile,ax:number,ay:number,bx:number,by:number,limit:number){
 const reach=p.radius+grid.maxBody;
 grid.query(Math.min(ax,bx)-reach,Math.min(ay,by)-reach,Math.max(ax,bx)+reach,Math.max(ay,by)+reach,candidates);
 contacts.length=0;
 for(const enemy of candidates){
  if(enemy.hp<=0||p.hitIds.includes(enemy.id))continue;state.collisionChecks++;
  const t=segmentCircleEntry(ax,ay,bx,by,enemy.x,enemy.y,p.radius+bodyRadius(enemy));if(t!==undefined&&t<limit)contacts.push({enemy,t});
 }
 contacts.sort((a,b)=>a.t-b.t||a.enemy.id-b.enemy.id);return contacts;
}

/** Contact alone authorises effects; the renderer never resolves a hit. */
export function stepPlayerProjectiles(state:SimState,dt:number,handlers:ProjectileHandlers|ProjectileHandlers['contact']){
 const {contact,end}=typeof handlers==='function'?{contact:handlers,end:undefined}:handlers;
 const finish=end??((p:PlayerProjectile,x:number,y:number,reason:ProjectileEnd)=>{state.attacks.push(projectileEndEvent(state,p,x,y,reason));});
 // A defeated user cannot keep scoring kills or lifesteal from shots already in the air.
 if(state.hp<=0){state.playerProjectiles=[];return;}
 if(!state.playerProjectiles.length)return;
 grid.rebuild(state.enemies);
 let byId:Map<number,Entity>|undefined;const lookup=()=>byId??=new Map(state.enemies.filter(e=>e.hp>0).map(e=>[e.id,e]));
 const retained:PlayerProjectile[]=[];
 for(const p of state.playerProjectiles){
  p.previousX=p.x;p.previousY=p.y;
  if(p.expiresAt<=state.time){p.lobbed?finish(p,p.landX,p.landY,'land'):finish(p,p.x,p.y,'range');continue;}
  if(!p.lobbed&&p.remainingRange<=0){finish(p,p.x,p.y,'range');continue;}
  const activeDt=Math.max(0,state.time-Math.max(state.time-dt,p.launchAt));
  if(!activeDt){retained.push(p);continue;}
  if(!p.released)release(state,p,lookup());
  if(p.lobbed){
   // Airborne: ground position follows the throw line; terrain and enemies below are ignored
   // unless the move opts into interception. It acts only where it lands.
   const u=Math.min(1,(state.time-p.launchAt)/p.flightTime),ax=p.x,ay=p.y;
   const bx=p.originX+(p.landX-p.originX)*u,by=p.originY+(p.landY-p.originY)*u;
   if(PLAYER_PROJECTILE_PROFILES[p.moveId]?.interceptable){
    const hit=sweepEnemies(state,p,ax,ay,bx,by,Infinity).find(c=>c.enemy.hp>0);
    if(hit){p.x=ax+(bx-ax)*hit.t;p.y=ay+(by-ay)*hit.t;p.hitIds.push(hit.enemy.id);contact(p,hit.enemy,p.x,p.y);continue;}
   }
   p.x=bx;p.y=by;
   if(u>=1){finish(p,p.landX,p.landY,'land');continue;}
   retained.push(p);continue;
  }
  if(p.homing){
   let target=lookup().get(p.targetId);
   if((!target||target.hp<=0)&&state.time>=p.retargetAt){
    let best=Infinity;target=undefined;
    for(const candidate of state.enemies){if(candidate.hp<=0||p.hitIds.includes(candidate.id))continue;const d=Math.hypot(candidate.x-p.x,candidate.y-p.y);if(d<=p.remainingRange&&(d<best||(d===best&&target&&candidate.id<target.id))){best=d;target=candidate;}}
    if(target)p.targetId=target.id;else p.retargetAt=state.time+RETARGET_INTERVAL;
   }
   if(target&&target.hp>0)steer(p,target,activeDt,state.time-p.launchAt);
  }
  const ax=p.x,ay=p.y,travel=Math.min(p.remainingRange,p.speed*activeDt),bx=ax+p.vx/p.speed*travel,by=ay+p.vy/p.speed*travel;
  const wall=terrainEntry(state,p,ax,ay,bx,by);let spent=false;
  for(const {enemy,t} of sweepEnemies(state,p,ax,ay,bx,by,wall)){
   if(enemy.hp<=0)continue;
   p.x=ax+(bx-ax)*t;p.y=ay+(by-ay)*t;p.hitIds.push(enemy.id);contact(p,enemy,p.x,p.y);
   if(p.hitIds.length>=p.maxHits){spent=true;break;}
  }
  if(spent)continue;
  if(wall!==Infinity){p.x=ax+(bx-ax)*wall;p.y=ay+(by-ay)*wall;finish(p,p.x,p.y,'terrain');continue;}
  p.x=bx;p.y=by;p.remainingRange-=travel;
  if(p.remainingRange>1e-6)retained.push(p);else finish(p,p.x,p.y,'range');
 }
 candidates.length=0;contacts.length=0;
 state.playerProjectiles=retained;
}
export {MAX_BODY_RADIUS};
