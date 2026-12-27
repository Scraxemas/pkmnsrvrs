/**
 * Presentation-only description of a flying player projectile.
 *
 * Every VFX sheet is a four-frame life cycle: 0 = spawn, 1 = travelling body, 2 = burst,
 * 3 = dissipating. Flight therefore draws only flight frames and contact draws only burst
 * frames, so an in-flight shot never shows its own explosion.
 *
 * Silhouettes are distinguished by artwork frame, size, orientation and trail, never by tint
 * alone. Nothing here affects collision; positions always come from the simulation.
 */
import {KANTO_MOVES,KANTO_PROJECTILE_PROFILES,KANTO_VFX_PROFILES,TYPE_TINT} from './data/kantoMoves';
import {NATIONAL_MOVES,NATIONAL_PROJECTILE_PROFILES,NATIONAL_VFX_PROFILES} from './national/moves';

const moves={...KANTO_MOVES,...NATIONAL_MOVES},vfx={...KANTO_VFX_PROFILES,...NATIONAL_VFX_PROFILES};
export interface ProjectileSprite {asset:string;frames:readonly number[];size:number;tint?:number;}
export interface ProjectileVisual {
 body:ProjectileSprite&{frameRate?:number};
 /** heading: artwork faces +x and is rotated to the velocity; spin: tumbles at `spin` rad/s; upright: never rotated. */
 orient:'heading'|'spin'|'upright';spin?:number;
 /** Optional size breathing (fraction of size), e.g. a wobbling bubble. Off under reduced motion. */
 pulse?:number;
 /** Short after-images along the real swept path. Off under reduced motion. */
 trail?:ProjectileSprite&{count:number;spacing:number;alpha:number};
 /** Brief release flash at the launch origin. Off under reduced motion. */
 launch?:ProjectileSprite;
 /** Enemy contact (and each pierce). */
 impact:ProjectileSprite;
 /** Explosive bodies scale their burst to the authoritative blast radius. */
 blast?:boolean;
 /** Layered second burst for large detonations. */
 secondary?:ProjectileSprite;
}
export const sprite=(asset:string,frames:readonly number[],size:number,tint?:number):ProjectileSprite=>({asset,frames,size,tint});
const spark=(tint:number,size=24)=>sprite('impact',[0,1],size,tint);

const TUNED_PROJECTILE_VISUALS:Readonly<Record<string,ProjectileVisual>>={
 // A travelling comet of flame, nose-first, shedding small embers.
 ember:{body:sprite('fire',[1],40),orient:'heading',trail:{...sprite('fire',[0],18),count:2,spacing:11,alpha:.55},launch:spark(0xffb15c),impact:sprite('fire',[2,3],46)},
 // Larger violet comet with a long tail.
 dragonRage:{body:sprite('dragonEnergy',[1],56),orient:'heading',trail:{...sprite('dragonEnergy',[0],26),count:2,spacing:16,alpha:.45},launch:spark(0xb990ff,30),impact:sprite('dragonEnergy',[2,3],64)},
 // Slow round bubble that breathes and pops into a ring.
 bubble:{body:sprite('bubble',[0],56),orient:'upright',pulse:.08,launch:spark(0x9fdcff,20),impact:sprite('bubble',[2,3],44)},
 // Single sharp leaf, spinning fast; each pierce leaves a small green cut.
 razorLeaf:{body:sprite('leaf',[0],44),orient:'spin',spin:16,launch:spark(0xb6f59a,20),impact:sprite('impact',[2,3],30,0xc4f7a4)},
 // Leaf that visibly banks toward its target, leaving a glittering homing trail.
 magicalLeaf:{body:sprite('leaf',[0],46),orient:'heading',trail:{...sprite('bloom',[0],18),count:3,spacing:10,alpha:.7},launch:spark(0xd8ffb0,22),impact:sprite('bloom',[2,3],46)},
 // Small, fast, distinct seeds with their own motion streak.
 bulletSeed:{body:sprite('seed',[1],28),orient:'heading',impact:sprite('seed',[3],28)},
 // Heavy round seed tumbling end over end, bursting to the real blast radius.
 seedBomb:{body:sprite('seed',[0],56),orient:'spin',spin:5,launch:spark(0xffe3a0,26),impact:sprite('seed',[2,3],60),blast:true,secondary:sprite('bloom',[2,3],48)},
 // Small flattened purple acid splash, nose-first, trailing drips.
 acidSpray:{body:sprite('toxicWave',[0],46),orient:'heading',trail:{...sprite('poison',[0],24),count:2,spacing:10,alpha:.65},launch:spark(0xd08cff,18),impact:sprite('poison',[3],32)},
 // Lumpy toxic glob that tumbles and bursts into a poison ring.
 sludgeBomb:{body:sprite('poison',[1],46),orient:'spin',spin:2.5,trail:{...sprite('poison',[0],22),count:2,spacing:14,alpha:.55},launch:spark(0xd08cff,28),impact:sprite('toxicWave',[2,3],70),blast:true,secondary:sprite('poison',[3],40)},
 // Ringed green orb, nose-first, flaring into a star burst.
 energyBall:{body:sprite('grassEnergy',[1],48),orient:'heading',launch:spark(0xb6f59a,28),impact:sprite('grassEnergy',[2,3],60),blast:true},
 // Homing seed leaving green drain motes; latches with tendrils.
 leechSeed:{body:sprite('seed',[0],36),orient:'spin',spin:9,trail:{...sprite('drain',[0],22),count:3,spacing:8,alpha:.7},launch:spark(0xb6f59a,18),impact:sprite('drain',[2,3],48)},
 // Pale homing seed leaving a faint ring; settles as a halo.
 worrySeed:{body:sprite('seed',[0],36,0xe6f7a8),orient:'spin',spin:6,trail:{...sprite('aura',[0],24),count:2,spacing:10,alpha:.55},launch:spark(0xf2f7b0,18),impact:sprite('aura',[2,3],44)},
};

