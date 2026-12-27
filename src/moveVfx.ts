import {KANTO_VFX_PROFILES} from './data/kantoMoves';
import {NATIONAL_VFX_PROFILES} from './national/moves';
import type Phaser from 'phaser';
import {NEAREST_PIXEL_FILTER} from './pixelFiltering';
import {VFX_ASSETS} from './data/vfxAssets';
import type {AttackEvent} from './simulation';
import {projectileHeight} from './projectileArc';
import {PROJECTILE_VISUALS,sprite,type ProjectileSprite,type ProjectileVisual} from './projectileVisuals';

/** Ground-space positions come from collision simulation, never VFX easing. */
export interface ProjectileRenderState {
 id:number;moveId:string;x:number;y:number;previousX:number;previousY:number;launchAt:number;
 originX?:number;originY?:number;vx?:number;vy?:number;
 /** Lobbed bodies: drawn `projectileHeight` above their ground position, with a ground shadow and landing mark. */
 lobbed?:boolean;landX?:number;landY?:number;arcHeight?:number;flightTime?:number;
}
const LAUNCH_EVENT:AttackEvent={id:0,moveId:'',kind:'projectile',type:'Normal',x:0,y:0,tx:0,ty:0,radius:0,hits:[],damage:0};

export type VfxMotion='travel'|'slash'|'cross'|'sweep'|'orbit'|'burst'|'beam'|'cloud'|'drain'|'aura'|'roots';
export interface MoveVfxProfile {asset:string;motion:VfxMotion;size:number;duration:number;count:number;tint?:number;impact?:string;spin?:number;anchor?:'target';
 /** Restrict an effect to part of its sheet (e.g. burst frames 2-3). */
 frames?:readonly number[];}
const fx=(asset:string,motion:VfxMotion,size:number,duration=.5,count=1,extra:Partial<MoveVfxProfile>={}):MoveVfxProfile=>({asset,motion,size,duration,count,...extra});
/** Explicit compositions distinguish material, silhouettes, direction and pacing. */
export const MOVE_VFX_PROFILES:Readonly<Record<string,MoveVfxProfile>>={
 ...KANTO_VFX_PROFILES,
 ...NATIONAL_VFX_PROFILES,
 tackle:fx('impact','burst',72,.28),scratch:fx('slash','slash',66,.32,3),vineWhip:fx('vine','sweep',130,.44),
 poisonPowder:fx('poison','cloud',80,1.2,5),leechSeed:fx('seed','travel',36,.48,2,{impact:'drain'}),
 ember:fx('fire','travel',44,.4,2,{impact:'impact'}),dragonRage:fx('dragonEnergy','travel',78,.6,1,{impact:'aura',spin:2}),
 metalClaw:fx('slash','slash',88,.34,3,{tint:0xc7e5ff,impact:'impact'}),dragonClaw:fx('slash','cross',125,.48,2,{tint:0xd28aff,impact:'aura'}),
 razorLeaf:fx('leaf','travel',42,.46,3,{spin:7}),hydroPump:fx('water','beam',110,.65,5,{impact:'water'}),
 waterGun:fx('water','beam',38,.38,3),bubble:fx('bubble','travel',46,.85,3,{spin:.5}),rapidSpin:fx('impact','orbit',52,.55,4,{spin:9}),
 powerWhip:fx('vine','sweep',192,.56,2,{impact:'impact'}),magicalLeaf:fx('leaf','travel',48,.65,4,{impact:'aura',spin:4}),
 leafStorm:fx('leaf','orbit',65,.95,8,{spin:12}),bulletSeed:fx('seed','travel',25,.48,5),seedBomb:fx('seed','travel',67,.62,1,{impact:'bloom'}),
 acidSpray:fx('poison','travel',35,.48,4,{impact:'poison'}),venoshock:fx('toxicWave','burst',110,.46,2,{impact:'slash'}),
 sludgeBomb:fx('poison','travel',78,.65,1,{impact:'toxicWave'}),toxic:fx('toxicWave','cloud',75,1.4,5,{tint:0xbb71dd}),
 megaDrain:fx('drain','drain',48,.72,3),gigaDrain:fx('drain','drain',72,.95,6,{impact:'bloom'}),
 takeDown:fx('impact','burst',115,.36,3,{impact:'ground'}),bodySlam:fx('impact','burst',175,.6,4,{impact:'ground'}),
 petalDance:fx('petal','orbit',52,1.15,7,{spin:8}),petalBlizzard:fx('petal','orbit',88,1.3,12,{impact:'leaf',spin:12}),
 energyBall:fx('grassEnergy','travel',76,.62,1,{impact:'bloom',spin:3}),sunnyDay:fx('bloom','aura',136,1.2,1,{tint:0xffd27c}),
 solarBeam:fx('beam','beam',130,1.15,1,{impact:'bloom'}),sludgeWave:fx('toxicWave','burst',230,1.1,6,{impact:'poison'}),
 synthesis:fx('bloom','aura',86,.95,3),grassyTerrain:fx('leaf','roots',95,1.4,5,{impact:'bloom'}),ingrain:fx('root','roots',105,1.4,6,{impact:'bloom'}),
 grassKnot:fx('vine','roots',98,.7,3,{anchor:'target'}),grassyGlide:fx('leaf','slash',92,.3,2,{impact:'slash'}),trailblaze:fx('leaf','sweep',110,.45,3,{impact:'aura'}),
 grassPledge:fx('root','roots',100,.8,5,{impact:'aura',anchor:'target'}),frenzyPlant:fx('root','roots',175,1.2,8,{impact:'ground'}),
 poisonJab:fx('slash','slash',85,.32,1,{tint:0xb57ce0,impact:'poison'}),earthPower:fx('ground','roots',110,.85,4,{impact:'impact',anchor:'target'}),
 earthquake:fx('ground','burst',210,1,7),growl:fx('aura','burst',105,.6,3,{tint:0xf1d8b0}),growth:fx('leaf','aura',85,.9,4,{impact:'bloom'}),
 sleepPowder:fx('poison','cloud',80,1.2,4,{tint:0xa7c0f5}),sweetScent:fx('petal','cloud',80,1.15,4),
 worrySeed:fx('seed','travel',38,.6,3,{impact:'aura'}),protect:fx('aura','aura',115,.75,1,{tint:0xb5ebff}),
 swordsDance:fx('slash','orbit',88,.8,3,{tint:0xe4f4ff,spin:4}),helpingHand:fx('bloom','aura',95,.8,2,{tint:0xffdfaa}),
};

