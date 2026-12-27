import {existsSync} from 'node:fs';
import {join} from 'node:path';
import {ENEMIES,CAMPAIGN_MOVES as MOVES,CAMPAIGN_POKEMON as POKEMON} from '../src/content';
import {KANTO_CAMPAIGN,CAMPAIGN_KIND_LABELS} from '../src/campaign/data';
import {KANTO_SPECIES} from '../src/data/kantoSpecies';
import {KANTO_FAMILIES} from '../src/data/kantoFamilies';
import {PLAYABLE_BASE_FORMS,type KantoPokemonDef} from '../src/data/kantoRoster';
import {KANTO_BADGES,KANTO_UNLOCKS,STAGE_TMS,type UnlockRule} from '../src/data/kantoRewards';
import {MOVE_UNLOCKS,TECHNICAL_MACHINES,TM_RESEARCH_REWARDS} from '../src/data/moveUnlocks';
import {NATIVE_ACTIONS} from '../src/nativeAnimation';
import {KANTO_STAGES,stageDef} from '../src/stages/kantoStages';
import {BOSS_KITS,STAGE_OPENING_HP,STAGE_RAMP_END,bossHealth,bossShare,stageScale} from '../src/stages/bossKits';
import {FOREST_SPECIES} from '../src/stages/stageEncounters';
import {startingStats} from '../src/playerStats';

/**
 * v0.9.0 reference catalogues, generated from the game's own data so they cannot drift from it.
 * `tests/v090Catalog.test.ts` fails when a committed catalogue no longer matches; regenerate with
 * `CATALOG=1 npx vitest run tests/v090Catalog.test.ts`.
 */
const table=(head:string[],rows:(string|number)[][])=>[`| ${head.join(' | ')} |`,`| ${head.map(()=>'---').join(' | ')} |`,...rows.map(row=>`| ${row.map(cell=>String(cell).replace(/\|/g,'/')).join(' | ')} |`)].join('\n');
const name=(id:string)=>POKEMON[id]?.name??ENEMIES[id]?.name??id,move=(id:string)=>MOVES[id]?.name??id,list=(ids:readonly string[],label=name)=>ids.map(label).join(', ')||'—';
const stageName=(id:string)=>KANTO_CAMPAIGN.nodes.find(n=>n.id===id)?.name??stageDef(id)?.name??id;
const rule=(r:UnlockRule)=>r.kind==='start'?'Available from the start':r.kind==='clear'?`Clear ${stageName(r.stage)}`:`Defeat ${r.count} ${name(r.species)}`;
const has=(...path:string[])=>existsSync(join(process.cwd(),'public','assets',...path));
const bases=['bulbasaur',...PLAYABLE_BASE_FORMS];
const header=(title:string,intro:string)=>`# ${title}\n\n${intro}\n\n_Generated from game data by \`tools/kantoCatalog.ts\`. Do not edit by hand._\n`;
function appearances(){
 const map=new Map<string,string[]>();const add=(id:string,where:string)=>map.set(id,[...(map.get(id)??[]),where]);
 for(const id of FOREST_SPECIES)add(id,'Viridian Forest');add('pikachu','Viridian Forest (landmark elite)');
 for(const def of KANTO_STAGES){for(const id of new Set([...def.waves.flat(),...def.elites]))add(id,def.name);for(const boss of def.bosses.flat())if(ENEMIES[boss.species])add(boss.species,`${def.name} (boss)`);}
 return map;
}
function line(id:string){const out=[id];let current=POKEMON[id] as KantoPokemonDef|undefined;while(current?.evolvesTo){out.push(current.evolvesTo);current=POKEMON[current.evolvesTo] as KantoPokemonDef;}return out;}

