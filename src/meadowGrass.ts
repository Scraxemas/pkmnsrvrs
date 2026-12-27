import type Phaser from 'phaser';
import {forestHash,ForestRng} from './forestPlan';
import {opaqueGrassBladeColumn} from './grassOcclusion';
import {NEAREST_PIXEL_FILTER} from './pixelFiltering';

export const MEADOW='meadow-grass';
export const GRASS_ANCHOR=36/42;
const width=46,height=42,variants=16;
const palettes=[
 ['#174438','#236847','#34894c','#57ae56','#8fcd63','#cce37c'],
 ['#143e38','#226347','#317d49','#4f9b4c','#78b955','#b5d96b'],
 ['#154438','#226a49','#318857','#47a95f','#7fca78','#bde484'],
];

export function meadowPatch(seed:number,x:number,y:number){
 const h=forestHash(seed,x,y,0x385c);
 return {frame:h%variants,flip:!!(h&16),dx:((h>>6)&7)-3,dy:((h>>10)&7)-3};
}

// Draw overlapping fans of leaves. Every horizontal run is integral so tips
// stay sharp even as the whole clump bends under the player.
function paintFan(ctx:CanvasRenderingContext2D,rng:ForestRng,colors:string[],front:boolean){
 for(let i=0;i<(front?14:29);i++){
  const root=10+rng.int(26),base=front?32+rng.int(4):26+rng.int(8);
  const length=front?7+rng.int(11):14+rng.int(12);
  const lean=Math.max(-root+2,Math.min(width-root-3,(root-23)*.56+rng.int(21)-10));
  const curve=rng.int(9)-4,bright=rng.int(2);
  for(let row=0;row<length;row++){
   const t=row/length,mid=Math.round(root+lean*t*t+curve*4*t*(1-t));
   const radius=Math.round(Math.sin(Math.PI*(.17+.83*t))*(front?2:2.7));
   const y=base-row;
   ctx.fillStyle=colors[0];ctx.fillRect(mid-radius,y,2*radius+1,1);
   if(radius>0){
    ctx.fillStyle=colors[t<.32?1:2+bright];ctx.fillRect(mid-radius,y,2*radius,1);
    ctx.fillStyle=colors[t<.34?2:t<.7?3+bright:4+bright];ctx.fillRect(mid-radius,y,1,1);
   }else if(t>.88){ctx.fillStyle=colors[4+bright];ctx.fillRect(mid,y,1,1);}
  }
 }
}

/** Each pose has a solid back, a translucent front and two opaque foreground
 * blades. All poses share an atlas, including the baked ground contact. */
export function prepareMeadow(scene:Phaser.Scene){
 if(scene.textures.exists(MEADOW))return;
 const sheet=scene.textures.createCanvas(MEADOW,width*variants,height*3);
 if(!sheet)return;
 const ctx=sheet.context;
 for(let i=0;i<variants;i++){
  const rng=new ForestRng(forestHash(711,i,0)),colors=palettes[i%palettes.length];
  const left=i*width;
  for(let row=0;row<3;row++)sheet.add(row*variants+i,0,left,height*row,width,height);
  ctx.save();ctx.translate(left,0);
  ctx.fillStyle='rgba(12,51,37,.3)';
  for(let y=-5;y<=5;y++){
   const size=Math.round(Math.sqrt(1-y*y/32)*21);
   ctx.fillRect(23-size,33+y,2*size,1);
  }
  paintFan(ctx,rng,colors,false);
  if(i%4===2){
   const x=12+rng.int(20),y=10+rng.int(8);
   ctx.fillStyle=colors[2];ctx.fillRect(x,y,1,13);
   ctx.fillStyle=i===6?'#ffb494':'#fff1a5';
   ctx.fillRect(x-2,y,5,1);ctx.fillRect(x-1,y-1,3,3);
   ctx.fillStyle='#f0a84d';ctx.fillRect(x,y,1,1);
  }
  ctx.translate(0,height);paintFan(ctx,rng,colors,true);ctx.restore();
  for(let col=0;col<width;col++)if(opaqueGrassBladeColumn(col,width)){
   ctx.drawImage(sheet.canvas,left+col,height,1,height,left+col,height*2,1,height);
  }
 }
 sheet.refresh().setFilter(NEAREST_PIXEL_FILTER);
}
export function grassImages(scene:Phaser.Scene,seed:number,x:number,y:number,cx:number,cy:number){
 prepareMeadow(scene);
 const {frame,flip,dx,dy}=meadowPatch(seed,cx,cy);
 const layer=(index:number)=>scene.add.image(x+dx,y+dy,MEADOW,index*variants+frame)
  .setFlipX(flip).setOrigin(.5,GRASS_ANCHOR).setData('grass',true);
 return {back:layer(0),front:layer(1),blades:layer(2)};
}