export const vfxTexture=(asset:string)=>`vfx:${asset}`;
export function preloadMoveVfx(scene:Phaser.Scene){for(const [id,asset] of Object.entries(VFX_ASSETS))if(!scene.textures.exists(vfxTexture(id)))scene.load.spritesheet(vfxTexture(id),`${import.meta.env.BASE_URL}${asset.path}`,{frameWidth:asset.frameWidth,frameHeight:asset.frameHeight});}
/** Fallback for future projectile moves without a hand-made entry: still flight-frame only. */
export function projectileVisual(moveId:string):ProjectileVisual|undefined {
 const known=PROJECTILE_VISUALS[moveId];if(known)return known;
 const profile=MOVE_VFX_PROFILES[moveId];if(!profile)return;
 return{body:sprite(profile.asset,[1],Math.max(20,profile.size*.6),profile.tint),orient:profile.spin?'spin':'heading',spin:profile.spin,impact:sprite(profile.impact??profile.asset,[2,3],Math.max(28,profile.size*.7),profile.tint)};
}
function effectFrame(e:{asset:string;profile:MoveVfxProfile},t:number){
 const frames=e.profile.frames;if(frames?.length)return frames[Math.min(frames.length-1,Math.floor(t*frames.length))];
 const count=VFX_ASSETS[e.asset].frames;return Math.min(count-1,Math.floor(t*count));
}
interface Effect {sprite:Phaser.GameObjects.Sprite;start:number;duration:number;x:number;y:number;tx:number;ty:number;size:number;index:number;count:number;angle:number;profile:MoveVfxProfile;asset:string;delay:number;reduced:boolean;}

