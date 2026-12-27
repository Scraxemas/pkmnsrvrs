import {test,expect,type Page} from '@playwright/test';
import {readyMenu} from './helpers/menu';

const key='pokemon-survivors-save';
async function choose(page:Page,dex:number){
 await page.goto('/');await readyMenu(page);
 await page.getByRole('button',{name:'Play',exact:true}).click();
 await page.getByRole('button',{name:'National Dex',exact:true}).click();
 await expect(page.locator('.national-count')).toContainText('1,025');
 if(dex===1025){
  await page.locator('.national-tile img').evaluateAll(images=>Promise.all(images.map(img=>(img as HTMLImageElement).decode())));
  await page.screenshot({path:'test-results/national-selection.png'});
 }
 await page.locator('.national-search').fill(String(dex));
 await page.locator('[data-dex="'+dex+'"]').click();
 await page.locator('.national-next').click();
 await expect(page.locator('.national-count')).toContainText('971');
}

test('National Dex launches a custom four-move build, ranks up and returns with all four slots intact',async({page})=>{
 test.setTimeout(90_000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.setViewportSize({width:1280,height:720});
 await choose(page,1025);
 await page.locator('.national-clear').click();
 await expect(page.locator('.national-free')).toBeDisabled();
 const moves=['malignantChain','gMaxWildfire','nihilLight','shadowBolt'];
 for(const [i,name] of ['Malignant Chain','G-Max Wildfire','Nihil Light','Shadow Bolt'].entries()){
  await page.locator('.national-search').fill(name);
  await page.locator('.national-move[data-move="'+moves[i]+'"]').click();
 }
 await page.locator('.national-search').fill('');
 await page.screenshot({path:'test-results/national-kit.png'});
 const previous=await page.evaluate(key=>localStorage.getItem(key),key);
 await page.locator('.national-free').click();
 await expect(page.locator('.free-stage')).toHaveCount(32);
 await page.locator('.free-stage img').evaluateAll(images=>Promise.all(images.map(img=>{
  const art=img as HTMLImageElement;art.loading='eager';return art.decode();
 })));
 await page.screenshot({path:'test-results/national-map.png'});
 await page.locator('.free-stage[data-stage=ceruleanGarden]').click();
 await page.waitForFunction(()=>{
  const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');
  return s?.player?.active&&s.state.time>.4;
 });
 const state=await page.evaluate(()=>{
  const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');
  return {actions:['physical','special','hurt'].every(k=>s.textures.exists('pokemon-action:pecharunt:'+k)),
    id:s.state.pokemonId,slots:s.state.moveSlots.map((m:any)=>m.id),capacity:s.state.unlockedMoveSlots,
    loaded:s.state.moveSlots.every((m:any)=>s.textures.exists('move:'+m.id)),stage:s.stage.id};
 });
 expect(state).toEqual({actions:true,id:'pecharunt',slots:moves,capacity:5,loaded:true,stage:'ceruleanGarden'});
 await page.keyboard.down('ArrowRight');
 await page.waitForFunction(()=>Math.abs((window as any).__POKEMON_SURVIVORS__.scene.getScene('game').state.player.vx)>0);
 await page.keyboard.up('ArrowRight');
 await page.screenshot({path:'test-results/national-run.png'});
 await page.evaluate(()=>{
  const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');
  s.cancelChoices();s.showChoices('TEST RANK',[{kind:'move',id:'malignantChain',label:'Malignant Chain'}]);
 });
 await page.waitForFunction(()=>(window as any).__POKEMON_SURVIVORS__.scene.isActive('upgrade'));
 await page.keyboard.press('Enter');
 await page.waitForFunction(()=>(window as any).__POKEMON_SURVIVORS__.scene.getScene('game').state.moveSlots[0].rank===2);
 await page.evaluate(()=>{(window as any).__POKEMON_SURVIVORS__.scene.getScene('game').finish('victory');});
 await page.waitForFunction(()=>(window as any).__POKEMON_SURVIVORS__.scene.isActive('results'));
 await page.keyboard.press('Enter');
 await expect(page.locator('.free-destinations')).toBeVisible();
 await page.getByText('Edit build',{exact:true}).click();
 const restored=page.locator('button.national-slot');
 await expect(restored).toHaveCount(moves.length);
 for(const [index,id] of moves.entries())await expect(restored.nth(index)).toHaveAttribute('data-move',id);
 expect(await page.evaluate(key=>localStorage.getItem(key),key)).toEqual(previous);
 expect(errors).toEqual([]);
});

test('National Trials keep their own records and a portrait-only partner can move and retry',async({page})=>{
 test.setTimeout(80_000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.setViewportSize({width:740,height:350});
 await choose(page,514);
 await page.locator('.national-next').click();
 await page.locator('[data-course=mtMoon]').click();
 await page.locator('.trial-start').click();
 await expect(page.locator('.trial-hud')).toBeVisible();
 await page.keyboard.down('ArrowRight');
 await page.waitForFunction(()=>{
  const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');
  return s.state.player.vx>0&&s.state.time>.5;
 });
 await page.keyboard.up('ArrowRight');
 await page.evaluate(()=>{
  const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');
  s.trial.run.score=5010;s.state.time=179.997;
 });
 await expect(page.locator('.trial-results')).toBeVisible();
 const save=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),key);
 expect(save.trialBests).toEqual({'national:mtMoon':5510});
 expect(save.completedStages).toEqual([]);expect(save.lastRun).toBeUndefined();
 await page.locator('.retry-trial').click();
 await expect(page.locator('.trial-hud')).toBeVisible();
 expect(await page.evaluate(()=>(window as any).__POKEMON_SURVIVORS__.scene.getScene('game').state.pokemon.national)).toBe(true);
 expect(errors).toEqual([]);
});