export function buildCatalogs():Record<string,string>{
 const seen=appearances(),files:Record<string,string>={};
 files['SPECIES.md']=header('Kanto species catalogue (151)','Every species is a real combat definition: player stats, a wild role, native walk/attack/special/hurt sprites and a portrait. "Playable" means the species can be fielded: as a starting partner (base forms) or by evolving during a run.')+'\n'+
  table(['#','Species','Types','Genus','HP','Atk','Sp. Atk','Speed','Wild role','Wild HP','Playable as','Where it appears'],KANTO_SPECIES.map(s=>{const p=POKEMON[s.id],st=startingStats(p),e=ENEMIES[s.id];
   return[s.dex,s.name,s.types.join(' / '),s.genus,st.hp,st.attack,st.specialAttack,st.speed,e.behavior,e.hp,KANTO_UNLOCKS[s.id]?'Starting partner':'Evolution during a run',[...new Set(seen.get(s.id)??[])].join('; ')||'—'];}))+'\n';
 files['FAMILIES.md']=header('Playable families (79)','One row per family: its stages, role, the starter-slot move at each stage, and the moves it can draft. Final-stage moves are only offered to the last evolution.')+'\n'+
  table(['Family','Stages','Role','Signature by stage','Draft pool','Final-stage moves','Chains','Fusions'],bases.map(id=>{const f=KANTO_FAMILIES.find(entry=>entry.base===id),stages=f?.branches?[id,...f.branches]:f?.stages??line(id);
   return[name(id),list(stages),f?.archetype??POKEMON[id].description,f?.branches?list(stages.map(member=>POKEMON[member].startingMove),move):f?list(f.signature,move):move(POKEMON[id].startingMove),f?list(f.pool,move):list(POKEMON[id].learnset,move),f?.branches?f.branches.map(member=>name(member)+' · '+list(f.branchMoves?.[member]??[],move)).join(' / '):f?.final?list(f.final,move):'—',(f?.chains??[]).map(c=>c.map(move).join(' → ')).join('; ')||'—',(f?.fusions??[]).map(([a,b,c])=>`${move(a)} + ${move(b)} → ${move(c)}`).join('; ')||'—'];}))+
  '\n\nThe Bulbasaur family keeps its v0.5.0 definition (`src/data/bulbasaurMoves.ts`); its draft pool above is its full learnset.\n';
 files['MOVES.md']=header(`Move catalogue (${Object.keys(MOVES).length})`,'Every registered move has gameplay, an effect, a 32×32 icon and a description. "Users" counts the species that can learn it.')+'\n'+
  table(['Move','Type','Class','Power','Cooldown (s)','Range','Users','Machine','Icon','Description'],Object.values(MOVES).sort((a,b)=>a.name.localeCompare(b.name)).map(m=>[m.name,m.type,m.damageClass,m.power,m.cooldown,m.range,Object.values(POKEMON).filter(p=>p.learnset.includes(m.id)).length,TECHNICAL_MACHINES.find(tm=>tm.id===MOVE_UNLOCKS[m.id]?.tm)?.label??'—',has('moves',`${m.id}.png`)?'yes':'MISSING',m.description]))+'\n';
 files['EVOLUTIONS.md']=header('Evolution catalogue','Level evolutions happen automatically. Stone and branching evolutions are offered as a level-up choice from the listed level. Trade evolutions use a level instead (there is no trading). Evolving keeps every point of max HP already earned and adds the new form\'s base HP difference.')+'\n'+
  table(['From','To','Method','Level','Move gained'],KANTO_SPECIES.filter(s=>s.evolvesFrom).map(s=>{const parent=POKEMON[s.evolvesFrom!] as KantoPokemonDef,stone=parent.stoneEvolutions?.find(e=>e.to===s.id),family=KANTO_FAMILIES.find(f=>f.stages.includes(s.id)||f.branches?.includes(s.id));
   return[name(s.evolvesFrom!),s.name,stone?`Choice: ${stone.item}`:s.evolution?.method==='trade'?'Level (trade evolution)':'Level',stone?stone.level:parent.evolutionLevel??'—',family?.gains?.[s.id]?move(family.gains[s.id]):'—'];}))+'\n';
 files['STAGES.md']=header(`Stage and encounter catalogue (${KANTO_STAGES.length+1})`,'Viridian Forest is the original endless streaming forest. Every other destination is a bounded map built by `src/stages/layout.ts` from the layout below and painted from its theme. Wild Pokémon gain health and damage with the stage tier; short stages are paced below the forest\'s peak density.')+'\n'+
  table(['Stage','Mode','Tier','Minutes','Map','Size (tiles)','Hazard zones','Early residents','Middle residents','Late residents','Elites','Points of interest'],[
   ['Viridian Forest','survival',1,30,'endless forest','streaming','poison trail (boss)','Caterpie, Weedle','Pidgey, Metapod, Kakuna','Butterfree, Pidgey, Weedle','Butterfree, Pidgeotto','campsites, ancient trees, hidden TM cache'],
   ...KANTO_STAGES.map(d=>[d.name,d.mode,d.tier,d.duration/60,`${d.layout.shape}${d.layout.feature?` + ${d.layout.feature}`:''} · ${d.theme}`,`${d.layout.cols}×${d.layout.rows}`,(d.layout.zones??[]).map(([k,n])=>`${n} ${k}`).join(', ')||'—',list(d.waves[0]),list(d.waves[1]),list(d.waves[2]),list(d.elites),Object.values(d.landmarkNames).join(', ')||'—'])])+'\n';
 files['BOSSES.md']=header('Boss reference','Bosses in one step fight together; steps follow each other. A stage is won when the last boss of the last step falls. Health is the stage\'s boss budget shared across its steps and groups, before the run-time scaling every enemy receives. Attack kits change at 66% and 33% health; every attack is telegraphed.')+'\n'+
  table(['Stage','Step','Boss','Species','Kit','Base health','Calls'],KANTO_STAGES.flatMap(d=>d.bosses.flatMap((step,i)=>step.map(b=>[d.name,`${i+1}/${d.bosses.length}`,b.title,b.species==='mimic'?'Ditto, as the player\'s species':b.species==='rival'||b.species==='champion'?'the starter line that beats the player\'s type':name(b.species),b.style,Math.round(bossHealth(d.tier)*bossShare(d.bosses.length,step.length)),b.minion?name(b.minion):'—']))))+
  '\n\n## Attack kits\n\n'+table(['Kit','Above 66%','66% to 33%','Below 33%'],Object.entries(BOSS_KITS).map(([id,kit])=>[id,...kit.map(phase=>phase.map(a=>a.length>1?`${a[0]} ×${a[1]}`:a[0]).join(', '))]))+
  '\n\n## Tier scaling\n\nEvery run starts at level 1, so every stage opens with wild Pokémon at ×'+STAGE_OPENING_HP.toFixed(2)+' health and ×1.00 damage and climbs evenly to the tier values below by '+Math.round(STAGE_RAMP_END*100)+'% of the run. Bosses use the boss budget directly.\n\n'+table(['Tier','Wild health','Wild damage','Boss budget'],Array.from({length:12},(_,i)=>{const s=stageScale(i+1);return[i+1,`×${s.hp.toFixed(2)}`,`×${s.damage.toFixed(2)}`,bossHealth(i+1)];}))+'\n';
 files['ACQUISITION.md']=header('Acquisition matrix (79 families)','How each playable family is unlocked. Rules read only what the save records: stage clears and wild defeat counts. Art, Pokédex entries and map cards never grant a partner.')+'\n'+
  table(['Partner','Requirement','Evolves into'],bases.map(id=>{const f=KANTO_FAMILIES.find(entry=>entry.base===id),later=(f?.branches??f?.stages.slice(1)??line(id).slice(1));return[name(id),rule(KANTO_UNLOCKS[id]),list(later)];}))+'\n';
 files['TMS.md']=header(`Technical Machine matrix (${TECHNICAL_MACHINES.length})`,'Every machine has exactly one source. A machine permanently lets every family that lists its move draft it. No family\'s starting move, signature or evolution move needs a machine.')+'\n'+
  table(['Machine','Move','Type','Source'],TECHNICAL_MACHINES.map(tm=>{const stage=Object.entries(STAGE_TMS).find(([,id])=>id===tm.id)?.[0],research=TM_RESEARCH_REWARDS.find(r=>r.tm===tm.id);
   return[tm.label,move(tm.moveId),MOVES[tm.moveId].type,stage?`First clear of ${stageName(stage)}`:research?`Research: defeat ${research.count} ${name(research.research)}`:tm.id==='sv:020'?'Hidden cache in Viridian Forest':'NONE'];}))+'\n';
 files['CAMPAIGN.md']=header('Campaign matrix (32 destinations)','The main route is cleared in order. Side destinations open from their parent stop. Hidden destinations appear on the map only after their entrance is found in play.')+'\n'+
  table(['#','Destination','Route','Type','Opens after','Boss','Rewards on first clear'],KANTO_CAMPAIGN.nodes.map(n=>{const rewards=[KANTO_BADGES[n.id],TECHNICAL_MACHINES.find(tm=>tm.id===STAGE_TMS[n.id])&&`${TECHNICAL_MACHINES.find(tm=>tm.id===STAGE_TMS[n.id])!.label} ${move(TECHNICAL_MACHINES.find(tm=>tm.id===STAGE_TMS[n.id])!.moveId)}`,...Object.entries(KANTO_UNLOCKS).filter(([,r])=>r.kind==='clear'&&r.stage===n.id).map(([id])=>`${name(id)} partner`)].filter(Boolean);
   return[n.route==='main'?KANTO_CAMPAIGN.mainOrder.indexOf(n.id)+1:'—',n.name,n.secret?'hidden':n.route,CAMPAIGN_KIND_LABELS[n.kind],n.requires.map(r=>r.kind==='clear'?`clearing ${stageName(r.stage)}`:`discovering its entrance in ${stageName(n.parent!)}`).join(' and ')||'the start',n.boss,rewards.join(', ')||'—'];}))+'\n';
 const missing=(s:{id:string})=>[!has('pmdcollab','sprites',`${s.id}.png`)&&'walk',!has('pmdcollab','portraits',`${s.id}.png`)&&'portrait',...(['physical','special','hurt'] as const).map(kind=>NATIVE_ACTIONS[s.id]?.[kind]&&!has('pmdcollab','actions',`${s.id}-${kind}.png`)&&kind)].filter(Boolean);
 files['ASSETS.md']=header('Asset coverage','Species sprites and portraits come from the PMD Sprite Collab (see `assets/ASSET_MANIFEST.md`); action sheets are the species\' own Attack / special / Hurt animations. A dash means the source repository has no such animation for that species, in which case the walk animation is used. Stage floors, walls and props, the seven extra effect sheets and the v0.9.0 move icons are code-authored in this repository (no indoor, cave or city tileset was available).')+'\n'+
  table(['#','Species','Walk sheet','Portrait','Attack','Special','Hurt','Missing files'],KANTO_SPECIES.map(s=>[s.dex,s.name,has('pmdcollab','sprites',`${s.id}.png`)?'yes':'NO',has('pmdcollab','portraits',`${s.id}.png`)?'yes':'NO',...(['physical','special','hurt'] as const).map(kind=>NATIVE_ACTIONS[s.id]?.[kind]?'yes':'—'),missing(s).join(', ')||'none']))+
  `\n\nMove icons present: ${Object.keys(MOVES).filter(id=>has('moves',`${id}.png`)).length} of ${Object.keys(MOVES).length}. Stage prop atlas: \`public/assets/stages/props.png\` (${has('stages','props.png')?'present':'MISSING'}).\n`;
 return files;
}
