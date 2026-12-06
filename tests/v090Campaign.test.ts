import {describe,expect,it} from 'vitest';
import {ENEMIES,MOVES,POKEMON} from '../src/content';
import {KANTO_CAMPAIGN,campaignNode} from '../src/campaign/data';
import {resolveCampaignNode} from '../src/campaign/state';
import {KANTO_FAMILIES} from '../src/data/kantoFamilies';
import {PLAYABLE_BASE_FORMS,type KantoPokemonDef} from '../src/data/kantoRoster';
import {KANTO_BADGES,KANTO_UNLOCKS,STAGE_TMS,applyKantoProgress,earnedBadges,unlockRuleMet,unlockRuleText} from '../src/data/kantoRewards';
import {MOVE_UNLOCKS,TECHNICAL_MACHINES,TM_RESEARCH_REWARDS} from '../src/data/moveUnlocks';
import {KANTO_STAGES,stageDef} from '../src/stages/kantoStages';
import {FOREST_SPECIES} from '../src/stages/stageEncounters';
import {STAGE_SECRET_LANDMARKS,freshSave,loadSave,recordRun,recordSessionEvents,recordStageDiscovery} from '../src/save';
import {CHARACTER_RECORDS,baseCharacterRoster,rosterRequirement,rosterState} from '../src/ui/characterRoster';

const memory=()=>{const data=new Map<string,string>();return{getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>{data.set(k,v);}} as unknown as Storage;};
const bases=['bulbasaur',...PLAYABLE_BASE_FORMS];

describe('v0.9.0 acquisition matrix',()=>{
 it('has exactly one rule for each of the 79 playable families and nothing else',()=>{
  expect(bases).toHaveLength(79);expect(Object.keys(KANTO_UNLOCKS).sort()).toEqual([...bases].sort());
  expect(Object.entries(KANTO_UNLOCKS).filter(([,r])=>r.kind==='start').map(([id])=>id)).toEqual(['bulbasaur','charmander','squirtle']);
 });
 it('every rule can actually be met in play',()=>{
  const wild=new Set<string>([...FOREST_SPECIES,'pikachu',...KANTO_STAGES.flatMap(d=>[...d.waves.flat(),...d.elites])]);
  for(const [id,rule] of Object.entries(KANTO_UNLOCKS)){
   if(rule.kind==='clear')expect(rule.stage==='viridian'||!!stageDef(rule.stage),id).toBe(true);
   if(rule.kind==='defeat'){expect(ENEMIES[rule.species],id).toBeDefined();expect(wild.has(rule.species),`${id}: ${rule.species} never appears in the wild`).toBe(true);expect(rule.count).toBeGreaterThan(0);expect(rule.count).toBeLessThanOrEqual(100);}
  }
 });
 it('keeps legendary and mythical partners behind their own late stages',()=>{
  for(const id of bases){const def=POKEMON[id] as KantoPokemonDef;if(!def.legendary&&!def.mythical)continue;const rule=KANTO_UNLOCKS[id];expect(rule.kind,id).toBe('clear');
   const stage=stageDef((rule as {stage:string}).stage)!;expect(stage.tier,id).toBeGreaterThanOrEqual(9);expect(stage.bosses.flat().some(b=>b.species===id),id).toBe(true);}
  expect(KANTO_UNLOCKS.mew).toEqual({kind:'clear',stage:'mansionSecretLab'});expect(KANTO_UNLOCKS.mewtwo).toEqual({kind:'clear',stage:'ceruleanCave'});
 });
 it('grants partners from recorded clears and defeat counts only, once, and never removes any',()=>{
  const save=freshSave();expect(applyKantoProgress(save)).toBe(false);expect(save.unlockedPokemon).toEqual(['bulbasaur','charmander','squirtle']);
  save.research.rattata=39;applyKantoProgress(save);expect(save.unlockedPokemon).not.toContain('rattata');
  save.research.rattata=40;expect(applyKantoProgress(save)).toBe(true);expect(applyKantoProgress(save)).toBe(false);expect(save.unlockedPokemon.filter(id=>id==='rattata')).toHaveLength(1);
  save.completedStages=['fightingDojo'];applyKantoProgress(save);expect(save.unlockedPokemon).toEqual(expect.arrayContaining(['hitmonlee','hitmonchan']));
  // A save that somehow lacks a starter is left alone; unlocked stage flags and art never grant a partner.
  const odd=freshSave();odd.unlockedPokemon=['squirtle'];odd.unlockedStages=KANTO_CAMPAIGN.nodes.map(n=>n.id);odd.pokedex=Object.keys(POKEMON);applyKantoProgress(odd);expect(odd.unlockedPokemon).toEqual(['squirtle']);
 });
 it('a full campaign record unlocks every family, every TM with a stage source and all eight badges',()=>{
  const save=freshSave();save.completedStages=KANTO_CAMPAIGN.nodes.map(n=>n.id);for(const rule of Object.values(KANTO_UNLOCKS))if(rule.kind==='defeat')save.research[rule.species]=rule.count;
  applyKantoProgress(save);expect([...save.unlockedPokemon].sort()).toEqual([...bases].sort());expect(earnedBadges(save)).toEqual(Object.values(KANTO_BADGES));
  for(const tm of Object.values(STAGE_TMS))expect(save.discoveredTms).toContain(tm);expect(save.tmDiscoveries.every(entry=>entry.source==='stage')).toBe(true);
 });
 it('shows the real requirement and progress on the roster',()=>{
  const save=freshSave();save.pokedex.push('rattata','mew','geodude');save.research.rattata=12;const find=(id:string)=>CHARACTER_RECORDS.find(r=>r.id===id)!;
  expect(rosterState(find('rattata'),save)).toBe('locked');expect(rosterRequirement(find('rattata'),save)).toBe('Defeat 40 Rattata to unlock (12/40).');
  expect(rosterRequirement(find('geodude'),save)).toBe('Clear Pewter Gym to unlock.');expect(rosterRequirement(find('mew'),save)).toContain('Mansion Secret Laboratory');
  expect(unlockRuleText({kind:'start'},save,{species:id=>id,stage:id=>id})).toBe('Available from the start.');expect(unlockRuleMet({kind:'clear',stage:'viridian'},{...save,research:{...save.research,beedrill:1}})).toBe(true);
  // The character roster lists exactly the 79 base forms, each a real starting partner with a combat definition.
  const roster=baseCharacterRoster();expect(roster.map(r=>r.id).sort()).toEqual([...bases].sort());expect(roster.every(r=>r.startingPartner&&r.combat)).toBe(true);
  expect(CHARACTER_RECORDS.filter(r=>r.startingPartner)).toHaveLength(79);
 });
});

