import {test,expect,Page} from '@playwright/test';
import {mkdirSync,writeFileSync} from 'node:fs';

/**
 * v0.7.3: the projectile overhaul inside the v0.7.2 endless forest with canopy shade and landmark set
 * pieces. Checks render layering, pixel filtering and lobbed shadows in the real scene, and captures
 * integrated screenshots.
 */
const folder='docs/qa/v073';

async function boot(page:Page,seed:number,canopy='standard'){
 mkdirSync(folder,{recursive:true});await page.setViewportSize({width:1280,height:720});await page.goto('/?seed='+seed);
 await page.waitForFunction(()=>(window as any).__POKEMON_SURVIVORS__);
 await page.evaluate(({n,canopy})=>{
  const save=JSON.parse(localStorage.getItem('pokemon-survivors-save')||'{"version":2}');
  save.settings={...save.settings,canopyIntensity:canopy,damageNumbers:false};localStorage.setItem('pokemon-survivors-save',JSON.stringify(save));
  (window as any).__POKEMON_SURVIVORS__.scene.start('game',{pokemon:'venusaur',seed:n});
 },{n:seed,canopy});
 await page.waitForFunction(()=>{const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');return s?.player?.active&&s.moveVfx&&s.state.time>.2;});
 await page.evaluate(()=>{const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');s.cancelChoices();s.nextSpawn=Infinity;s.miniIndex=99;s.state.bossSpawned=true;s.state.enemies=[];s.state.pickups=[];s.state.moveSlots=[];s.scene.manager.pause('game');});
}

/** Move to a landmark set piece (ancient tree or campsite), set a small pack nearby, fire, and stop mid-flight. */
async function stage(page:Page,moves:string[]){
 return page.evaluate(async moves=>{
  const sim=await import('/src/simulation.ts' as string),wg=await import('/src/worldgen.ts' as string),s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');
  const piece=[...s.state.world.landmarks].sort((a:any,b:any)=>Math.hypot(a.x-s.state.player.x,a.y-s.state.player.y)-Math.hypot(b.x-s.state.player.x,b.y-s.state.player.y)).find((l:any)=>/^(ancient-tree|campsite):/.test(l.id));
  const anchor=piece??s.state.player;let x=anchor.x-210,y=anchor.y+70;
  for(let i=0;i<60&&wg.collides(s.state.world,x,y,14);i++)y+=13;
  Object.assign(s.state.player,{x,y,vx:0,vy:0});wg.syncWorldChunks(s.state.world,x,y);s.previousPlayer={x,y};
  s.state.enemies=[];s.state.playerProjectiles=[];s.moveVfx.update(s.state.time+10);sim.spawnSpecies(s.state,'caterpie',3);sim.spawnSpecies(s.state,'beedrill',1,true);
  const place=[[230,-10],[255,35],[215,-55],[280,0]];
  s.state.enemies.forEach((e:any,i:number)=>{let ex=x+place[i][0],ey=y+place[i][1];for(let n=0;n<30&&wg.collides(s.state.world,ex,ey,14);n++)ey+=9;Object.assign(e,{x:ex,y:ey,hp:1e6,maxHp:1e6,speed:0,baseSpeed:0,statuses:[]});});
  s.state.moveSlots=moves.map((id:string)=>({id,rank:3,nextAttackAt:s.state.time+.01}));
  s.step();s.state.moveSlots.forEach((m:any)=>m.nextAttackAt=Infinity);
  for(let i=0;i<5;i++)s.step();
  // The scene is paused for exact stepping; a zero-delta update() renders player, camera, chunk art and views without advancing time.
  // The camera follows at render time; let it reach the new spot, then build that spot's chunk art.
  s.acc=0;s.update(0,0);for(let f=0;f<2;f++)await new Promise(r=>requestAnimationFrame(r));s.syncWorldChunks(true);s.update(0,0);s.syncViews(1);s.moveVfx.update(s.state.time);
  const g=(window as any).__POKEMON_SURVIVORS__,list=s.worldLayer.list;
  const bodies=list.filter((v:any)=>v.name==='player-projectile'&&v.visible),shadows=list.filter((v:any)=>v.name==='projectile-shadow'&&v.visible);
  const vfxFilters=g.textures.getTextureKeys().filter((k:string)=>k.startsWith('vfx:')).map((k:string)=>g.textures.get(k).source[0]?.scaleMode);
  return{landmark:piece?.id??null,flights:s.state.playerProjectiles.length,bodies:bodies.length,shadows:shadows.length,
   lobbed:s.state.playerProjectiles.filter((p:any)=>p.lobbed).length,
   layers:{ground:s.groundLayer.depth,canopy:s.canopyRenderer.layer.depth,world:s.worldLayer.depth,effects:s.effectsLayer.depth},
   bodiesInWorldLayer:bodies.every((b:any)=>list.includes(b)),canopyObjects:s.canopyRenderer.layer.list.length,
   linearVfx:vfxFilters.filter((f:number)=>f!==1).length,vfxCount:vfxFilters.length};
 },moves);
}

for(const seed of [1337,20261102])test(`projectiles, lobbed shadows and explosions layer correctly with canopy and landmarks (seed ${seed})`,async({page})=>{
 await boot(page,seed);
 const mid=await stage(page,['seedBomb','sludgeBomb','razorLeaf','magicalLeaf']);
 expect(mid.flights).toBeGreaterThan(0);expect(mid.bodies).toBe(mid.flights);expect(mid.lobbed).toBeGreaterThan(0);expect(mid.shadows).toBe(mid.lobbed);
 // Canopy shade sits between terrain and actors; projectiles live with the Pokémon above it.
 expect(mid.layers.ground).toBeLessThan(mid.layers.canopy);expect(mid.layers.canopy).toBeLessThan(mid.layers.world);expect(mid.bodiesInWorldLayer).toBe(true);
 expect(mid.canopyObjects).toBeGreaterThan(0);
 // v0.6.2: every VFX sheet stays NEAREST (pixel-sharp) after projectile sprites are created.
 expect(mid.vfxCount).toBeGreaterThan(0);expect(mid.linearVfx).toBe(0);
 const clip={x:250,y:130,width:780,height:440};
 await page.screenshot({path:`${folder}/forest-${seed}-flight.png`,clip});
 const end=await page.evaluate(()=>{const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');let impacts=0,landings=0;
  for(let i=0;i<60&&s.state.playerProjectiles.length;i++){s.step();impacts+=s.state.attacks.filter((a:any)=>a.phase==='impact'&&a.hits.length).length;landings+=s.state.attacks.filter((a:any)=>a.contact==='land').length;if(landings&&i>2)break;}
  s.acc=0;s.update(0,0);s.syncViews(1);s.moveVfx.update(s.state.time+.04);const shadows=s.worldLayer.list.filter((v:any)=>v.name==='projectile-shadow'&&v.visible).length;
  return{impacts,landings,damaged:s.state.enemies.filter((e:any)=>e.hp<1e6).length,shadows,lobbed:s.state.playerProjectiles.filter((p:any)=>p.lobbed).length};});
 expect(end.landings).toBeGreaterThan(0);expect(end.damaged).toBeGreaterThan(0);expect(end.shadows).toBe(end.lobbed);
 await page.screenshot({path:`${folder}/forest-${seed}-impact.png`,clip});
 writeFileSync(`${folder}/forest-${seed}.json`,JSON.stringify({mid,end},null,2));
});

test('canopy Off and reduced motion keep projectile arcs, shadows and contacts intact',async({page})=>{
 await boot(page,7,'off');
 await page.evaluate(()=>{const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');s.preferences.reducedMotion=true;});
 const mid=await stage(page,['seedBomb','energyBall']);
 expect(mid.canopyObjects).toBe(0);expect(mid.lobbed).toBeGreaterThan(0);expect(mid.shadows).toBe(mid.lobbed);expect(mid.linearVfx).toBe(0);
 const end=await page.evaluate(()=>{const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');let contacts=0;for(let i=0;i<60&&s.state.playerProjectiles.length;i++){s.step();contacts+=s.state.attacks.filter((a:any)=>a.phase==='impact'&&a.hits.length).length;}s.acc=0;s.update(0,0);s.syncViews(1);return{contacts,left:s.state.playerProjectiles.length,trails:s.moveVfx.diagnostics.trailActive};});
 expect(end.contacts).toBeGreaterThan(0);expect(end.left).toBe(0);expect(end.trails).toBe(0);
 await page.screenshot({path:`${folder}/forest-reduced-motion.png`,clip:{x:250,y:130,width:780,height:440}});
});