const signature=(visual:ProjectileVisual)=>JSON.stringify([visual.body.asset,visual.body.frames,visual.body.size,visual.orient,visual.trail?.asset??null]);
/**
 * Flight visuals for both move libraries, derived from each move's own effect profile and flight behaviour:
 * homing shots animate between the mote and the body, volleys use the small mote, lobbed bodies stay upright,
 * detonating bodies breathe and burst to their blast radius, and fast straight shots leave after-images.
 * Body size then steps in 2 px until the silhouette (art, frames, size, orientation, trail) is unique.
 */
function projectileVisuals(taken:Readonly<Record<string,ProjectileVisual>>){
 const seen=new Set(Object.values(taken).map(signature)),out:Record<string,ProjectileVisual>={};
 for(const [id,flight] of Object.entries({...KANTO_PROJECTILE_PROFILES,...NATIONAL_PROJECTILE_PROFILES})){
  if(taken[id])continue;
  const fx=vfx[id],tint=fx.tint,base=Math.round(Math.max(22,Math.min(64,fx.size*.6+flight.radius))/2)*2;
  const homing=flight.guidance==='homing',lobbed=flight.trajectory==='lobbed',small=flight.radius<=5;
  const frames=homing?[0,1]:small?[0]:[1];
  const orient:ProjectileVisual['orient']=fx.spin?'spin':lobbed?'upright':'heading';
  const trail=!lobbed&&(homing||flight.speed>=480)?{...sprite(fx.asset,[0],Math.max(12,Math.round(base*.45)),tint),count:homing?3:2,spacing:homing?9:12,alpha:.5}:undefined;
  const visual:ProjectileVisual={body:{...sprite(fx.asset,frames,base,tint),...(homing?{frameRate:10}:{})},orient,...(fx.spin?{spin:fx.spin}:{}),...(flight.detonates?{pulse:.06,blast:true}:{}),
   ...(trail?{trail}:{}),launch:sprite('impact',[0,1],small?18:26,tint??TYPE_TINT[moves[id].type]),impact:sprite(fx.impact??fx.asset,[2,3],Math.max(28,Math.round(fx.size*.7)),tint)};
  while(seen.has(signature(visual)))visual.body={...visual.body,size:visual.body.size+2};
  seen.add(signature(visual));out[id]=visual;
 }
 return out;
}
export const PROJECTILE_VISUALS:Readonly<Record<string,ProjectileVisual>>={...projectileVisuals(TUNED_PROJECTILE_VISUALS),...TUNED_PROJECTILE_VISUALS};
