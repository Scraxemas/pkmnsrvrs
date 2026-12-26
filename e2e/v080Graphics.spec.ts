import {test,expect,Page} from '@playwright/test';

/** v0.8.0 rendering regressions: baked ground pages, pooled combat feedback, enemy shot sprites and HUD frames. */
async function boot(page:Page,seed:number,settings:Record<string,unknown>={}){
 await page.setViewportSize({width:1280,height:720});await page.goto('/?seed='+seed);
 await page.waitForFunction(()=>(window as any).__POKEMON_SURVIVORS__);
 await page.evaluate(({seed,settings})=>{
  const save=JSON.parse(localStorage.getItem('pokemon-survivors-save')||'{"version":2}');
  save.settings={...save.settings,canopyIntensity:'standard',...settings};localStorage.setItem('pokemon-survivors-save',JSON.stringify(save));
  (window as any).__POKEMON_SURVIVORS__.scene.start('game',{pokemon:'venusaur',seed});
 },{seed,settings});
 await page.waitForFunction(()=>{const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');return s?.player?.active&&s.feedback&&s.state.time>.2;});
 await page.evaluate(()=>{const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');s.cancelChoices();s.nextSpawn=Infinity;s.miniIndex=99;s.state.bossSpawned=true;s.bossWarningShown=true;s.state.enemies=[];s.state.pickups=[];s.state.moveSlots=[];s.scene.manager.pause('game');});
}
const ground=(page:Page)=>page.evaluate(()=>{
 const g=(window as any).__POKEMON_SURVIVORS__,s=g.scene.getScene('game'),pages=s.groundLayer.list.filter((o:any)=>o.getData?.('groundPage'));
 const keys=g.textures.getTextureKeys().filter((k:string)=>k.startsWith('viridian-frlg/ground-page:'));
 const missing:string[]=[];for(const layer of [s.groundLayer,s.worldLayer,s.effectsLayer])for(const o of layer.list)if(o.texture?.key==='__MISSING')missing.push(o.name);
 return{pages:pages.length,chunkViews:s.chunkViews.size,textures:keys.length,groundObjects:s.groundLayer.list.length,
  filters:pages.map((o:any)=>o.texture.source[0].scaleMode),sizes:pages.map((o:any)=>[o.texture.source[0].width,o.displayWidth,o.displayHeight]),
  depths:{ground:s.groundLayer.depth,canopy:s.canopyRenderer.layer.depth,world:s.worldLayer.depth},missing,
  // Sample the centre texel of the first page: opaque, and a green from the grass palette.
  pixel:(()=>{const t=pages[0].texture,c=t.getSourceImage().getContext('2d').getImageData(128,128,1,1).data;return[c[0],c[1],c[2],c[3]];})()};
});

test('the forest floor is one pixel-sharp baked texture per page and is freed as the world streams',async({page})=>{
 await boot(page,1337);
 const first=await ground(page);
 expect(first.pages).toBeGreaterThan(0);expect(first.pages).toBe(first.chunkViews);expect(first.textures).toBe(first.pages);
 // One image per page, plus only the bending tall-grass backs: no per-tile ground sprites.
 expect(first.groundObjects).toBeLessThan(first.pages+260);
 expect(first.filters.every((f:number)=>f===1)).toBe(true);
 for(const [texels,width,height] of first.sizes){expect(texels).toBe(256);expect(width).toBe(512);expect(height).toBe(512);}
 expect(first.depths.ground).toBeLessThan(first.depths.canopy);expect(first.depths.canopy).toBeLessThan(first.depths.world);
 expect(first.missing).toEqual([]);expect(first.pixel[3]).toBe(255);expect(first.pixel[1]).toBeGreaterThan(first.pixel[0]);
 // Travel far in both signed directions and back: textures always match live pages, never accumulate.
 for(const [x,y] of [[9000,-7000],[-12000,5000],[0,0]]){
  await page.evaluate(async({x,y})=>{const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game'),home=s.state.world.playerStart;Object.assign(s.state.player,{x:home.x+x,y:home.y+y,vx:0,vy:0});s.previousPlayer={x:home.x+x,y:home.y+y};s.acc=0;s.update(0,0);for(let f=0;f<2;f++)await new Promise(r=>requestAnimationFrame(r));s.syncWorldChunks(true);s.update(0,0);},{x,y});
  const next=await ground(page);
  expect(next.pages).toBeGreaterThan(0);expect(next.textures).toBe(next.pages);expect(next.pages).toBeLessThanOrEqual(25);expect(next.missing).toEqual([]);expect(next.filters.every((f:number)=>f===1)).toBe(true);
 }
});

test('the same seed bakes identical ground, so the floor is deterministic art and not random noise',async({page})=>{
 const digest=()=>page.evaluate(()=>{const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game'),pages=s.groundLayer.list.filter((o:any)=>o.getData?.('groundPage')).sort((a:any,b:any)=>a.name.localeCompare(b.name));
  return pages.slice(0,4).map((o:any)=>{const d=o.texture.getSourceImage().getContext('2d').getImageData(0,0,256,256).data;let h=2166136261;for(let i=0;i<d.length;i+=7)h=Math.imul(h^d[i],16777619)>>>0;return o.name+':'+h;});});
 await boot(page,24680);const a=await digest();await boot(page,24680);const b=await digest();await boot(page,24681);const c=await digest();
 expect(a.length).toBe(4);expect(b).toEqual(a);expect(c).not.toEqual(a);
});

test('combat feedback is pooled, capped, retires fully and never changes the simulation',async({page})=>{
 // Both fights start from one cloned simulation state and saved profile in one page, so only the presentation setting differs.
 await boot(page,1337,{damageNumbers:true});
 await page.evaluate(async()=>{
  const sim=await import('/src/simulation.ts' as string),s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game'),p=s.state.player;
  for(let i=0;i<60;i++){sim.spawnSpecies(s.state,['caterpie','weedle','pidgey','butterfree'][i%4],1);const e=s.state.enemies.at(-1),a=i*2.399,r=120+(i%10)*18;Object.assign(e,{x:p.x+Math.cos(a)*r,y:p.y+Math.sin(a)*r});}
  // Four sturdy ranged enemies at firing distance, so enemy shots are certain to appear.
  for(let i=0;i<4;i++){sim.spawnSpecies(s.state,i%2?'butterfree':'pidgey',1);const e=s.state.enemies.at(-1),a=i*Math.PI/2+.4;Object.assign(e,{x:p.x+Math.cos(a)*250,y:p.y+Math.sin(a)*250,hp:1e6,maxHp:1e6});}
  // Early encounter phases allow no enemy projectiles; fight in a mid-run phase.
  s.state.time=700;s.state.moveSlots=['razorLeaf','seedBomb','petalBlizzard','sludgeBomb'].map((id:string)=>({id,rank:5,nextAttackAt:s.state.time+.01}));
  // Research progress lives outside the simulation state (scene counters plus the saved profile) and
  // feeds discovered TMs back into it, so each fight must also start from the same profile.
  (window as any).__V080_START__={state:structuredClone(s.state),profile:(await import('/src/save.ts' as string)).loadSave(),researchBase:{...s.researchBase}};
 });
 const fight=(reducedMotion:boolean)=>page.evaluate(async reducedMotion=>{
   const sim=await import('/src/simulation.ts' as string),s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');
   const start=(window as any).__V080_START__,saves=await import('/src/save.ts' as string);
   // Restore this test's own checkpoint through the writer so the run keeps its revision.
   if(!saves.writeSave(start.profile)||saves.saveWarning())throw Error('Could not restore combat fixture');
   s.state=structuredClone(start.state);s.sessionDefeats={};s.sessionBalls=0;s.researchBase={...start.researchBase};s.preferences.reducedMotion=reducedMotion;s.previousEnemies.clear();s.syncViews(1);s.feedback.update(s.state.time+10);
   let peak=0,peakNumbers=0,shots=0;const before=s.state.defeated;
   for(let i=0;i<150;i++){s.state.hp=s.state.maxHp;s.step();if(s.overlay)s.cancelChoices(false);s.acc=0;s.syncViews(1);s.feedback.update(s.state.time);const d=s.feedback.diagnostics;peak=Math.max(peak,d.active);peakNumbers=Math.max(peakNumbers,d.numbers);
    for(const v of s.projectileViews.values()){shots++;if(v.type!=='Image'||v.name!=='enemy-projectile'||v.texture.source[0].scaleMode!==1||v.displayList!==s.worldLayer)throw new Error('enemy shot is not a pixel-sharp world-layer sprite');}}
   const hash=sim.stateHash(s.state),mid=s.feedback.diagnostics;
   s.feedback.update(s.state.time+5);const end=s.feedback.diagnostics;
   const stray=s.worldLayer.list.filter((o:any)=>o.name==='combat-feedback'&&o.visible).length,numbers=s.effectsLayer.list.filter((o:any)=>o.name==='damage-number'&&o.visible).length;
   const sharp=(window as any).__POKEMON_SURVIVORS__.textures.getTextureKeys().filter((k:string)=>k.startsWith('fx:')).every((k:string)=>(window as any).__POKEMON_SURVIVORS__.textures.get(k).source[0].scaleMode===1);
   return{hash,defeated:s.state.defeated-before,peak,peakNumbers,shots,mid,end,stray,numbers,sharp};
  },reducedMotion);
 const full=await fight(false),reduced=await fight(true);
 expect(full.defeated).toBeGreaterThan(10);expect(full.peak).toBeGreaterThan(0);expect(full.peak).toBeLessThanOrEqual(full.mid.capacity);
 expect(full.peakNumbers).toBeGreaterThan(0);expect(full.peakNumbers).toBeLessThanOrEqual(40);expect(full.mid.numbersCreated).toBeLessThanOrEqual(40);
 expect(full.shots).toBeGreaterThan(0);expect(full.sharp).toBe(true);
 // Everything returns to the pool: nothing visible, nothing leaked.
 expect(full.end.active).toBe(0);expect(full.end.pooled).toBe(full.end.created);expect(full.end.numbers).toBe(0);expect(full.stray).toBe(0);expect(full.numbers).toBe(0);
 // Reduced motion shows far less and the authoritative outcome is byte-identical.
 expect(reduced.peak).toBeLessThan(full.peak);expect(reduced.hash).toBe(full.hash);expect(reduced.defeated).toBe(full.defeated);expect(reduced.end.active).toBe(0);
});

test('event banners and the evolution notice use the shared pixel frame and clean it up',async({page})=>{
 await boot(page,1337);
 const shown=await page.evaluate(()=>{const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');s.showEventBanner('DISCOVERED · ANCIENT TREE','#f1e9b1',2500,146);s.showEvolution('venusaur');
  const frames=s.children.list.filter((o:any)=>o.name==='pixel-frame'),banner=s.children.getByName('forest-event-notice'),evolution=s.children.getByName('evolution-notice');
  return{frames:frames.length,below:frames.every((f:any)=>f.depth<banner.depth),fixed:frames.every((f:any)=>f.scrollFactorX===0),banner:banner.text,evolution:evolution.text,background:banner.style.backgroundColor};});
 expect(shown.frames).toBe(2);expect(shown.below).toBe(true);expect(shown.fixed).toBe(true);expect(shown.banner).toBe('DISCOVERED · ANCIENT TREE');expect(shown.evolution).toContain('Venusaur');expect(shown.background).toBeFalsy();
 const after=await page.evaluate(()=>{const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');s.children.getByName('forest-event-notice').destroy();s.children.getByName('evolution-notice').destroy();return s.children.list.filter((o:any)=>o.name==='pixel-frame').length;});
 expect(after).toBe(0);
});
