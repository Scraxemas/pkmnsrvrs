import {expect,test,type Page} from '@playwright/test';

const key='pokemon-survivors-save';
async function start(page:Page,stage?:string,query=''){
 await page.goto('/?seed=1337'+query);
 await page.waitForFunction(()=>(window as any).__POKEMON_SURVIVORS__?.scene.getScene('menu')?.scene.isActive());
 await page.evaluate(stage=>{
  (window as any).__POKEMON_SURVIVORS__.scene.getScene('menu').scene.start('game',{pokemon:'bulbasaur',stage,seed:1337});
 },stage);
 await page.waitForFunction(()=>{
  const game=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');
  return game?.player?.active&&game.state.time>.15;
 });
}
const saved=(page:Page,k=key)=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)??'null'),k);
const gameTime=(page:Page)=>page.evaluate(()=>(window as any).__POKEMON_SURVIVORS__.scene.getScene('game').state.time);

test('cold forest loads the Hollow sprite and HUD presses stay out of the joystick',async({page})=>{
 await page.setViewportSize({width:1280,height:720});
 const paths:string[]=[];
 page.on('request',request=>paths.push(new URL(request.url()).pathname));
 await start(page,undefined,'&fast=0');
 if(test.info().project.metadata.production||process.env.PROD_TEST){
  const moveIcons=paths.filter(url=>url.includes('/assets/moves/')).length;
  console.log('Cold forest requests',paths.length,'move icons',moveIcons);
  expect(moveIcons).toBeGreaterThan(0);expect(moveIcons).toBeLessThan(290);
 }
 expect(await page.evaluate(()=>{
  const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');
  s.state.hp=s.state.maxHp=1e6;s.state.enemies=[];s.state.moveSlots=[];s.nextSpawn=Infinity;s.miniIndex=99;
  return [s.duration,s.fast,s.overGameplayControl(70,140)];
 })).toEqual([1800,false,true]);
 await page.mouse.move(70,140);await page.mouse.down();
 expect(await page.evaluate(()=>(window as any).__POKEMON_SURVIVORS__.scene.getScene('game').pointerMovement.joystick.activePointerId)).toBeNull();
 await page.mouse.up();
 await page.evaluate(()=>{
  const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');
  const l=s.state.world.landmarks.find((l:any)=>l.id==='pikachu-hollow');
  Object.assign(s.state.player,{x:l.x+110,y:l.y});s.previousPlayer={x:l.x+110,y:l.y};
 });
 await expect.poll(()=>page.evaluate(()=>{
  const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');
  const wild=s.state.enemies.find((e:any)=>e.species==='pikachu');
  return s.enemyViews.get(wild?.id)?.texture.key;
 })).toBe('pikachu-sprite');
 expect(await page.evaluate(()=>(window as any).__POKEMON_SURVIVORS__.scene.getScene('game').overGameplayControl(70,140))).toBe(true);
});

test('Pewter timer, badge, partner and TM agree with the correct save profile',async({page})=>{
 const production=!!test.info().project.metadata.production||!!process.env.PROD_TEST;
 const initial=JSON.stringify({version:2,completedStages:['viridian']});
 await page.addInitScript(({key,initial})=>{localStorage.setItem(key,initial);localStorage.setItem(key+'-fast',initial);},{key,initial});
 await start(page,'pewterGym','&fast=1');
 const duration=production?1200:90;
 expect(await page.evaluate(()=>{
  const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');
  const clocks=[s.duration,s.state.stage.duration,s.fast];
  s.state.time=s.duration;s.state.hp=s.state.maxHp=1e7;
  return clocks;
 })).toEqual([duration,duration,!production]);
 for(const species of ['geodude','onix']){
  await page.waitForFunction(species=>(window as any).__POKEMON_SURVIVORS__.scene.getScene('game').state.enemies.some((e:any)=>e.boss&&e.species===species),species);
  await page.evaluate(()=>{for(const e of (window as any).__POKEMON_SURVIVORS__.scene.getScene('game').state.enemies)if(e.boss)e.hp=0;});
 }
 await page.waitForFunction(()=>(window as any).__POKEMON_SURVIVORS__.scene.isActive('results'));
 const [title,rewards]=await page.evaluate(()=>{
  const results=(window as any).__POKEMON_SURVIVORS__.scene.getScene('results');
  return ['results-title','results-rewards'].map(k=>results.children.getByName(k).text);
 });
 expect(title).toBe('PEWTER GYM CLEARED!');
 expect(rewards).toContain('Boulder Badge');expect(rewards).toContain('Geodude');expect(rewards).toMatch(/TM.*066/);
 const profile=await saved(page,production?key:key+'-fast');
 expect(profile.completedStages).toContain('pewterGym');expect(profile.discoveredTms).toContain('sv:066');
 expect(profile.unlockedPokemon).toContain('geodude');
 expect(await saved(page,production?key+'-fast':key)).toEqual(JSON.parse(initial));
});