describe('v0.9.0 TM distribution and badges',()=>{
 it('gives every Technical Machine exactly one source',()=>{
  const sources=new Map<string,string[]>();const add=(tm:string,source:string)=>sources.set(tm,[...(sources.get(tm)??[]),source]);
  for(const [stage,tm] of Object.entries(STAGE_TMS))add(tm,stage);for(const reward of TM_RESEARCH_REWARDS)add(reward.tm,'research');add('sv:020','forest cache');
  for(const tm of TECHNICAL_MACHINES)expect(sources.get(tm.id),tm.id).toHaveLength(1);
  expect([...sources.keys()].sort()).toEqual(TECHNICAL_MACHINES.map(tm=>tm.id).sort());
  for(const stage of Object.keys(STAGE_TMS))expect(campaignNode(stage),stage).toBeDefined();
 });
 it('uses real machine numbers and registered moves, and labels each generation',()=>{
  const gen1:Record<string,number>={megaDrain:21,hyperBeam:15,payDay:16,counter:18,reflect:33,metronome:35,skullBash:40,skyAttack:43,psywave:46};
  for(const tm of TECHNICAL_MACHINES){expect(MOVES[tm.moveId],tm.id).toBeDefined();if(tm.generation==='gen1'){expect(gen1[tm.moveId]).toBe(tm.number);expect(tm.label).toMatch(/^Generation I TM\d\d$/);}}
  expect(new Set(TECHNICAL_MACHINES.map(tm=>tm.id)).size).toBe(TECHNICAL_MACHINES.length);expect(new Set(TECHNICAL_MACHINES.map(tm=>tm.moveId)).size).toBe(TECHNICAL_MACHINES.length);
 });
 it('never puts a v0.9.0 family\'s first move, signature or evolution move behind a machine',()=>{
  for(const family of KANTO_FAMILIES)for(const move of [...family.signature,...Object.values(family.gains??{})])expect(MOVE_UNLOCKS[move]?.tm,`${family.base}:${move}`).toBeUndefined();
  for(const id of bases)expect(MOVE_UNLOCKS[POKEMON[id].startingMove]?.tm,id).toBeUndefined();
 });
 it('awards the eight badges from the eight gyms in story order',()=>{
  const gyms=KANTO_CAMPAIGN.nodes.filter(n=>n.kind==='gym');expect(gyms.map(n=>n.id)).toEqual(Object.keys(KANTO_BADGES));for(const gym of gyms){expect(gym.badge).toBe(KANTO_BADGES[gym.id]);expect(stageDef(gym.id)!.mode).toBe('gym');expect(stageDef(gym.id)!.bosses.length).toBeGreaterThanOrEqual(2);}
  const save=freshSave();expect(earnedBadges(save)).toEqual([]);save.completedStages=['pewterGym','ceruleanGym'];expect(earnedBadges(save)).toEqual(['Boulder Badge','Cascade Badge']);
 });
});

