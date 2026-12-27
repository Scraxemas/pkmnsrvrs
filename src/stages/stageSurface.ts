import {forestHash,forestNoise} from '../forestPlan';
import {TERRAIN} from '../terrain';
import type {StageMap} from '../worldgen';
import {STAGE_THEMES,type FloorStyle,type Rgb,type StageTheme} from './themes';

/** One pixel of the stage canvas occupies two world pixels. */
export const STAGE_TEXELS=16;

const T=STAGE_TEXELS;
const {path,water,cliff,tallGrass}=TERRAIN;
const mix=(a:Rgb,b:Rgb,t:number):Rgb=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
const mod=(a:number,n:number)=>((a%n)+n)%n;
const gold:Rgb=[250,204,119],sun:Rgb=[255,243,190],deep:Rgb=[34,28,56],foam:Rgb=[195,250,245];

/** Colour and grain of a material in world texels. Seams belong to the material, not the render page. */
function floor(style:FloorStyle,u:number,v:number,grain:number,patch:number,h:number,edge:number):Rgb{
 const {pattern,base,light,dark}=style;
 switch(pattern){
  case 'rock':case 'ash':{
   // Alternating shaded shelves of sediment with narrow exposed edges.
   const fold=mod(Math.floor((patch+grain*.22)*102),24);
   if(fold===0&&grain<.48)return dark;
   if(fold===1&&grain<.48)return light;
   return mix(dark,light,.16+Math.floor((patch*.42+grain*.58)*6)*.126);
  }
  case 'snow':case 'sand':{
   const ripple=(v+Math.floor(patch*14)+Math.floor(grain*3))%13;
   if(grain>.48&&ripple<2)return ripple?light:mix(base,dark,.55);
   if(h<.015)return dark;
   return mix(dark,light,.27+Math.floor(patch*4)*.142);
  }
  case 'grass':{
   const leaf=grain*.34+patch*.66+h*.047;
   return leaf<.33?[73,147,104]:leaf<.49?[86,164,106]:leaf<.66?[103,179,104]:[127,194,104];
  }
  case 'plank':{
   const row=v>>3,x=(u+row*23)%53,y=v&7;
   if(!x||!y)return mix(dark,deep,.35);
   if(y===1||x===1)return light;
   if((x===3||x===50)&&(y===2||y===6))return mix(dark,deep,.5);
   const knot=forestHash(10,Math.floor((u+row*23)/53),row)%17;
   const stripe=(y+Math.floor(x/19)+knot)%7===2;
   return stripe&&grain>.35?dark:mix(dark,light,.27+knot*.023);
  }
  case 'mat':case 'carpet':{
   const diamond=Math.abs((u&15)-8)+Math.abs((v&15)-8);
   if(edge===0||edge===4)return mix(dark,deep,.25);
   if(edge===1||edge===3)return mix(base,gold,.8);
   if(pattern==='mat')return v%2?base:mix(base,dark,.35);
   return diamond===7?dark:diamond<2?light:((u+v)&1)?base:mix(base,dark,.23);
  }
  case 'metal':{
   const x=u&31,y=v&31;
   if(x===31||y===31)return mix(dark,deep,.44);
   if(!x||!y)return light;
   if((x===2||x===28)&&(y===2||y===28))return deep;
   if((x===2||x===28)&&(y===3||y===29))return light;
   if(((u>>5)+(v>>5)*3)%7===0&&y>10&&y<20&&x>7&&x<23)return y%3===0?light:dark;
   return (x+y)%37<7?mix(base,light,.39):base;
  }
  case 'checker':case 'tile':{
   const x=u&15,y=v&15;
   if(edge===0)return mix(dark,deep,.26);
   if(edge===1)return mix(light,sun,.25);
   if(!x||!y)return mix(dark,base,.31);
   if(x===1||y===1)return light;
   if(x===15||y===15)return mix(base,dark,.35);
   if(pattern==='checker'&&((u>>4)+(v>>4))%2)return mix(dark,deep,.2);
   if(patch>.55&&grain>.63&&(u+v*2)%17<2)return light;
   const tile=forestHash(23,u>>4,v>>4)%11;
   return mix(dark,light,.37+tile*.028);
  }
 }
}

