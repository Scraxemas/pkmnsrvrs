import {forestHash,forestNoise,type Point} from './forestPlan';
import {GROUND_TEXEL,TILE_TEXELS,groundToneField,type Rgb} from './groundArt';
import {TERRAIN,terrainAt,type TerrainGrid} from './terrain';

/** Sample the broad floor colours on a shared 8px grid. The small octave gives the
 * moss banks an irregular edge. All pages share the samples on their borders. */
export function meadowTones(seed:number,gx0:number,gy0:number,res:number) {
 const stride=res/4+1,grid=new Float32Array(stride*stride),tones=new Float32Array(res*res);
 for(let y=0;y<stride;y++)for(let x=0;x<stride;x++){
  const wx=(gx0+4*x)*GROUND_TEXEL,wy=(gy0+4*y)*GROUND_TEXEL;
  const local=forestNoise(seed,wx*.71+wy*.5,wy*.96-wx*.53,38,0xa04c);
  grid[y*stride+x]=groundToneField(seed,wx,wy)*1.16+(local-.5)*1.32;
 }
 for(let y=0;y<res;y++)for(let x=0;x<res;x++){
  const i=(y>>2)*stride+(x>>2),fx=((x&3)+.5)/4,fy=((y&3)+.5)/4;
  const a=grid[i]+(grid[i+1]-grid[i])*fx,b=grid[i+stride]+(grid[i+stride+1]-grid[i+stride])*fx;
  tones[y*res+x]=a+(b-a)*fy;
 }
 return tones;
}

/** Signed distance in ground texels to compacted soil, positive inside.
 * A paint-only footprint never affects navigation, terrain codes or spawns. */
export function soilDepth(seed:number,gx0:number,gy0:number,res:number,terrain:TerrainGrid,camps:Point[],plants:Point[]=[]){
 const depths=new Int8Array(res*res).fill(-7);
 function patch(cx:number,cy:number,rx:number,ry:number){
  const left=Math.max(0,Math.floor(cx-rx-8-gx0)),right=Math.min(res,Math.ceil(cx+rx+8-gx0));
  const top=Math.max(0,Math.floor(cy-ry-8-gy0)),bottom=Math.min(res,Math.ceil(cy+ry+8-gy0));
  const stretch=rx/ry;
  for(let y=top;y<bottom;y++){
   const dy=(gy0+y+.5-cy)*stretch;
   for(let x=left;x<right;x++){
    const dx=gx0+x+.5-cx,i=y*res+x;
    depths[i]=Math.max(depths[i],Math.round(rx-Math.sqrt(dx*dx+dy*dy)));
   }
  }
 }
 // A worn track widens at the entrance, breaking into smaller scuffs toward
 // both ends. The player can still leave the clearing in any direction.
 if(gx0<240&&gx0+res>-240&&gy0<230&&gy0+res>-230){
  patch(0,3,54,38);
  for(let i=-22;i<=22;i++){
   const y=i*10,x=-y*.82+27*Math.sin(y*.029)+12*Math.sin(y*.019);
   const width=27+Math.max(0,18-Math.abs(i)*2.7)-Math.max(0,Math.abs(i)-12)*2.45;
   patch(x,y,width+3,width*.81+3);
  }
 }
 for(const c of camps){
  patch(c.x/GROUND_TEXEL,c.y/GROUND_TEXEL,48,31);
  patch((c.x-46)/GROUND_TEXEL,(c.y+19)/GROUND_TEXEL,32,19);
 }
 // Include neighbouring cells in the stamp pass so borders are independent
 // of the order in which the streaming renderer creates pages.
 for(let y=gy0/TILE_TEXELS-1;y<=(gy0+res)/TILE_TEXELS;y++){
  for(let x=gx0/TILE_TEXELS-1;x<=(gx0+res)/TILE_TEXELS;x++){
   if(terrainAt(terrain,x,y)===TERRAIN.path)patch(x*TILE_TEXELS+8,y*TILE_TEXELS+8,13,11);
  }
 }
 // Leave a patch of turf at each plant's base when the trail reaches the
 // edge of the starting glade. The props themselves stay where they spawned.
 for(const plant of plants){
  const x=plant.x/GROUND_TEXEL-gx0,y=plant.y/GROUND_TEXEL-gy0;
  const left=Math.max(0,Math.floor(x-18)),top=Math.max(0,Math.floor(y-18));
  for(let ty=top;ty<Math.min(res,y+18);ty++)for(let tx=left;tx<Math.min(res,x+18);tx++){
   const i=ty*res+tx;
   if(depths[i]===-7)continue;
   const dx=tx+.5-x,dy=(ty+.5-y)*1.28;
   depths[i]=Math.min(depths[i],Math.max(-7,Math.round(Math.sqrt(dx*dx+dy*dy))-10));
  }
 }
 for(let i=0;i<depths.length;i++){
  if(depths[i]===-7||depths[i]>12)continue;
  const gx=gx0+i%res,gy=gy0+Math.floor(i/res);
  const erosion=(forestNoise(seed,gx,gy,14,0x42ab)-.5)*8+(forestNoise(seed,gx,gy,4,0x73ac)-.5)*3;
  depths[i]=Math.max(-7,depths[i]+Math.round(erosion));
 }
 return depths;
}

