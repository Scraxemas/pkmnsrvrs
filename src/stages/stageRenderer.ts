import Phaser from 'phaser';
import {TERRAIN} from '../terrain';
import {forestHash} from '../forestPlan';
import type {StageMap} from '../worldgen';
import {STAGE_PROPS,STAGE_PROP_ATLAS,type StagePropId} from './propAtlas';
import {STAGE_THEMES,type FloorStyle,type Rgb,type StageTheme,type StageThemeId} from './themes';
import {zoneLive,type StageZone} from './layout';

/**
 * Draws v0.9.0 stages. Ground is baked one page at a time into a canvas texture at 16 texels per tile and shown
 * at 2x, like the forest's ground pages; props come from one code-authored atlas. Purely presentational.
 */
const T=16,PROP_KEY='stage-props';
export const preloadStageArt=(scene:Phaser.Scene)=>{if(!scene.textures.exists(PROP_KEY))scene.load.image(PROP_KEY,STAGE_PROP_ATLAS);};
function propFrame(scene:Phaser.Scene,id:StagePropId){const texture=scene.textures.get(PROP_KEY);if(!texture.has(id)){const p=STAGE_PROPS[id];texture.add(id,0,p.x,p.y,p.w,p.h);}return id;}
const mix=(a:Rgb,b:Rgb,t:number):Rgb=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
const scale=(c:Rgb,f:number):Rgb=>[c[0]*f,c[1]*f,c[2]*f];