function liquid(theme:StageTheme,u:number,v:number,shore:number,north:boolean,patch:number,grain:number,h:number):Rgb{
 const {kind,base,dark,light}=theme.liquid;
 if(north&&shore<4)return mix(theme.wall.face,deep,shore===3?.69:.29);
 if(kind==='void')return h>.997?foam:shore<2?[116,74,144]:patch<.59?dark:mix(base,[95,45,134],grain*.36);
 const crest=mod(v+Math.floor(patch*20)+Math.floor(grain*5),12);
 if(kind==='lava'){
  const temp=grain*.6+patch*.4;
  if(shore===0||temp<.25)return mix(theme.wall.face,dark,.48);
  if(shore===1||temp>.76||h>.997)return sun;
  return temp>.59?[255,182,61]:temp<.42?[187,55,37]:base;
 }
 const froth=kind==='acid'?[255,184,244] as const:foam;
 if(shore<2&&grain>.24)return shore===0?light:froth;
 if(shore<4)return mix(light,froth,.22);
 if(crest<2&&grain>.6)return crest===0&&grain>.73?froth:light;
 if(crest===2&&grain>.53)return dark;
 return mix(dark,light,.16+Math.floor((patch*.67+grain*.33)*6)*.11);
}

function wall(theme:StageTheme,u:number,v:number,edge:number,south:number,patch:number,grain:number):Rgb{
 const {top,face,edge:rim}=theme.wall;
 const {pattern}=theme.floor;
 const organic=pattern==='ash'||pattern==='grass'||pattern==='sand'||pattern==='rock'||pattern==='snow';
 const height=organic?9+Math.floor(grain*4):10;
 if(south<height){
  if(south===0)return mix(face,deep,.56);
  if(south===height-1)return rim;
  if(south===height-2)return mix(face,deep,.49);
  const column=organic?(u+Math.floor(patch*17+grain*2))%11:u%16;
  if(column===0||edge===0)return mix(face,deep,.42);
  if(!organic&&south===2)return mix(top,face,.58);
  return mix(face,top,(column<3?.4:.06)+south*.025);
 }
 if(edge<2)return edge===0?mix(face,deep,.32):rim;
 if(!organic)return (u%16===0||v%8===0)?mix(top,face,.5):top;
 const terrace=Math.floor((grain*.7+patch*.3)*8);
 return terrace<3?face:terrace<4?mix(top,face,.54):terrace===4?top:mix(top,rim,terrace===5?.45:.95);
}

/** Inlaid stone, enamel or brass at the centre of gyms, the league and the dojo. */
function court(c:Rgb,dx:number,dy:number,accent:Rgb):Rgb{
 const x=Math.abs(dx),y=Math.abs(dy)*1.22,r=Math.sqrt(x*x+y*y);
 const band=Math.abs(r-107);
 if(band<8){
  if(band<1||band>6)return mix(c,deep,.49);
  if(band>5)return mix(c,sun,.71);
  return mix(c,Math.min(x,y,Math.abs(x-y)*.71)<3?sun:accent,.67);
 }
 const major=Math.max(x,y),minor=Math.min(x,y);
 if(r<39)return mix(c,r>36||Math.abs(r-30)<1.2?gold:accent,r>36?.63:.33);
 if(r<99){
  const spokes=Math.min(minor,Math.abs(x-y)*.71);
  if(spokes<(92-r)*.22)return mix(c,minor<1.5?sun:accent,.47);
  if(Math.abs(r-83)<1.2)return mix(c,accent,.56);
 }
 if(r>115&&r<138&&minor<(138-major)*.45)return mix(c,accent,.7);
 return c;
}

const INLAYS:Record<string,Rgb>={
 stoneGym:[135,80,48],waterGym:[32,124,173],poisonGym:[80,36,106],psychicGym:[88,35,123],
 fireGym:[108,41,31],grassGym:[28,115,82],electricGym:[73,70,53],groundGym:[134,77,49],dojo:[95,53,48],league:[54,61,104],
};

/** Sample smooth fields on aligned grids, then interpolate inside a tile. The extra sample
 * on the far edges belongs to both pages, so lighting and strata continue across joins. */
function field(seed:number,left:number,top:number,res:number,step:number,scale:number,salt:number){
 const stride=res/step+1,values=new Float32Array(stride*stride);
 for(let j=0;j<stride;j++)for(let i=0;i<stride;i++){
  const x=i*step+left,y=j*step+top;
  values[j*stride+i]=forestNoise(seed,x+y*.42,y-x*.31,scale,salt);
 }
 return (x:number,y:number)=>{
  const fx=x/step,fy=y/step,i=fx|0,j=fy|0,k=j*stride+i,a=fx-i,b=fy-j;
  return (values[k]*(1-a)+values[k+1]*a)*(1-b)+(values[k+stride]*(1-a)+values[k+stride+1]*a)*b;
 };
}

/** Round convex and concave shoreline corners, preserving the centre of each collision cell.
 * Return the distance in texels to the bank. Positive means submerged. */
