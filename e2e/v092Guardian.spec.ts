import {test,expect} from '@playwright/test';
import {choosePartner,singlePlayer} from './helpers/menu';

test('the same guardian returns, the HUD points to it and one victory opens Pewter',async({page})=>{
 await page.goto('/?seed=1337');
 await singlePlayer(page);await choosePartner(page,'Squirtle');
 await page.locator('.stage-enter').click();
 await page.waitForFunction(()=>(window as any).__POKEMON_SURVIVORS__.scene.getScene('game')?.state?.time>.1);
 const guardianId=await page.evaluate(()=>{
  const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');
  const state=s.state;
  // Skip the timer and silence the ordinary waves to isolate pursuit.
  state.time=s.duration;s.nextSpawn=Infinity;s.miniIndex=99;s.step();
  const boss=state.enemies.find((e:any)=>e.boss);
  state.player.x+=3*state.world.chunkSize;state.player.y+=3*state.world.chunkSize;
  s.step();
  return boss.id;
 });
 await page.waitForFunction(()=>(window as any).__POKEMON_SURVIVORS__.scene.getScene('game').bossText.text.endsWith(' · NORTHWEST'));
 const hud=await page.evaluate(()=>{
  const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');
  return {label:s.bossText.displayWidth,bar:s.hpLayout.boss.width};
 });
 console.log('Guardian bearing width',hud);
 expect(hud.label).toBeLessThanOrEqual(hud.bar);
 const returned=await page.evaluate(()=>{
  const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');
  const state=s.state;
  state.player.x-=3*state.world.chunkSize;state.player.y-=3*state.world.chunkSize;
  s.step();
  const bosses=state.enemies.filter((e:any)=>e.boss);
  // Let a real attack trigger the victory, checkpoint and result flow.
  bosses[0].hp=1;
  for(let i=0;i<600&&!s.ended&&!s.overlay;i++)s.step();
  return bosses.map((e:any)=>e.id);
 });
 expect(returned).toEqual([guardianId]);
 await page.waitForFunction(()=>(window as any).__POKEMON_SURVIVORS__.scene.isActive('results'));
 const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('pokemon-survivors-save')!));
 expect(saved.research).toMatchObject({viridianWins:1,beedrill:1});
 expect(saved.completedStages).toEqual(['viridian']);
 expect(saved.tmDiscoveries.filter((t:any)=>t.id==='sv:111')).toHaveLength(1);
 await page.keyboard.press('Enter');
 await singlePlayer(page);await choosePartner(page);
 await expect(page.locator('#campaign-location-title')).toHaveText('Pewter Gym');
 await expect(page.locator('.stage-enter')).toBeEnabled();
});
