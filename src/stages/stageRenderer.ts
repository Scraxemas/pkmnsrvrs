import Phaser from 'phaser';
import {paintStageSurface,STAGE_TEXELS as T} from './stageSurface';
import {dressStage} from './stageDressing';
import type {StageMap} from '../worldgen';
import {STAGE_PROPS,STAGE_PROP_ATLAS,type StagePropId} from './propAtlas';
import {STAGE_THEMES,type StageTheme,type StageThemeId} from './themes';
import {zoneLive,type StageZone} from './layout';

/**
 * Draws v0.9.0 stages. Ground is baked one page at a time into a canvas texture at 16 texels per tile and shown
 * at 2x, like the forest's ground pages; props come from one code-authored atlas. Purely presentational.
 */
const PROP_KEY='stage-props';
export const preloadStageArt=(scene:Phaser.Scene)=>{if(!scene.textures.exists(PROP_KEY))scene.load.image(PROP_KEY,STAGE_PROP_ATLAS);};
function propFrame(scene:Phaser.Scene,id:StagePropId){const texture=scene.textures.get(PROP_KEY);if(!texture.has(id)){const p=STAGE_PROPS[id];texture.add(id,0,p.x,p.y,p.w,p.h);}return id;}
export class StageGroundRenderer {
 private readonly theme:StageTheme;
 constructor(private readonly scene:Phaser.Scene,private readonly layer:Phaser.GameObjects.Layer,private readonly map:StageMap){
  this.theme=STAGE_THEMES[(map.theme as StageThemeId)]??STAGE_THEMES.cave;scene.cameras.main.setBackgroundColor(this.theme.background);
 }
 renderPage(cx:number,cy:number,cells:number):Phaser.GameObjects.GameObject[]{
  const map=this.map,{tileSize}=map.terrain,res=cells*T,key=`stage-ground-${cx},${cy}`;
  if(this.scene.textures.exists(key))this.scene.textures.remove(key);
  const texture=this.scene.textures.createCanvas(key,res,res);if(!texture)return[];
  const ctx=texture.getContext(),pixels=ctx.createImageData(res,res);
  const left=cx*cells*tileSize,top=cy*cells*tileSize,size=cells*tileSize;
  paintStageSurface(map,cx*res,cy*res,res,pixels.data);
  ctx.putImageData(pixels,0,0);
  dressStage(ctx,map,this.theme,cx*res,cy*res,res);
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
   const image=this.scene.add.image(Math.round(d.x),Math.round(d.y)+4,PROP_KEY,propFrame(this.scene,id)).setOrigin(.5,1).setScale(2).setDepth(d.y).setData('mapProp',d.id);
   image.texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
   image.setTint(0xfff9ea,0xf5f6ff,0xe3e2f4,0xcecced);
   layer.add(image);out.push(image);}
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
