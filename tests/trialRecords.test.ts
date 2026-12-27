import {describe,expect,it} from 'vitest';
import {beginSaveRun,exportSave,freshSave,importSave,loadSave,readBackup,recordTrialScore,saveProblem,SAVE_KEY,writeSave} from '../src/save';
import {COURSES,medalFor,trialRotation} from '../src/trials/data';

function tab(data=new Map<string,string>()){
 return {getItem:(key:string)=>data.get(key)??null,setItem:(key:string,text:string)=>data.set(key,text),removeItem:(key:string)=>data.delete(key)} as unknown as Storage;
}

describe('Field Trial records',()=>{
 it('keeps six unique orders and rotates only the featured map at midnight UTC',()=>{
  const day=Date.UTC(2026,11,25);
  const rotations=COURSES.map((_,i)=>trialRotation(day+i*86400000));
  expect(new Set(rotations.map(r=>r.featured)).size).toBe(6);
  expect(new Set(COURSES.map(c=>c.phases.join())).size).toBe(6);
  const first=rotations[0];
  for(const course of COURSES){
   expect(trialRotation(day+86399999).seedFor(course.id)).toBe(first.seedFor(course.id));
   const seeds=new Set(rotations.map(r=>r.seedFor(course.id)));
   expect(seeds.size).toBe(2);
  }
  expect(trialRotation(day+6*86400000).seedFor(first.featured)).not.toBe(first.seedFor(first.featured));
 });
 it('rewards medal thresholds inclusively',()=>{
  expect([4999,5000,13999,14000,23999,24000].map(medalFor)).toEqual([undefined,'Bronze','Bronze','Silver','Silver','Gold']);
 });
 it('imports legacy profiles, records highs per course and preserves every campaign field',()=>{
  const store=tab(),old={...freshSave(),lastRun:{result:'defeat',pokemon:'bulbasaur',stage:'viridian',time:107,level:4,defeated:19}};
  importSave(JSON.stringify(old),store);
  const campaign=loadSave(store);
  expect(campaign.trialBests).toBeUndefined();
  expect(recordTrialScore('mtMoon',5400,store)).toEqual({best:5400,improved:true});
  const snapshot=store.getItem(SAVE_KEY);
  expect(recordTrialScore('mtMoon',100,store)).toEqual({best:5400,improved:false});
  expect(store.getItem(SAVE_KEY)).toBe(snapshot);
  recordTrialScore('gameCorner',24500,store);
  const second=tab();importSave(exportSave(store),second);
  expect(loadSave(second)).toEqual({...campaign,trialBests:{mtMoon:5400,gameCorner:24500}});
 });
 it('does not overwrite a replacement profile from an active trial in another tab',()=>{
  const disk=new Map<string,string>(),player=tab(disk),other=tab(disk);
  writeSave(freshSave(),player);beginSaveRun(player);
  recordTrialScore('gameCorner',7200,other);
  const newer=disk.get(SAVE_KEY);
  recordTrialScore('mtMoon',3260,player);
  expect(saveProblem(player)).toBe('conflict');expect(disk.get(SAVE_KEY)).toBe(newer);
  expect(readBackup(exportSave(player)).trialBests).toEqual({mtMoon:3260});
 });
 it('protects the last usable backup when a trial ends during recovery',()=>{
  const backup=JSON.stringify({...freshSave(),trialBests:{mtMoon:7500}});
  const store=tab(new Map([[SAVE_KEY,'{'],[SAVE_KEY+'-backup',backup]]));
  recordTrialScore('mtMoon',8200,store);
  expect(store.getItem(SAVE_KEY)).toBe('{');expect(store.getItem(SAVE_KEY+'-backup')).toBe(backup);
  expect(loadSave(store).trialBests?.mtMoon).toBe(8200);
 });
 it('rejects malformed scores without altering the original save',()=>{
  const store=tab();writeSave(freshSave(),store);const snapshot=store.getItem(SAVE_KEY);
  for(const trialBests of [[],null,{mtMoon:-1},{mtMoon:'900'},{mtMoon:1.25},{constructor:100}]){
   expect(()=>importSave(JSON.stringify({...freshSave(),trialBests}),store)).toThrow();
  }
  expect(store.getItem(SAVE_KEY)).toBe(snapshot);
 });
});
