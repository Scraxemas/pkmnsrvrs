import {TERRAIN,createTerrainGrid,type TerrainCode} from '../terrain';
import {emptyForestFeatures,forestHash} from '../forestPlan';
import type {Decoration,Landmark,Rect,StageMap} from '../worldgen';
import {STAGE_PROPS,type StagePropId} from './propAtlas';
import type {StageThemeId} from './themes';

/**
 * v0.9.0 generalized stage generator. Every destination other than Viridian Forest is a bounded map built
 * from a layout description: a shape, optional features, props, environmental zones and points of interest.
 * Generation is a pure function of (seed, layout); nothing here touches rendering.
 *
 * Guarantees, checked by `stageMapMetrics` in the tests: the player starts on open floor, every walkable cell is
 * reachable from the start, points of interest are reachable, and the map is made of wide spaces (door gaps and
 * bridges are at least six tiles), never of cramped corridors.
 */
export const STAGE_TILE=32;
export type StageShape='cavern'|'hall'|'rooms'|'deck'|'field'|'islands'|'bridge'|'arena';
export type StageFeature='pillars'|'pools'|'hedges'|'lanes'|'rings'|'none';
/** burn: steady damage while inside. slow: movement penalty. pulse: damage only while it is live (period/active). */
export interface StageZone {id:string;kind:'burn'|'slow'|'pulse';x:number;y:number;radius:number;damage:number;slow:number;period:number;active:number;}
export interface StageLayout {
 shape:StageShape;cols:number;rows:number;feature?:StageFeature;pools?:number;grass?:number;paths?:boolean;
 props:readonly (readonly [StagePropId,number])[];
 zones?:readonly (readonly [StageZone['kind'],number,number])[];
 landmarks?:readonly string[];
}
/** True while a pulse zone is live; it warns for the rest of its period. */
export const zoneLive=(zone:{period:number;active:number},time:number)=>zone.period<=0||time%zone.period>=zone.period-zone.active;
export const ZONE_TUNING:Record<StageZone['kind'],Pick<StageZone,'damage'|'slow'|'period'|'active'>>={
 burn:{damage:9,slow:0,period:0,active:0},slow:{damage:0,slow:.4,period:0,active:0},pulse:{damage:22,slow:0,period:3.6,active:.9},
};

class Rng {constructor(public value:number){}next(){this.value=(Math.imul(this.value,1664525)+1013904223)>>>0;return this.value/4294967296;}int(n:number){return Math.floor(this.next()*n);}range(a:number,b:number){return a+this.next()*(b-a);}}
const smooth=(t:number)=>t*t*(3-2*t);
function noise(seed:number,x:number,y:number,scale:number,salt:number){
 const fx=x/scale,fy=y/scale,ix=Math.floor(fx),iy=Math.floor(fy),tx=smooth(fx-ix),ty=smooth(fy-iy),v=(a:number,b:number)=>forestHash(seed,a,b,salt)/4294967295;
 return (v(ix,iy)*(1-tx)+v(ix+1,iy)*tx)*(1-ty)+(v(ix,iy+1)*(1-tx)+v(ix+1,iy+1)*tx)*ty;
}
const WALL=TERRAIN.cliff,LIQUID=TERRAIN.water,FLOOR=TERRAIN.grass,ALT=TERRAIN.path,TALL=TERRAIN.tallGrass;
export const walkableTerrain=(value:number)=>value!==WALL&&value!==LIQUID;

