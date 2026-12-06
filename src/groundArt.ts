import {forestHash,forestNoise} from './forestPlan';
import {regionalCanopyDensity} from './forestCanopy';

/**
 * v0.8.0 ground art direction, as pure data. Everything here is a function of the world seed and
 * absolute world coordinates, so any render page (in any streaming order) paints the same forest
 * floor, and neighbouring pages meet without a seam. Nothing here feeds the simulation.
 *
 * The floor is drawn at the FRLG texel size: one texel is 2 world pixels, a 32-unit tile is 16 texels.
 */
export const GROUND_TEXEL=2;
export const TILE_TEXELS=16;
export type Rgb=readonly [number,number,number];

/** Five grass tones around the original FRLG grass (band 0). Each is [base, highlight, dark]. */
export const GRASS_BANDS:readonly (readonly [Rgb,Rgb,Rgb])[]=[
 [[96,184,152],[118,202,172],[56,160,128]],   // -2 deep moss, under the densest canopy
 [[104,192,156],[128,210,178],[60,168,132]],  // -1
 [[112,200,160],[136,216,184],[64,176,136]],  //  0 the shipped FRLG grass
 [[122,204,156],[146,220,178],[76,180,130]],  // +1
 [[134,208,150],[160,224,170],[90,184,122]],  // +2 dry, sun-fed meadow
];
export const BAND_MIN=-2,BAND_MAX=2;

const BAYER=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];
/** Ordered 4x4 dither threshold in [0,1) for a texel; stable for negative coordinates. */
export const bayer=(tx:number,ty:number)=>(BAYER[((ty&3)<<2)|(tx&3)]+.5)/16;

/** Continuous tone in [BAND_MIN, BAND_MAX]: broad regional drift plus a smaller local undulation. */
export function groundToneField(seed:number,x:number,y:number):number{
 // Each octave samples a differently rotated, domain-warped lattice. Quantised value noise on one
 // axis-aligned lattice shows straight, boxy contours; rotating and warping makes them wander.
 const wx=x+(forestNoise(seed,x,y,210,0x6a03)-.5)*190,wy=y+(forestNoise(seed,x,y,210,0x6a04)-.5)*190;
 const a=forestNoise(seed,wx*.829-wy*.559,wx*.559+wy*.829,540,0x6a01);
 const b=forestNoise(seed,wx*.454+wy*.891,-wx*.891+wy*.454,230,0x6a02);
 const c=forestNoise(seed,x*.940-y*.342,x*.342+y*.940,96,0x6a05);
 return Math.max(BAND_MIN,Math.min(BAND_MAX,(.5*a+.33*b+.17*c-.5)*7.2));
}
/**
 * Quantises a tone to a band. Only the middle of each step is dithered, so regions read as flat
 * pixel-art colour with a short ordered-dither transition instead of a gradient or a hard edge.
 */
export function toneBand(tone:number,tx:number,ty:number):number{
 const q=Math.floor(tone),frac=tone-q,threshold=.5+(bayer(tx,ty)-.5)*.34;
 return Math.max(BAND_MIN,Math.min(BAND_MAX,frac>threshold?q+1:q));
}
export const bandPalette=(band:number)=>GRASS_BANDS[band-BAND_MIN];

export type GroundDetailKind='tuftA'|'tuftB'|'blades'|'leafA'|'leafB'|'leafC'|'pebble'|'pebbles'|'clover'|'twig'|'budPink'|'budWhite'|'budYellow'|'mushroomRed'|'mushroomBrown';
export interface GroundDetail {kind:GroundDetailKind;tx:number;ty:number;}

/** Texel maps. 'h'/'d' take the local grass band's highlight/dark; other letters are fixed colours. */
export const GROUND_DETAIL_SPRITES:Readonly<Record<GroundDetailKind,readonly string[]>>={
 tuftA:['d.d.d','.ddd.'],tuftB:['h..h','.hh.'],blades:['h.d','.h.'],
 leafA:['oo.','boo'],leafB:['.y','yb'],leafC:['b.','ob'],
 pebble:['wg','gG'],pebbles:['wg..','.G.g'],
 clover:['.c.','cCc','.c.'],twig:['B...','bBb.','...b'],
 budPink:['p','d'],budWhite:['W','d'],budYellow:['Y','d'],
 mushroomRed:['.rr.','rwrr','.tt.'],mushroomBrown:['mm','.t'],
};
export const GROUND_DETAIL_COLOURS:Readonly<Record<string,Rgb>>={
 o:[186,168,96],b:[134,124,84],y:[206,196,120],B:[120,80,48],
 g:[150,160,150],G:[108,120,116],w:[226,232,222],
 c:[72,168,120],C:[52,148,108],
 p:[240,160,190],W:[244,244,232],Y:[248,216,96],
 r:[208,72,64],t:[224,200,160],m:[176,128,88],
};

