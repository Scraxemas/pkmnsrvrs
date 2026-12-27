import {forestHash} from '../forestPlan';
import {TERRAIN} from '../terrain';
import type {StageMap} from '../worldgen';
import {STAGE_PROPS,type StagePropId} from './propAtlas';
import type {StageTheme} from './themes';
import {STAGE_TEXELS as T} from './stageSurface';

type Ctx=CanvasRenderingContext2D;
const lights:Partial<Record<StagePropId,string>>={
 crystal:'#4cbcff',moonstone:'#aea1ff',lamp:'#ffb440',torch:'#ff733d',candle:'#ffbf5e',fountain:'#77eafa',
 coil:'#ffde58',tube:'#60fbe3',orbPillar:'#dc8af5',vent:'#ff6a31',warpPad:'#d285ff',iceSpike:'#98f3ff',
};

function gravel(ctx:Ctx,x:number,y:number,r:number){
 const w=2+(r&3);
 ctx.fillStyle='rgba(21,16,39,.34)';ctx.fillRect(x-1,y,w+2,2);ctx.fillRect(x,y+2,w,1);
 ctx.fillStyle='rgba(244,228,211,.3)';ctx.fillRect(x,y-1,w-1,1);ctx.fillRect(x-1,y,1,1);
 ctx.fillStyle='rgba(244,228,211,.14)';ctx.fillRect(x,y,w-2,1);
}

function leaves(ctx:Ctx,x:number,y:number,r:number){
 ctx.fillStyle='rgba(15,63,57,.46)';ctx.fillRect(x-2,y,5,1);ctx.fillRect(x,y-2,1,2);ctx.fillRect(x-2,y-1,1,1);
 ctx.fillStyle='rgba(208,243,122,.75)';ctx.fillRect(x-3,y-2,1,1);ctx.fillRect(x-1,y-3,1,2);ctx.fillRect(x+2,y-2,1,1);
 if(r%9===0){
  ctx.fillStyle=r&1?'#fff6c6':'#ffabc1';ctx.fillRect(x-1,y-4,3,1);ctx.fillRect(x,y-5,1,3);
  ctx.fillStyle='#fca238';ctx.fillRect(x,y-4,1,1);
 }
}

/** Scatter small features by world cell. A one-cell gutter allows clusters to cross page edges. */
function scatter(ctx:Ctx,map:StageMap,theme:StageTheme,left:number,top:number,res:number){
 const {cols,rows,cells}=map.terrain;
 for(let v=top-T;v<=top+res;v+=T)for(let u=left-T;u<=left+res;u+=T){
  const tx=u/T,ty=v/T;
  if(tx<0||ty<0||tx>=cols||ty>=rows)continue;
  const value=cells[ty*cols+tx],hash=forestHash(map.seed,tx,ty,37);
  const style=value===TERRAIN.path?theme.alt.pattern:theme.floor.pattern;
  const grass=style==='grass',water=value===TERRAIN.water;
  if(water&&(style==='grass'||style==='rock'||style==='sand'||style==='snow')){
   // Occasional stones and reeds interrupt otherwise straight sandy banks.
   const dx=2+((hash>>9)%12+12)%12,dy=2+((hash>>14)%12+12)%12;
   const px=u-left,py=v-top;
   const bank=(a:number,b:number)=>{
    gravel(ctx,a,b,hash);
    if(style==='grass'&&(hash&1))leaves(ctx,a-2,b-2,hash);
   };
   if(tx>0&&cells[ty*cols+tx-1]===TERRAIN.grass)bank(px-2,py+dy);
   if(tx<cols-1&&cells[ty*cols+tx+1]===TERRAIN.grass)bank(px+14,py+dy);
   if(ty>0&&cells[(ty-1)*cols+tx]===TERRAIN.grass)bank(px+dx,py-1);
   if(ty<rows-1&&cells[(ty+1)*cols+tx]===TERRAIN.grass)bank(px+dx,py+15);
  }
  if(!water&&!['grass','ash','sand','snow','rock'].includes(style))continue;
  if(hash%(grass?5:water?11:7))continue;
  const x=u-left+4+((hash>>8)&7),y=v-top+4+((hash>>16)&7);
  if(water||style==='snow'){
   ctx.fillStyle=water?'rgba(255,255,242,.69)':'white';
   ctx.fillRect(x-2,y,5,1);ctx.fillRect(x,y-2,1,5);ctx.fillRect(x+4,y-3,1,1);
   if(water){ctx.fillStyle='rgba(255,255,242,.34)';ctx.fillRect(x-8,y+3,6,1);}
   continue;
  }
  for(let i=0;i<2+(hash&3);i++){
   const r=forestHash(hash,i,0),dx=(r&15)-7,dy=((r>>8)&7)-4;
   if(grass)leaves(ctx,x+dx,y+dy,r);
   else gravel(ctx,x+dx,y+dy,r);
  }
 }
}