describe('v0.9.0 campaign persistence',()=>{
 it('clearing a stage records it, opens the next one and pays its rewards through the real save path',()=>{
  const storage=memory();recordRun({result:'victory',pokemon:'squirtle',stage:'viridian',level:30,time:1800,defeated:500},storage);
  let save=recordRun({result:'victory',pokemon:'squirtle',stage:'pewterGym',level:28,time:1200,defeated:400},storage);
  expect(save.completedStages).toEqual(['viridian','pewterGym']);expect(save.unlockedPokemon).toContain('geodude');expect(save.discoveredTms).toContain('sv:066');expect(save.best.pewterGym).toMatchObject({level:28});
  expect(resolveCampaignNode(campaignNode('mtMoon')!,save).launchable).toBe(true);expect(resolveCampaignNode(campaignNode('ceruleanGym')!,save).launchable).toBe(false);
  save=recordRun({result:'defeat',pokemon:'squirtle',stage:'mtMoon',level:12,time:600,defeated:150},storage);expect(save.completedStages).not.toContain('mtMoon');expect(save.unlockedPokemon).not.toContain('clefairy');
  save=recordSessionEvents({zubat:80},0,storage);expect(save.unlockedPokemon).toContain('zubat');expect(loadSave(storage)).toEqual(save);
 });
 it('a discovered entrance reveals its hidden destination and survives a reload',()=>{
  const storage=memory();expect(Object.values(STAGE_SECRET_LANDMARKS).sort()).toEqual(KANTO_CAMPAIGN.secrets.map(s=>s.id).sort());
  for(const key of Object.keys(STAGE_SECRET_LANDMARKS)){const [stage,landmark]=key.split(':');expect(stageDef(stage)!.layout.landmarks).toContain(landmark);}
  expect(recordStageDiscovery('mtMoon','moon-stone-altar',storage)).toBe(true);expect(loadSave(storage).discoveredLocations).toEqual(['mtMoon:moon-stone-altar']);
  expect(recordStageDiscovery('mtMoon','fossil-chamber-entrance',storage)).toBe(true);expect(recordStageDiscovery('mtMoon','fossil-chamber-entrance',storage)).toBe(false);
  const save=loadSave(storage);expect(save.discoveredLocations).toContain('mtMoonFossilChamber');expect(resolveCampaignNode(campaignNode('mtMoonFossilChamber')!,save).launchable).toBe(true);expect(resolveCampaignNode(campaignNode('mtMoon')!,save)).toMatchObject({found:1,secrets:1});
 });
 it('older saves load unchanged apart from what they have already earned',()=>{
  const v1={version:1,unlockedPokemon:['bulbasaur','charmander','squirtle'],unlockedStages:['viridian'],research:{enemiesDefeated:900,caterpie:40,weedle:60},best:{viridian:{time:900,level:22,defeated:300}},favoritePokemon:[4]};
  const save=loadSave({getItem:()=>JSON.stringify(v1)} as unknown as Storage);
  expect(save.unlockedPokemon).toEqual(v1.unlockedPokemon);expect(save.completedStages).toEqual([]);expect(save.best).toEqual(v1.best);expect(save.favoritePokemon).toEqual([4]);expect(save.research).toMatchObject(v1.research);expect(save.discoveredLocations).toEqual([]);
  expect(KANTO_CAMPAIGN.nodes.filter(n=>resolveCampaignNode(n,save).launchable).map(n=>n.id)).toEqual(['viridian']);
 });
});
