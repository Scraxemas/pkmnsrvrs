import {describe,it,expect} from 'vitest';
import {KANTO_STAGES} from '../src/stages/kantoStages';
import {buildStageMap} from '../src/stages/layout';
import {paintStageSurface,STAGE_TEXELS} from '../src/stages/stageSurface';

describe('Bounded stage surfaces',()=>{
 it('paints the same world texels on either side of a page join in every destination',()=>{
  const T=STAGE_TEXELS;
  const centres=new Set<string>();
  for(const def of KANTO_STAGES){
   const map=buildStageMap(90,def.id,def.theme,def.layout);
   const left=Math.floor(map.playerStart.x/map.terrain.tileSize)*T-2*T;
   const top=Math.floor(map.playerStart.y/map.terrain.tileSize)*T-2*T;
   const size=4*T,pixels=new Uint8ClampedArray(size*size*4);
   paintStageSurface(map,left,top,size,pixels);
   let opaque=true;
   for(let i=3;i<pixels.length;i+=4)opaque&&=pixels[i]===255;
   expect(opaque,def.id).toBe(true);
   centres.add(pixels.slice(0,64).join(','));
   const part=size/2;
   for(const x of [0,part])for(const y of [0,part]){
    const crop=new Uint8ClampedArray(part*part*4);
    paintStageSurface(map,left+x,top+y,part,crop);
    const matches=crop.every((value,i)=>value===pixels[4*((y+Math.floor(i/(part*4)))*size+x)+i%(part*4)]);
    expect(matches,def.id+' at '+x+','+y).toBe(true);
   }
  }
  expect(centres.size).toBeGreaterThanOrEqual(27);
 });
});
