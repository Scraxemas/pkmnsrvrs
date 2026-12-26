import {describe,expect,it} from 'vitest';
import {mkdirSync,writeFileSync} from 'node:fs';
import {MOVES,POKEMON} from '../src/content';
import {KANTO_CAMPAIGN,campaignNode} from '../src/campaign/data';
import {requirementMet,resolveCampaignNode} from '../src/campaign/state';
import {applyKantoProgress,STAGE_TMS} from '../src/data/kantoRewards';
import {freshSave} from '../src/save';
import {KANTO_STAGES,stageDef} from '../src/stages/kantoStages';
import {buildStageMap,zoneLive} from '../src/stages/layout';
import {directStage,spawnOpening,type StageDirector} from '../src/stages/stageEncounters';
import {EXPLODE_RADIUS,applyUpgrade,enterStage,isUpgradeAvailable,makeState,masteryOptions,rewardRoll,tick,upgradeOptions,type SimState,type Upgrade} from '../src/simulation';
import {collides} from '../src/worldgen';

/**
 * Headless balance runs: a simple scripted player (dodges threats, collects experience, takes the first
 * useful upgrade) plays whole stages with the real director, simulation and boss logic. It is a floor, not
 * a human: it never plans a build. Set BALANCE=1 (and optionally BALANCE_STAGES / BALANCE_PARTNERS) to run;
 * results are written to docs/qa/v091/balance.json. The default suite runs one short stage as a smoke test.
 * BALANCE_CAMPAIGN=1 starts each run with the TMs earned by clearing its prerequisites.
 * For survival by minute, use each row's elapsed seconds and result to distinguish deaths from clears.
 */
