import {describe,expect,it} from 'vitest';
import {
  SAVE_KEY,beginSaveRun,exportSave,freshSave,importSave,loadSave,previousBackup,readBackup,recordRun,
  recordSessionEvents,retrySave,saveProblem,saveWarning,updateSettings,writeSave,
} from '../src/save';
import {earnedBadges} from '../src/data/kantoRewards';
import {campaignNode} from '../src/campaign/data';
import {resolveCampaignNode} from '../src/campaign/state';

const key=SAVE_KEY,backup=key+'-backup';
function tab(disk=new Map<string,string>()){
 return {getItem:(id:string)=>disk.get(id)??null,setItem:(id:string,text:string)=>disk.set(id,text),removeItem:(id:string)=>disk.delete(id)} as unknown as Storage;
}
function veteran(){
 const save=freshSave();
 save.completedStages=['viridian','pewterGym'];
 save.research.enemiesDefeated=2345;
 return save;
}
const loss={result:'defeat' as const,stage:'mtMoon',level:3,defeated:5,time:24,pokemon:'bulbasaur'};
describe('v0.9.2 recovery and migration',()=>{
 it.each([null,'{bad','{"version":3}','{"version":2}','{"version":1,"research":{}}'])('protects the survivor through repeated edits and a reload with primary %s',primary=>{
  const disk=new Map([[backup,JSON.stringify(veteran())]]),a=tab(disk);
  if(primary!==null)a.setItem(key,primary);
  expect(loadSave(a).research.enemiesDefeated).toBe(2345);
  expect(saveWarning(a)).toMatch(/backup/);
  updateSettings({screenShake:true},a);
  updateSettings({reducedMotion:true},a);
  recordSessionEvents({zubat:3},1,a,true);
  expect(readBackup(exportSave(a)).research.enemiesDefeated).toBe(2348);
  expect(retrySave(a)).toBe(false);
  expect(a.getItem(key)).toBe(primary);
  expect(a.getItem(backup)).toBe(JSON.stringify(veteran()));
  const b=tab(disk);
  expect(loadSave(b).completedStages).toEqual(['viridian','pewterGym']);
  importSave(previousBackup(b)!,b);
  if(primary!==null)expect(b.getItem(key+'-damaged')).toBe(primary);
  expect(saveWarning(b)).toBe('');
  expect(loadSave(tab(disk))).toMatchObject({completedStages:veteran().completedStages,research:{enemiesDefeated:2345}});
 });
 it('starts a fresh install normally and keeps legitimate sparse profiles',()=>{
  const s=tab();
  expect(loadSave(s)).toEqual(freshSave());expect(saveWarning(s)).toBe('');
  const old=tab();old.setItem(key,JSON.stringify({version:1,research:{custom:22}}));
  old.setItem(backup,JSON.stringify(veteran()));
  expect(loadSave(old).research.custom).toBe(22);expect(saveWarning(old)).toBe('');
 });
 it.each([[1,'viridian','pewterGym'],[2,'pewterGym','mtMoon']] as const)('preserves a v%i victory through a later defeat and reload',(version,stage,next)=>{
  const disk=new Map<string,string>(),s=tab(disk);
  const raw={...freshSave(),version,completedStages:stage==='viridian'?[]:['viridian'],lastRun:{...loss,result:'victory',stage:version===1?undefined:stage}};
  if(version===1)s.setItem(key,JSON.stringify(raw));else importSave(JSON.stringify(raw),s);
  recordRun({...loss,stage:next},s);
  const reloaded=loadSave(tab(disk));
  expect(reloaded.completedStages).toContain(stage);
  expect(resolveCampaignNode(campaignNode(next)!,reloaded).launchable).toBe(true);
  if(version===2)expect(earnedBadges(reloaded)).toContain('Boulder Badge');
 });
 it('does not promote a future stage name or a defeat into a clear',()=>{
  for(const run of [loss,{...loss,result:'victory',stage:'futureStage'}])
   expect(readBackup(JSON.stringify({...freshSave(),lastRun:run})).completedStages).toEqual([]);
 });
 it('grants both earned TMs immediately, once each, and preserves custom data',()=>{
  const s=tab();
  const raw={version:1,unlockedPokemon:['weedle'],unlockedStages:['viridian'],research:{caterpie:40,weedle:60,custom:5},favoritePokemon:[7],notes:{legacy:'ok'}};
  let loaded=importSave(JSON.stringify(raw),s);
  for(let n=0;n<3;n++){
   expect(loaded).toMatchObject({research:{custom:5},favoritePokemon:[7],notes:{legacy:'ok'}});
   for(const id of ['sv:056','sv:013']){
    expect(loaded.discoveredTms.filter(v=>v===id)).toHaveLength(1);
    expect(loaded.tmDiscoveries.filter(v=>v.id===id)).toEqual([{id,source:'research'}]);
   }
   loaded=importSave(exportSave(s),s);
  }
 });
});

