import type Phaser from 'phaser';
import {ENVIRONMENT_ASSETS,environmentKey} from './environmentAssets';
import {NEAREST_PIXEL_FILTER} from './pixelFiltering';
import {forestHash} from './forestPlan';
import {earthColour,meadowTones,soilDepth,undergrowth} from './forestFloor';
import {adjacencyMask,TERRAIN,terrainAt} from './terrain';
import {chunkKey,type StageMap} from './worldgen';
import {bandPalette,decorationShadow,GROUND_DETAIL_COLOURS,GROUND_DETAIL_SPRITES,GROUND_TEXEL,grassCellVariant,groundCellDetails,groundToneField,organicBlob,TILE_TEXELS,toneBand,type ContactShadow,type Rgb} from './groundArt';

export const GROUND_PAGE_PREFIX='viridian-frlg/ground-page:';
const SHADOW='rgba(14,52,40,.3)';
const mod=(n:number,m:number)=>((n%m)+m)%m;

/**
 * Bakes one render page of forest floor into a single NEAREST canvas texture: toned grass, ground
 * details, path tiles, prop contact shadows and landmark ground dressing. One image replaces the
 * 256 per-tile images a page used to need. The texture belongs to its page and is freed with it.
 */
export class GroundPageRenderer {
 private grassClass?:Uint8Array;
 constructor(private scene:Phaser.Scene,private layer:Phaser.GameObjects.Layer){}

 /** 0 base, 1 highlight, 2 dark, read once from the shipped FRLG grass tile. */
 private classes(){
  if(this.grassClass)return this.grassClass;
  const out=new Uint8Array(TILE_TEXELS*TILE_TEXELS),key=environmentKey(ENVIRONMENT_ASSETS.grassFill);
  if(this.scene.textures.exists(key)){
   const source=this.scene.textures.get(key).getSourceImage() as HTMLImageElement,canvas=document.createElement('canvas');canvas.width=canvas.height=TILE_TEXELS;
   const ctx=canvas.getContext('2d',{willReadFrequently:true})!;ctx.drawImage(source,0,0,TILE_TEXELS,TILE_TEXELS);const data=ctx.getImageData(0,0,TILE_TEXELS,TILE_TEXELS).data;
   for(let i=0;i<out.length;i++){const g=data[i*4+1];out[i]=g>208?1:g<188?2:0;}
  }
  return this.grassClass=out;
 }

