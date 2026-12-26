import {test,expect,Page} from '@playwright/test';
import {KANTO_STAGES} from '../src/stages/kantoStages';

/** v0.9.0: every stage boots, renders its own ground and props with no missing texture, and is captured for review. */
const game=(page:Page)=>page.waitForFunction(()=>(window as any).__POKEMON_SURVIVORS__);
async function boot(page:Page,stage:string,pokemon='squirtle'){
 await page.setViewportSize({width:1280,height:720});await page.goto('/?seed=90');await game(page);
 await page.evaluate(({stage,pokemon})=>(window as any).__POKEMON_SURVIVORS__.scene.start('game',{pokemon,stage,seed:90}),{stage,pokemon});
 await page.waitForFunction(()=>{const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');return s?.player?.active&&s.state.time>.3;});
}
for(const def of KANTO_STAGES)test(`${def.id} renders its own map`,async({page})=>{
 const errors:string[]=[];page.on('pageerror',e=>errors.push(String(e)));
 await boot(page,def.id);
 // Let residents arrive, then freeze for a stable capture.
 await page.evaluate(()=>{const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');s.cancelChoices();for(let i=0;i<150;i++)s.step();s.cancelChoices();s.scene.manager.pause('game');});
 const info=await page.evaluate(()=>{
  const g=(window as any).__POKEMON_SURVIVORS__,s=g.scene.getScene('game'),missing:string[]=[];
  for(const layer of [s.groundLayer,s.worldLayer,s.effectsLayer])for(const o of layer.list)if(o.texture?.key==='__MISSING')missing.push(o.name||o.getData?.('mapProp')||(o.type+':'+o.frame?.name+':'+Math.round(o.x)+','+Math.round(o.y)+':'+JSON.stringify(o.data?.list??{})));
  return{stage:s.state.stage?.id,biome:s.state.world.biome,pages:s.groundLayer.list.filter((o:any)=>o.getData?.('groundPage')).length,props:s.worldLayer.list.filter((o:any)=>o.getData?.('mapProp')).length,
   enemies:s.state.enemies.length,missing,loadedSprites:g.textures.getTextureKeys().filter((k:string)=>k.endsWith('-sprite')).length,background:s.cameras.main.backgroundColor.rgba};
 });
 expect(info.stage).toBe(def.id);expect(info.biome).toBe('stage');expect(info.pages).toBeGreaterThan(0);expect(info.missing).toEqual([]);expect(info.enemies).toBeGreaterThan(0);
 // Scoped loading: a run never loads the whole 151-species roster.
 expect(info.loadedSprites).toBeLessThan(40);
 await page.waitForTimeout(250);
 await page.screenshot({path:`docs/qa/v090/maps/${def.id}.png`});
 expect(errors).toEqual([]);
});