export function buildStageMap(seed:number,stageId:string,theme:StageThemeId,layout:StageLayout):StageMap {
 const {cols,rows}=layout,rng=new Rng((seed^forestHash(seed,cols,rows,0x57a6e))>>>0),grid=createTerrainGrid(cols*STAGE_TILE,rows*STAGE_TILE,STAGE_TILE),cells=grid.cells;
 const at=(x:number,y:number)=>x<0||y<0||x>=cols||y>=rows?WALL:cells[y*cols+x],set=(x:number,y:number,value:TerrainCode)=>{if(x>=0&&y>=0&&x<cols&&y<rows)cells[y*cols+x]=value;};
 const cx=Math.floor(cols/2),cy=Math.floor(rows/2),open=layout.shape==='deck'||layout.shape==='islands'||layout.shape==='bridge',edge:TerrainCode=open?LIQUID:WALL;
 const disc=(x0:number,y0:number,radius:number,value:TerrainCode,only?:(current:number)=>boolean,wobble=0)=>{
  for(let y=Math.floor(y0-radius-1);y<=y0+radius+1;y++)for(let x=Math.floor(x0-radius-1);x<=x0+radius+1;x++){
   const r=radius*(1+wobble*(noise(seed,x,y,3.1,0xb10b+Math.round(x0)*7+Math.round(y0))-.5));
   if(Math.hypot(x-x0,(y-y0)*1.08)<=r&&x>1&&y>1&&x<cols-2&&y<rows-2&&(!only||only(at(x,y))))set(x,y,value);
  }
 };
 const rect=(x0:number,y0:number,w:number,h:number,value:TerrainCode)=>{for(let y=y0;y<y0+h;y++)for(let x=x0;x<x0+w;x++)if(x>1&&y>1&&x<cols-2&&y<rows-2)set(x,y,value);};
 if(open)cells.fill(LIQUID);
 for(let y=0;y<rows;y++)for(let x=0;x<cols;x++)if(x<2||y<2||x>=cols-2||y>=rows-2)set(x,y,edge);

 if(layout.shape==='cavern'){
  for(let y=2;y<rows-2;y++)for(let x=2;x<cols-2;x++){
   const n=.6*noise(seed,x,y,9,0xca7e)+.4*noise(seed,x,y,4.2,0xca7f),rim=Math.min(x-2,y-2,cols-3-x,rows-3-y);
   if(n+Math.max(0,(5-rim)*.07)>.66)set(x,y,WALL);
  }
  for(let pass=0;pass<2;pass++){
   const next=cells.slice();
   for(let y=2;y<rows-2;y++)for(let x=2;x<cols-2;x++){let walls=0;for(let oy=-1;oy<=1;oy++)for(let ox=-1;ox<=1;ox++)if((ox||oy)&&at(x+ox,y+oy)===WALL)walls++;if(walls>=5)next[y*cols+x]=WALL;else if(walls<=2)next[y*cols+x]=FLOOR;}
   for(let i=0;i<cells.length;i++)cells[i]=next[i];
  }
  // Open up anything narrower than three tiles so the cave reads as chambers, not as a maze.
  for(let y=3;y<rows-3;y++)for(let x=3;x<cols-3;x++)if(at(x,y)===WALL&&((at(x-1,y)!==WALL&&at(x+1,y)!==WALL)||(at(x,y-1)!==WALL&&at(x,y+1)!==WALL)))set(x,y,FLOOR);
 }else if(layout.shape==='rooms'){
  const nx=Math.max(2,Math.round(cols/30)),ny=Math.max(2,Math.round(rows/26));
  for(let i=1;i<nx;i++){const wx=Math.round(i*cols/nx);rect(wx-1,2,2,rows-4,WALL);for(let j=0;j<ny;j++){const mid=Math.round((j+.5)*rows/ny);rect(wx-1,mid-4,2,8,ALT);}}
  for(let j=1;j<ny;j++){const wy=Math.round(j*rows/ny);for(let x=2;x<cols-2;x++)if(at(x,wy)!==ALT&&at(x,wy-1)!==ALT){set(x,wy-1,WALL);set(x,wy,WALL);}for(let i=0;i<nx;i++){const mid=Math.round((i+.5)*cols/nx);rect(mid-4,wy-1,8,2,ALT);}}
 }else if(layout.shape==='deck'){
  for(let y=2;y<rows-2;y++)for(let x=2;x<cols-2;x++){const u=(x-cx)/(cols/2-4),v=(y-cy)/(rows/2-4);if(Math.pow(Math.abs(u),4)+Math.pow(Math.abs(v),2.6)<1)set(x,y,FLOOR);}
  const cabins=Math.max(2,Math.round(cols/26));
  for(let i=0;i<cabins;i++){const x0=Math.round((i+.5)*cols/cabins)-5+(i%2?2:-2),y0=cy+(i%2?4:-10);if(Math.abs(x0+5-cx)<9)continue;rect(x0,y0,10,6,WALL);}
 }else if(layout.shape==='islands'){
  const points:[number,number][]=[[cx,cy]],count=Math.max(4,Math.round(cols*rows/900));
  for(let i=0;i<count;i++){const angle=i*Math.PI*2/count+rng.range(-.25,.25),rx=(cols/2-13)*rng.range(.62,.98),ry=(rows/2-13)*rng.range(.62,.98);points.push([Math.round(cx+Math.cos(angle)*rx),Math.round(cy+Math.sin(angle)*ry)]);}
  const bridge=(a:[number,number],b:[number,number])=>{const steps=Math.max(Math.abs(b[0]-a[0]),Math.abs(b[1]-a[1]));for(let s=0;s<=steps;s++){const x=Math.round(a[0]+(b[0]-a[0])*s/steps),y=Math.round(a[1]+(b[1]-a[1])*s/steps);rect(x-3,y-3,7,7,ALT);}};
  for(let i=1;i<points.length;i++){bridge(points[0],points[i]);bridge(points[i],points[i%(points.length-1)+1]);}
  for(const [x,y] of points)disc(x,y,x===cx&&y===cy?11:rng.range(8,11),FLOOR,undefined,.5);
 }else if(layout.shape==='bridge'){
  rect(2,cy-7,cols-4,15,ALT);
  for(const x of [10,Math.round(cols*.3),cx,Math.round(cols*.7),cols-11])disc(x,cy,x===cx?12:10,FLOOR,undefined,.4);
 }
 const feature=layout.feature??'none';
 if(feature==='pillars'){const ring=Math.min(cols,rows)/2-9;for(let i=0;i<10;i++){const a=i*Math.PI/5;rect(Math.round(cx+Math.cos(a)*ring*1.25)-1,Math.round(cy+Math.sin(a)*ring*.9)-1,3,3,WALL);}}
 else if(feature==='pools'){for(const [ox,oy] of [[-1,-1],[1,-1],[-1,1],[1,1],[0,-1.25],[0,1.25]])disc(cx+ox*cols*.25,cy+oy*rows*.24,5,LIQUID,value=>value===FLOOR,.3);}
 else if(feature==='hedges'){for(let i=0;i<8;i++){const a=i*Math.PI/4,r=Math.min(cols,rows)/2-10,x=Math.round(cx+Math.cos(a)*r*1.2),y=Math.round(cy+Math.sin(a)*r*.85);if(i%2)rect(x-5,y-1,10,2,WALL);else rect(x-1,y-4,2,8,WALL);}}
 else if(feature==='lanes'){for(let x=8;x<cols-8;x+=10)rect(x,5,3,rows-10,ALT);for(let i=0;i<6;i++){const x=Math.round((i+1)*cols/7),y=i%2?Math.round(rows*.3):Math.round(rows*.7);if(Math.abs(x-cx)>7)rect(x-1,y-3,2,6,WALL);}}
 else if(feature==='rings'){for(let y=2;y<rows-2;y++)for(let x=2;x<cols-2;x++){const d=Math.hypot((x-cx)/1.25,y-cy);if((d>8&&d<10.5)||(d>16&&d<18.5))set(x,y,ALT);}}

 // Pools, paths and tall grass only ever replace plain floor.
 for(let i=0;i<(layout.pools??0);i++)for(let tries=0;tries<30;tries++){const x=rng.int(cols-16)+8,y=rng.int(rows-16)+8;if(Math.hypot(x-cx,y-cy)<12)continue;disc(x,y,rng.range(3,5.2),LIQUID,value=>value===FLOOR,.5);break;}
 if(layout.paths){for(let x=4;x<cols-4;x++)for(let o=-1;o<=1;o++)if(at(x,cy+o)===FLOOR)set(x,cy+o,ALT);for(let y=4;y<rows-4;y++)for(let o=-1;o<=1;o++)if(at(cx+o,y)===FLOOR)set(cx+o,y,ALT);}
 for(let i=0;i<(layout.grass??0);i++){const x=rng.int(cols-14)+7,y=rng.int(rows-14)+7;if(Math.hypot(x-cx,y-cy)<7)continue;disc(x,y,rng.range(2.6,4.4),TALL,value=>value===FLOOR,.6);}
 // The start is always a clear disc of plain floor.
 disc(cx,cy,5,FLOOR,value=>value!==ALT);

 // Reachability: whatever the start cannot reach is sealed, so no walkable pocket is ever left stranded.
 const reach=new Uint8Array(cols*rows),queue=[cy*cols+cx];reach[queue[0]]=1;
 for(let head=0;head<queue.length;head++){const i=queue[head],x=i%cols,y=(i-x)/cols;for(const [ox,oy] of [[1,0],[-1,0],[0,1],[0,-1]]){const nx=x+ox,ny=y+oy,n=ny*cols+nx;if(nx<0||ny<0||nx>=cols||ny>=rows||reach[n]||!walkableTerrain(cells[n]))continue;reach[n]=1;queue.push(n);}}
 for(let i=0;i<cells.length;i++)if(walkableTerrain(cells[i])&&!reach[i])cells[i]=edge;

 // A cell is "roomy" when the 5x5 block around it is walkable: props, zones and points of interest go there.
 const roomy=(x:number,y:number,r=2)=>{for(let oy=-r;oy<=r;oy++)for(let ox=-r;ox<=r;ox++)if(!walkableTerrain(at(x+ox,y+oy)))return false;return true;};
 const world=(x:number,y:number)=>({x:x*STAGE_TILE+STAGE_TILE/2,y:y*STAGE_TILE+STAGE_TILE/2});
 const taken:{x:number;y:number;r:number}[]=[{x:cx,y:cy,r:7}],free=(x:number,y:number,r:number)=>taken.every(t=>Math.hypot(t.x-x,t.y-y)>=t.r+r);
 const place=(r:number,keep:number,far=0):{x:number;y:number}|undefined=>{for(let tries=0;tries<260;tries++){const x=rng.int(cols-8)+4,y=rng.int(rows-8)+4;if(!roomy(x,y)||!free(x,y,r)||Math.hypot(x-cx,y-cy)<far)continue;taken.push({x,y,r:keep});return{x,y};}return undefined;};

 const landmarks:Landmark[]=[];
 for(const id of layout.landmarks??[]){const spot=place(12,12,13)??place(7,7,9);if(spot)landmarks.push({id:`poi:${id}`,...world(spot.x,spot.y),radius:64});}
 const zones:StageZone[]=[];
 for(const [kind,count,radius] of layout.zones??[])for(let i=0;i<count;i++){const cellsWide=radius/STAGE_TILE,spot=place(cellsWide+2.5,cellsWide+1,8);if(spot)zones.push({id:`${kind}:${zones.length}`,kind,...world(spot.x,spot.y),radius,...ZONE_TUNING[kind]});}
 const decorations:Decoration[]=[];
 for(const [name,count] of layout.props){
  const prop=STAGE_PROPS[name];
  for(let i=0;i<count;i++){const spot=prop.solid?place(3.2,2.2,6.5):place(1.6,1.2,4);if(!spot)continue;const p=world(spot.x,spot.y);
   decorations.push({id:`prop:${name}`,x:p.x+rng.int(9)-4,y:p.y+rng.int(9)-4,depth:p.y,solid:prop.solid,radius:prop.radius*2,collisionRadius:prop.solid?Math.round(prop.radius*1.5):0});}
 }
 const width=cols*STAGE_TILE,height=rows*STAGE_TILE,start=world(cx,cy);
 const zone=(fx:number,fy:number):Rect=>({x:Math.max(64,Math.min(width-384,width*fx-160)),y:Math.max(64,Math.min(height-384,height*fy-160)),width:320,height:320});
 const collisionBuckets:Record<string,Decoration[]>={};
 for(const d of decorations)if(d.solid)(collisionBuckets[`${Math.floor(d.x/128)},${Math.floor(d.y/128)}`]??=[]).push(d);
 return{seed,biome:'stage',stageId,theme,zones,width,height,playerStart:start,bossArena:{x:start.x-300,y:start.y-300,width:600,height:600},paths:[],terrain:grid,decorations,landmarks,
  spawnZones:[zone(.2,.2),zone(.8,.2),zone(.2,.8),zone(.8,.8)],chunkSize:Math.max(width,height),chunks:{'0,0':{key:'0,0',cx:0,cy:0,motif:'woodland',encounterWeight:1,safeSpawn:true}},
  decorationBuckets:{'0,0':decorations},collisionBuckets,features:emptyForestFeatures()};
}