function shoreline(x:number,y:number,wet:boolean,n:number,s:number,w:number,e:number){
 const side=x<8?w:e,end=y<8?n:s;
 const dx=Math.min(x,15-x),dy=Math.min(y,15-y);
 const a=(side===water)!==wet,b=(end===water)!==wet;
 const dist=a&&b?7.5-Math.sqrt((7-dx)**2+(7-dy)**2):a?dx+.5:b?dy+.5:16;
 return wet?dist:-dist;
}

/** Paint the bounded stage grid without touching simulation state or the scene's random stream. */
export function paintStageSurface(map:Pick<StageMap,'theme'|'seed'|'terrain'>,left:number,top:number,res:number,data:Uint8ClampedArray){
 const {seed,terrain}=map,{cols,rows,cells}=terrain;
 const theme:StageTheme=STAGE_THEMES[map.theme as keyof typeof STAGE_THEMES]??STAGE_THEMES.cave;
 const at=(x:number,y:number)=>x<0||y<0||x>=cols||y>=rows?-1:cells[y*cols+x];
 const daylight=field(seed,left,top,res,16,116,11),bed=field(seed,left,top,res,8,28,12),flecks=field(seed,left,top,res,4,7,13);
 const garden=theme.floor.pattern==='grass',cavern=theme.floor.pattern==='rock'||theme.floor.pattern==='ash';
 const eroded=garden||cavern||theme.floor.pattern==='snow'||theme.floor.pattern==='sand';
 const badge=INLAYS[map.theme??''],centreX=((cols>>1)*T+8),centreY=((rows>>1)*T+8);
 const lava=theme.liquid.kind==='lava',tint=garden?[18,14,-11]:cavern?[-3,1,19]:[17,12,3];
 for(let j=0;j<res;j+=T)for(let i=0;i<res;i+=T){
  const tx=(left+i)/T,ty=(top+j)/T;
  const value=at(tx,ty),n=at(tx,ty-1),s=at(tx,ty+1),w=at(tx-1,ty),e=at(tx+1,ty);
  const style=value===path?theme.alt:theme.floor;
  const nearWall=n===cliff||s===cliff||w===cliff||e===cliff;
  const nearPool=n===water||s===water||w===water||e===water;
  for(let y=0;y<T;y++)for(let x=0;x<T;x++){
   const px=i+x,py=j+y,u=left+px,v=top+py,z=(py*res+px)*4;
   const patch=bed(px,py),grain=flecks(px,py),h=forestHash(seed,u,v,17)/4294967295;
   const edge=Math.min(n===value?32:y,s===value?32:15-y,w===value?32:x,e===value?32:15-x);
   let c:Rgb,light=daylight(px,py)-.5,heat=0;
   let shore=(nearPool||value===water)?shoreline(x,y,value===water,n,s,w,e):-16;
   if(eroded&&Math.abs(shore)<8)shore+=(grain-.5)*4+(patch-.5)*2;
   if(value<0)c=theme.wall.face;
   else if(value===cliff)c=wall(theme,u,v,edge,s===cliff?32:15-y,patch,grain);
   else if(shore>0)c=liquid(theme,u,v,Math.floor(shore),n!==water&&y<6,patch,grain,h);
   else{
    c=floor(style,u,v,grain,patch,h,value===water?32:edge);
    if(value===tallGrass)light-=.24;
    if(badge&&Math.abs(u-centreX)<140&&Math.abs(v-centreY)<115)c=court(c,u-centreX,v-centreY,badge);
    if(nearWall){
     const shadow=Math.min(n===cliff?y:32,w===cliff?x*2:32,e===cliff?(15-x)*4:32,s===cliff?(15-y)*5:32);
     if(shadow<10)light-=.76*(1-shadow*.1);
    }
    if(shore>-16){
     const bank=Math.floor(-shore);
     if(eroded&&bank<2+grain*3){
      const lip=garden?[191,167,111] as const:theme.floor.dark;
      c=bank===0?mix(lip,deep,.51):bank===1?mix(lip,sun,.37):mix(c,lip,.67);
     }else if(bank<2)c=mix(c,bank===0?deep:sun,.4);
     if(lava)heat=1-bank/16;
    }
    if(!cavern){
     // Long seams of angled light, broken into irregular patches under foliage.
     const ray=mod(u+v*.54+Math.floor(patch*(garden?84:4)),226);
     if(ray<41||ray>46&&ray<55)light+=garden?.07:.12;
    }
   }
   const exposure=Math.round((light+(patch-.5)*.28)*14)/14*(garden?.69:1);
   const shadow=Math.max(0,-exposure),lit=Math.max(0,exposure),f=.94+exposure*.43;
   data[z]=c[0]*f+lit*tint[0]+heat*70;
   data[z+1]=c[1]*f+lit*tint[1]+heat*14+shadow*5;
   data[z+2]=c[2]*f+lit*tint[2]+shadow*26;
   data[z+3]=255;
  }
 }
}
