import {test,expect,Page} from '@playwright/test';
import {mkdirSync,writeFileSync} from 'node:fs';

/** v0.5.1 player projectiles in the real renderer: sync, frame contract, pause and run cleanup. */
const folder='docs/qa/v051';
const MOVES=['ember','dragonRage','bubble','razorLeaf','magicalLeaf','bulletSeed','seedBomb','acidSpray','sludgeBomb','energyBall','leechSeed','worrySeed'];
const FEATURED=new Set(['ember','razorLeaf','bulletSeed','seedBomb','sludgeBomb']);

async function boot(page:Page,reduced=false){
 mkdirSync(folder,{recursive:true});await page.setViewportSize({width:1280,height:720});await page.goto('/?seed=1337');
 await page.waitForFunction(()=>(window as any).__POKEMON_SURVIVORS__);
 await page.evaluate(()=>(window as any).__POKEMON_SURVIVORS__.scene.start('game',{pokemon:'venusaur',seed:1337}));
 await page.waitForFunction(()=>{const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');return s?.player?.active&&s.moveVfx&&s.state.time>0;});
 await page.evaluate(reduced=>{const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');s.cancelChoices();s.nextSpawn=Infinity;s.miniIndex=99;s.state.bossSpawned=true;s.state.enemies=[];s.state.pickups=[];s.state.moveSlots=[];s.preferences.reducedMotion=reduced;s.preferences.damageNumbers=false;s.scene.manager.pause('game');},reduced);
}

/** Fire one move at a small formation, then step the real scene until every flight has ended. */
async function fire(page:Page,move:string){
 return page.evaluate(async move=>{
  const sim=await import('/src/simulation.ts' as string),arc=await import('/src/projectileArc.ts' as string),s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');
  s.state.enemies=[];s.state.playerProjectiles=[];s.moveVfx.update(s.state.time+10);sim.spawnSpecies(s.state,'caterpie',3);
  s.state.enemies.forEach((e:any,i:number)=>Object.assign(e,{x:s.state.player.x+190+i*34,y:s.state.player.y+(i-1)*44,hp:1e6,maxHp:1e6,speed:0,baseSpeed:0,statuses:[]}));
  s.state.moveSlots=[{id:move,rank:3,nextAttackAt:s.state.time+.01}];
  const frames:any[]=[];let launched=false,firstImpact=-1;
  for(let step=0;step<120;step++){
   s.step();if(step===0)s.state.moveSlots[0].nextAttackAt=Infinity;
   for(const alpha of [.5,1]){
    s.syncViews(alpha);s.moveVfx.update(s.state.time);
    for(const p of s.state.playerProjectiles){
     const view=s.worldLayer.list.find((v:any)=>v.name==='player-projectile'&&v.active&&v.getData('projectileId')===p.id);if(!view)continue;
     // Lobbed bodies are drawn above their ground position by the shared arc height.
     const x=p.previousX+(p.x-p.previousX)*alpha,ground=p.previousY+(p.y-p.previousY)*alpha,y=ground-14-arc.projectileHeight(p,x,ground);
     frames.push({step,alpha,dx:Math.abs(view.x-x),dy:Math.abs(view.y-y),frame:Number(view.frame.name),lift:ground-14-view.y});
    }
   }
   launched||=s.state.playerProjectiles.length>0;
   if(firstImpact<0&&s.state.attacks.some((a:any)=>a.phase==='impact'))firstImpact=step;
   if(launched&&!s.state.playerProjectiles.length&&step>firstImpact+8)break;
  }
  return{peakLift:Math.max(0,...frames.map((f:any)=>f.lift)),frames,firstImpact,remaining:s.state.playerProjectiles.length,damaged:s.state.enemies.filter((e:any)=>e.hp<1e6||e.statuses.length>0).length,vfx:s.moveVfx.diagnostics};
 },move);
}

for(const reduced of [false,true])test(`all 12 projectile moves stay on their simulated paths and never show burst frames in flight${reduced?' (reduced motion)':''}`,async({page})=>{
 await boot(page,reduced);const report:Record<string,unknown>={};
 for(const move of MOVES){
  const result=await fire(page,move);
  expect(result.frames.length,move).toBeGreaterThan(0);
  expect(result.frames.every((f:any)=>f.dx<.01&&f.dy<.01),`${move} view/sim sync`).toBe(true);
  expect(result.frames.every((f:any)=>f.frame<2),`${move} flight frames`).toBe(true);
  expect(result.firstImpact,move).toBeGreaterThan(0);expect(result.remaining,move).toBe(0);expect(result.damaged,move).toBeGreaterThan(0);
  expect(result.vfx.projectileActive,move).toBe(0);expect(result.vfx.shadowActive,move).toBe(0);if(reduced)expect(result.vfx.trailActive,move).toBe(0);
  // Seed Bomb and Sludge Bomb visibly arc (in reduced motion too); every other move stays on the ground line.
  if(['seedBomb','sludgeBomb'].includes(move))expect(result.peakLift,move).toBeGreaterThan(30);else expect(result.peakLift,move).toBeLessThan(.01);
  report[move]={samples:result.frames.length,firstImpactStep:result.firstImpact,damaged:result.damaged,peakLift:Math.round(result.peakLift*10)/10};
 }
 writeFileSync(`${folder}/projectile-sync${reduced?'-reduced':''}.json`,JSON.stringify(report,null,2));
});

test('captures launch, travel and impact for featured moves and a travel frame for every move',async({page})=>{
 await boot(page);
 const clip={x:440,y:240,width:520,height:240};
 for(const move of MOVES){
  await page.evaluate(async move=>{
   const sim=await import('/src/simulation.ts' as string),s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');
   s.state.enemies=[];s.state.playerProjectiles=[];s.moveVfx.update(s.state.time+10);sim.spawnSpecies(s.state,'caterpie',3);
   s.state.enemies.forEach((e:any,i:number)=>Object.assign(e,{x:s.state.player.x+200+i*30,y:s.state.player.y+(i-1)*40,hp:1e6,maxHp:1e6,speed:0,baseSpeed:0,statuses:[]}));
   s.state.moveSlots=[{id:move,rank:3,nextAttackAt:s.state.time+.01}];s.step();s.state.moveSlots[0].nextAttackAt=Infinity;s.syncViews(1);s.moveVfx.update(s.state.time);
  },move);
  if(FEATURED.has(move))await page.screenshot({path:`${folder}/${move}-1-launch.png`,clip});
  await page.evaluate(()=>{const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');for(let i=0;i<4;i++){s.step();if(s.state.attacks.some((a:any)=>a.phase==='impact'))break;}s.syncViews(.5);s.moveVfx.update(s.state.time);});
  await page.screenshot({path:`${folder}/${move}-2-travel.png`,clip});
  if(FEATURED.has(move)){
   await page.evaluate(()=>{const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');for(let i=0;i<60&&!s.state.attacks.some((a:any)=>a.phase==='impact'&&a.hits.length);i++)s.step();s.syncViews(1);s.moveVfx.update(s.state.time+.05);});
   await page.screenshot({path:`${folder}/${move}-3-impact.png`,clip});
  }
 }
});

test('flights freeze while the run is paused or a level-up card is open, then resume on the same path',async({page})=>{
 await boot(page);
 const before=await page.evaluate(async()=>{
  const sim=await import('/src/simulation.ts' as string),s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');
  sim.spawnSpecies(s.state,'caterpie',1);Object.assign(s.state.enemies[0],{x:s.state.player.x+220,y:s.state.player.y,hp:1e6,maxHp:1e6,speed:0,baseSpeed:0});
  s.state.moveSlots=[{id:'sludgeBomb',rank:1,nextAttackAt:s.state.time+.01}];s.step();s.state.moveSlots[0].nextAttackAt=Infinity;s.step();
  s.scene.manager.resume('game');s.queueLevelChoice('level',s.state.level+1);
  const p=s.state.playerProjectiles[0];return{x:p.x,y:p.y,time:s.state.time};
 });
 await page.waitForFunction(()=>(window as any).__POKEMON_SURVIVORS__.scene.getScene('upgrade').cards?.length>0);
 await page.waitForTimeout(600);
 const during=await page.evaluate(()=>{const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game'),p=s.state.playerProjectiles[0];return{x:p.x,y:p.y,time:s.state.time,paused:s.scene.isPaused('game')};});
 expect(during.paused).toBe(true);expect(during).toMatchObject({x:before.x,y:before.y,time:before.time});
 await page.evaluate(()=>{const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');s.cancelChoices();});
 await page.waitForFunction(()=>{const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');return !s.scene.isPaused('game')&&s.state.time>0;});
 const after=await page.evaluate(()=>{const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');for(let i=0;i<3&&s.state.playerProjectiles.length;i++)s.step();const p=s.state.playerProjectiles[0];return p?{x:p.x,y:p.y}:undefined;});
 if(after){expect(after.x).toBeGreaterThan(before.x);expect(Math.abs(after.y-before.y)).toBeLessThan(1);}
});

test('return to menu and a new run leave no flights, projectile sprites or trails behind',async({page})=>{
 await boot(page);
 await page.evaluate(async()=>{
  const sim=await import('/src/simulation.ts' as string),s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');
  sim.spawnSpecies(s.state,'caterpie',3);s.state.enemies.forEach((e:any,i:number)=>Object.assign(e,{x:s.state.player.x+220,y:s.state.player.y+i*30,hp:1e6,maxHp:1e6,speed:0,baseSpeed:0}));
  s.state.moveSlots=['magicalLeaf','sludgeBomb','bulletSeed'].map(id=>({id,rank:5,nextAttackAt:s.state.time+.01}));for(let i=0;i<4;i++)s.step();s.syncViews(1);
 });
 const live=await page.evaluate(()=>{const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');return{flights:s.state.playerProjectiles.length,views:s.moveVfx.diagnostics.projectileActive};});
 expect(live.flights).toBeGreaterThan(0);expect(live.views).toBeGreaterThan(0);
 await page.evaluate(()=>{const g=(window as any).__POKEMON_SURVIVORS__;g.scene.getScene('game').finish('defeat');});
 await page.evaluate(()=>{const g=(window as any).__POKEMON_SURVIVORS__;g.scene.stop('results');g.scene.stop('game');g.scene.start('menu');});
 await page.waitForFunction(()=>(window as any).__POKEMON_SURVIVORS__.scene.isActive('menu'));
 await page.evaluate(()=>(window as any).__POKEMON_SURVIVORS__.scene.start('game',{pokemon:'charmander',seed:99}));
 await page.waitForFunction(()=>{const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');return s?.player?.active&&s.state.time>0;});
 const fresh=await page.evaluate(()=>{const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');return{flights:s.state.playerProjectiles.length,diagnostics:s.moveVfx.diagnostics,stale:s.worldLayer.list.filter((v:any)=>(v.name==='player-projectile'||v.name==='projectile-trail')&&v.active).length};});
 expect(fresh.diagnostics.projectileCreated).toBeLessThanOrEqual(fresh.flights);expect(fresh.stale).toBe(fresh.diagnostics.projectileActive+fresh.diagnostics.trailActive);
 expect(fresh.diagnostics.trailCreated).toBeLessThanOrEqual(fresh.diagnostics.trailCapacity);
});