function ellipse(ctx:Ctx,x:number,y:number,w:number,h:number,colour:string){
 ctx.fillStyle=colour;ctx.beginPath();ctx.ellipse(x,y,w,h,0,0,Math.PI*2);ctx.fill();
}

export function dressStage(ctx:Ctx,map:StageMap,theme:StageTheme,left:number,top:number,res:number){
 const k=T/map.terrain.tileSize;
 scatter(ctx,map,theme,left,top,res);
 for(const d of map.decorations){
  const x=Math.round(d.x*k)-left,y=Math.round(d.y*k)-top;
  if(x<-60||y<-60||x>res+60||y>res+60)continue;
  const id=d.id.slice(5) as StagePropId,p=STAGE_PROPS[id];
  if(!p)continue;
  const light=lights[id];
  if(light){
   ctx.save();ctx.translate(x,y);ctx.scale(1,.76);
   const glow=ctx.createRadialGradient(0,0,1,0,0,57);
   glow.addColorStop(0,light+'a0');glow.addColorStop(.41,light+'46');glow.addColorStop(1,light+'00');
   ctx.globalCompositeOperation='screen';ctx.fillStyle=glow;ctx.fillRect(-57,-57,114,114);ctx.restore();
  }
  // A broad, soft foot shadow and a tapered projection with the same key light as the ground.
  if(!light&&p.h>14){
   const length=Math.round((p.h-4)*.41),radius=p.w*.38;
   ctx.fillStyle='rgba(21,18,44,.23)';
   for(let i=0;i<length;i++){
    const radiusAt=Math.round(radius*(1-.58*i/length));
    ctx.fillRect(x+Math.floor(i*.73)-radiusAt,y+i,radiusAt*2,1);
   }
  }
  ellipse(ctx,x+1,y+1,p.w*.59,Math.max(3,p.w*.23),'rgba(20,18,52,.17)');
  ellipse(ctx,x,y,p.w*.44,Math.max(2,p.w*.15),'rgba(14,17,43,.32)');
 }
 for(const landmark of map.landmarks){
  const x=Math.round(landmark.x*k)-left,y=Math.round(landmark.y*k)-top;
  if(x<-24||y<-24||x>res+24||y>res+24)continue;
  ellipse(ctx,x,y+1,21,16,'rgba(27,24,61,.46)');
  ellipse(ctx,x,y,20,15,'#efc66d');ellipse(ctx,x,y,19,14,'#5a425a');
  ellipse(ctx,x,y,14,10,'#ffe9a2');ellipse(ctx,x,y,13,9,'#34566e');
  ctx.fillStyle='#fff5cb';
  for(let i=0;i<12;i++){
   const a=i*Math.PI/6;
   ctx.fillRect(Math.round(x+Math.cos(a)*16)-1,Math.round(y+Math.sin(a)*12)-1,2,2);
  }
  for(let i=-6;i<=6;i++){const extent=Math.floor((6-Math.abs(i))**2/6);ctx.fillRect(x-extent,y+i,extent*2+1,1);}
 }
}