 renderPage(map:StageMap,cx:number,cy:number,cells:number):Phaser.GameObjects.GameObject[]{
  const tile=map.terrain.tileSize,size=cells*tile,res=cells*TILE_TEXELS,left=cx*size,top=cy*size,seed=map.seed;
  const key=`${GROUND_PAGE_PREFIX}${seed}:${cx},${cy}`;
  if(this.scene.textures.exists(key))this.scene.textures.remove(key);
  const texture=this.scene.textures.createCanvas(key,res,res);if(!texture)return[];
  const ctx=texture.getContext(),pixels=ctx.createImageData(res,res),data=pixels.data,classes=this.classes();
  const put=(tx:number,ty:number,c:Rgb)=>{if(tx<0||ty<0||tx>=res||ty>=res)return;const i=(ty*res+tx)*4;data[i]=c[0];data[i+1]=c[1];data[i+2]=c[2];data[i+3]=255;};
  const gx0=cx*res,gy0=cy*res,baseX=cx*cells,baseY=cy*cells;
  // Per-cell state: which cells are open grass (and so may carry tufts and details).
  const open=new Uint8Array(cells*cells),variants=new Array<ReturnType<typeof grassCellVariant>>(cells*cells);
  for(let ly=0;ly<cells;ly++)for(let lx=0;lx<cells;lx++){
   const x=baseX+lx,y=baseY+ly,inside=map.stream||(x>=0&&y>=0&&x<map.terrain.cols&&y<map.terrain.rows),value=inside?terrainAt(map.terrain,x,y):TERRAIN.grass;
   open[ly*cells+lx]=inside&&value===TERRAIN.grass?1:0;variants[ly*cells+lx]=grassCellVariant(seed,x,y);
  }
  // Landmark ground dressing: trodden earth under tents, moss and litter under ancient trees, a
  // flattened ring around caches. Read from decorations and landmarks; nothing is written back.
  const margin=170,near=(p:{x:number;y:number})=>p.x>left-margin&&p.x<left+size+margin&&p.y>top-margin&&p.y<top+size+margin;
  const decorations:StageMap['decorations']=[];
  for(let oy=Math.floor((top-margin)/map.chunkSize);oy<=Math.floor((top+size+margin)/map.chunkSize);oy++)for(let ox=Math.floor((left-margin)/map.chunkSize);ox<=Math.floor((left+size+margin)/map.chunkSize);ox++)for(const d of map.decorationBuckets[chunkKey(ox,oy)]??[])if(near(d))decorations.push(d);
  const camps=decorations.filter(d=>d.id==='tent').map(d=>({x:d.x,y:d.y+26})),ancients=map.landmarks.filter(l=>l.id.startsWith('ancient-tree:')&&near(l)),caches=map.landmarks.filter(l=>l.id.startsWith('tm-cache:')&&near(l));
  // Work in absolute texels so ground contours and soil survive page rebuilds.
  const tones=meadowTones(seed,gx0,gy0,res);
  const plants=decorations.filter(d=>d.id.startsWith('flower')||d.id==='tree'||d.id==='bush'||d.id==='reeds'||d.id==='sapling');
  const soil=map.biome==='forest'?soilDepth(seed,gx0,gy0,res,map.terrain,camps,plants):undefined;
  for(let ty=0;ty<res;ty++)for(let tx=0;tx<res;tx++){
   const gx=gx0+tx,gy=gy0+ty,wx=left+(tx+.5)*GROUND_TEXEL,wy=top+(ty+.5)*GROUND_TEXEL,cell=(ty>>4)*cells+(tx>>4),variant=variants[cell];
   const depth=soil?.[ty*res+tx]??-127;
   let tone=tones[ty*res+tx],litter=0;
   if(depth>=0){put(tx,ty,earthColour(seed,gx,gy,depth));continue;}
   if(depth>=-4)tone-=.9;
   for(const tree of ancients){const d=Math.hypot(wx-tree.x,(wy-tree.y+8)/.7);if(d<150){tone=Math.min(tone,-1.2-Math.max(0,1-d/110));if(organicBlob(seed,tree.x,tree.y-8,104,wx,wy,.7))litter=1;}}
   for(const cache of caches)if(organicBlob(seed,cache.x,cache.y,44,wx,wy,.66))tone=Math.max(tone,1.7);
   const band=toneBand(tone,gx,gy),palette=bandPalette(band);
   let lx=mod(gx,TILE_TEXELS),ly=mod(gy,TILE_TEXELS);if(variant.flipX)lx=TILE_TEXELS-1-lx;if(variant.flipY)ly=TILE_TEXELS-1-ly;
   const cls=open[cell]&&variant.tufts?classes[ly*TILE_TEXELS+lx]:0;
   put(tx,ty,palette[cls]);
   if(litter&&open[cell]){const h=forestHash(seed,gx,gy,0x1ea7)%131;if(h<4)put(tx,ty,GROUND_DETAIL_COLOURS[h===0?'y':h===1?'o':'b']);}
  }
  // Scattered details, each wholly inside its own open cell.
  for(let ly=0;ly<cells;ly++)for(let lx=0;lx<cells;lx++){
   if(!open[ly*cells+lx])continue;
   const cellX=baseX+lx,cellY=baseY+ly,cwx=cellX*tile+tile/2,cwy=cellY*tile+tile/2;
   if(camps.some(c=>organicBlob(seed,c.x,c.y,90,cwx,cwy)))continue;
   const band=toneBand(groundToneField(seed,cwx,cwy),0,0),palette=bandPalette(band);
   for(const detail of groundCellDetails(seed,cellX,cellY)){
    const sprite=GROUND_DETAIL_SPRITES[detail.kind];
    if(soil&&soil[(ly*TILE_TEXELS+detail.ty)*res+lx*TILE_TEXELS+detail.tx]>=0)continue;
    for(let r=0;r<sprite.length;r++)for(let c=0;c<sprite[r].length;c++){const ch=sprite[r][c];if(ch==='.')continue;put(lx*TILE_TEXELS+detail.tx+c,ly*TILE_TEXELS+detail.ty+r,ch==='h'?palette[1]:ch==='d'?palette[2]:GROUND_DETAIL_COLOURS[ch]);}
   }
  }
  if(soil)undergrowth(seed,gx0,gy0,res,soil,tones,put);
  const world=(wx:number,wy:number)=>[Math.round((wx-left)/GROUND_TEXEL),Math.round((wy-top)/GROUND_TEXEL)] as const;
  const stamp=(kind:keyof typeof GROUND_DETAIL_SPRITES,wx:number,wy:number)=>{const [sx,sy]=world(wx,wy),sprite=GROUND_DETAIL_SPRITES[kind];for(let r=0;r<sprite.length;r++)for(let c=0;c<sprite[r].length;c++){const ch=sprite[r][c];if(ch!=='.'&&GROUND_DETAIL_COLOURS[ch])put(sx+c,sy+r,GROUND_DETAIL_COLOURS[ch]);}};
  // Ancient tree: surface roots reaching out from the trunk.
  for(const tree of ancients)for(let i=0;i<7;i++){
   const angle=-.25+i*(Math.PI+.5)/6+((forestHash(seed,Math.round(tree.x),i,0x7007)%100)/100-.5)*.3,length=30+forestHash(seed,Math.round(tree.y),i,0x7008)%26;
   for(let s=6;s<length;s+=GROUND_TEXEL){const bend=Math.sin(s*.11+i)*4,[rx,ry]=world(tree.x+Math.cos(angle)*s-Math.sin(angle)*bend,tree.y-4+Math.sin(angle)*s*.55+Math.cos(angle)*bend*.55);put(rx,ry,GROUND_DETAIL_COLOURS.B);if(s<length*.55)put(rx,ry+1,GROUND_DETAIL_COLOURS.b);}
   if(i%2===0)stamp(i%4===0?'mushroomBrown':'mushroomRed',tree.x+Math.cos(angle)*(length+12),tree.y-4+Math.sin(angle)*(length+12)*.55);
  }
  // Cache: a ring of placed stones with a few mushrooms, so the spot reads as deliberate.
  for(const cache of caches)for(let i=0;i<9;i++){const a=i*Math.PI*2/9+.3;stamp(i%3===1?'mushroomBrown':'pebble',cache.x+Math.cos(a)*36-2,cache.y-2+Math.sin(a)*23);}
  // Camp: a stone fire ring with cold ash beside the log.
  for(const camp of camps){const fx=camp.x-34,fy=camp.y+20;for(let i=0;i<8;i++){const a=i*Math.PI/4;stamp('pebble',fx+Math.cos(a)*11-2,fy+Math.sin(a)*7-2);}const [ax,ay]=world(fx,fy);for(let r=-1;r<=1;r++)for(let c=-2;c<=2;c++)put(ax+c,ay+r,(c+r)%2?[92,84,78]:[66,60,58]);put(ax,ay,[228,120,56]);put(ax+1,ay-1,[244,184,72]);}
  ctx.putImageData(pixels,0,0);
  // Keep the original adjacency atlas for legacy maps.
  const pathKey=environmentKey(ENVIRONMENT_ASSETS.pathAtlas);
  if(!soil&&this.scene.textures.exists(pathKey)){const atlas=this.scene.textures.get(pathKey),source=atlas.getSourceImage() as HTMLImageElement;
   for(let ly=0;ly<cells;ly++)for(let lx=0;lx<cells;lx++){const x=baseX+lx,y=baseY+ly;if(!map.stream&&(x<0||y<0||x>=map.terrain.cols||y>=map.terrain.rows))continue;if(terrainAt(map.terrain,x,y)!==TERRAIN.path)continue;const frame=atlas.get(adjacencyMask(map.terrain,x,y,TERRAIN.path));ctx.drawImage(source,frame.cutX,frame.cutY,frame.cutWidth,frame.cutHeight,lx*TILE_TEXELS,ly*TILE_TEXELS,TILE_TEXELS,TILE_TEXELS);}
  }
  // Short cast shadows point down and right, the same light direction as the
  // plants and stones. The darker contact ellipse anchors each prop.
  const shadow=(s:ContactShadow)=>{const [sx,sy]=world(s.x,s.y),rx=s.rx/GROUND_TEXEL,ry=Math.max(1,s.ry/GROUND_TEXEL);for(let r=-Math.floor(ry);r<=Math.floor(ry);r++){const w=Math.round(rx*Math.sqrt(Math.max(0,1-(r*r)/(ry*ry))));if(w>0)ctx.fillRect(sx-w,sy+r,w*2,1);}};
  ctx.fillStyle='rgba(15,52,57,.16)';
  for(const d of decorations){
   const s=decorationShadow(d.id,d.x,d.y,d.radius);
   if(!s)continue;
   const tree=d.id==='tree';
   shadow({x:s.x+s.rx*(tree?.94:.52),y:s.y+s.ry*.73,rx:s.rx*(tree?1.55:1.14),ry:s.ry*(tree?1.94:1.34)});
  }
  ctx.fillStyle=SHADOW;
  for(const d of decorations){const s=decorationShadow(d.id,d.x,d.y,d.radius);if(s)shadow(s);}
  for(const tree of ancients)shadow({x:tree.x,y:tree.y-3,rx:58,ry:19});
  texture.refresh();texture.setFilter(NEAREST_PIXEL_FILTER);
  const image=this.scene.add.image(left+size/2,top+size/2,key).setDisplaySize(size,size).setDepth(0).setName('ground-page-'+cx+','+cy).setData('groundPage',cx+','+cy);
  this.layer.add(image);
  image.once('destroy',()=>{if(this.scene.textures.exists(key))this.scene.textures.remove(key);});
  return[image];
 }
}
