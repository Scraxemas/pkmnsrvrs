import {afterEach,describe,expect,it,vi} from 'vitest';
import {FAST_SAVE_KEY,SAVE_KEY,exportSave,freshSave,importSave,isFastMode,loadSave,previousBackup,readBackup,recordRun,recordSessionEvents,saveWarning,updateSettings,writeSave} from '../src/save';
import {CHARACTER_RECORDS,evolutionPaths,rosterRequirement} from '../src/ui/characterRoster';
import {KANTO_UNLOCKS} from '../src/data/kantoRewards';

function memory(){
 const map=new Map<string,string>();
 return {getItem:(key:string)=>map.get(key)??null,setItem:(key:string,text:string)=>map.set(key,text),removeItem:(key:string)=>map.delete(key)} as unknown as Storage;
}
afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs();});

describe('v0.9.1 local saves',()=>{
 it('only uses an isolated test profile for the explicit development flag',()=>{
  vi.stubEnv('NODE_ENV','development');
  const storage=memory();
  const go=(search:string)=>vi.stubGlobal('location',{search});
  go('?fast=0');updateSettings({damageNumbers:false},storage);
  expect(storage.getItem(FAST_SAVE_KEY)).toBeNull();
  go('?fast');expect(isFastMode()).toBe(false);
  go('?fast=1');expect(isFastMode()).toBe(true);
  expect(loadSave(storage).settings.damageNumbers).toBe(true);
  updateSettings({reducedMotion:true},storage);
  const testBackup=exportSave(storage);
  expect(storage.getItem(FAST_SAVE_KEY)).toBeTruthy();
  vi.stubEnv('NODE_ENV','production');
  expect(isFastMode()).toBe(false);
  expect(loadSave(storage).settings).toMatchObject({damageNumbers:false,reducedMotion:false});
  expect(()=>importSave(testBackup,storage)).toThrow(/separate profiles/);
 });
 it('preserves progress across export, restore and reverting a restore',()=>{
  const store=memory(),other=memory();
  const original=recordSessionEvents({rattata:40},4,store,true);
  const backup=exportSave(store);
  updateSettings({reducedMotion:true},other);
  const prior=loadSave(other);
  expect(importSave(backup,other)).toEqual(original);
  expect(loadSave(other).unlockedPokemon).toContain('rattata');
  expect(importSave(previousBackup(other)!,other)).toEqual(prior);
 });
 it('migrates a v1 backup without dropping custom counters or favorites',()=>{
  const save=readBackup(JSON.stringify({version:1,unlockedPokemon:['bulbasaur'],unlockedStages:['viridian'],research:{custom:22},favoritePokemon:[7],
   lastRun:{pokemon:'bulbasaur',level:8,time:40,defeated:2,result:'defeat'}}));
  expect(save).toMatchObject({version:2,research:{custom:22},favoritePokemon:[7],lastRun:{stage:'viridian'}});
 });
 it.each([1,2])('round-trips a v%i Weedle-only profile through file export and previous-save recovery',version=>{
  const from=memory(),to=memory();
  const profile={version,unlockedPokemon:['weedle'],unlockedStages:['viridian'],research:{custom:55},favoritePokemon:[13]};
  from.setItem(SAVE_KEY,JSON.stringify(profile));
  const expected=loadSave(from);
  expect(expected).toMatchObject({...profile,version:2});
  expect(importSave(exportSave(from),to)).toEqual(expected);
  updateSettings({sfxVolume:0},to);
  expect(importSave(previousBackup(to)!,to)).toEqual(expected);
  expect(loadSave(to)).toEqual(expected);
 });
 it('round-trips each playable partner alone and preserves legacy evolved entries',()=>{
  for(const id of Object.keys(KANTO_UNLOCKS)){
   const raw={...freshSave(),unlockedPokemon:[id]};
   const store=memory();
   importSave(JSON.stringify(raw),store);
   expect(readBackup(exportSave(store)).unlockedPokemon).toEqual([id]);
  }
  const legacy={...freshSave(),unlockedPokemon:['weedle','kakuna','beedrill']};
  expect(readBackup(JSON.stringify(legacy))).toEqual(legacy);
 });
 it('rejects malformed, unknown and unplayable partner lists without replacing either snapshot',()=>{
  const store=memory();
  updateSettings({screenShake:true},store);updateSettings({sfxVolume:.2},store);
  const active=store.getItem(SAVE_KEY),backup=previousBackup(store);
  for(const unlockedPokemon of [null,'weedle',[],['kakuna'],['unknown'],['weedle','unknown'],['bulbasaur',42],['weedle',{}],['weedle','constructor']]){
   expect(()=>importSave(JSON.stringify({...freshSave(),unlockedPokemon}),store)).toThrow();
  }
  const lastRun={result:'victory',pokemon:'unknown',stage:'viridian',level:10,time:20,defeated:1};
  expect(()=>importSave(JSON.stringify({...freshSave(),lastRun}),store)).toThrow();
  expect(writeSave({...freshSave(),unlockedPokemon:['weedle','unknown']},store)).toBe(false);
  expect(store.getItem(SAVE_KEY)).toBe(active);expect(previousBackup(store)).toBe(backup);
 });
 it('preserves both snapshots if only the second storage write fails',()=>{
  const store=memory();
  updateSettings({screenShake:true},store);updateSettings({sfxVolume:.4},store);
  const active=store.getItem(SAVE_KEY),backup=previousBackup(store),write=store.setItem;
  store.setItem=(key,text)=>{
   if(key===SAVE_KEY)throw Error('quota');
   write(key,text);
  };
  expect(()=>importSave(JSON.stringify({...freshSave(),unlockedPokemon:['weedle']}),store)).toThrow('Restore failed');
  expect(store.getItem(SAVE_KEY)).toBe(active);expect(previousBackup(store)).toBe(backup);
 });
 it('keeps the only surviving recovery copy when the primary is missing',()=>{
  const store=memory();
  updateSettings({sfxVolume:.9},store);updateSettings({screenShake:true},store);
  const backup=previousBackup(store)!;
  store.removeItem(SAVE_KEY);
  updateSettings({damageNumbers:false},store);
  expect(previousBackup(store)).toBe(backup);
  expect(importSave(backup,store).settings.sfxVolume).toBe(.9);
 });
 it('rejects malformed replacements without changing either stored snapshot',()=>{
  const store=memory();updateSettings({sfxVolume:.1},store);
  const original=store.getItem(SAVE_KEY),backup=previousBackup(store);
  for(const change of [{version:3},{research:{caterpie:-1}},{best:{viridian:{level:-3}}},{settings:{sfxVolume:3}},{favoritePokemon:[{}]},
    {completedStages:'safariZone'},{unlockedPokemon:[{}]},{lastRun:{time:1}},{tmDiscoveries:[{source:'unknown'}]}]){
   expect(()=>importSave(JSON.stringify({...freshSave(),...change}),store)).toThrow();
  }
  for(const text of ['{','null','[]','{"version":2}'])expect(()=>importSave(text,store)).toThrow();
  expect(store.getItem(SAVE_KEY)).toBe(original);expect(previousBackup(store)).toBe(backup);
 });
 it('protects a corrupt primary and supports an explicit recovery from its last valid backup',()=>{
  const store=memory();
  updateSettings({reducedMotion:true},store);updateSettings({screenShake:true},store);
  store.setItem(SAVE_KEY,'{broken');
  expect(loadSave(store).settings).toMatchObject({reducedMotion:true,screenShake:false});
  expect(saveWarning(store)).toContain('backup');
  recordSessionEvents({pidgey:3},1,store,true);
  expect(store.getItem(SAVE_KEY)).toBe('{broken');
  expect(readBackup(exportSave(store)).research.pidgey).toBe(3);
  importSave(previousBackup(store)!,store);
  expect(saveWarning(store)).toBe('');
  expect(store.getItem(SAVE_KEY+'-damaged')).toBe('{broken');
  expect(loadSave(store).settings.reducedMotion).toBe(true);
 });
 it('does not overwrite a future version or quietly claim writes have persisted',()=>{
  const store=memory(),newer=JSON.stringify({...freshSave(),version:3});
  store.setItem(SAVE_KEY,newer);loadSave(store);
  updateSettings({sfxVolume:0},store);
  expect(store.getItem(SAVE_KEY)).toBe(newer);expect(saveWarning(store)).toContain('unreadable');
  expect(loadSave(store).settings.sfxVolume).toBe(0);
 });
 it('survives blocked reads and failed writes without dropping current-tab progress',()=>{
  for(const blocked of [true,false]){
   const store=memory();
   if(blocked)store.getItem=()=>{throw Error('blocked');};
   store.setItem=()=>{throw Error('quota');};
   recordSessionEvents({pikachu:1},1,store,true);updateSettings({damageNumbers:false},store);
   expect(loadSave(store).unlockedPokemon).toContain('pikachu');
   expect(saveWarning(store)).toContain('tab');
   expect(readBackup(exportSave(store)).settings.damageNumbers).toBe(false);
   expect(()=>importSave(exportSave(store),store)).toThrow(/Restore failed/);
   expect(writeSave(loadSave(store),store)).toBe(false);
  }
 });
 it('checkpoints research and counts only remaining defeats on finalization',()=>{
  const store=memory();
  recordSessionEvents({caterpie:5,pidgey:8},1,store,true);
  recordSessionEvents({caterpie:20},2,store,true);
  expect(loadSave(store)).toMatchObject({research:{caterpie:25,pidgey:8,pokeBalls:3,enemiesDefeated:33},discoveredTms:['sv:056']});
  recordRun({pokemon:'squirtle',result:'defeat',stage:'viridian',level:8,time:100,defeated:35},store,33);
  expect(loadSave(store)).toMatchObject({research:{enemiesDefeated:35},lastRun:{defeated:35},best:{viridian:{defeated:35}}});
 });
});
it('renders parallel Eevee evolutions and keeps an ordinary linear chain intact',()=>{
 expect(evolutionPaths(135)).toEqual([[133,134],[133,135],[133,136]]);
 expect(evolutionPaths(2)).toEqual([[1,2,3]]);
 const jolteon=CHARACTER_RECORDS.find(record=>record.dex===135)!;
 expect(rosterRequirement(jolteon,{...freshSave(),pokedex:['jolteon']})).toContain('Eevee with a Thunder Stone from level 22');
});
