import {expect,test,type Page} from '@playwright/test';
import {buttons,installController,press} from './helpers/controller';

async function start(page:Page){
 await installController(page);
 await page.goto('/?seed=1337');
 await expect(page.locator('.frontend--menu')).toBeVisible();
 await page.evaluate(()=>{(window as any).__POKEMON_SURVIVORS__.scene.getScene('menu').scene.start('game',{pokemon:'bulbasaur',seed:1337});});
 await page.waitForFunction(()=>(window as any).__POKEMON_SURVIVORS__.scene.getScene('game').state?.time>.15);
}
async function offer(page:Page,count=1){
 await page.evaluate(count=>{
  const game=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');
  (window as any).pad.buttons[9].pressed=true;
  for(let i=0;i<count;i++)game.showChoices('Choose '+i,['magnet','luckyEgg','leftovers','scopeLens'].map(id=>({kind:'item',id,label:id})));
 },count);
 await page.waitForFunction(()=>(window as any).__POKEMON_SURVIVORS__.scene.isActive('upgrade'));
}
const choice=(page:Page)=>page.evaluate(()=>{
 const scenes=(window as any).__POKEMON_SURVIVORS__.scene,u=scenes.getScene('upgrade');
 return [u.config.title,u.focus,u.locked,scenes.getScene('game').state.items.map((item:any)=>item.id)];
});

test('Start never spends a choice or exits results, and a held A cannot consume queued upgrades',async({page})=>{
 await start(page);
 await offer(page,2);
 await buttons(page);await press(page,14);await press(page,9);
 expect(await choice(page)).toEqual(['Choose 0',3,false,[]]);
 await buttons(page,[0]);
 await page.waitForFunction(()=>(window as any).__POKEMON_SURVIVORS__.scene.getScene('upgrade').config.title==='Choose 1');
 await buttons(page,[0]);
 expect(await choice(page)).toEqual(['Choose 1',0,false,['scopeLens']]);
 await buttons(page);await press(page,0);
 await page.waitForFunction(()=>(window as any).__POKEMON_SURVIVORS__.scene.isActive('game'));
 expect(await choice(page)).toEqual(['Choose 1',0,true,['scopeLens','magnet']]);
 await page.evaluate(()=>{
  const game=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');
  game.sessionUnlockedTms.push('sv:056','sv:013','sv:033','sv:007','sv:119');
  game.finish('defeat');
 });
 await page.waitForFunction(()=>(window as any).__POKEMON_SURVIVORS__.scene.isActive('results'));
 const rewards=()=>page.evaluate(()=>(window as any).__POKEMON_SURVIVORS__.scene.getScene('results').children.getByName('results-rewards').text);
 await press(page,9);await press(page,15);
 expect(await rewards()).toContain('TM119');
 await press(page,14);expect(await rewards()).toContain('TM056');
 await buttons(page,[0]);
 await expect(page.getByRole('button',{name:'Play',exact:true})).toBeFocused();
 await buttons(page);await press(page,9);
 await expect(page.getByRole('button',{name:'Play',exact:true})).toBeFocused();
});

test('a disconnected controller pauses play, held reconnect buttons cannot resume and keyboard still works',async({page})=>{
 await start(page);
 const dialog=page.getByRole('dialog'),resume=page.getByRole('button',{name:'Resume',exact:true});
 const details=()=>page.evaluate(()=>(window as any).__POKEMON_SURVIVORS__.scene.getScene('game').moveHud.detailVisible);
 await press(page,4);expect(await details()).toBe(true);
 await press(page,1);expect(await details()).toBe(false);
 await press(page,9);await expect(resume).toBeFocused();
 await press(page,13);await press(page,0);
 await expect(page.getByRole('button',{name:'Stay paused'})).toBeFocused();
 await press(page,1);await expect(resume).toBeFocused();
 await press(page,9);await expect(dialog).toBeHidden();
 await buttons(page,[15]);await buttons(page,[],false);
 await expect(dialog).toContainText('Controller disconnected');
 const time=()=>page.evaluate(()=>(window as any).__POKEMON_SURVIVORS__.scene.getScene('game').state.time);
 const paused=await time();
 await buttons(page,[0,9]);await buttons(page);await expect(resume).toBeFocused();
 expect(await time()).toBe(paused);
 await buttons(page,[],false);await page.keyboard.press('p');
 await expect(dialog).toBeHidden();
 await expect.poll(time).toBeGreaterThan(paused);
 await buttons(page);await press(page,9);await expect(resume).toBeFocused();
});

test.describe('controller to touch fallback',()=>{
 test.use({viewport:{width:390,height:844},hasTouch:true});
 test('unplugging during a choice preserves focus and keeps combat paused after choosing',async({page})=>{
  await start(page);await offer(page);await buttons(page);
  await press(page,15);await buttons(page,[],false);
  const option=page.locator('.compact-choices button').nth(1);
  await expect(option).toBeFocused();
  await option.tap();
  await expect(page.getByRole('dialog')).toContainText('Controller disconnected');
  await page.getByRole('button',{name:'Resume',exact:true}).tap();
  await expect(page.getByRole('dialog')).toBeHidden();
  expect(await choice(page)).toEqual(['Choose 0',1,true,['luckyEgg']]);
 });
});