/** One floor texel. (tx,ty) is the tile, (x,y) the texel inside it, h a per-texel hash in 0..1, g a per-tile hash. */
function floorTexel(style:FloorStyle,tx:number,ty:number,x:number,y:number,h:number,g:number):Rgb{
 const {base,light,dark}=style;
 switch(style.pattern){
  case'tile':return x===15||y===15?dark:x===0||y===0?light:h>.97?dark:base;
  case'checker':{const on=(tx+ty)&1;return x===15||y===15?scale(dark,.9):on?mix(base,dark,.55):h>.985?light:base;}
  case'plank':{const row=y>>2,seam=(row*5+tx*3+((ty*7)&3))%16;return (y&3)===3?dark:x===seam?dark:h>.9?mix(base,dark,.4):(row+ty)&1?mix(base,light,.35):base;}
  case'carpet':return ((x+y)&1)?mix(base,dark,.22):h>.96?light:base;
  case'mat':return x===15||y===15?dark:(y&1)?mix(base,dark,.25):h>.95?light:base;
  case'metal':return x===15||y===15?dark:x===0||y===0?light:((x===2||x===13)&&(y===2||y===13))?dark:h>.975?mix(base,light,.6):base;
  case'sand':return h>.955?dark:h<.05?light:((x+(y>>1)+Math.floor(g*8))&7)===0?mix(base,dark,.3):base;
  case'grass':return h>.94?dark:h<.07?light:((x*3+y*5+Math.floor(g*16))&15)===0?light:base;
  case'ash':return h>.9?dark:h<.03?light:base;
  case'snow':return h>.95?mix(base,dark,.7):h<.08?[255,255,255]:base;
  default:{const crack=g>.82&&Math.abs(x-y+Math.floor(g*40)%9-4)<1&&x>3&&x<13;return crack?dark:h>.93?dark:h<.08?light:h>.6&&h<.64?mix(base,dark,.45):base;}
 }
}
export class StageGroundRenderer {
 private readonly theme:StageTheme;
 constructor(private readonly scene:Phaser.Scene,private readonly layer:Phaser.GameObjects.Layer,private readonly map:StageMap){
  this.theme=STAGE_THEMES[(map.theme as StageThemeId)]??STAGE_THEMES.cave;scene.cameras.main.setBackgroundColor(this.theme.background);
 }
 renderPage(cx:number,cy:number,cells:number):Phaser.GameObjects.GameObject[]{
  const map=this.map,{cols,rows,cells:grid,tileSize}=map.terrain,res=cells*T,key=`stage-ground-${cx},${cy}`,seed=map.seed,theme=this.theme;
  if(this.scene.textures.exists(key))this.scene.textures.remove(key);
  const texture=this.scene.textures.createCanvas(key,res,res);if(!texture)return[];
  const ctx=texture.getContext(),pixels=ctx.createImageData(res,res),data=pixels.data,wall=theme.wall,liquid=theme.liquid;
  const at=(x:number,y:number)=>x<0||y<0||x>=cols||y>=rows?-1:grid[y*cols+x],isWall=(v:number)=>v===TERRAIN.cliff,isLiquid=(v:number)=>v===TERRAIN.water;
  for(let ly=0;ly<cells;ly++)for(let lx=0;lx<cells;lx++){
   const tx=cx*cells+lx,ty=cy*cells+ly,value=at(tx,ty),north=at(tx,ty-1),south=at(tx,ty+1),west=at(tx-1,ty),east=at(tx+1,ty),g=forestHash(seed,tx,ty,0x61)/4294967295;
   for(let y=0;y<T;y++)for(let x=0;x<T;x++){
    const h=forestHash(seed,tx*T+x,ty*T+y,0x7e)/4294967295;let c:Rgb;
    if(value===-1){c=scale(wall.top,.5);}
    else if(isWall(value)){
     // Walls are a lit top with a darker south face wherever floor or liquid lies below them.
     if(south!==-1&&!isWall(south)&&y>=6)c=y===6?wall.edge:scale(wall.face,1-(y-6)*.035-((x+tx*3)%8===0?.12:0));
     else c=(north!==-1&&!isWall(north)&&y===0)||(west!==-1&&!isWall(west)&&x===0)||(east!==-1&&!isWall(east)&&x===15)?wall.edge:h>.93?scale(wall.top,.86):h<.06?scale(wall.top,1.1):wall.top;
    }else if(isLiquid(value)){
     const wave=((x+tx*T+Math.floor(Math.sin((y+ty*T)*.4)*2.5)+(ty*T+y)*3)%23);
     c=liquid.kind==='void'?(h>.992?[190,180,255]:h>.6?liquid.base:liquid.dark):wave<3&&((y+ty*T)%6<2)?liquid.light:h>.9?liquid.dark:liquid.base;
     if(liquid.kind==='lava'&&h<.1)c=[255,214,110];
     // The bank: a dark lip under any floor to the north, a soft edge beside floor to the west or east.
     if(north!==-1&&!isLiquid(north)&&y<5)c=y<3?scale(isWall(north)?wall.face:theme.floor.dark,.62):mix(c,liquid.dark,.6);
     else if((west!==-1&&!isLiquid(west)&&x<2)||(east!==-1&&!isLiquid(east)&&x>13)||(south!==-1&&!isLiquid(south)&&y>13))c=mix(c,liquid.light,.5);
    }else{
     c=floorTexel(value===TERRAIN.path?theme.alt:theme.floor,tx,ty,x,y,h,g);
     if(value===TERRAIN.tallGrass)c=mix(c,theme.floor.dark,.35);
     // Contact shadow under a wall to the north; a light lip beside liquid.
     if(isWall(north)&&y<4)c=scale(c,.62+y*.08);
     if(isWall(west)&&x<2)c=scale(c,.84);
    }
    const o=((ly*T+y)*res+lx*T+x)*4;data[o]=c[0];data[o+1]=c[1];data[o+2]=c[2];data[o+3]=255;
   }
  }
  ctx.putImageData(pixels,0,0);
  const left=cx*cells*tileSize,top=cy*cells*tileSize,size=cells*tileSize,k=T/tileSize;
  // Points of interest are inlaid in the floor; props cast a soft contact shadow.
  for(const landmark of map.landmarks){const x=(landmark.x-left)*k,y=(landmark.y-top)*k;if(x<-24||y<-24||x>res+24||y>res+24)continue;
   ctx.strokeStyle='rgba(255,244,190,.75)';ctx.lineWidth=1;for(const r of [18,13])  {ctx.beginPath();ctx.ellipse(Math.round(x)+.5,Math.round(y)+.5,r,r*.8,0,0,Math.PI*2);ctx.stroke();}
   ctx.fillStyle='rgba(255,244,190,.8)';for(let i=0;i<8;i++){const a=i*Math.PI/4;ctx.fillRect(Math.round(x+Math.cos(a)*15.5),Math.round(y+Math.sin(a)*12.4),1,1);}ctx.fillRect(Math.round(x)-1,Math.round(y)-1,3,3);}
  ctx.fillStyle='rgba(0,0,0,.24)';
  for(const d of map.decorations){const x=(d.x-left)*k,y=(d.y-top)*k;if(x<-16||y<-16||x>res+16||y>res+16)continue;const p=STAGE_PROPS[d.id.slice(5) as StagePropId];if(!p)continue;ctx.beginPath();ctx.ellipse(Math.round(x),Math.round(y),p.w*.5,Math.max(2,p.w*.2),0,0,Math.PI*2);ctx.fill();}
  texture.refresh();
  const image=this.scene.add.image(left+size/2,top+size/2,key).setDisplaySize(size,size).setDepth(0).setName('ground-page-'+cx+','+cy).setData('groundPage',cx+','+cy);
  image.texture.setFilter(Phaser.Textures.FilterMode.NEAREST);this.layer.add(image);
  image.once('destroy',()=>{if(this.scene.textures.exists(key))this.scene.textures.remove(key);});
  return[image];
 }
 /** Props whose foot lies on this page, depth-sorted by their foot like every other world object. */
 renderProps(cx:number,cy:number,pageSize:number,layer:Phaser.GameObjects.Layer):Phaser.GameObjects.GameObject[]{
  const out:Phaser.GameObjects.GameObject[]=[];
  for(const d of this.map.decorations){if(Math.floor(d.x/pageSize)!==cx||Math.floor(d.y/pageSize)!==cy)continue;const id=d.id.slice(5) as StagePropId;if(!STAGE_PROPS[id])continue;
   const image=this.scene.add.image(Math.round(d.x),Math.round(d.y)+4,PROP_KEY,propFrame(this.scene,id)).setOrigin(.5,1).setScale(2).setDepth(d.y).setData('mapProp',d.id);layer.add(image);out.push(image);}
  return out;
 }
}
const ZONE_COLOUR:Record<StageZone['kind'],number>={burn:0xff7a2c,slow:0x7ad8ff,pulse:0xffe45c};
/** Environmental zones: always visible on the floor, and unmistakably brighter while a pulse zone is live. */
export function drawStageZones(g:Phaser.GameObjects.Graphics,map:StageMap,time:number,view:Phaser.Geom.Rectangle,reduced:boolean){
 g.clear();
 for(const zone of map.zones??[]){
  if(zone.x+zone.radius<view.left||zone.x-zone.radius>view.right||zone.y+zone.radius<view.top||zone.y-zone.radius>view.bottom)continue;
  const colour=ZONE_COLOUR[zone.kind],live=zone.kind!=='pulse'||zoneLive(zone,time),warn=zone.kind==='pulse'&&!live?Math.max(0,1-(zone.period-zone.active-time%zone.period)/1.1):0;
  const breathe=reduced?0:Math.sin(time*3+zone.x)*.03;
  g.fillStyle(colour,zone.kind==='pulse'?(live?.42:.07+warn*.16):.2+breathe).fillEllipse(zone.x,zone.y,zone.radius*2,zone.radius*1.7);
  g.lineStyle(2,live?0xffffff:colour,zone.kind==='pulse'?(live?.9:.35+warn*.5):.55).strokeEllipse(zone.x,zone.y,zone.radius*2,zone.radius*1.7);
  if(zone.kind==='pulse'&&warn>0)g.lineStyle(2,0xffffff,.7).strokeEllipse(zone.x,zone.y,zone.radius*2*warn,zone.radius*1.7*warn);
 }
}
