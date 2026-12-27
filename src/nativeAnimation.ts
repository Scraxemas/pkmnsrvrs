import type Phaser from 'phaser';
import {detailSpriteSheet} from './spriteDetail';
import {FACINGS,Facing,facingRow} from './direction';
import {NATIVE_ACTIONS as STARTER_ACTIONS,NativeAction} from './data/nativeActions';
import {KANTO_NATIVE_ACTIONS} from './data/kantoNativeActions';
import {POKEMON} from './content';
import {nationalFrames} from './national/art';
import {loadNationalActions,type NationalAction} from './national/actions';

/** The v0.5.0 starter import plus the v0.9.0 import for every other Kanto species. */
export const NATIVE_ACTIONS:Readonly<Record<string,Partial<Record<'physical'|'special'|'hurt',NativeAction>>>>={...KANTO_NATIVE_ACTIONS,...STARTER_ACTIONS};
import type {PokemonAnimationState} from './animationState';

export type NativeActionKind='physical'|'special'|'hurt';
type Action=NativeAction|NationalAction;
type Actions=Partial<Record<NativeActionKind,Action>>;
const requested=new WeakMap<Phaser.Scene,ReadonlySet<string>>();
const loaded=new Map<string,Actions>();
export const nativeTexture=(species:string,kind:NativeActionKind)=>`pokemon-action:${species}:${kind}`;
export const nativeAnimationKey=(species:string,kind:NativeActionKind,facing:Facing)=>`${nativeTexture(species,kind)}:${facing}`;
export function nativeActionFor(species:string,state:PokemonAnimationState,kind:NativeActionKind='physical'):Action|undefined {
 const actions=NATIVE_ACTIONS[species]??loaded.get(species);
 return state==='attack'?actions?.[kind]:state==='hit'?actions?.hurt:undefined;
}
export function nativeOrigin(action:Action,frame:number){
 const x='anchors' in action?action.anchors[frame*2]:action.anchorX;
 const y='anchors' in action?action.anchors[frame*2+1]:action.anchorY;
 return {x:x/action.frameWidth,y:y/action.frameHeight};
}
/** Load only the partner family. The optional no-filter path is the legacy Kanto gallery. */
export function preloadNativeActions(scene:Phaser.Scene,only:ReadonlySet<string>=new Set(Object.keys(NATIVE_ACTIONS))){
 // A new partner may have large action sheets. Release poses from the
 // previous run when the incoming family will not use them.
 for(const species of requested.get(scene)??[]){
  if(only.has(species))continue;
  for(const kind of ['physical','special','hurt'] as const){
   const key=nativeTexture(species,kind);
   if(!scene.textures.exists(key))continue;
   for(const direction of FACINGS)scene.anims.remove(nativeAnimationKey(species,kind,direction));
   scene.textures.remove(key);
  }
  loaded.delete(species);
 }
 requested.set(scene,only);
 for(const species of only){
  const queue=(actions:Actions)=>{
   for(const [kind,action] of Object.entries(actions)){
    const key=nativeTexture(species,kind as NativeActionKind);
    if(!scene.textures.exists(key))scene.load.spritesheet(key,import.meta.env.BASE_URL+action.path,{frameWidth:action.frameWidth,frameHeight:action.frameHeight});
   }
  };
  const dex=POKEMON[species]?.dex;
  if(NATIVE_ACTIONS[species])queue(NATIVE_ACTIONS[species]);
  else if(dex>151&&!nationalFrames(dex).portraitOnly){
   loadNationalActions(scene,dex,actions=>{loaded.set(species,actions);queue(actions);});
  }
 }
}
export function registerNativeAnimations(scene:Phaser.Scene){
 for(const species of requested.get(scene)??Object.keys(NATIVE_ACTIONS)){
  const actions=NATIVE_ACTIONS[species]??loaded.get(species);
  if(!actions)continue;
  for(const [name,action] of Object.entries(actions)){
   const kind=name as NativeActionKind;
   const texture=nativeTexture(species,kind);
   if(!scene.textures.exists(texture)){
    // A failed optional download should fall back to the partner's walking art.
    if(loaded.has(species))delete actions[kind];
    continue;
   }
  // Attack and hurt sheets must use NEAREST: setFilter(0) means LINEAR and blurs scaled pixel art.
  // Set it once per shared texture, rather than touching GPU state every frame.
   detailSpriteSheet(scene,texture,action.frameWidth,action.frameHeight);
   for(const facing of FACINGS){const key=nativeAnimationKey(species,kind,facing);if(scene.anims.exists(key))continue;
   // Phaser adds per-frame duration to the default frame time; upstream ticks are60Hz.
    scene.anims.create({key,frames:action.durations.map((ticks,index)=>({key:texture,frame:facingRow(facing)*action.frames+index,duration:(ticks-1)*1000/60})),frameRate:60,repeat:0});
   }
  }
 }
}
