import {DEFAULT_SETTINGS,PlayerSettings} from './preferences';
import {TECHNICAL_MACHINES,TM_RESEARCH_REWARDS} from './data/moveUnlocks';
import {applyKantoProgress,KANTO_UNLOCKS} from './data/kantoRewards';
import {KANTO_SPECIES} from './data/kantoSpecies';
export type TmDiscoverySource='overworld'|'trainer'|'research'|'quest'|'stage';
export interface TmDiscovery {id:string;source:TmDiscoverySource;}
export interface RunRecord { result:'victory'|'defeat'; pokemon:string; stage:string; level:number; time:number; defeated:number; }
export interface SaveData { version:2; lastRun?:RunRecord; unlockedPokemon:string[]; unlockedStages:string[]; unlockedItems:string[]; pokedex:string[]; achievements:string[]; claimedResearch:string[]; research:Record<string,number>; best:Record<string,{time:number;level:number;defeated:number}>; settings:PlayerSettings; favoritePokemon?:number[];completedStages?:string[];discoveredLocations?:string[];discoveredTms:string[];tmDiscoveries:TmDiscovery[]; }
export const SAVE_KEY='pokemon-survivors-save';
export const FAST_SAVE_KEY=SAVE_KEY+'-fast';
/** The test profile never shares a key with ordinary play, including on menu screens. */
export function isFastMode(){
 return typeof location!=='undefined'&&process.env.NODE_ENV==='development'&&new URLSearchParams(location.search).get('fast')==='1';
}
const profileKey=()=>isFastMode()?FAST_SAVE_KEY:SAVE_KEY;
// One fallback per profile and storage object. Never overwrite an unreadable save
// with the fresh placeholder returned after a read or schema failure.
interface SaveSession {warning:string;pending?:string;lastGood?:string;}
const sessions=new WeakMap<object,Map<string,SaveSession>>();
const browserProfile={};
function session(storage?:Storage){
 const owner=storage??browserProfile,key=profileKey();
 let profiles=sessions.get(owner);
 if(!profiles){profiles=new Map();sessions.set(owner,profiles);}
 if(!profiles.has(key))profiles.set(key,{warning:''});
 return profiles.get(key)!;
}
export function saveWarning(storage?:Storage){return session(storage).warning;}
export const SAVE_WARNING_EVENT='pokemon-save-warning';
function warn(state:SaveSession,message:string){
 if(state.warning===message)return;
 state.warning=message;
 if(typeof window!=='undefined')window.dispatchEvent(new Event(SAVE_WARNING_EVENT));
}
/** Additive repair for saves made before the forest boss reward was wired up. */
export function applyBossUnlocks(save:SaveData){
 const defeated=(save.research.beedrill??0)>0||(save.research.viridianWins??0)>0||(save.completedStages??[]).includes('viridian')||(save.lastRun?.result==='victory'&&save.lastRun.stage==='viridian');
 if(!defeated)return false;
 let changed=false;
 for(const [list,id] of [[save.unlockedPokemon,'weedle'],[save.unlockedStages,'pewterGym'],[save.achievements,'first-boss']] as const)if(!list.includes(id)){list.push(id);changed=true;}
 return changed;
}
export const freshSave=():SaveData=>({version:2,completedStages:[],discoveredLocations:[],discoveredTms:[],tmDiscoveries:[],unlockedPokemon:['bulbasaur','charmander','squirtle'],unlockedStages:['viridian'],unlockedItems:['leftovers','miracleSeed','charcoal','mysticWater'],pokedex:['bulbasaur','charmander','squirtle'],achievements:[],claimedResearch:[],research:{enemiesDefeated:0,caterpie:0,weedle:0,pidgeotto:0,beedrill:0,evolutions:0,viridianWins:0,pokeBalls:0,poisonApplied:0},best:{},settings:{...DEFAULT_SETTINGS}});
type JsonObject=Record<string,unknown>;
const object=(value:unknown):value is JsonObject=>!!value&&typeof value==='object'&&!Array.isArray(value);
const count=(value:unknown)=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=0;
const identifier=(id:unknown)=>typeof id==='string'&&id.length>0&&id.length<=256&&!Object.hasOwn(Object.prototype,id);
const speciesIds=new Set(KANTO_SPECIES.map(species=>species.id));
const knownSpecies=(id:unknown)=>typeof id==='string'&&speciesIds.has(id);
// Older profiles may contain evolved forms alongside a playable partner, and
// may lack all three original starters. Keep those records intact.
function validPartners(ids:unknown){
 return Array.isArray(ids)&&ids.every(knownSpecies)&&ids.some(id=>Object.hasOwn(KANTO_UNLOCKS,id));
}
function runStats(value:unknown){
 return object(value)&&count(value.level)&&count(value.defeated)&&typeof value.time==='number'&&Number.isFinite(value.time)&&value.time>=0;
}
const sources:TmDiscoverySource[]=['overworld','trainer','research','quest','stage'];
/** Validate present fields before any merge. v1 and early v2 saves legitimately omit later fields. */
function migrate(raw:unknown):SaveData {
 if(!object(raw)||(raw.version!==1&&raw.version!==2))throw Error('Unsupported save version.');
 const save=freshSave();
 for(const key of ['unlockedPokemon','unlockedStages','unlockedItems','pokedex','achievements','claimedResearch','completedStages','discoveredLocations','discoveredTms'] as const){
  const list=raw[key];
  if(list===undefined)continue;
  if(!Array.isArray(list)||!list.every(identifier))throw Error('Invalid '+key+'.');
  save[key]=[...new Set<string>(list)];
 }
 if(!validPartners(save.unlockedPokemon))throw Error('Invalid partner list.');
 const research=raw.research,best=raw.best,settings=raw.settings;
 if(research!==undefined){
  if(!object(research)||!Object.entries(research).every(([key,value])=>identifier(key)&&count(value)))throw Error('Invalid research totals.');
  Object.assign(save.research,research);
 }
 if(best!==undefined){
  if(!object(best)||!Object.entries(best).every(([key,value])=>identifier(key)&&runStats(value)))throw Error('Invalid best runs.');
  save.best=best as SaveData['best'];
 }
 if(raw.lastRun!==undefined&&raw.lastRun!==null){
  const run=raw.lastRun;
  if(!object(run)||!runStats(run)||!knownSpecies(run.pokemon)||(run.result!=='victory'&&run.result!=='defeat'))throw Error('Invalid last run.');
  const stage=run.stage??(raw.version===1?'viridian':undefined);
  if(!identifier(stage))throw Error('Invalid stage.');
  save.lastRun={...run,stage} as RunRecord;
 }
 if(settings!==undefined){
  if(!object(settings))throw Error('Invalid settings.');
  const prefs={...save.settings,...settings};
  if([prefs.reducedMotion,prefs.damageNumbers,prefs.screenShake,prefs.soundEffects].some(v=>typeof v!=='boolean')||
    !Number.isFinite(prefs.sfxVolume)||prefs.sfxVolume<0||prefs.sfxVolume>1||
    !['off','subtle','standard'].includes(prefs.canopyIntensity))throw Error('Invalid preference value.');
  save.settings=prefs;
 }
 if(raw.favoritePokemon!==undefined){
  if(!Array.isArray(raw.favoritePokemon)||!raw.favoritePokemon.every(v=>count(v)&&v>0))throw Error('Invalid favorites.');
  save.favoritePokemon=[...new Set<number>(raw.favoritePokemon)];
 }
 if(raw.tmDiscoveries!==undefined){
  if(!Array.isArray(raw.tmDiscoveries)||!raw.tmDiscoveries.every(v=>object(v)&&identifier(v.id)&&sources.includes(v.source as TmDiscoverySource)))throw Error('Invalid TM history.');
  save.tmDiscoveries=raw.tmDiscoveries;
 }
 applyBossUnlocks(save);applyKantoProgress(save);
 return save;
}
export function discoverTmInSave(save:SaveData,id:string,source:TmDiscoverySource='research'){
 if(!TECHNICAL_MACHINES.some(tm=>tm.id===id)||save.discoveredTms.includes(id))return false;
 save.discoveredTms.push(id);save.tmDiscoveries.push({id,source});return true;
}
export function discoverTm(id:string,storage?:Storage,source:TmDiscoverySource='research'){
 const save=loadSave(storage),changed=discoverTmInSave(save,id,source);if(changed)writeSave(save,storage);return changed;
}
export function claimTmResearchRewards(save:SaveData){
 const discovered:string[]=[];for(const reward of TM_RESEARCH_REWARDS)if((save.research[reward.research]??0)>=reward.count&&discoverTmInSave(save,reward.tm,'research'))discovered.push(reward.tm);return discovered;
}
function validated(text:string|null|undefined){
 if(!text)return;
 try{return migrate(JSON.parse(text));}catch{return;}
}
const volatileWarning='Save unavailable. Progress stays in this tab. Export it in Settings.';
export function loadSave(storage?:Storage):SaveData {
 const state=session(storage);
 if(state.pending!==undefined)return JSON.parse(state.pending) as SaveData;
 try{
  const source=storage??localStorage,key=profileKey(),text=source.getItem(key);
  if(text===null){state.lastGood=undefined;return freshSave();}
  const save=validated(text);
  if(save){state.lastGood=text;return save;}
  const previous=validated(source.getItem(key+'-backup'))??validated(state.lastGood);
  state.pending=JSON.stringify(previous??freshSave());
  warn(state,previous?'Save damaged. Using a backup in this tab. Restore it in Settings.':'Save unreadable. Original preserved. Import a backup in Settings.');
 }catch{
  state.pending=JSON.stringify(validated(state.lastGood)??freshSave());
  warn(state,volatileWarning);
 }
 return JSON.parse(state.pending!) as SaveData;
}
/** Change the active profile only after a replacement passes validation and storage accepts it. */
function persist(save:SaveData,storage?:Storage,restore=false){
 if(!validPartners(save.unlockedPokemon))return false;
 const state=session(storage),key=profileKey(),text=JSON.stringify(save);
 if(!restore&&state.pending!==undefined){state.pending=text;return false;}
 try{
  const target=storage??localStorage,previous=target.getItem(key);
  let snapshotKey=key+'-backup',snapshot=previous??text;
  if(previous!==null&&!validated(previous)){
   if(!restore){state.pending=text;warn(state,'Save unreadable. Original preserved. Export progress in Settings.');return false;}
   // Only explicit recovery may replace a damaged primary. Preserve it separately.
   snapshotKey=key+'-damaged';
  }
  const oldSnapshot=target.getItem(snapshotKey);
  // A missing primary must not erase the only surviving backup.
  if(previous===null&&validated(oldSnapshot))snapshot=oldSnapshot!;
  const changed=previous!==text&&oldSnapshot!==snapshot;
  if(changed)target.setItem(snapshotKey,snapshot);
  try{target.setItem(key,text);}catch(error){
   // A larger replacement can exceed quota even when saving its backup succeeded.
   if(changed){
    if(oldSnapshot===null)target.removeItem(snapshotKey);
    else target.setItem(snapshotKey,oldSnapshot);
   }
   throw error;
  }
  state.lastGood=text;state.pending=undefined;warn(state,'');return true;
 }catch{
  if(!restore){state.pending=text;warn(state,volatileWarning);}
  return false;
 }
}
export function writeSave(save:SaveData,storage?:Storage){return persist(save,storage);}
export function exportSave(storage?:Storage){
 return JSON.stringify({format:'pokemon-survivors',profile:isFastMode()?'fast':'normal',save:loadSave(storage)},null,2);
}
/** Return a verified prior snapshot for an explicit restore. Never trust raw backup bytes. */
export function previousBackup(storage?:Storage):string|undefined{
 try{
  const previous=validated((storage??localStorage).getItem(profileKey()+'-backup'));
  if(previous)return JSON.stringify({format:'pokemon-survivors',profile:isFastMode()?'fast':'normal',save:previous});
 }catch{/* Backup unavailable, but export of this tab is still possible. */}
}
export function readBackup(text:string):SaveData {
 let file:unknown;
 try{file=JSON.parse(text);}catch{throw Error('Select a Pokémon Survivors JSON backup.');}
 if(!object(file))throw Error('Invalid backup.');
 if(file.format==='pokemon-survivors'){
  if(file.profile!==(isFastMode()?'fast':'normal'))throw Error('Test and normal saves use separate profiles.');
  file=file.save;
 }
 // Also support complete original v1/v2 save JSON exported from an older installation.
 if(!object(file)||!Array.isArray(file.unlockedPokemon)||
  !Array.isArray(file.unlockedStages)||!object(file.research))throw Error('Incomplete save. Your progress was left intact.');
 return migrate(file);
}
export function importSave(text:string,storage?:Storage){
 const save=readBackup(text);
 if(!persist(save,storage,true))throw Error('Restore failed. Check browser storage and try again.');
 return save;
}
export function recordForestDiscoveries(ids:readonly string[],storage?:Storage){
 const save=loadSave(storage),known=new Set(['entrance','pikachu-hollow','pikachu-encounter','beedrill-nest','pewter-exit']);let changed=false;
 save.discoveredLocations??=[];
 for(const id of ids){const key=`viridian:${id}`;if((known.has(id)||id==='campsite'||id.startsWith('campsite:')||id.startsWith('ancient-tree:')||id.startsWith('tm-cache:'))&&!save.discoveredLocations.includes(key)){save.discoveredLocations.push(key);changed=true;}}
 if(changed)writeSave(save,storage);return changed;
}
/** A point of interest found on a v0.9.0 stage. Hidden destinations use their own id (see campaign secrets). */
export function recordStageDiscovery(stage:string,id:string,storage?:Storage){const save=loadSave(storage),keys=[`${stage}:${id}`,...(STAGE_SECRET_LANDMARKS[`${stage}:${id}`]?[STAGE_SECRET_LANDMARKS[`${stage}:${id}`]]:[])];let changed=false;save.discoveredLocations??=[];for(const key of keys)if(!save.discoveredLocations.includes(key)){save.discoveredLocations.push(key);changed=true;}if(changed)writeSave(save,storage);return changed;}
/** Landmarks that reveal a hidden campaign destination. */
export const STAGE_SECRET_LANDMARKS:Readonly<Record<string,string>>={'mtMoon:fossil-chamber-entrance':'mtMoonFossilChamber','mansion:secret-door':'mansionSecretLab'};
export function toggleFavorite(dex:number,storage?:Storage){const save=loadSave(storage),favorites=save.favoritePokemon??[];save.favoritePokemon=favorites.includes(dex)?favorites.filter(value=>value!==dex):[...favorites,dex];writeSave(save,storage);return save;}
export function updateSettings(patch:Partial<PlayerSettings>,storage?:Storage){const save=loadSave(storage);save.settings={...save.settings,...patch};writeSave(save,storage);return save.settings;}
export function discover(species:string,storage?:Storage){const save=loadSave(storage);if(!save.pokedex.includes(species)){save.pokedex.push(species);writeSave(save,storage);}}
export function recordEvolution(species:string,storage?:Storage){const save=loadSave(storage);save.research.evolutions++;if(!save.pokedex.includes(species))save.pokedex.push(species);writeSave(save,storage);}
export function recordRun(run:RunRecord,storage?:Storage,countedDefeats=0):SaveData {const save=loadSave(storage);save.lastRun=run;if(run.result==='victory'&&!(save.completedStages??[]).includes(run.stage))save.completedStages=[...(save.completedStages??[]),run.stage];save.research.enemiesDefeated+=Math.max(0,run.defeated-countedDefeats);if(run.result==='victory'&&run.stage==='viridian'){save.research.viridianWins++;if(!save.unlockedStages.includes('mtMoon'))save.unlockedStages.push('mtMoon');}const old=save.best[run.stage];if(!old||run.level>old.level||(run.level===old.level&&(run.defeated>old.defeated||(run.defeated===old.defeated&&run.time>old.time))))save.best[run.stage]={time:run.time,level:run.level,defeated:run.defeated};applyBossUnlocks(save);applyKantoProgress(save);claimTmResearchRewards(save);writeSave(save,storage);return save;}
export function recordEvent(kind:'defeat'|'ball'|'poison',id='',storage?:Storage){const save=loadSave(storage);if(kind==='defeat'){save.research[id]=(save.research[id]??0)+1;if(id==='beedrill'&&!save.achievements.includes('first-boss'))save.achievements.push('first-boss');}if(kind==='ball')save.research.pokeBalls++;if(kind==='poison')save.research.poisonApplied++;if(save.research.caterpie>=50&&!save.claimedResearch.includes('caterpie-50'))save.claimedResearch.push('caterpie-50');if(save.research.weedle>=50&&!save.claimedResearch.includes('weedle-50'))save.claimedResearch.push('weedle-50');if(save.research.pidgeotto>=1&&!save.claimedResearch.includes('pidgeotto-elite'))save.claimedResearch.push('pidgeotto-elite');applyBossUnlocks(save);applyKantoProgress(save);claimTmResearchRewards(save);writeSave(save,storage);return save;}
export function recordSessionEvents(defeats:Record<string,number>,balls:number,storage?:Storage,countTotals=false){const save=loadSave(storage);for(const [id,count] of Object.entries(defeats)){if(countTotals)save.research.enemiesDefeated+=count;save.research[id]=(save.research[id]??0)+count;if(id==='beedrill'&&count>0&&!save.achievements.includes('first-boss'))save.achievements.push('first-boss');}save.research.pokeBalls+=balls;if(save.research.caterpie>=50&&!save.claimedResearch.includes('caterpie-50'))save.claimedResearch.push('caterpie-50');if(save.research.weedle>=50&&!save.claimedResearch.includes('weedle-50'))save.claimedResearch.push('weedle-50');if(save.research.pidgeotto>=1&&!save.claimedResearch.includes('pidgeotto-elite'))save.claimedResearch.push('pidgeotto-elite');applyBossUnlocks(save);applyKantoProgress(save);claimTmResearchRewards(save);writeSave(save,storage);return save;}
