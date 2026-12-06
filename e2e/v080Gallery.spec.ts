import {test,expect,Page} from '@playwright/test';
import {mkdirSync,writeFileSync} from 'node:fs';

/**
 * v0.8.0 visual gallery. Fixed seeds, fixed player positions and scripted, paused stepping, so the same
 * spec produces comparable "before" and "after" captures. V080_OUT selects the output folder, e.g.
 * V080_OUT=docs/qa/v080/after npx playwright test e2e/v080Gallery.spec.ts
 */
const folder=process.env.V080_OUT??'docs/qa/v080/after';
// A capture harness, not a regression test: it only runs when asked, so the ordinary suite neither
// rewrites the committed captures nor measures frame times while other workers load the machine.
test.skip(!process.env.V080_OUT,'capture harness: set V080_OUT to the output folder to run it');
const game='(window as any).__POKEMON_SURVIVORS__';

async function boot(page:Page,seed:number,pokemon='venusaur',settings:Record<string,unknown>={},size={width:1280,height:720}){
 mkdirSync(folder,{recursive:true});await page.setViewportSize(size);await page.goto('/?seed='+seed);
 await page.waitForFunction(()=>(window as any).__POKEMON_SURVIVORS__);
 await page.evaluate(({seed,pokemon,settings})=>{
  const save=JSON.parse(localStorage.getItem('pokemon-survivors-save')||'{"version":2}');
  save.settings={...save.settings,canopyIntensity:'standard',damageNumbers:true,...settings};localStorage.setItem('pokemon-survivors-save',JSON.stringify(save));
  (window as any).__POKEMON_SURVIVORS__.scene.start('game',{pokemon,seed});
 },{seed,pokemon,settings});
 await page.waitForFunction(()=>{const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');return s?.player?.active&&s.moveVfx&&s.state.time>.2;});
 await page.evaluate(()=>{const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');s.cancelChoices();s.nextSpawn=Infinity;s.miniIndex=99;s.state.bossSpawned=true;s.bossWarningShown=true;s.state.enemies=[];s.state.pickups=[];s.state.moveSlots=[];s.scene.manager.pause('game');});
}
/** The scene is paused for exact stepping: render the current state, let the camera settle, rebuild chunk art. */
async function settle(page:Page){
 await page.evaluate(async()=>{const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');
  s.acc=0;s.update(0,0);for(let f=0;f<2;f++)await new Promise(r=>requestAnimationFrame(r));s.syncWorldChunks(true);s.update(0,0);s.syncViews(1);s.moveVfx.update(s.state.time);
  await new Promise(r=>requestAnimationFrame(r));});
}
async function moveTo(page:Page,dx:number,dy:number,landmark?:string){
 await page.evaluate(async({dx,dy,landmark})=>{
  const wg=await import('/src/worldgen.ts' as string),s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game'),p=s.state.player;
  let x=p.x+dx,y=p.y+dy;
  if(landmark){
   // Walk outwards in whole chunks until a landmark of this kind has streamed in.
   let found:any;for(let ring=0;ring<10&&!found;ring++){for(let a=0;a<8&&!found;a++){const tx=p.x+Math.cos(a*Math.PI/4)*ring*1400,ty=p.y+Math.sin(a*Math.PI/4)*ring*1400;wg.syncWorldChunks(s.state.world,tx,ty);found=s.state.world.landmarks.filter((l:any)=>l.id.startsWith(landmark+':')).sort((a:any,b:any)=>Math.hypot(a.x-tx,a.y-ty)-Math.hypot(b.x-tx,b.y-ty))[0];}}
   if(!found)throw new Error('no landmark '+landmark);x=found.x-130;y=found.y+60;
  }
  for(let i=0;i<80&&wg.collides(s.state.world,x,y,14);i++)y+=11;
  Object.assign(p,{x,y,vx:0,vy:0,facing:'east'});wg.syncWorldChunks(s.state.world,x,y);s.previousPlayer={x,y};
 },{dx,dy,landmark});
}
async function pack(page:Page,list:[string,number,number,boolean?][],hp=1e6){
 await page.evaluate(async({list,hp})=>{
  const sim=await import('/src/simulation.ts' as string),wg=await import('/src/worldgen.ts' as string),s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game'),p=s.state.player;
  for(const [species,dx,dy,elite] of list){sim.spawnSpecies(s.state,species,1,!!elite);const e=s.state.enemies.at(-1);let ex=p.x+dx,ey=p.y+dy;for(let n=0;n<30&&wg.collides(s.state.world,ex,ey,14);n++)ey+=9;Object.assign(e,{x:ex,y:ey});if(hp){e.hp=hp;e.maxHp=hp;}}
 },{list,hp});
}
async function arm(page:Page,moves:string[],rank=3){await page.evaluate(({moves,rank})=>{const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');s.state.moveSlots=moves.map((id:string)=>({id,rank,nextAttackAt:s.state.time+.01}));},{moves,rank});}
async function steps(page:Page,n:number){await page.evaluate(n=>{const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');for(let i=0;i<n;i++){s.state.hp=s.state.maxHp;s.step();if(s.overlay)s.cancelChoices(false);}},n);}
const shot=(page:Page,name:string)=>page.screenshot({path:`${folder}/${name}.png`});

test('quiet exploration: start clearing, shade and sunlight on three seeds',async({page})=>{
 for(const seed of [1337,24680,8675309]){await boot(page,seed,'bulbasaur');await settle(page);await shot(page,`explore-${seed}`);}
 await moveTo(page,900,-700);await settle(page);await shot(page,'explore-8675309-far');
});

test('landmarks: campsite, ancient tree and TM cache',async({page})=>{
 await boot(page,1337,'bulbasaur');
 for(const kind of ['campsite','ancient-tree','tm-cache']){await moveTo(page,0,0,kind);await settle(page);await shot(page,`landmark-${kind}`);}
});

test('early combat: Bulbasaur against the first wave',async({page})=>{
 await boot(page,1337,'bulbasaur');
 await pack(page,[['caterpie',120,-20],['caterpie',170,40],['weedle',150,-80],['weedle',-140,60],['caterpie',-120,-70],['pidgey',220,90]],40);
 await arm(page,['vineWhip','tackle'],1);await steps(page,4);await settle(page);await shot(page,'combat-early');
 await steps(page,26);await settle(page);await shot(page,'combat-early-later');
});

test('projectiles in flight, lobbed impact and dense late combat',async({page})=>{
 await boot(page,1337,'venusaur');
 await pack(page,[['caterpie',230,-10],['caterpie',255,35],['caterpie',215,-55],['weedle',300,70],['beedrill',280,0,true]]);
 await arm(page,['seedBomb','sludgeBomb','razorLeaf','magicalLeaf','bulletSeed']);await steps(page,7);await settle(page);await shot(page,'projectiles-flight');
 await steps(page,14);await settle(page);await shot(page,'projectiles-impact');
 // Dense: a ring of 140 mixed enemies closing on a five-move Venusaur.
 await boot(page,24680,'venusaur');
 const ring:[string,number,number,boolean?][]=[];const kinds=['caterpie','weedle','kakuna','metapod','pidgey','butterfree','beedrill'];
 for(let i=0;i<140;i++){const a=i*2.399,r=150+(i%14)*26;ring.push([kinds[i%kinds.length],Math.cos(a)*r,Math.sin(a)*r,i%35===0]);}
 await pack(page,ring,0);await arm(page,['petalBlizzard','sludgeBomb','seedBomb','razorLeaf','energyBall'],5);await steps(page,45);await settle(page);await shot(page,'combat-dense');
 await steps(page,30);await settle(page);await shot(page,'combat-dense-later');
});

test('fire and water starters: Charizard and Blastoise move sets',async({page})=>{
 for(const [pokemon,moves] of [['charizard',['ember','dragonRage','flamethrower','fireSpin']],['blastoise',['bubble','waterGun','hydroPump','rapidSpin']]] as const){
  await boot(page,1337,pokemon);
  await pack(page,[['caterpie',160,-30],['weedle',190,40],['kakuna',140,80],['pidgey',-150,-40],['butterfree',-170,50],['metapod',40,150]]);
  const known=await page.evaluate(async moves=>{const c=await import('/src/content.ts' as string);return moves.filter((m:string)=>c.MOVES[m]);},[...moves]);
  await arm(page,known);await steps(page,8);await settle(page);await shot(page,`moves-${pokemon}`);
 }
});

test('boss arrival and boss combat',async({page})=>{
 await boot(page,1337,'venusaur');
 await page.evaluate(async()=>{const sim=await import('/src/simulation.ts' as string),s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');s.state.bossSpawned=false;s.state.time=s.duration;sim.beginBossEncounter(s.state);s.previousEnemies.clear();});
 await arm(page,['razorLeaf','seedBomb','magicalLeaf']);await steps(page,20);await settle(page);await shot(page,'boss-arrival');
 await steps(page,150);await settle(page);await shot(page,'boss-combat');
});

test('pickups: candy tiers, balls and consumables on the ground',async({page})=>{
 await boot(page,1337,'bulbasaur');
 await page.evaluate(()=>{const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game'),p=s.state.player;let id=9000;
  [1,5,25,100,500].forEach((value,i)=>{for(let n=0;n<3;n++)s.state.pickups.push({id:id++,x:p.x+110+i*46,y:p.y-70+n*38,value,kind:'xp'});});
  [1,2,3].forEach((tier,i)=>s.state.pickups.push({id:id++,x:p.x-120-i*60,y:p.y-40,value:1,kind:'ball',tier}));
  ['potion','oranBerry','rareCandy','fullRestore'].forEach((consumableId,i)=>s.state.pickups.push({id:id++,x:p.x-110-i*52,y:p.y+60,value:0,kind:'consumable',consumableId}));
  s.state.pickups=s.state.pickups.filter((q:any)=>q.kind!=='consumable'||true);});
 await page.evaluate(async()=>{const c=await import('/src/consumables.ts' as string),s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');s.state.pickups=s.state.pickups.filter((q:any)=>q.kind!=='consumable'||c.CONSUMABLES[q.consumableId]);});
 await settle(page);await shot(page,'pickups');
});

test('level-up cards, evolution notice and results-free HUD',async({page})=>{
 await boot(page,1337,'bulbasaur');
 await pack(page,[['caterpie',180,0],['weedle',-160,40]]);await settle(page);
 await page.evaluate(()=>{const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');s.showEvolution('ivysaur');s.update(0,0);});
 await page.waitForTimeout(250);await shot(page,'ui-evolution');
 await page.evaluate(()=>{const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');s.queueLevelChoice('level',2);});
 await page.waitForFunction(()=>(window as any).__POKEMON_SURVIVORS__.scene.isActive('upgrade'));await page.waitForTimeout(700);await shot(page,'ui-level-up');
});

test('canopy Off, reduced motion and a phone viewport',async({page})=>{
 await boot(page,1337,'venusaur',{canopyIntensity:'off',reducedMotion:true});
 await pack(page,[['caterpie',200,-10],['weedle',230,50],['beedrill',260,-40,true]]);await arm(page,['seedBomb','razorLeaf','energyBall']);await steps(page,9);await settle(page);await shot(page,'canopy-off-reduced');
 await boot(page,1337,'venusaur',{},{width:390,height:844});
 await pack(page,[['caterpie',120,-10],['weedle',100,90],['pidgey',-110,-60]]);await arm(page,['razorLeaf','seedBomb']);await steps(page,8);await settle(page);await shot(page,'viewport-phone');
});

test('frame times: live dense combat and continuous traversal',async({page})=>{
 test.setTimeout(120_000);
 await boot(page,24680,'venusaur');
 const ring:[string,number,number,boolean?][]=[];const kinds=['caterpie','weedle','kakuna','metapod','pidgey','butterfree','beedrill'];
 for(let i=0;i<220;i++){const a=i*2.399,r=170+(i%20)*24;ring.push([kinds[i%kinds.length],Math.cos(a)*r,Math.sin(a)*r,false]);}
 await pack(page,ring,4000);await arm(page,['petalBlizzard','sludgeBomb','seedBomb','razorLeaf','bulletSeed'],5);
 const measure=(seconds:number,walk:boolean)=>page.evaluate(async({seconds,walk})=>{
  const g=(window as any).__POKEMON_SURVIVORS__,s=g.scene.getScene('game');s.state.maxHp=1e9;s.state.hp=1e9;s.scene.manager.resume('game');
  const input=s.moveInput.bind(s);if(walk)s.moveInput=()=>({x:1,y:.35});
  const frames:number[]=[],updates:number[]=[],update=s.sys.sceneUpdate;s.sys.sceneUpdate=(t:number,d:number)=>{const a=performance.now();update.call(s,t,d);updates.push(performance.now()-a);};
  let last=performance.now(),objects=0;const end=last+seconds*1000;
  while(performance.now()<end){await new Promise(r=>requestAnimationFrame(r));const now=performance.now();frames.push(now-last);last=now;if(s.overlay)s.cancelChoices();objects=Math.max(objects,s.children.list.length+s.worldLayer.list.length+s.groundLayer.list.length+s.effectsLayer.list.length);}
  s.sys.sceneUpdate=update;s.moveInput=input;s.scene.manager.pause('game');
  const sorted=(v:number[])=>[...v].sort((a,b)=>a-b),pct=(v:number[],p:number)=>Number(sorted(v)[Math.min(v.length-1,Math.floor(v.length*p))].toFixed(2)),mean=(v:number[])=>Number((v.reduce((a,b)=>a+b,0)/v.length).toFixed(2));
  if(s.ended||!updates.length)throw new Error('run ended during measurement');return{frames:frames.length,frameMeanMs:mean(frames),frameP95Ms:pct(frames,.95),updateMeanMs:mean(updates),updateP95Ms:pct(updates,.95),peakObjects:objects,ground:s.groundLayer.list.length,world:s.worldLayer.list.length,textures:g.textures.getTextureKeys().length,enemies:s.state.enemies.length};
 },{seconds,walk});
 const dense=await measure(6,false);
 await page.evaluate(()=>{const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');s.state.enemies=[];s.state.moveSlots=[];s.state.playerProjectiles=[];});
 const traverse=await measure(8,true);
 expect(dense.frames).toBeGreaterThan(30);expect(traverse.frames).toBeGreaterThan(30);
 writeFileSync(`${folder}/frame-times.json`,JSON.stringify({note:'Headless Chromium on the validating machine; compare before/after, not absolute.',dense,traverse},null,2));
});
