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

export const PROJECTILE_VISUALS:Readonly<Record<string,ProjectileVisual>>={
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
