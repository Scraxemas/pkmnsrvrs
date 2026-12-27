import {describe,expect,it} from 'vitest';
import {earthColour,meadowTones,soilDepth,undergrowth} from '../src/forestFloor';
import {createTerrainGrid,setTerrain,TERRAIN} from '../src/terrain';

describe('Viridian floor materials',()=>{
 it('paints identical soil, moss banks, flowers and stones whether the page is split or continuous',()=>{
  const terrain=createTerrainGrid(1024,1024,32);
  terrain.originCol=terrain.originRow=-16;
  setTerrain(terrain,0,-7,TERRAIN.path);
  setTerrain(terrain,-1,-7,TERRAIN.path);
  setTerrain(terrain,-6,-1,TERRAIN.path);
  const before=[...terrain.cells];
  const camps=[{x:184,y:-10}];
  const render=(x:number,y:number,size:number)=>{
   const moss=meadowTones(1337,x,y,size);
   const soil=soilDepth(1337,x,y,size,terrain,camps,[{x:2,y:30}]);
   const art=new Uint32Array(size*size);
   undergrowth(1337,x,y,size,soil,moss,(tx,ty,[r,g,b])=>{art[ty*size+tx]=(r<<16)|(g<<8)|b;});
   return {moss,soil,art};
  };
  const full=render(-128,-128,256);
  expect(full.art.filter(n=>n>0).length).toBeGreaterThan(500);
  expect(full.soil[128*256+128]).toBeGreaterThan(0);
  expect(full.soil[143*256+129]).toBeLessThan(0);
  for(const x of [0,128])for(const y of [0,128]){
   const quadrant=render(x-128,y-128,128);
   for(const channel of ['moss','soil','art'] as const){
    const mismatched=quadrant[channel].findIndex((value,i)=>value!==full[channel][(y+(i>>7))*256+x+i%128]);
    expect(mismatched,channel+' '+x+','+y).toBe(-1);
   }
  }
  expect(terrain.cells).toEqual(before);
 });
 it('keeps earth colours in bounds at every wear depth and across negative coordinates',()=>{
  for(let depth=0;depth<=60;depth++)for(let i=-12;i<=12;i++){
   const rgb=earthColour(7,i,-i,depth);
   expect(rgb.every(v=>Number.isInteger(v)&&v>=0&&v<256)).toBe(true);
  }
 });
});
