import {DEFAULT_SETTINGS,PlayerSettings} from './preferences';
import {TECHNICAL_MACHINES,TM_RESEARCH_REWARDS} from './data/moveUnlocks';
import {applyKantoProgress} from './data/kantoRewards';
export type TmDiscoverySource='overworld'|'trainer'|'research'|'quest'|'stage';
export interface TmDiscovery {id:string;source:TmDiscoverySource;}
export interface RunRecord { result:'victory'|'defeat'; pokemon:string; stage:string; level:number; time:number; defeated:number; }
export interface SaveData { version:2; lastRun?:RunRecord; unlockedPokemon:string[]; unlockedStages:string[]; unlockedItems:string[]; pokedex:string[]; achievements:string[]; claimedResearch:string[]; research:Record<string,number>; best:Record<string,{time:number;level:number;defeated:number}>; settings:PlayerSettings; favoritePokemon?:number[];completedStages?:string[];discoveredLocations?:string[];discoveredTms:string[];tmDiscoveries:TmDiscovery[]; }
const KEY='pokemon-survivors-save';
/** Additive repair for saves made before the forest boss reward was wired up. */
export function applyBossUnlocks(save:SaveData){
 const defeated=(save.research.beedrill??0)>0||(save.research.viridianWins??0)>0||(save.completedStages??[]).includes('viridian')||(save.lastRun?.result==='victory'&&save.lastRun.stage==='viridian');
 if(!defeated)return false;
 let changed=false;
 for(const [list,id] of [[save.unlockedPokemon,'weedle'],[save.unlockedStages,'pewterGym'],[save.achievements,'first-boss']] as const)if(!list.includes(id)){list.push(id);changed=true;}
 return changed;
}
export const freshSave=():SaveData=>({version:2,completedStages:[],discoveredLocations:[],discoveredTms:[],tmDiscoveries:[],unlockedPokemon:['bulbasaur','charmander','squirtle'],unlockedStages:['viridian'],unlockedItems:['leftovers','miracleSeed','charcoal','mysticWater'],pokedex:['bulbasaur','charmander','squirtle'],achievements:[],claimedResearch:[],research:{enemiesDefeated:0,caterpie:0,weedle:0,pidgeotto:0,beedrill:0,evolutions:0,viridianWins:0,pokeBalls:0,poisonApplied:0},best:{},settings:{...DEFAULT_SETTINGS}});
function migrate(raw:any):SaveData {const save=freshSave();if(!raw||typeof raw!=='object'||![1,2].includes(raw.version))return save;const migrated={...save,...raw,version:2,research:{...save.research,...raw.research},settings:{...save.settings,...raw.settings},discoveredTms:Array.isArray(raw.discoveredTms)?[...new Set(raw.discoveredTms.filter((id:unknown)=>typeof id==='string'))]:[],tmDiscoveries:Array.isArray(raw.tmDiscoveries)?raw.tmDiscoveries.filter((entry:any)=>entry&&typeof entry.id==='string'&&['overworld','trainer','research','quest','stage'].includes(entry.source)):[]} as SaveData;if(raw.version===1&&raw.lastRun)migrated.lastRun={...raw.lastRun,stage:raw.lastRun.stage??'viridian'};migrated.completedStages=Array.isArray(raw.completedStages)?raw.completedStages.filter((id:unknown)=>typeof id==='string'):[];migrated.unlockedPokemon=Array.isArray(raw.unlockedPokemon)?[...raw.unlockedPokemon]:[...save.unlockedPokemon];applyBossUnlocks(migrated);applyKantoProgress(migrated);return migrated;}
export function discoverTmInSave(save:SaveData,id:string,source:TmDiscoverySource='research'){
 if(!TECHNICAL_MACHINES.some(tm=>tm.id===id)||save.discoveredTms.includes(id))return false;
 save.discoveredTms.push(id);save.tmDiscoveries.push({id,source});return true;
}
export function discoverTm(id:string,storage:Storage=localStorage,source:TmDiscoverySource='research'){
 const save=loadSave(storage),changed=discoverTmInSave(save,id,source);if(changed)writeSave(save,storage);return changed;
}
export function claimTmResearchRewards(save:SaveData){
 const discovered:string[]=[];for(const reward of TM_RESEARCH_REWARDS)if((save.research[reward.research]??0)>=reward.count&&discoverTmInSave(save,reward.tm,'research'))discovered.push(reward.tm);return discovered;
}
export function loadSave(storage:Storage=localStorage):SaveData {try{return migrate(JSON.parse(storage.getItem(KEY)||'null'));}catch{return freshSave();}}
export function writeSave(save:SaveData,storage:Storage=localStorage){storage.setItem(KEY,JSON.stringify(save));}
export function recordForestDiscoveries(ids:readonly string[],storage:Storage=localStorage){
 const save=loadSave(storage),known=new Set(['entrance','pikachu-hollow','pikachu-encounter','beedrill-nest','pewter-exit']);let changed=false;
 save.discoveredLocations??=[];
 for(const id of ids){const key=`viridian:${id}`;if((known.has(id)||id==='campsite'||id.startsWith('campsite:')||id.startsWith('ancient-tree:')||id.startsWith('tm-cache:'))&&!save.discoveredLocations.includes(key)){save.discoveredLocations.push(key);changed=true;}}
 if(changed)writeSave(save,storage);return changed;
}
/** A point of interest found on a v0.9.0 stage. Hidden destinations use their own id (see campaign secrets). */
export function recordStageDiscovery(stage:string,id:string,storage:Storage=localStorage){const save=loadSave(storage),keys=[`${stage}:${id}`,...(STAGE_SECRET_LANDMARKS[`${stage}:${id}`]?[STAGE_SECRET_LANDMARKS[`${stage}:${id}`]]:[])];let changed=false;save.discoveredLocations??=[];for(const key of keys)if(!save.discoveredLocations.includes(key)){save.discoveredLocations.push(key);changed=true;}if(changed)writeSave(save,storage);return changed;}
/** Landmarks that reveal a hidden campaign destination. */
export const STAGE_SECRET_LANDMARKS:Readonly<Record<string,string>>={'mtMoon:fossil-chamber-entrance':'mtMoonFossilChamber','mansion:secret-door':'mansionSecretLab'};
export function toggleFavorite(dex:number,storage:Storage=localStorage){const save=loadSave(storage),favorites=save.favoritePokemon??[];save.favoritePokemon=favorites.includes(dex)?favorites.filter(value=>value!==dex):[...favorites,dex];writeSave(save,storage);return save;}
export function updateSettings(patch:Partial<PlayerSettings>,storage:Storage=localStorage){const save=loadSave(storage);save.settings={...save.settings,...patch};writeSave(save,storage);return save.settings;}
export function discover(species:string,storage:Storage=localStorage){const save=loadSave(storage);if(!save.pokedex.includes(species)){save.pokedex.push(species);writeSave(save,storage);}}
export function recordEvolution(species:string,storage:Storage=localStorage){const save=loadSave(storage);save.research.evolutions++;if(!save.pokedex.includes(species))save.pokedex.push(species);writeSave(save,storage);}
export function recordRun(run:RunRecord,storage:Storage=localStorage):SaveData {const save=loadSave(storage);save.lastRun=run;if(run.result==='victory'&&!(save.completedStages??[]).includes(run.stage))save.completedStages=[...(save.completedStages??[]),run.stage];save.research.enemiesDefeated+=run.defeated;if(run.result==='victory'&&run.stage==='viridian'){save.research.viridianWins++;if(!save.unlockedStages.includes('mtMoon'))save.unlockedStages.push('mtMoon');}const old=save.best[run.stage];if(!old||run.level>old.level||(run.level===old.level&&(run.defeated>old.defeated||(run.defeated===old.defeated&&run.time>old.time))))save.best[run.stage]={time:run.time,level:run.level,defeated:run.defeated};applyBossUnlocks(save);applyKantoProgress(save);claimTmResearchRewards(save);writeSave(save,storage);return save;}
export function recordEvent(kind:'defeat'|'ball'|'poison',id='',storage:Storage=localStorage){const save=loadSave(storage);if(kind==='defeat'){save.research[id]=(save.research[id]??0)+1;if(id==='beedrill'&&!save.achievements.includes('first-boss'))save.achievements.push('first-boss');}if(kind==='ball')save.research.pokeBalls++;if(kind==='poison')save.research.poisonApplied++;if(save.research.caterpie>=50&&!save.claimedResearch.includes('caterpie-50'))save.claimedResearch.push('caterpie-50');if(save.research.weedle>=50&&!save.claimedResearch.includes('weedle-50'))save.claimedResearch.push('weedle-50');if(save.research.pidgeotto>=1&&!save.claimedResearch.includes('pidgeotto-elite'))save.claimedResearch.push('pidgeotto-elite');applyBossUnlocks(save);applyKantoProgress(save);claimTmResearchRewards(save);writeSave(save,storage);return save;}
export function recordSessionEvents(defeats:Record<string,number>,balls:number,storage:Storage=localStorage){const save=loadSave(storage);for(const [id,count] of Object.entries(defeats)){save.research[id]=(save.research[id]??0)+count;if(id==='beedrill'&&count>0&&!save.achievements.includes('first-boss'))save.achievements.push('first-boss');}save.research.pokeBalls+=balls;if(save.research.caterpie>=50&&!save.claimedResearch.includes('caterpie-50'))save.claimedResearch.push('caterpie-50');if(save.research.weedle>=50&&!save.claimedResearch.includes('weedle-50'))save.claimedResearch.push('weedle-50');if(save.research.pidgeotto>=1&&!save.claimedResearch.includes('pidgeotto-elite'))save.claimedResearch.push('pidgeotto-elite');applyBossUnlocks(save);applyKantoProgress(save);claimTmResearchRewards(save);writeSave(save,storage);return save;}
