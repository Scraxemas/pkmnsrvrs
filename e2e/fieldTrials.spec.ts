import {test,expect,type Page} from '@playwright/test';
import {choosePartner,readyMenu,singlePlayer} from './helpers/menu';

const saveKey='pokemon-survivors-save';
const save=(page:Page)=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)??'{}'),saveKey);
const openTrials=async(page:Page)=>{
 await page.goto('/');await readyMenu(page);
 await page.getByRole('button',{name:'Play',exact:true}).click();
 await page.getByRole('button',{name:'Field Trials'}).click();
 await choosePartner(page);
 await expect(page.locator('.trial-card')).toHaveCount(6);
 await expect(page.locator('.trial-daily')).toHaveCount(1);
};
const running=(page:Page)=>page.waitForFunction(()=>{
 const scene=(window as any).__POKEMON_SURVIVORS__.scene;
 return scene.isActive('game')&&scene.getScene('game').state.time>.2;
});
const shot=async(page:Page,file:string)=>page.screenshot({path:'test-results/trials/'+file+'.png'});

test('Field Trials chain objectives, pause, bank a separate score and retry the same layout',async({page})=>{
 test.setTimeout(90_000);
 const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 await page.setViewportSize({width:1280,height:720});
 await openTrials(page);
 const card=page.locator('[data-course="ceruleanGarden"]');
 await card.click();await page.locator('[data-perk="guard"]').click();
 const before=await save(page);
 await shot(page,'board');
 await page.locator('.trial-start').click();await running(page);
 const hud=page.locator('.trial-hud');
 await expect(hud).toHaveAttribute('data-phase','shards');
 await shot(page,'shards');
 const start=await page.evaluate(()=>{
  const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');
  const {entry,run}=s.trial;
  s.state.enemies=[];run.nextSpawn=Infinity;
  const {x,y}=run.targets[0];Object.assign(s.state.player,{x,y});
  return {entry,health:s.state.maxHp,duration:s.duration};
 });
 expect(start.entry).toMatchObject({course:'ceruleanGarden',perk:'guard'});expect(start.duration).toBe(180);
 await expect(page.locator('.trial-hud__score')).toHaveText('40');
 await page.keyboard.press('p');await expect(page.locator('.pause-dialog')).toBeVisible();
 await expect(hud).toBeHidden();
 expect(await save(page)).toEqual(before);
 await page.getByRole('button',{name:'Resume'}).click();await expect(hud).toBeVisible();
 for(const [time,phase] of [[60,'gates'],[120,'beacon']] as const){
  await page.evaluate(time=>{
   const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');
   s.state.time=time;s.trial.run.nextElite=Infinity;
  },time);
  await expect(hud).toHaveAttribute('data-phase',phase);
  await shot(page,phase);
 }
 await page.evaluate(()=>{
  const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');
  s.trial.run.score=4900;s.state.time=179.99;
 });
 await expect(page.locator('.trial-total')).toHaveText('5,400');
 await expect(page.locator('.trial-results [data-rank=Bronze]')).toBeVisible();
 const {trialBests,_revision,...after}=await save(page);
 expect(trialBests).toEqual({ceruleanGarden:5400});
 expect(after.completedStages??[]).toEqual(before.completedStages??[]);
 expect(after.lastRun).toEqual(before.lastRun);expect(after.research?.enemiesDefeated??0).toBe(0);
 await shot(page,'results');
 await page.locator('.retry-trial').click();await running(page);
 await expect(hud).toHaveCount(1);await expect(page.locator('.trial-hud__score')).toHaveText('0');
 expect(await page.evaluate(()=>{
  const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');
  return {entry:s.trial.entry,health:s.state.maxHp,duration:s.duration};
 })).toEqual(start);
 await page.evaluate(()=>{(window as any).__POKEMON_SURVIVORS__.scene.getScene('game').state.hp=0;});
 await expect(page.locator('.trial-record')).toHaveText('Personal best 5,400');
 await page.locator('.all-trials').click();
 await expect(card).toHaveAttribute('aria-pressed','true');await expect(card.locator('.trial-best')).toContainText('5,400');
 await expect(page.locator('[data-perk=guard]')).toHaveAttribute('aria-pressed','true');
 await expect(hud).toHaveCount(0);expect(errors).toEqual([]);
});

test.describe('short touch screens',()=>{
 test.use({hasTouch:true,viewport:{width:740,height:350}});
 test('switching back to Single Player after leaving a trial restores campaign play',async({page})=>{
  test.setTimeout(90_000);
  await openTrials(page);
  await page.locator('[data-course="mtMoon"]').tap();
  await page.locator('[data-perk="power"]').tap();
  await shot(page,'mobile');
  await page.locator('.trial-start').tap();await running(page);
  await expect(page.locator('.trial-hud')).toHaveAttribute('data-phase','beacon');
  await page.locator('.pause-button').tap();await page.getByRole('button',{name:'Leave run'}).tap();
  await page.getByRole('button',{name:'End run and return'}).tap();
  await expect(page.locator('.trial-start')).toBeVisible();
  expect((await save(page)).trialBests).toBeUndefined();
  await page.keyboard.press('Escape');await expect(page.locator('.partner-confirm')).toBeVisible();
  await page.keyboard.press('Escape');await readyMenu(page);await singlePlayer(page);await choosePartner(page);
  await expect(page.locator('.campaign-workbench')).toBeVisible();await expect(page.locator('.trial-hud')).toHaveCount(0);
 });
});