const DIRS=Array.from({length:16},(_,i)=>({x:Math.cos(i*Math.PI/8),y:Math.sin(i*Math.PI/8)}));
const RANK:Record<string,number>={evolution:0,moveFusion:1,moveEvolution:2,move:3};
const choose=(state:SimState,options:Upgrade[])=>{const open=options.filter(u=>isUpgradeAvailable(state,u)).sort((a,b)=>(RANK[a.kind]??4)-(RANK[b.kind]??4));if(open[0])applyUpgrade(state,open[0]);};
export function steer(state:SimState){
 const {x,y}=state.player;let tx=0,ty=0;
 const push=(px:number,py:number,weight:number,reach:number)=>{const d=Math.hypot(x-px,y-py);if(d<reach&&d>.01){tx+=(x-px)/d*weight*(1-d/reach);ty+=(y-py)/d*weight*(1-d/reach);}};
 // Fight at the edge of the shortest move's reach: back off from anything closer, close in on the nearest target otherwise.
 const reach=Math.max(52,Math.min(170,Math.min(...state.moveSlots.map(slot=>MOVES[slot.id]?.range??120))*.82));
 let near:{x:number;y:number}|undefined,nearD=Infinity;
 for(const e of state.enemies){
  // A self-destructing foe is given room unless a move can reach it from outside its blast, as a player learns to after the first one.
  const d=Math.hypot(e.x-x,e.y-y),bomb=e.behavior==='explode'&&reach<EXPLODE_RADIUS+16;if(!e.boss&&!bomb&&d<nearD){nearD=d;near=e;}
  push(e.x,e.y,e.boss?5:bomb?4:3,e.boss?Math.max(150,reach+40):bomb?EXPLODE_RADIUS+40:Math.max(46,reach-14));
 }
 if(near&&nearD>reach&&state.hp>state.maxHp*.3){tx+=(near.x-x)/nearD*1.2;ty+=(near.y-y)/nearD*1.2;}
 for(const p of state.projectiles)push(p.x+p.vx*.25,p.y+p.vy*.25,2.2,120);
 for(const h of state.hazards)push(h.x,h.y,3,h.radius+50);
 for(const z of state.world.zones??[])if(z.kind!=='pulse'||zoneLive(z,state.time+.6))push(z.x,z.y,4,z.radius+44);
 // Experience pulls gently, more when nothing is close.
 const calm=Math.hypot(tx,ty)<.6;let best:{x:number;y:number}|undefined,bestD=calm?520:150;
 for(const p of state.pickups){const d=Math.hypot(p.x-x,p.y-y);if(d<bestD){bestD=d;best=p;}}
 if(best){tx+=(best.x-x)/bestD*(calm?1.4:.5);ty+=(best.y-y)/bestD*(calm?1.4:.5);}
 // Drift back toward the middle of the map so the bot is never pinned against an edge.
 tx+=(state.world.width/2-x)/state.world.width*.9;ty+=(state.world.height/2-y)/state.world.height*.9;
 let pick=DIRS[0],score=-Infinity;
 for(const dir of DIRS){let s=dir.x*tx+dir.y*ty;if(collides(state.world,x+dir.x*44,y+dir.y*44,14))s-=6;else if(collides(state.world,x+dir.x*96,y+dir.y*96,14))s-=1.5;if(s>score){score=s;pick=dir;}}
 return pick;
}
/** Reach a stage by the shortest required route. Finding an entrance requires visiting its parent, not clearing it. */
function priorCampaignTms(stageId:string){
 const save=freshSave();
 function reach(id:string){
  const node=campaignNode(id)!;
  for(const rule of node.requires){
   if(requirementMet(save,rule))continue;
   if(rule.kind==='clear'){
    reach(rule.stage);
    save.completedStages!.push(rule.stage);
   }else{
    const entrance=KANTO_CAMPAIGN.secrets.find(secret=>secret.id===rule.location)!;
    reach(entrance.parent);
    save.discoveredLocations!.push(rule.location);
   }
  }
  if(!resolveCampaignNode(node,save).launchable)throw Error('Cannot reach '+id);
 }
 reach(stageId);
 applyKantoProgress(save);
 return save.discoveredTms;
}
export function playStage(stageId:string,partner:string,seed=4242,campaign=process.env.BALANCE_CAMPAIGN==='1'){
 const discoveredTms=campaign?priorCampaignTms(stageId):[];
 const def=stageDef(stageId)!,state=makeState(POKEMON[partner],seed,buildStageMap(seed,def.id,def.theme,def.layout),{discoveredTms});enterStage(state,stageId);spawnOpening(state,def);
 const director:StageDirector={duration:def.duration,fast:false,nextSpawn:0,miniIndex:0,bossWarningShown:false};
 let result:'victory'|'defeat'|'timeout'='timeout',levelAtBoss=0,lowest=1,bossAt=0;const limit=def.duration+420;
 while(state.time<limit){
  if(directStage(state,def,director).includes('boss')){levelAtBoss=state.level;bossAt=state.time;}
  const events=tick(state,1/30,steer(state));
  lowest=Math.min(lowest,state.hp/state.maxHp);
  if(events.includes('boss-defeated')){result='victory';break;}
  if(state.hp<=0){result='defeat';break;}
  for(const e of events){if(e==='level-up')choose(state,upgradeOptions(state,3));else if(e==='mastery-up')choose(state,masteryOptions(state));else if(e.startsWith('ball-collected:'))choose(state,rewardRoll(state,Number(e.split(':')[1]) as 1|2|3));}
 }
 return{stage:stageId,partner,tier:def.tier,mode:def.mode,result,time:Math.round(state.time),duration:def.duration,level:state.level,levelAtBoss,bossSeconds:bossAt?Math.round(state.time-bossAt):0,defeated:state.defeated,lowestHp:Math.round(lowest*100),species:state.pokemonId};
}
describe('v0.9.0 headless balance runs',()=>{
 it('grants only TMs from prerequisite clears, including on optional and hidden routes',()=>{
  expect(priorCampaignTms('pewterGym')).toEqual([]);
  expect(priorCampaignTms('mtMoon')).toEqual([STAGE_TMS.pewterGym]);
  expect(priorCampaignTms('mtMoonFossilChamber')).toEqual([STAGE_TMS.pewterGym]);
  expect(priorCampaignTms('ceruleanGarden')).toEqual([STAGE_TMS.pewterGym,STAGE_TMS.mtMoon,STAGE_TMS.ceruleanGym]);
  expect(priorCampaignTms('mansionSecretLab')).toContain(STAGE_TMS.ceruleanCave);
 });
 it('a scripted player can start, fight and progress on a short stage',()=>{
  const def=stageDef('ceruleanGarden')!,state=makeState(POKEMON.squirtle,7,buildStageMap(7,def.id,def.theme,def.layout));enterStage(state,def.id);spawnOpening(state,def);
  const director:StageDirector={duration:def.duration,fast:false,nextSpawn:0,miniIndex:0,bossWarningShown:false};
  for(let i=0;i<30*90&&state.hp>0;i++){directStage(state,def,director);for(const e of tick(state,1/30,steer(state)))if(e==='level-up')choose(state,upgradeOptions(state,3));}
  expect(state.hp).toBeGreaterThan(0);expect(state.defeated).toBeGreaterThan(15);expect(state.level).toBeGreaterThan(2);
 },60_000);
 it.runIf(!!process.env.BALANCE)('plays whole stages and records the outcome',()=>{
  const stages=(process.env.BALANCE_STAGES?.split(',')??KANTO_STAGES.map(s=>s.id)),partners=process.env.BALANCE_PARTNERS?.split(',')??['squirtle'];
  const seed=Number(process.env.BALANCE_SEED??4242);
  const rows=stages.flatMap(stage=>partners.map(partner=>{const started=Date.now(),row=playStage(stage,partner,seed);console.log(JSON.stringify({...row,wallSeconds:Math.round((Date.now()-started)/1000)}));return row;}));
  const bot='tests/v090Balance.test.ts (scripted dodge-and-collect player, scene opening, prioritizes evolutions and moves)'+(process.env.BALANCE_CAMPAIGN==='1'?' with prerequisite campaign TMs':'');
  mkdirSync('docs/qa/v091',{recursive:true});writeFileSync(process.env.BALANCE_OUT??'docs/qa/v091/balance.json',JSON.stringify({bot,seed,rows},null,1)+'\n');
  expect(rows.length).toBe(stages.length*partners.length);
  for(const row of rows){
   expect(Number.isFinite(row.time)).toBe(true);
   expect(row.defeated).toBeGreaterThan(0);
   expect(row.time).toBeGreaterThan(120);
   if(row.result==='victory')expect(row.levelAtBoss).toBeGreaterThan(0);
  }
 },3_600_000);
});