test('a pause checkpoints once, resumes and requires confirmation to abandon the run',async({page})=>{
 await start(page);
 await page.evaluate(()=>{
  const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');
  s.sessionDefeats={caterpie:7};s.sessionBalls=2;s.state.defeated=7;s.state.enemies=[];s.nextSpawn=Infinity;
 });
 await page.getByRole('button',{name:'Pause game'}).click();
 await expect(page.getByRole('dialog')).toBeVisible();
 const before=await gameTime(page);
 await page.evaluate(()=>window.dispatchEvent(new Event('pagehide')));
 expect((await saved(page)).research).toMatchObject({caterpie:7,pokeBalls:2,enemiesDefeated:7});
 expect(await gameTime(page)).toBe(before);
 await page.keyboard.press('Escape');
 await expect.poll(()=>gameTime(page)).toBeGreaterThan(before);
 await page.keyboard.press('p');
 await page.getByRole('button',{name:'Leave run'}).click();
 await page.getByRole('button',{name:'Stay paused'}).click();
 await page.getByRole('button',{name:'Leave run'}).click();
 await page.getByRole('button',{name:'End run and return'}).click();
 await expect(page.locator('.frontend--menu')).toBeVisible();
 await expect(page.locator('.pause-button')).toHaveCount(0);
 expect((await saved(page)).research.enemiesDefeated).toBe(7);
 expect((await saved(page)).lastRun).toBeUndefined();
});

async function offerItems(page:Page){
 await page.evaluate(()=>{
  const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');
  s.showChoices('Choose an item',['magnet','luckyEgg','leftovers','scopeLens'].map(id=>({kind:'item',id,label:id})));
 });
 await page.waitForFunction(()=>(window as any).__POKEMON_SURVIVORS__.scene.isActive('upgrade'));
}
test('controller pauses, changes the upgrade page, confirms and exits results',async({page})=>{
 await page.addInitScript(()=>{
  const pad=(window as any).pad={connected:true,axes:[0,0],buttons:Array.from({length:16},()=>({pressed:false,value:0}))};
  Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});
 });
 const press=async(i:number)=>page.evaluate(async i=>{
  const frame=()=>new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
  const b=(window as any).pad.buttons[i];
  await frame();b.pressed=true;await frame();await frame();b.pressed=false;await frame();
 },i);
 await start(page);
 await press(9);await expect(page.getByRole('dialog')).toBeVisible();
 await press(0);await expect(page.getByRole('dialog')).toBeHidden();
 await offerItems(page);
 await press(14);
 expect(await page.evaluate(()=>(window as any).__POKEMON_SURVIVORS__.scene.getScene('upgrade').page)).toBe(1);
 await press(0);
 await page.waitForFunction(()=>(window as any).__POKEMON_SURVIVORS__.scene.isActive('game'));
 expect(await page.evaluate(()=>(window as any).__POKEMON_SURVIVORS__.scene.getScene('game').state.items[0].id)).toBe('scopeLens');
 await page.evaluate(()=>(window as any).__POKEMON_SURVIVORS__.scene.getScene('game').finish('defeat'));
 await page.waitForFunction(()=>(window as any).__POKEMON_SURVIVORS__.scene.isActive('results'));
 await press(0);
 await expect(page.locator('.frontend--menu')).toBeVisible();
});

test.describe('portrait browser',()=>{
 test.use({hasTouch:true,viewport:{width:390,height:844}});
 test('native-size choices follow Tab focus, tap and return from results',async({page})=>{
  await start(page);await offerItems(page);
  const choices=page.locator('.compact-choices button');
  await expect(choices).toHaveCount(4);
  await expect(choices.first()).toBeFocused();
  await page.keyboard.press('Tab');await expect(choices.nth(1)).toBeFocused();
  await page.keyboard.press('Enter');
  await page.waitForFunction(()=>(window as any).__POKEMON_SURVIVORS__.scene.isActive('game'));
  expect(await page.evaluate(()=>(window as any).__POKEMON_SURVIVORS__.scene.getScene('game').state.items[0].id)).toBe('luckyEgg');
  await offerItems(page);await choices.first().tap();
  await page.waitForFunction(()=>(window as any).__POKEMON_SURVIVORS__.scene.isActive('game'));
  expect(await page.evaluate(()=>(window as any).__POKEMON_SURVIVORS__.scene.getScene('game').state.items[1].id)).toBe('magnet');
  await page.evaluate(()=>(window as any).__POKEMON_SURVIVORS__.scene.getScene('game').finish('defeat'));
  await page.getByRole('button',{name:'Return to menu'}).tap();
  await expect(page.locator('.frontend--menu')).toBeVisible();
 });
});

test('paired bosses have distinct, visible health labels',async({page})=>{
 await start(page,'fightingDojo');
 await page.evaluate(()=>{
  const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');
  s.state.hp=s.state.maxHp=1e7;s.state.time=s.duration;
 });
 await expect.poll(()=>page.evaluate(()=>{
  const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');
  return [s.bossText,s.secondBossText].filter(t=>t.visible).map(t=>t.text).join(' ');
 })).toMatch(/HITMON(LEE|CHAN).*HITMON(CHAN|LEE)/);
});