const SAND:readonly Rgb[]=[[193,143,85],[211,158,98],[226,176,112],[235,190,124],[248,206,142]];
const RIM:readonly Rgb[]=[[111,116,66],[145,116,72],[167,128,78]];
const PEBBLE:readonly Rgb[]=[[175,130,83],[247,211,154],[210,162,106]];
/** A grass lip casts a dark narrow ledge onto eroded soil. Grouping specks
 * into short strokes gives the path a coarser grain than the surrounding turf. */
export function earthColour(seed:number,gx:number,gy:number,depth:number):Rgb{
 const h=forestHash(seed,gx,gy,0x44dd);
 if(depth<2)return RIM[(depth+(h>>>16)%2)];
 const clod=forestHash(seed,gx>>1,gy,0xff35)%32;
 if(clod<2)return PEBBLE[clod];
 const dust=forestNoise(seed,gx*.7,gy,11,0xd127);
 const value=depth<4?0:depth<8?1:2;
 return SAND[value+(dust>.67?1:0)+(h%47===0?1:0)];
}

// Low groundcover clusters use the same texel pitch as the actor sheets.
// Accent letters are swapped by colony, so neighbouring flowers share colour.
const FERN=[
 '.........h......',
 '....h...hL......',
 '....Lh..Ld..hh..',
 '.hh.ddh.Ld.hLd..',
 '..LLhddhLdLLd.hh',
 '...ddLLdddd.hhL.',
 'hhhhhddLdLLLdd..',
 '.LLLdhLdddhLhhh.',
 '...ddLdSdLLddLL.',
 '..hLddSSSddddd..',
 '...d............',
];
const HOSTA=[
 '......h........',
 '..hh..hL.......',
 '..hLh.LLh..hh..',
 '...LLhdLd.hLL..',
 '...dLLdddhLLd..',
 '.hh.ddLLdLLd...',
 '..LLhhdddddLhhh',
 '...LLLddLdLLLd.',
 '..hhddLdSdddd..',
 '.hLLLddSddLLh..',
 '.ddd..SS..ddd..',
];
const FLOWER=[
 '...a.a...',
 '...bYb...',
 '.h..a..h.',
 '.Lh.d.hL.',
 '..LdLdL..',
 '...ddd...',
];
const FOLIAGE:Record<string,Rgb>={S:[31,105,80],d:[40,132,84],L:[93,184,84],h:[167,220,104],Y:[255,210,72],'+':[250,213,153],'=':[202,165,118],'-':[157,123,88]};
const PETALS:readonly (readonly [Rgb,Rgb])[]=[
 [[255,245,184],[255,186,91]],[[255,221,219],[244,133,155]],[[251,254,234],[198,232,222]],
 [[220,203,254],[154,147,227]],
];
const TUFT=['h..h..h','.L.L.h.','..LdL..','..dd...'];
const STONE=['...+++.','..+===+','.+=--=.','..--...'];
const SLAB=['...++++++....','..+=====++...','.========++..','..==----===+.','...--------..'];
type Put=(x:number,y:number,colour:Rgb)=>void;

