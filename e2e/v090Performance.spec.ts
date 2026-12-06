import {test,expect,Page} from '@playwright/test';
import {mkdirSync,readdirSync,statSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';

/**
 * v0.9.0 performance record: what one run loads (species sprite, portrait and action files) and how fast it starts and steps, for the forest and for
 * early, late and gym stages, next to what loading every species up front would cost. Writes
 * docs/qa/v090/performance.json. The bounds asserted here are loose regressions guards, not benchmarks.
 */
const game=(page:Page)=>page.waitForFunction(()=>(window as any).__POKEMON_SURVIVORS__);
const walk=(dir:string):number=>readdirSync(dir,{withFileTypes:true}).reduce((sum,entry)=>sum+(entry.isDirectory()?walk(join(dir,entry.name)):statSync(join(dir,entry.name)).size),0);
test('a run loads only its own species and steps within budget on every kind of stage',async({page})=>{
 test.setTimeout(180_000);
 const rows:any[]=[];
 await page.addInitScript(()=>performance.setResourceTimingBufferSize(8000));
 for(const stage of [undefined,'pewterGym','mtMoon','silphCo','ceruleanCave']){
  await page.setViewportSize({width:1280,height:720});await page.goto('/?seed=90');await game(page);
  const started=Date.now();
  await page.evaluate(stage=>(window as any).__POKEMON_SURVIVORS__.scene.start('game',{pokemon:'squirtle',stage,seed:90}),stage);
  await page.waitForFunction(()=>{const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');return s?.player?.active&&s.state.time>.3;});
  const startMs=Date.now()-started;
  const row=await page.evaluate(async()=>{
   const g=(window as any).__POKEMON_SURVIVORS__,s=g.scene.getScene('game');s.cancelChoices();s.state.hp=s.state.maxHp=1e9;
   // Ninety simulated seconds of real pacing, timed, so the step cost includes a populated arena.
   let spent=0,steps=0;for(let i=0;i<4000&&steps<2700;i++){s.cancelChoices();const before=s.state.time,t0=performance.now();s.step();const cost=performance.now()-t0;if(s.state.time>before){spent+=cost;steps++;}}const stepMs=spent/steps;
   s.cancelChoices();
   const frames:number[]=[];await new Promise<void>(done=>{let last=performance.now(),n=0;const loop=(now:number)=>{frames.push(now-last);last=now;if(++n<120)requestAnimationFrame(loop);else done();};requestAnimationFrame(loop);});
   frames.sort((a,b)=>a-b);
   const assets=performance.getEntriesByType('resource').filter((e:any)=>e.name.includes('/assets/pmdcollab/')) as any[];
   return{textures:g.textures.getTextureKeys().length,speciesSheets:g.textures.getTextureKeys().filter((k:string)=>k.endsWith('-sprite')).length,assetRequests:assets.length,assetBytes:assets.reduce((sum,e)=>sum+(e.decodedBodySize||e.transferSize||0),0),
    enemies:s.state.enemies.length,simulatedSeconds:Math.round(s.state.time),steps,stepMs:Number(stepMs.toFixed(3)),frameMsMedian:Number(frames[60].toFixed(2)),frameMsP95:Number(frames[114].toFixed(2))};
  });
  rows.push({stage:stage??'viridian (forest)',startMs,...row});
  expect(row.speciesSheets,`${stage}: scoped loading`).toBeLessThan(40);
  // The 30 Hz simulation has 33 ms per step; a populated arena must use a small part of it.
  expect(row.stepMs,`${stage}: step cost`).toBeLessThan(12);
 }
 const allSpeciesBytes=walk('public/assets/pmdcollab');
 mkdirSync('docs/qa/v090',{recursive:true});
 writeFileSync('docs/qa/v090/performance.json',JSON.stringify({viewport:'1280x720',note:'startMs is scene start to first playable frame on a warm dev server; stepMs is the mean cost of one 30 Hz step over 90 simulated seconds; frame times are from 120 animation frames after that.',everySpeciesAssetBytes:allSpeciesBytes,rows},null,1)+'\n');
 for(const row of rows){expect(row.steps).toBe(2700);expect(row.assetBytes).toBeGreaterThan(0);expect(row.assetBytes,`${row.stage}: loads a fraction of the roster`).toBeLessThan(allSpeciesBytes*.6);}
});
