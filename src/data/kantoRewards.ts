import {TECHNICAL_MACHINES} from './moveUnlocks';

/**
 * v0.9.0 campaign rewards, as pure data: how every playable family is unlocked, which Technical Machine each
 * destination awards on its first clear, and which gyms award badges. Nothing here is granted by art or by a
 * menu entry: `applyKantoProgress` reads only what the save actually records (clears and defeat counts).
 */
export type UnlockRule={kind:'start'}|{kind:'clear';stage:string}|{kind:'defeat';species:string;count:number};
const clear=(stage:string):UnlockRule=>({kind:'clear',stage}),defeat=(species:string,count:number):UnlockRule=>({kind:'defeat',species,count});
/** One rule per playable base form (79 families). Legendary and mythical partners need their own late stages. */
export const KANTO_UNLOCKS:Readonly<Record<string,UnlockRule>>={
 bulbasaur:{kind:'start'},charmander:{kind:'start'},squirtle:{kind:'start'},
 caterpie:defeat('caterpie',100),weedle:clear('viridian'),pidgey:defeat('pidgey',60),pikachu:defeat('pikachu',1),
 geodude:clear('pewterGym'),clefairy:clear('mtMoon'),zubat:defeat('zubat',80),paras:defeat('paras',50),jigglypuff:defeat('jigglypuff',15),sandshrew:defeat('sandshrew',40),
 staryu:clear('ceruleanGym'),psyduck:defeat('psyduck',40),goldeen:defeat('goldeen',30),horsea:defeat('horsea',30),magikarp:defeat('magikarp',25),poliwag:defeat('poliwag',30),shellder:defeat('shellder',30),
 oddish:clear('ceruleanGarden'),spearow:clear('nuggetBridge'),krabby:clear('vermilionHarbor'),
 rattata:defeat('rattata',40),meowth:defeat('meowth',30),tentacool:defeat('tentacool',50),farfetchd:defeat('farfetchd',10),
 magnemite:clear('vermilionGym'),voltorb:defeat('voltorb',50),diglett:clear('diglettCave'),
 onix:clear('rockTunnel'),machop:defeat('machop',50),mankey:defeat('mankey',30),cubone:defeat('cubone',40),
 ekans:clear('rocketHideout'),grimer:defeat('grimer',40),drowzee:defeat('drowzee',30),eevee:clear('gameCorner'),porygon:defeat('porygon',25),
 bellsprout:clear('celadonGym'),exeggcute:defeat('exeggcute',30),tangela:defeat('tangela',15),
 gastly:clear('pokemonTower'),
 kangaskhan:clear('safariZone'),nidoranF:defeat('nidoranF',30),nidoranM:defeat('nidoranM',30),doduo:defeat('doduo',30),venonat:defeat('venonat',30),
 chansey:defeat('chansey',10),scyther:defeat('scyther',10),pinsir:defeat('pinsir',10),tauros:defeat('tauros',15),lickitung:defeat('lickitung',10),snorlax:defeat('snorlax',5),
 koffing:clear('fuchsiaGym'),electabuzz:defeat('electabuzz',20),
 lapras:clear('silphCo'),hitmonlee:clear('fightingDojo'),hitmonchan:clear('fightingDojo'),
 mrMime:clear('saffronGym'),abra:defeat('abra',20),slowpoke:defeat('slowpoke',20),jynx:defeat('jynx',15),seel:defeat('seel',25),
 ditto:clear('mansion'),aerodactyl:clear('fossilLab'),omanyte:clear('mtMoonFossilChamber'),kabuto:clear('mtMoonFossilChamber'),
 magmar:clear('cinnabarGym'),growlithe:defeat('growlithe',40),vulpix:defeat('vulpix',30),ponyta:defeat('ponyta',40),
 rhyhorn:clear('viridianGym'),dratini:clear('indigo'),
 articuno:clear('seafoam'),zapdos:clear('powerPlant'),moltres:clear('mtEmber'),mewtwo:clear('ceruleanCave'),mew:clear('mansionSecretLab'),
};
/** The Technical Machine a destination awards on its first clear. Every TM in the game has exactly one source. */
export const STAGE_TMS:Readonly<Record<string,string>>={
 pewterGym:'sv:066',mtMoon:'sv:130',ceruleanGym:'sv:088',ssAnne:'gen1:016',vermilionGym:'sv:081',rockTunnel:'sv:133',rocketHideout:'sv:045',celadonGym:'gen1:021',
 pokemonTower:'sv:083',safariZone:'gen1:040',fuchsiaGym:'sv:175',silphCo:'sv:148',saffronGym:'gen1:046',mansion:'sv:137',cinnabarGym:'sv:049',viridianGym:'sv:149',
 victoryRoad:'gen1:043',indigo:'sv:159',ceruleanCave:'sv:155',diglettCave:'sv:194',gameCorner:'gen1:015',powerPlant:'gen1:033',fightingDojo:'gen1:018',fossilLab:'gen1:035',ceruleanGarden:'sv:146',
};
export const KANTO_BADGES:Readonly<Record<string,string>>={pewterGym:'Boulder Badge',ceruleanGym:'Cascade Badge',vermilionGym:'Thunder Badge',celadonGym:'Rainbow Badge',fuchsiaGym:'Soul Badge',saffronGym:'Marsh Badge',cinnabarGym:'Volcano Badge',viridianGym:'Earth Badge'};

interface Progress {completedStages?:string[];lastRun?:{result:string;stage:string};research:Record<string,number>;unlockedPokemon:string[];discoveredTms:string[];tmDiscoveries:{id:string;source:string}[];}
const cleared=(save:Progress,stage:string)=>(save.completedStages??[]).includes(stage)||(save.lastRun?.result==='victory'&&save.lastRun.stage===stage)||(stage==='viridian'&&((save.research.viridianWins??0)>0||(save.research.beedrill??0)>0));
export const unlockRuleMet=(rule:UnlockRule,save:Progress)=>rule.kind==='start'||(rule.kind==='clear'?cleared(save,rule.stage):(save.research[rule.species]??0)>=rule.count);
export const earnedBadges=(save:Progress)=>Object.entries(KANTO_BADGES).filter(([stage])=>cleared(save,stage)).map(([,badge])=>badge);
/** Additive only: grants what the save has earned and never removes anything an older save already holds.
 * Starting partners are granted by a fresh save, not here, so a save that lacks one is left as it is. */
export function applyKantoProgress(save:Progress){
 let changed=false;
 for(const [id,rule] of Object.entries(KANTO_UNLOCKS))if(rule.kind!=='start'&&!save.unlockedPokemon.includes(id)&&unlockRuleMet(rule,save)){save.unlockedPokemon.push(id);changed=true;}
 for(const [stage,tm] of Object.entries(STAGE_TMS))if(cleared(save,stage)&&!save.discoveredTms.includes(tm)&&TECHNICAL_MACHINES.some(entry=>entry.id===tm)){save.discoveredTms.push(tm);save.tmDiscoveries.push({id:tm,source:'stage'});changed=true;}
 return changed;
}
/** Player-facing requirement and progress, e.g. "Defeat 40 Rattata (12/40)". Names are supplied by the caller. */
export function unlockRuleText(rule:UnlockRule,save:Progress,names:{species:(id:string)=>string;stage:(id:string)=>string}){
 if(rule.kind==='start')return'Available from the start.';
 if(rule.kind==='clear')return`Clear ${names.stage(rule.stage)} to unlock.`;
 return`Defeat ${rule.count} ${names.species(rule.species)} to unlock (${Math.min(rule.count,save.research[rule.species]??0)}/${rule.count}).`;
}