const unit=(n:number)=>n/4294967295;
function pick(seed:number,cx:number,cy:number,salt:number,band:number,density:number):GroundDetailKind{
 const r=unit(forestHash(seed,cx,cy,salt)),v=forestHash(seed,cx,cy,salt^0x51)%3;
 // Leaf litter and mushrooms gather under dense canopy and on mossy ground; clover and buds prefer
 // the brighter meadow. The weights shift with the region, so areas read differently.
 const litter=.03+.13*density+(band<0?.04:0),meadow=band>0?.2:.07,fungi=band<0&&density>.55?.05:.008;
 let t=r;
 if((t-=litter)<0)return(['leafA','leafB','leafC'] as const)[v];
 if((t-=meadow)<0)return v===0?'clover':(['budPink','budWhite','budYellow'] as const)[forestHash(seed,cx,cy,salt^0x77)%3];
 if((t-=fungi)<0)return v===0?'mushroomRed':'mushroomBrown';
 if((t-=.09)<0)return v===0?'pebbles':'pebble';
 if((t-=.05)<0)return'twig';
 return(['tuftA','tuftB','blades'] as const)[v];
}
/**
 * Small ground details for one 32-unit cell. A cell holds zero, one or two; each stays wholly inside
 * its own cell, so no detail is ever cut by a page edge.
 */
export function groundCellDetails(seed:number,cellX:number,cellY:number):GroundDetail[]{
 const x=cellX*32+16,y=cellY*32+16,density=regionalCanopyDensity(seed,x,y),band=Math.round(groundToneField(seed,x,y)),out:GroundDetail[]=[];
 for(let slot=0;slot<2;slot++){
  const h=forestHash(seed,cellX,cellY,0x9d10+slot*0x101);
  if(unit(h)>(slot===0?.36:.1))continue;
  const kind=pick(seed,cellX,cellY,0x3b70+slot*0x211,band,density),sprite=GROUND_DETAIL_SPRITES[kind],w=sprite[0].length,hgt=sprite.length;
  out.push({kind,tx:(h>>>8)%(TILE_TEXELS-w+1),ty:(h>>>16)%(TILE_TEXELS-hgt+1)});
 }
 return out;
}
/** Which of four mirrored variants of the grass tile a cell uses, and whether it keeps its tufts. */
export function grassCellVariant(seed:number,cellX:number,cellY:number){
 const h=forestHash(seed,cellX,cellY,0x17e3);
 return{flipX:!!(h&1),flipY:!!(h&2),tufts:(h>>>4)%100<62};
}

/**
 * Organic blob membership: 1 inside, 0 outside, with a wobbling outline. Used for trodden earth,
 * leaf-litter rings and flattened grass around landmarks.
 */
export function organicBlob(seed:number,cx:number,cy:number,radius:number,x:number,y:number,squash=.72):number{
 const dx=x-cx,dy=(y-cy)/squash,d=Math.hypot(dx,dy);
 if(d>radius*1.35)return 0;
 const wobble=(forestNoise(seed,x,y,46,0x2f1b)-.5)*radius*.42+(forestNoise(seed,x,y,19,0x2f1c)-.5)*radius*.16;
 return d+wobble<radius?1:0;
}

/** Ground contact shadow for a prop: a flat ellipse in world units, centred on its ground contact. */
export interface ContactShadow {x:number;y:number;rx:number;ry:number;}
export function decorationShadow(id:string,x:number,y:number,radius:number):ContactShadow|null{
 switch(id){
  case'tree':return{x,y:y-2,rx:34,ry:13};
  case'sapling':return{x,y:y-1,rx:13,ry:5};
  case'bush':return{x,y:y-1,rx:17,ry:6};
  case'rock':case'landRock':return radius>28?{x,y:y-2,rx:25,ry:9}:{x,y:y-1,rx:15,ry:6};
  case'campLog':return{x,y:y-1,rx:27,ry:7};
  case'tent':return{x,y:y-3,rx:46,ry:13};
  case'supplies':return{x,y:y-1,rx:16,ry:6};
  case'reeds':return{x,y,rx:11,ry:4};
  case'flowerWhite':case'flowerPink':case'flowerYellow':return{x,y,rx:9,ry:3};
  default:return null;
 }
}
