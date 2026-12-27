import {describe,expect,it} from 'vitest';
import {canDoubleSheet,doubleSpriteSheet} from '../src/spriteDetail';
import {meadowPatch} from '../src/meadowGrass';

function scale(pixels:number[],width:number,frameWidth:number,frameHeight:number){
 const output=new Uint32Array(pixels.length*4);
 doubleSpriteSheet(Uint32Array.from(pixels),output,width,pixels.length/width,frameWidth,frameHeight);
 return Array.from(output);
}

describe('detailed sprites',()=>{
 it('smooths a diagonal without blending its palette or erasing single pixel eyes',()=>{
  const corner=scale([3,3,3,3,2,2,3,2,2],3,3,3);
  expect([corner[14],corner[15],corner[20],corner[21]]).toEqual([3,2,2,2]);
  expect(scale([1,1,1,1,9,1,1,1,1],3,3,3).filter(c=>c===9)).toHaveLength(4);
 });
 it('gives each frame the same edges in isolation and inside an atlas',()=>{
  const frames=[[1,1,1,0],[1,1,0,1],[1,0,1,1],[0,1,1,1]];
  const atlas=Array.from({length:16},(_,i)=>frames[(i>>3)*2+((i>>1)&1)][((i>>2)&1)*2+i%2]);
  const result=scale(atlas,4,2,2);
  frames.forEach((frame,n)=>{
   const start=(n%2)*4+Math.floor(n/2)*32;
   const pixels=Array.from({length:16},(_,i)=>result[start+Math.floor(i/4)*8+i%4]);
   expect(pixels).toEqual(scale(frame,2,2,2));
  });
 });
 it('keeps the original sheet when a GPU limit or the upload budget would be exceeded',()=>{
  expect(canDoubleSheet(1024,512,2048)).toBe(true);
  expect(canDoubleSheet(1025,128,2048)).toBe(false);
  expect(canDoubleSheet(1024,1024,4096)).toBe(false);
 });
 it('keeps meadow poses stable across reloads and varies adjacent plants',()=>{
  const row=Array.from({length:100},(_,x)=>meadowPatch(123,x-50,-6));
  expect(new Set(row.map(t=>t.frame)).size).toBeGreaterThan(10);
  expect(row.every(t=>t.frame>=0&&t.frame<16&&Math.abs(t.dx)<=4&&Math.abs(t.dy)<=4)).toBe(true);
  expect(row[8]).toEqual(meadowPatch(123,-42,-6));
 });
});
