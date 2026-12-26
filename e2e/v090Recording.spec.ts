import {test,expect} from '@playwright/test';
import {copyFileSync,mkdirSync} from 'node:fs';

/**
 * v0.9.0 gameplay recordings (capture tool, not a regression test): set RECORD=1 to write
 * docs/qa/v090/recordings/<name>.webm. Each clip plays a stage in real time from mid-run into its boss.
 */
const CLIPS=[['pewter-gym-brock','pewterGym','squirtle'],['silph-co-rocket-boss','silphCo','pikachu'],['cerulean-cave-mewtwo','ceruleanCave','charmander']] as const;
if(process.env.RECORD)for(const [name,stage,partner] of CLIPS)test(`records ${name}`,async({browser})=>{
 test.setTimeout(180_000);
 const context=await browser.newContext({viewport:{width:960,height:540},recordVideo:{dir:'test-results/recordings',size:{width:640,height:360}}}),page=await context.newPage();
 await page.goto('/?seed=90');await page.waitForFunction(()=>(window as any).__POKEMON_SURVIVORS__);
 await page.evaluate(({stage,partner})=>(window as any).__POKEMON_SURVIVORS__.scene.start('game',{pokemon:partner,stage,seed:90}),{stage,partner});
 await page.waitForFunction(()=>{const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');return s?.player?.active&&s.state.time>.3;});
 // Grow a mid-run build off camera time, then play on in real time.
 await page.evaluate(async()=>{
  const path='/src/simulation.ts',sim=await import(path),s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');s.state.hp=s.state.maxHp=1e6;
  let level=s.state.level;
  for(let i=0;i<30*240;i++){
   s.cancelChoices();s.step();
   // Take the first open upgrade for every level gained, as the headless balance bot does.
   for(;level<s.state.level;level++){const open=sim.upgradeOptions(s.state,3).filter((u:any)=>sim.isUpgradeAvailable(s.state,u));if(open[0])sim.applyUpgrade(s.state,open[0]);}
  }
  s.cancelChoices();
  // Level-up cards would pause the clip; keep the run moving.
  setInterval(()=>s.cancelChoices(),200);
 });
 await page.waitForTimeout(6000);
 await page.evaluate(()=>{const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');s.cancelChoices();s.state.time=s.duration-4;});
 await page.waitForFunction(()=>(window as any).__POKEMON_SURVIVORS__.scene.getScene('game').state.enemies.some((e:any)=>e.boss),undefined,{timeout:30_000});
 await page.waitForTimeout(10000);
 const bosses=await page.evaluate(()=>(window as any).__POKEMON_SURVIVORS__.scene.getScene('game').state.bossSpawned);expect(bosses).toBe(true);
 const video=page.video()!;await context.close();mkdirSync('docs/qa/v090/recordings',{recursive:true});copyFileSync(await video.path(),`docs/qa/v090/recordings/${name}.webm`);
});