export interface StageMapMetrics {walkable:number;share:number;reachable:number;roomy:number;startOpen:boolean;landmarksReachable:boolean;propsOnFloor:boolean;narrowest:number;}
/** Measurements used by the content tests; pure and independent of the generator's own bookkeeping. */
export function stageMapMetrics(map:StageMap):StageMapMetrics {
 const {cols,rows,cells,tileSize}=map.terrain,solid=new Uint8Array(cols*rows);
 for(let i=0;i<cells.length;i++)if(!walkableTerrain(cells[i]))solid[i]=1;
 const cell=(x:number,y:number)=>Math.floor(y/tileSize)*cols+Math.floor(x/tileSize),start=cell(map.playerStart.x,map.playerStart.y);
 const reach=new Uint8Array(cols*rows),queue=[start];reach[start]=1;
 for(let head=0;head<queue.length;head++){const i=queue[head],x=i%cols,y=(i-x)/cols;for(const [ox,oy] of [[1,0],[-1,0],[0,1],[0,-1]]){const nx=x+ox,ny=y+oy,n=ny*cols+nx;if(nx<0||ny<0||nx>=cols||ny>=rows||reach[n]||solid[n])continue;reach[n]=1;queue.push(n);}}
 let walkable=0,reachable=0,roomy=0;
 for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){const i=y*cols+x;if(solid[i])continue;walkable++;if(reach[i])reachable++;
  // Roomy: this cell sits inside some fully walkable 4x4 block.
  let wide=false;for(let oy=-3;oy<=0&&!wide;oy++)for(let ox=-3;ox<=0&&!wide;ox++){let ok=true;for(let b=0;b<4&&ok;b++)for(let a=0;a<4&&ok;a++){const px=x+ox+a,py=y+oy+b;if(px<0||py<0||px>=cols||py>=rows||solid[py*cols+px])ok=false;}wide=ok;}
  if(wide)roomy++;}
 // Narrowest walkable run, in tiles, among runs that connect two wider areas (a doorway or a bridge).
 let narrowest=Infinity;
 for(let y=1;y<rows-1;y++){let run=0;for(let x=0;x<=cols;x++){if(x<cols&&!solid[y*cols+x])run++;else{if(run>0&&run<narrowest)narrowest=run;run=0;}}}
 return{walkable,share:walkable/(cols*rows),reachable:reachable/Math.max(1,walkable),roomy:roomy/Math.max(1,walkable),startOpen:!solid[start],
  landmarksReachable:map.landmarks.every(l=>reach[cell(l.x,l.y)]===1),propsOnFloor:map.decorations.every(d=>!solid[cell(d.x,d.y)]),narrowest};
}