/** Bounded, shared-texture VFX. Its clock and triggers never feed back into simulation. */
export class MoveVfxRenderer {
 readonly capacity=192;private active:Effect[]=[];private free:Phaser.GameObjects.Sprite[]=[];private created=0;emitted=0;culled=0;
 readonly projectileCapacity=256;private projectileViews=new Map<number,Phaser.GameObjects.Sprite>();private freeProjectiles:Phaser.GameObjects.Sprite[]=[];private projectileCreated=0;
 private shadowViews=new Map<number,{shadow:Phaser.GameObjects.Ellipse;marker:Phaser.GameObjects.Ellipse}>();private freeShadows:{shadow:Phaser.GameObjects.Ellipse;marker:Phaser.GameObjects.Ellipse}[]=[];
 readonly trailCapacity=384;private trailViews:Phaser.GameObjects.Sprite[]=[];private trailActive=0;private aliveScratch=new Set<number>();
 constructor(private scene:Phaser.Scene,private worldLayer?:Phaser.GameObjects.Layer){}
 emit(event:AttackEvent,time:number,reduced=false){
  const base=MOVE_VFX_PROFILES[event.moveId];if(!base)return;
  // The launch event starts the character action; authoritative projectiles
  // supply all travel visuals. In particular, do not invent a delayed burst.
  if(event.projectileIds!==undefined&&event.phase!=='impact'){this.emitted++;return;}
  if(event.phase==='impact'){this.emitContact(event,time,reduced);this.emitted++;return;}
  const profile=event.phase==='charge'?fx('bloom','aura',Math.min(100,base.size),.65,3):base;
  const view=this.scene.cameras.main.worldView,padding=250;
  if(!view.contains(event.x,event.y)&&!view.contains(event.tx,event.ty)&&Math.hypot(event.x-view.centerX,event.y-view.centerY)>view.width+padding){this.culled++;return;}
  const requested=profile.motion==='travel'&&event.projectileCount!==undefined?event.projectileCount:profile.count;
  const count=Math.max(1,Math.min(reduced?3:12,reduced?Math.ceil(requested/2):requested));
  for(let i=0;i<count;i++)this.add(event,profile,profile.asset,time,i,count,reduced,reduced?0:profile.motion==='slash'?i*.04:profile.motion==='travel'&&count>1?i*.035:0);
  if(profile.impact&&!reduced)this.add(event,{...profile,motion:'burst',size:profile.size*.7,duration:.4,count:1},profile.impact,time,0,1,false,.18);
  this.emitted++;
 }
 /**
  * Contact visuals sit exactly at the simulated contact point. Explosives scale to the
  * authoritative blast radius; terrain/range stops of non-explosive shots get a small fizzle.
  */
 private emitContact(event:AttackEvent,time:number,reduced:boolean){
  const visual=projectileVisual(event.moveId);if(!visual)return;
  const contact={...event,tx:event.x,ty:event.y,impacts:undefined},stopped=event.contact==='terrain'||event.contact==='range';
  const layers:{sprite:ProjectileSprite;size:number;duration:number;alpha?:number}[]=[];
  if(visual.blast){const size=Math.max(visual.impact.size,event.radius*2.1);layers.push({sprite:visual.impact,size,duration:reduced?.22:.36});if(visual.secondary&&!reduced)layers.push({sprite:visual.secondary,size:Math.min(size*.45,visual.secondary.size*1.5),duration:.26});}
  else if(stopped)layers.push({sprite:{...visual.impact,frames:visual.impact.frames.slice(-1)},size:visual.impact.size*.6,duration:reduced?.14:.2});
  else layers.push({sprite:visual.impact,size:visual.impact.size,duration:reduced?.18:.28});
  for(const layer of layers){
   if(this.active.length>=this.capacity){const oldest=this.active.shift()!;oldest.sprite.setVisible(false).setActive(false);this.free.push(oldest.sprite);}
   this.add(contact,fx(layer.sprite.asset,'burst',layer.size,layer.duration,1,{tint:layer.sprite.tint,frames:layer.sprite.frames}),layer.sprite.asset,time,0,1,reduced);
  }
  // Damage/death may remove the flight on this very simulation step. Place
  // its contact frame immediately so the victim never disappears first.
  this.update(time);
 }
 /**
  * Draw every live player projectile at its interpolated simulated position (ground y - 14).
  * Orientation, spin, pulse, trails and launch flashes are cosmetic; reduced motion drops
  * spin, pulse, trails and flashes but keeps the body, its heading and its exact path.
  */
 syncProjectiles(projectiles:readonly ProjectileRenderState[],alpha:number,time:number,reduced=false){
  const alive=this.aliveScratch,t=Math.max(0,Math.min(1,alpha));alive.clear();let trailIndex=0;
  for(const projectile of projectiles){
   if(time<projectile.launchAt)continue;
   const visual=projectileVisual(projectile.moveId),body=visual?.body;if(!visual||!body||!this.scene.textures.exists(vfxTexture(body.asset)))continue;
   alive.add(projectile.id);let sprite=this.projectileViews.get(projectile.id);
   const originX=projectile.originX??projectile.previousX,originY=projectile.originY??projectile.previousY;
   if(!sprite){
    sprite=this.freeProjectiles.pop();
    if(!sprite&&this.projectileCreated<this.projectileCapacity){this.projectileCreated++;sprite=this.scene.add.sprite(0,0,vfxTexture(body.asset));this.worldLayer?.add(sprite);}
    if(!sprite)continue;this.projectileViews.set(projectile.id,sprite);
    sprite.setTexture(vfxTexture(body.asset)).setOrigin(.5).setName('player-projectile').setData('projectileId',projectile.id).setData('moveId',projectile.moveId);sprite.texture.setFilter(NEAREST_PIXEL_FILTER);
    if(visual.launch&&!reduced){
     const launch=visual.launch,origin={...LAUNCH_EVENT,moveId:projectile.moveId,x:originX,y:originY+2,tx:originX,ty:originY};
     if(this.active.length<this.capacity)this.add(origin,fx(launch.asset,'burst',launch.size,.12,1,{tint:launch.tint,frames:launch.frames}),launch.asset,time,0,1,false);
    }
   }
   const x=projectile.previousX+(projectile.x-projectile.previousX)*t,groundY=projectile.previousY+(projectile.y-projectile.previousY)*t,age=Math.max(0,time-projectile.launchAt);
   const lift=(gx:number,gy:number)=>projectileHeight(projectile,gx,gy,projectile.flightTime?age/projectile.flightTime:undefined),height=lift(x,groundY),y=groundY-14-height;
   let dx=projectile.x-projectile.previousX,dy=projectile.y-projectile.previousY;if(Math.abs(dx)+Math.abs(dy)<1e-6){dx=projectile.vx??1;dy=projectile.vy??0;}
   // A lobbed body faces along its on-screen arc, so the climb and fall read in its heading.
   const screenDy=projectile.lobbed?dy-(lift(projectile.x,projectile.y)-lift(projectile.previousX,projectile.previousY)):dy;
   const heading=Math.atan2(screenDy,dx),frame=body.frames[Math.floor(age*(body.frameRate??8))%body.frames.length];
   const rotation=visual.orient==='upright'?0:visual.orient==='spin'&&!reduced?heading+(visual.spin??0)*age:heading;
   const peak=Math.max(1,projectile.arcHeight??1),elevation=projectile.lobbed?height/peak:0;
   // Depth cue: a lobbed body grows slightly near the top of its arc. Kept under reduced motion: it is information.
   const size=body.size*(1+.18*elevation)*(visual.pulse&&!reduced?1+visual.pulse*Math.sin(age*9):1);
   sprite.setActive(true).setVisible(true).setAlpha(1).setTint(body.tint??0xffffff).setPosition(x,y).setDisplaySize(size,size).setDepth(groundY+35+height).setRotation(rotation).setFrame(frame);
   if(projectile.lobbed)this.syncShadow(projectile,x,groundY,body.size,elevation);
   const trail=visual.trail;
   if(trail&&!reduced&&this.scene.textures.exists(vfxTexture(trail.asset))){
    const length=Math.hypot(dx,dy)||1,ux=dx/length,uy=dy/length,travelled=Math.hypot(x-originX,groundY-originY);
    for(let i=1;i<=trail.count;i++){
     const back=i*trail.spacing;if(back>travelled)break;
     let ghost=this.trailViews[trailIndex];
     if(!ghost){if(this.trailViews.length>=this.trailCapacity)break;ghost=this.scene.add.sprite(0,0,vfxTexture(trail.asset));this.worldLayer?.add(ghost);ghost.setOrigin(.5).setName('projectile-trail');this.trailViews.push(ghost);}
     trailIndex++;const fade=1-i/(trail.count+1);
     const gx=x-ux*back,gy=groundY-uy*back;
     ghost.setTexture(vfxTexture(trail.asset)).setFrame(trail.frames[0]).setActive(true).setVisible(true).setTint(trail.tint??0xffffff).setAlpha(trail.alpha*fade).setPosition(gx,gy-14-(projectile.lobbed?lift(gx,gy):0)).setDisplaySize(trail.size*(.6+.4*fade),trail.size*(.6+.4*fade)).setRotation(heading).setDepth(groundY+34).setData('moveId',projectile.moveId);ghost.texture.setFilter(NEAREST_PIXEL_FILTER);
    }
   }
  }
  for(let i=trailIndex;i<this.trailViews.length;i++){const ghost=this.trailViews[i];if(ghost.visible)ghost.setVisible(false).setActive(false);}
  this.trailActive=trailIndex;
  for(const [id,sprite] of this.projectileViews)if(!alive.has(id)){sprite.setVisible(false).setActive(false);this.projectileViews.delete(id);this.freeProjectiles.push(sprite);}
  for(const [id,views] of this.shadowViews)if(!alive.has(id)){views.shadow.setVisible(false);views.marker.setVisible(false);this.shadowViews.delete(id);this.freeShadows.push(views);}
 }
 /** Ground shadow under a lobbed body (shrinks and fades as it climbs) and a faint landing ring. */
 private syncShadow(projectile:ProjectileRenderState,x:number,groundY:number,bodySize:number,elevation:number){
  let views=this.shadowViews.get(projectile.id);
  if(!views){
   views=this.freeShadows.pop();
   if(!views){if(this.shadowViews.size>=this.projectileCapacity)return;views={shadow:this.scene.add.ellipse(0,0,10,5,0x0b1408,.4),marker:this.scene.add.ellipse(0,0,10,5)};views.marker.setFillStyle();this.worldLayer?.add([views.shadow,views.marker]);views.shadow.setName('projectile-shadow');views.marker.setName('projectile-landing');}
   this.shadowViews.set(projectile.id,views);
  }
  const width=bodySize*.62*(1-.4*elevation);
  views.shadow.setVisible(true).setPosition(x,groundY).setDisplaySize(width,width*.45).setFillStyle(0x0b1408,.42*(1-.45*elevation)).setDepth(groundY+1).setData('projectileId',projectile.id);
  if(projectile.landX!==undefined&&projectile.landY!==undefined){const ring=bodySize*.7;views.marker.setVisible(true).setPosition(projectile.landX,projectile.landY).setDisplaySize(ring,ring*.45).setStrokeStyle(2,0xfff1b8,.28+.3*(1-elevation)).setDepth(projectile.landY+1).setData('projectileId',projectile.id);}
 }
 private add(event:AttackEvent,profile:MoveVfxProfile,asset:string,time:number,index:number,count:number,reduced:boolean,delay=0){
  if(this.active.length>=this.capacity||!this.scene.textures.exists(vfxTexture(asset)))return;
  let sprite=this.free.pop();if(!sprite&&this.created<this.capacity){this.created++;sprite=this.scene.add.sprite(0,0,vfxTexture(asset));this.worldLayer?.add(sprite);}if(!sprite)return;
  sprite.setTexture(vfxTexture(asset),profile.frames?.[0]??0).setVisible(true).setActive(true).setAlpha(1).setTint(profile.tint??0xffffff).setOrigin(.5).setName('move-vfx').setData('moveId',event.moveId);sprite.texture.setFilter(NEAREST_PIXEL_FILTER);
  const target=event.impacts?.[index%(event.impacts?.length||1)];
  this.active.push({sprite,start:time,duration:reduced?Math.min(.35,profile.duration):profile.duration,x:event.x,y:event.y-16,tx:target?.x??event.tx,ty:(target?.y??event.ty)-14,size:profile.size,index,count,angle:Math.atan2(event.ty-event.y,event.tx-event.x),profile,asset,delay,reduced});
 }
 update(time:number){
  for(let i=this.active.length-1;i>=0;i--){const e=this.active[i],age=time-e.start-e.delay;
   if(age<0){e.sprite.setVisible(false);continue;}if(age>=e.duration){e.sprite.setVisible(false).setActive(false);this.free.push(e.sprite);this.active.splice(i,1);continue;}
   const t=age/e.duration,p=e.profile,phase=e.index/e.count*Math.PI*2,spread=(e.index-(e.count-1)/2),distance=Math.hypot(e.tx-e.x,e.ty-e.y);let x=e.tx,y=e.ty,size=e.size,rotation=e.angle;
   if(e.reduced){const local=['aura','roots','cloud','orbit'].includes(p.motion);x=(local?e.x:e.tx)+spread*10;y=(local?e.y:e.ty)+Math.abs(spread)*3;const beam=p.motion==='beam';if(beam){x=(e.x+e.tx)/2;y=(e.y+e.ty)/2;}e.sprite.setPosition(x,y).setDisplaySize(beam?Math.max(40,distance):size,beam?size*.65:size).setRotation(beam?e.angle:0).setFrame(effectFrame(e,t)).setDepth(y+35).setAlpha(Math.min(1,(1-t)*3)).setVisible(true);continue;}
   if(p.motion==='travel'){const travel=Math.min(1,t*1.4),curve=Math.sin(travel*Math.PI)*spread*13;x=e.x+(e.tx-e.x)*travel-Math.sin(e.angle)*curve;y=e.y+(e.ty-e.y)*travel+Math.cos(e.angle)*curve;rotation+=(p.spin??0)*t;}
   else if(p.motion==='beam'){x=(e.x+e.tx)/2;y=(e.y+e.ty)/2;const a=VFX_ASSETS[e.asset];e.sprite.setDisplaySize(Math.max(40,distance),size*(.6+Math.sin(t*Math.PI)*.4)).setRotation(e.angle);e.sprite.setPosition(x,y).setDepth(y+35).setFrame(effectFrame(e,t)).setAlpha(Math.min(1,(1-t)*4));continue;}
   else if(p.motion==='sweep'){x=e.x+Math.cos(e.angle)*(distance*.5);y=e.y+Math.sin(e.angle)*(distance*.5);rotation=e.angle+(t-.5)*.8;size*=.55+Math.sin(t*Math.PI)*.45;}
   else if(p.motion==='orbit'){const radius=(p.size*.7+35)*(Math.sin(t*Math.PI)*.3+.7),a=phase+(p.spin??6)*t;x=e.x+Math.cos(a)*radius;y=e.y+Math.sin(a)*radius*.65;rotation=a;size*=.55;}
   else if(p.motion==='burst'){const radius=e.count>1?t*e.size*.42:0;x=e.tx+Math.cos(phase)*radius;y=e.ty+Math.sin(phase)*radius;size*=.55+t*.65;rotation=phase;}
   else if(p.motion==='cloud'){x=e.x+Math.cos(phase)*(35+t*45);y=e.y+Math.sin(phase)*(25+t*30)-t*15;rotation=phase*.2;size*=.65+t*.35;}
   else if(p.motion==='drain'){const travel=1-t;x=e.x+(e.tx-e.x)*travel;y=e.y+(e.ty-e.y)*travel+Math.sin(t*Math.PI*2+phase)*12;rotation=Math.atan2(e.y-e.ty,e.x-e.tx);size*=.45;}
   else if(p.motion==='roots'){x=(p.anchor==='target'?e.tx:e.x)+Math.cos(phase)*(e.size*.5+e.index*8);y=(p.anchor==='target'?e.ty:e.y)+Math.sin(phase)*(e.size*.3+e.index*5);rotation=0;size*=.7+Math.sin(t*Math.PI)*.3;}
   else if(p.motion==='aura'){x=e.x+Math.cos(phase)*e.index*12;y=e.y-10-Math.sin(t*Math.PI)*12;rotation=0;size*=.8+Math.sin(t*Math.PI)*.2;}
   else{rotation=p.motion==='cross'?(e.index%2?-.7:.7):e.angle+.35;x=e.tx+spread*9;y=e.ty+spread*5;size*=.8+Math.sin(t*Math.PI)*.2;}
   e.sprite.setPosition(x,y).setDisplaySize(size,size).setRotation(rotation).setFrame(effectFrame(e,t)).setDepth(y+35).setAlpha(Math.min(1,(1-t)*4)).setVisible(true);
  }
 }
 get diagnostics(){return{active:this.active.length,pooled:this.free.length,created:this.created,capacity:this.capacity,emitted:this.emitted,culled:this.culled,projectileActive:this.projectileViews.size,shadowActive:this.shadowViews.size,projectilePooled:this.freeProjectiles.length,projectileCreated:this.projectileCreated,projectileCapacity:this.projectileCapacity,trailActive:this.trailActive,trailCreated:this.trailViews.length,trailCapacity:this.trailCapacity};}
 destroy(){for(const e of this.active)e.sprite.destroy();for(const sprite of this.free)sprite.destroy();for(const sprite of this.projectileViews.values())sprite.destroy();for(const sprite of this.freeProjectiles)sprite.destroy();for(const ghost of this.trailViews)ghost.destroy();for(const views of [...this.shadowViews.values(),...this.freeShadows]){views.shadow.destroy();views.marker.destroy();}this.shadowViews.clear();this.freeShadows=[];this.trailViews=[];this.trailActive=0;this.active=[];this.free=[];this.created=0;this.projectileViews.clear();this.freeProjectiles=[];this.projectileCreated=0;}
}