describe('v0.9.2 session isolation',()=>{
 it('retries the latest session after a failed primary write without rotating the backup early',()=>{
  const disk=new Map<string,string>(),s=tab(disk);
  writeSave(veteran(),s);updateSettings({sfxVolume:.3},s);
  const before=[...disk],set=s.setItem;
  s.setItem=(k,v)=>{if(k===key)throw Error('quota');set(k,v);};
  recordSessionEvents({zubat:5},1,s,true);updateSettings({sfxVolume:.1},s);
  expect([...disk]).toEqual(before);expect(saveProblem(s)).toBe('unavailable');
  expect(retrySave(s)).toBe(false);expect([...disk]).toEqual(before);
  s.setItem=set;
  const expected=readBackup(exportSave(s));
  expect(retrySave(s)).toBe(true);
  expect(loadSave(tab(disk))).toEqual(expected);
  expect(readBackup(previousBackup(s)!).settings.sfxVolume).toBe(.3);
  expect(saveWarning(s)).toBe('');
 });
 it.each([true,false])('isolates a running profile from a replacement even when it has identical progress (%s)',same=>{
  const disk=new Map<string,string>(),a=tab(disk),b=tab(disk);
  writeSave(veteran(),a);
  beginSaveRun(a);
  importSave(JSON.stringify(same?veteran():freshSave()),b);
  const before=[...disk];
  recordSessionEvents({zubat:4},1,a,true);
  recordRun({...loss,result:'victory'},a,4);
  expect(saveProblem(a)).toBe('conflict');
  expect(readBackup(exportSave(a)).research.enemiesDefeated).toBe(2350);
  expect(retrySave(a)).toBe(false);
  expect(()=>importSave(previousBackup(a)!,a)).toThrow();
  expect([...disk]).toEqual(before);
 });
 it('does not retry a volatile save over another tab’s import',()=>{
  const disk=new Map<string,string>(),a=tab(disk),b=tab(disk);
  const set=a.setItem;
  a.setItem=()=>{throw Error('quota');};recordSessionEvents({pidgey:3},0,a,true);a.setItem=set;
  importSave(JSON.stringify(veteran()),b);
  expect(retrySave(a)).toBe(false);expect(saveProblem(a)).toBe('conflict');
  expect(loadSave(b).research.enemiesDefeated).toBe(2345);
  expect(loadSave(a).research.enemiesDefeated).toBe(3);
 });
 it('blocks restore on stale confirmation and keeps both disk snapshots',()=>{
  const disk=new Map<string,string>(),a=tab(disk),b=tab(disk);
  writeSave(veteran(),a);loadSave(b);
  updateSettings({damageNumbers:false},b);
  const before=[...disk];
  expect(()=>importSave(JSON.stringify(freshSave()),a)).toThrow();
  expect([...disk]).toEqual(before);
 });
});

describe('v0.9.2 interrupted operations',()=>{
 it('protects an orphaned backup even if the first backup read throws',()=>{
  const s=tab(),get=s.getItem;
  s.setItem(backup,JSON.stringify(veteran()));
  s.getItem=id=>{if(id===backup)throw Error('transient read failure');return get(id);};
  loadSave(s);s.getItem=get;
  updateSettings({damageNumbers:false},s);
  expect(retrySave(s)).toBe(false);
  updateSettings({screenShake:true},s);
  expect(s.getItem(key)).toBeNull();
  expect(s.getItem(backup)).toBe(JSON.stringify(veteran()));
 });
 it('recognizes a v0.9.1 placeholder created by the first settings change',()=>{
  const s=tab(),placeholder=freshSave();
  placeholder.settings.reducedMotion=true;
  s.setItem(backup,JSON.stringify(veteran()));s.setItem(key,JSON.stringify(placeholder));
  expect(loadSave(s).completedStages).toEqual(veteran().completedStages);
  updateSettings({soundEffects:false},s);
  expect(saveProblem(s)).toBe('recovery');
  expect(s.getItem(backup)).toBe(JSON.stringify(veteran()));
  importSave(JSON.stringify(freshSave()),s);
  expect(s.getItem(backup)).toBe(JSON.stringify(veteran()));
  expect(loadSave(s).completedStages).toEqual([]);
 });
 it('retains every pending KO if another tab imports between read and write',()=>{
  const disk=new Map<string,string>(),a=tab(disk),b=tab(disk);
  writeSave(veteran(),a);beginSaveRun(a);
  let reads=0;const get=a.getItem;
  a.getItem=id=>{
   if(id===key&&++reads===2)importSave(JSON.stringify(freshSave()),b);
   return get(id);
  };
  recordSessionEvents({zubat:4},0,a,true);
  expect(saveProblem(a)).toBe('conflict');
  expect(readBackup(exportSave(a)).research.enemiesDefeated).toBe(2349);
  expect(loadSave(b).research.enemiesDefeated).toBe(0);
 });
 it('reconciles an earned TM with a missing history row and a history entry missing its TM',()=>{
  const raw={...freshSave(),research:{caterpie:40,weedle:60},discoveredTms:['sv:056'],tmDiscoveries:[{id:'sv:013',source:'research'}]};
  const loaded=readBackup(JSON.stringify(raw));
  expect(loaded.discoveredTms).toEqual(['sv:056','sv:013']);
  expect(loaded.tmDiscoveries).toHaveLength(2);
  for(const id of loaded.discoveredTms)expect(loaded.tmDiscoveries).toContainEqual({id,source:'research'});
  expect(readBackup(JSON.stringify(loaded))).toEqual(loaded);
 });
});
