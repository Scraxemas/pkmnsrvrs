import {test,expect} from '@playwright/test';

for(const reduced of [false,true])test(`projectile visuals reach collision before a lethal hit${reduced?' with reduced motion':''}`,async({page})=>{
 await page.goto('/?seed=1337');await expect(page.locator('#app canvas')).toBeVisible();
 await page.evaluate(()=>{(window as any).__POKEMON_SURVIVORS__.scene.start('game',{pokemon:'charmander',seed:1337});});
 await page.waitForFunction(()=>{const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');return s.player?.active&&s.moveVfx;});
 const launch=await page.evaluate(reduced=>{
  const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game'),e=s.state.enemies[0];
  s.cancelChoices();s.nextSpawn=Infinity;s.miniIndex=99;s.preferences.reducedMotion=reduced;s.preferences.damageNumbers=true;
  s.state.enemies=[e];Object.assign(e,{x:s.state.player.x+230,y:s.state.player.y,hp:1,maxHp:1,speed:0,baseSpeed:0,behavior:'pursue'});
  s.state.moveSlots=[{id:'ember',rank:1,nextAttackAt:s.state.time+.01}];s.state.projectiles=[];s.state.pickups=[];
  s.scene.manager.pause('game');s.step();s.syncViews(1);s.moveVfx.update(s.state.time);
  const flight=s.state.playerProjectiles[0],view=s.worldLayer.list.find((v:any)=>v.name==='player-projectile'&&v.active);
  const sample={hp:e.hp,defeated:s.state.defeated,count:s.state.playerProjectiles.length,launchDamage:s.state.attacks.reduce((sum:number,a:any)=>sum+a.damage,0),viewX:view?.x,flightX:flight?.x,targetX:e.x};
  s.state.moveSlots=[];return sample;
 },reduced);
 expect(launch.hp).toBe(1);expect(launch.defeated).toBe(0);expect(launch.count).toBeGreaterThan(0);expect(launch.launchDamage).toBe(0);expect(launch.viewX).toBeCloseTo(launch.flightX);expect(launch.viewX).toBeLessThan(launch.targetX-100);
 const contact=await page.evaluate(()=>{
  const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game'),samples=[];let impact:any;
  for(let i=0;i<120&&!impact;i++){
   s.step();s.syncViews(1);s.moveVfx.update(s.state.time);
   const p=s.state.playerProjectiles[0],v=p&&s.worldLayer.list.find((v:any)=>v.name==='player-projectile'&&v.active&&v.getData('projectileId')===p.id);
   impact=s.state.attacks.find((a:any)=>a.phase==='impact'&&a.hits.length);
   samples.push({alive:s.state.enemies.length,hasImpact:!!impact,viewX:v?.x,flightX:p?.x});
  }
  const bursts=s.worldLayer.list.filter((v:any)=>v.name==='move-vfx'&&v.active&&v.visible&&v.getData('moveId')==='ember');
  return{samples,impact:impact&&{x:impact.x,y:impact.y,damage:impact.damage,hits:impact.hits},enemies:s.state.enemies.length,defeated:s.state.defeated,flightViews:s.worldLayer.list.filter((v:any)=>v.name==='player-projectile'&&v.active).length,bursts:bursts.map((v:any)=>({x:v.x,y:v.y}))};
 });
 expect(contact.impact).toBeDefined();expect(contact.samples.slice(0,-1).every((sample:any)=>sample.alive===1&&!sample.hasImpact)).toBe(true);
 expect(contact.samples.filter((sample:any)=>sample.flightX!==undefined).every((sample:any)=>Math.abs(sample.viewX-sample.flightX)<.01)).toBe(true);
 expect(contact.impact.damage).toBeGreaterThan(0);expect(contact.enemies).toBe(0);expect(contact.defeated).toBe(1);expect(contact.flightViews).toBe(0);
 expect(contact.bursts.some((burst:any)=>Math.abs(burst.x-contact.impact.x)<.01&&Math.abs(burst.y-(contact.impact.y-14))<.01)).toBe(true);
 await page.screenshot({path:`test-results/screenshots/projectile-contact${reduced?'-reduced':''}.png`});
});
