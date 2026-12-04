import {test,expect,Page} from '@playwright/test';
import {mkdirSync,writeFileSync} from 'node:fs';

/** v0.5.1 refinement in the real renderer: lobbed arcs with ground shadows, and the hitbox debug view. */
const folder='docs/qa/v051';

async function boot(page:Page,query='?seed=1337',reduced=false){
 mkdirSync(folder,{recursive:true});await page.setViewportSize({width:1280,height:720});await page.goto(`/${query}`);
 await page.waitForFunction(()=>(window as any).__POKEMON_SURVIVORS__);
 await page.evaluate(()=>(window as any).__POKEMON_SURVIVORS__.scene.start('game',{pokemon:'venusaur',seed:1337}));
 await page.waitForFunction(()=>{const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');return s?.player?.active&&s.moveVfx&&s.state.time>0;});
 await page.evaluate(reduced=>{const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');s.cancelChoices();s.nextSpawn=Infinity;s.miniIndex=99;s.state.bossSpawned=true;s.state.enemies=[];s.state.pickups=[];s.state.moveSlots=[];s.preferences.reducedMotion=reduced;s.preferences.damageNumbers=false;s.scene.manager.pause('game');},reduced);
}

/** Throw one lobbed move at a target with a body standing under the arc; stop at the requested flight fraction. */
async function throwAt(page:Page,move:string,fraction:number){
 return page.evaluate(async({move,fraction})=>{
  const sim=await import('/src/simulation.ts' as string),s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');
  s.state.enemies=[];s.state.playerProjectiles=[];s.moveVfx.update(s.state.time+10);sim.spawnSpecies(s.state,'caterpie',3);
  const place=[[230,0],[115,0],[250,40]];
  s.state.enemies.forEach((e:any,i:number)=>Object.assign(e,{x:s.state.player.x+place[i][0],y:s.state.player.y+place[i][1],hp:1e6,maxHp:1e6,speed:0,baseSpeed:0,statuses:[]}));
  s.state.moveSlots=[{id:move,rank:3,nextAttackAt:s.state.time+.01}];s.step();s.state.moveSlots[0].nextAttackAt=Infinity;
  const p=s.state.playerProjectiles[0];if(!p)return;
  const under=s.state.enemies[1];let impact:any;
  while(s.state.playerProjectiles.length&&(s.state.time-p.launchAt)/p.flightTime<fraction){s.step();impact??=s.state.attacks.find((a:any)=>a.phase==='impact');}
  s.syncViews(1);s.moveVfx.update(s.state.time);
  const find=(name:string)=>s.worldLayer.list.find((v:any)=>v.name===name&&v.visible&&v.getData('projectileId')===p.id);
  const body=find('player-projectile'),shadow=find('projectile-shadow'),ring=find('projectile-landing');
  return{lobbed:p.lobbed,ground:{x:p.x,y:p.y},land:{x:p.landX,y:p.landY},body:body&&{x:body.x,y:body.y},shadow:shadow&&{x:shadow.x,y:shadow.y},ring:ring&&{x:ring.x,y:ring.y},underHp:under.hp,impact:!!impact};
 },{move,fraction});
}

for(const reduced of [false,true])test(`Seed Bomb and Sludge Bomb arc above a ground shadow and land on the marked point${reduced?' (reduced motion)':''}`,async({page})=>{
 await boot(page,'?seed=1337',reduced);const report:Record<string,unknown>={};
 const clip={x:400,y:200,width:560,height:300};
 for(const move of ['seedBomb','sludgeBomb']){
  const mid=await throwAt(page,move,.5);
  expect(mid,move).toBeDefined();expect(mid!.lobbed,move).toBe(true);expect(mid!.impact,move).toBe(false);
  expect(mid!.shadow,move).toEqual({x:expect.closeTo(mid!.ground.x,3),y:expect.closeTo(mid!.ground.y,3)});
  expect(mid!.shadow!.y-mid!.body!.y,`${move} airborne height`).toBeGreaterThan(40);
  expect(mid!.ring,move).toEqual(mid!.land);
  expect(mid!.underHp,`${move} does not strike the body underneath`).toBe(1e6);
  if(!reduced)await page.screenshot({path:`${folder}/lobbed-${move}-arc.png`,clip});
  // Detonation at the landing point, area damage resolved on that same step.
  const landed=await page.evaluate(()=>{const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');let blast:any;for(let i=0;i<60&&!blast;i++){s.step();blast=s.state.attacks.find((a:any)=>a.contact==='land');}s.syncViews(1);s.moveVfx.update(s.state.time+.06);const shadows=s.worldLayer.list.filter((v:any)=>v.name==='projectile-shadow'&&v.visible).length;return blast&&{x:blast.x,y:blast.y,hits:blast.hits.length,damage:blast.damage,shadows};});
  expect(landed,move).toBeDefined();expect(landed!.x).toBeCloseTo(mid!.land.x,3);expect(landed!.y).toBeCloseTo(mid!.land.y,3);
  expect(landed!.hits,move).toBeGreaterThan(0);expect(landed!.damage,move).toBeGreaterThan(0);expect(landed!.shadows,move).toBe(0);
  if(!reduced)await page.screenshot({path:`${folder}/lobbed-${move}-landing.png`,clip});
  report[move]={airborneHeight:Math.round(mid!.shadow!.y-mid!.body!.y),landing:mid!.land,blastHits:landed!.hits};
 }
 writeFileSync(`${folder}/lobbed${reduced?'-reduced':''}.json`,JSON.stringify(report,null,2));
});

test('debug view draws species hitboxes matching the simulation body radii',async({page})=>{
 await boot(page,'?seed=1337&debug=1');
 const shown=await page.evaluate(async()=>{
  const sim=await import('/src/simulation.ts' as string),hit=await import('/src/hitboxes.ts' as string),s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');
  const roster:[string,boolean,boolean,number,number][]=[['caterpie',false,false,-260,-60],['kakuna',false,false,-150,-60],['pidgey',false,false,-40,-60],['butterfree',false,false,80,-60],['pikachu',false,true,200,-60],['beedrill',false,false,-180,90],['pidgeotto',false,true,-40,90],['beedrill',true,false,150,90]];
  for(const [species,boss,elite,dx,dy] of roster){sim.spawnSpecies(s.state,species,1,elite,boss,{x:s.state.player.x+dx,y:s.state.player.y+dy});const e=s.state.enemies.at(-1);Object.assign(e,{x:s.state.player.x+dx,y:s.state.player.y+dy,speed:0,baseSpeed:0});}
  s.state.moveSlots=[{id:'seedBomb',rank:3,nextAttackAt:s.state.time+.01},{id:'razorLeaf',rank:3,nextAttackAt:s.state.time+.01}];s.step();s.step();s.step();s.state.moveSlots.forEach((m:any)=>m.nextAttackAt=Infinity);
  s.syncViews(1);s.drawDebug();s.moveVfx.update(s.state.time);
  return{debug:!!s.debugGraphics,radii:s.state.enemies.map((e:any)=>({species:e.species,boss:e.boss,elite:e.elite,radius:Math.round(hit.bodyRadius(e)*10)/10}))};
 });
 expect(shown.debug).toBe(true);expect(shown.radii.length).toBe(8);
 const boss=shown.radii.find((r:any)=>r.boss)!,plain=shown.radii.find((r:any)=>r.species==='beedrill'&&!r.boss)!;
 expect(boss.radius).toBeCloseTo(plain.radius*1.38,0);
 await page.screenshot({path:`${folder}/hitboxes-debug.png`,clip:{x:280,y:160,width:720,height:420}});
 writeFileSync(`${folder}/hitboxes.json`,JSON.stringify(shown.radii,null,2));
});

test('an unlocked Weedle starts a real run, attacks, levels and evolves without errors',async({page})=>{
 const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));page.on('console',message=>{if(message.type()==='error')errors.push(message.text());});
 await page.setViewportSize({width:1280,height:720});await page.goto('/?seed=4242');
 await page.waitForFunction(()=>(window as any).__POKEMON_SURVIVORS__);
 await page.evaluate(()=>(window as any).__POKEMON_SURVIVORS__.scene.start('game',{pokemon:'weedle',seed:4242}));
 await page.waitForFunction(()=>{const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');return s?.player?.active&&s.state.time>0;});
 const result=await page.evaluate(async()=>{
  const sim=await import('/src/simulation.ts' as string),s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');s.scene.manager.pause('game');s.cancelChoices();s.nextSpawn=Infinity;s.miniIndex=99;s.state.bossSpawned=true;s.state.enemies=[];
  const start={pokemon:s.state.pokemonId,move:s.state.moveSlots[0].id,texture:s.player.texture.key};
  // Four Caterpie at point-blank range would out-damage a level-1 Weedle; this checks the run works, not its survival odds,
  // so HP is refilled to its real maximum each step.
  sim.spawnSpecies(s.state,'caterpie',4);s.state.enemies.forEach((e:any,i:number)=>Object.assign(e,{x:s.state.player.x+30+i*6,y:s.state.player.y+(i%2?10:-10)}));
  const before=s.state.defeated;for(let i=0;i<300;i++){s.state.hp=s.state.maxHp;s.step();if(s.overlay)s.cancelChoices();}s.syncViews(1);
  const defeated=s.state.defeated-before;s.state.enemies=[];s.state.xp=s.state.nextXp*50;for(let i=0;i<30;i++){s.step();if(s.overlay)s.cancelChoices();}
  return{ended:s.ended,start,defeated,level:s.state.level,form:s.state.pokemonId,texture:s.player.texture.key};
 });
 expect(result.start.pokemon).toBe('weedle');expect(result.start.move).toBe('tackle');expect(result.start.texture).toContain('weedle');
 expect(result.ended).toBe(false);expect(result.defeated).toBeGreaterThan(0);expect(result.level).toBeGreaterThanOrEqual(7);expect(['kakuna','beedrill']).toContain(result.form);expect(result.texture).toContain(result.form);
 expect(errors).toEqual([]);
});