/** Small fern beds, glades of flowers and ridges of longer grass are painted
 * into the page itself, including the portions rooted just outside it. */
export function undergrowth(seed:number,gx0:number,gy0:number,res:number,depths:Int8Array,tones:Float32Array,put:Put){
 function stamp(rows:string[],x:number,y:number,flip:boolean,petals=PETALS[0],stone=false){
  for(let row=0;row<rows.length;row++)for(let col=0;col<rows[row].length;col++){
   const ch=rows[row][col];
   if(ch==='.')continue;
   const tx=x+(flip?rows[row].length-1-col:col)-gx0,ty=y+row-gy0;
   if(tx<0||tx>=res||ty<0||ty>=res)continue;
   if(stone?depths[ty*res+tx]<2:depths[ty*res+tx]>2)continue;
   put(tx,ty,ch==='a'?petals[0]:ch==='b'?petals[1]:FOLIAGE[ch]);
  }
 }
 // Each colony has a spread of at most 36 texels. A page may intersect a
 // neighbouring colony in a corner even when its centre is outside the page.
 const spacing=46,reach=36;
 for(let y=Math.floor((gy0-reach)/spacing);y<=Math.floor((gy0+res+reach)/spacing);y++){
  for(let x=Math.floor((gx0-reach)/spacing);x<=Math.floor((gx0+res+reach)/spacing);x++){
   const h=forestHash(seed,x,y,0x7bc8);
   if(h%100>=48)continue;
   const gx=x*spacing+6+(h>>>8)%34,gy=y*spacing+6+(h>>>16)%34;
   const blooms=(h>>>5)%3===0,petals=PETALS[(h>>>23)%PETALS.length];
   const leafy=(h>>>15)%3===0?HOSTA:FERN;
   const count=blooms?4+h%5:2+h%4;
   for(let i=0;i<count;i++){
    const n=forestHash(seed,x,y,0x8842+i*101),dx=(n%45)-22,dy=((n>>>9)%27)-13;
    const sprite=blooms&&i>0?FLOWER:i===0||i===2?leafy:TUFT;
    stamp(sprite,gx+dx-(sprite[0].length>>1),gy+dy,!!(n&0x100),petals);
   }
  }
 }
 // Each tuft stays inside its 8-texel cell. Surface stones and tufts
 // straddle the grass lip without being truncated at page boundaries.
 for(let ty=0;ty<res;ty+=8)for(let tx=0;tx<res;tx+=8){
  const h=forestHash(seed,gx0+tx,gy0+ty,0xcca1),gx=tx+(h&1),gy=ty+(h>>>4)%5;
  const i=(gy+2)*res+gx+3,d=depths[i];
  if(d>2&&d<15&&h%5===0)stamp(STONE,gx0+gx,gy0+gy,false,PETALS[0],true);
  if((d>=-4&&d<=0)||(tones[i]<-1.1&&h%5===0))stamp(TUFT,gx0+gx,gy0+gy,!!(h&1));
 }
 // Broader flagstones have a separate, staggered 16-texel lattice.
 for(let ty=0;ty<res;ty+=16)for(let tx=0;tx<res;tx+=16){
  const h=forestHash(seed,gx0+tx,gy0+ty,0xa789),gx=tx+(h&3),gy=ty+(h>>>6)%12;
  if((h>>>12)%8===0&&depths[(gy+2)*res+gx+6]>6)stamp(SLAB,gx0+gx,gy0+gy,false,PETALS[0],true);
 }
}
