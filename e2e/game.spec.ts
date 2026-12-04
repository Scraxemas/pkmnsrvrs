import {test,expect} from '@playwright/test';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {choosePartner} from './helpers/menu';
test('menu to deterministic Viridian Forest run with visual checkpoints',async({page})=>{
  await page.goto('/?fast=1&debug=1&seed=1337');
  const canvas=page.locator('#app canvas');await expect(canvas).toBeVisible();await page.waitForTimeout(500);
  await page.screenshot({path:'test-results/screenshots/01-main-menu.png'});
  await page.getByRole('button',{name:'Play',exact:true}).click();await page.getByRole('button',{name:'Single Player',exact:true}).click();await page.waitForTimeout(300);
  await page.screenshot({path:'test-results/screenshots/02-pokemon-selection.png'});
  await choosePartner(page);await page.waitForTimeout(300);
  await page.screenshot({path:'test-results/screenshots/03-stage-selection.png'});
  await page.getByRole('button',{name:'Enter Forest',exact:true}).click();
  // Wait on simulated progress, not wall-clock time: parallel workers can starve the game loop.
  await page.waitForFunction(min=>{const s=(window as any).__POKEMON_SURVIVORS__?.scene.getScene('game');return !!s?.scene.isActive()&&!!s.hpLayout&&!!s.player&&s.state?.time>=min;},1);
  await expect(canvas).toBeVisible();await page.screenshot({path:'test-results/screenshots/04-viridian-early.png'});
  const startX=await page.evaluate(()=>(window as any).__POKEMON_SURVIVORS__.scene.getScene('game').state.player.x);
  await page.keyboard.down('d');await page.waitForFunction(x=>{const p=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game').state.player;return p.facing==='east'&&p.x>x+20;},startX);await page.keyboard.up('d');
  const state=await page.evaluate(()=>{const g=(window as any).__POKEMON_SURVIVORS__;const s=g.scene.getScene('game');return{level:s.state.level,enemies:s.state.enemies.length,hash:s.state.seed,player:s.state.player};});
  expect(state.enemies).toBeGreaterThan(0);expect(state.player.x).toBeGreaterThan(0);expect(state.player.facing).toBe('east');
  await page.screenshot({path:'test-results/screenshots/04b-east-facing.png'});
  await page.evaluate(()=>{const g=(window as any).__POKEMON_SURVIVORS__;const s=g.scene.getScene('game');s.showChoices('LEVEL UP',s.state.moveSlots.map((m:any)=>({kind:'move',id:m.id,label:`Upgrade ${m.id}`})).slice(0,1));});
  await page.waitForTimeout(200);await page.screenshot({path:'test-results/screenshots/05-level-up.png'});
  await page.evaluate(()=>{const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');s.cancelChoices();s.showReward(3);});
  await page.waitForTimeout(200);await page.screenshot({path:'test-results/screenshots/06-ultra-ball-reward.png'});
  await page.evaluate(()=>{const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');s.cancelChoices();s.showEvolution('ivysaur');});
  await page.waitForTimeout(250);await page.screenshot({path:'test-results/screenshots/07-evolution.png'});
  await page.waitForTimeout(1900);
  await page.evaluate(()=>{const g=(window as any).__POKEMON_SURVIVORS__;const s=g.scene.getScene('game');s.state.time=s.duration;s.state.bossSpawned=false;s.schedule();const b=s.state.enemies.find((e:any)=>e.boss);b.x=s.state.player.x+150;b.y=s.state.player.y;});
  await page.waitForTimeout(300);await page.screenshot({path:'test-results/screenshots/08-beedrill-boss.png'});
  await page.evaluate(()=>{const g=(window as any).__POKEMON_SURVIVORS__;g.scene.getScene('game').finish('victory');});
  await page.waitForTimeout(200);await page.screenshot({path:'test-results/screenshots/09-victory.png'});
});

test('Pokédex and Research screens render',async({page})=>{await page.goto('/?seed=1337');const canvas=page.locator('#app canvas');await expect(canvas).toBeVisible();await page.evaluate(()=>{(window as any).__POKEMON_SURVIVORS__.scene.start('dex');});await page.waitForTimeout(250);await page.screenshot({path:'test-results/screenshots/10-pokedex.png'});await page.evaluate(()=>{(window as any).__POKEMON_SURVIVORS__.scene.start('research');});await page.waitForTimeout(250);await page.screenshot({path:'test-results/screenshots/11-research.png'});});

test('grounding, terrain transitions, pond boundary, and responsive HP HUD',async({page})=>{
  await page.setViewportSize({width:1280,height:720});await page.goto('/?fast=1&seed=1337');const canvas=page.locator('#app canvas');await expect(canvas).toBeVisible();
  await page.evaluate(()=>{(window as any).__POKEMON_SURVIVORS__.scene.start('game',{pokemon:'bulbasaur',fast:true});});await page.waitForFunction(min=>{const s=(window as any).__POKEMON_SURVIVORS__?.scene.getScene('game');return !!s?.scene.isActive()&&!!s.hpLayout&&!!s.player&&s.state?.time>=min;},.5);
  await page.screenshot({path:'test-results/screenshots/12-grounding-idle-1280.png'});
  await page.keyboard.down('d');await page.waitForFunction(()=>(window as any).__POKEMON_SURVIVORS__.scene.getScene('game').playerAnimation.state==='walk');await page.screenshot({path:'test-results/screenshots/13-grounding-walk-east-1280.png'});await page.keyboard.up('d');
  const metrics=await page.evaluate(()=>{const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');return{bar:s.hpLayout.player,originY:s.player.originY,spriteY:s.player.y,renderY:s.renderPlayer.y,shadowY:s.playerShadow.y};});
  expect(metrics.bar.width/1280).toBeGreaterThan(.93);expect(metrics.originY).toBe(1);expect(metrics.spriteY).toBeGreaterThan(metrics.renderY);expect(metrics.shadowY-metrics.renderY).toBeCloseTo(2,1);
  await page.screenshot({path:'test-results/screenshots/14-terrain-intersection-1280.png'});
  await page.evaluate(()=>{const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');s.state.hp=s.state.maxHp*.18;});await page.waitForTimeout(100);
  await page.screenshot({path:'test-results/screenshots/15-critical-hp-1280.png'});
  await page.evaluate(()=>{const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');const pond=s.state.world.landmarks.find((l:any)=>l.id==='pond');s.cameras.main.stopFollow();s.cameras.main.centerOn(pond.x,pond.y);});await page.waitForTimeout(150);
  await page.screenshot({path:'test-results/screenshots/16-pond-boundary-1280.png'});
  await page.setViewportSize({width:2560,height:1440});await page.waitForTimeout(250);
  const canvasBox=await canvas.boundingBox();expect(canvasBox?.width).toBeGreaterThan(2500);
  await page.screenshot({path:'test-results/screenshots/17-hud-2560x1440.png'});
});

test('interpolated movement states and streamed forest motifs',async({page})=>{
  await page.setViewportSize({width:1280,height:720});await page.goto('/?fast=1&seed=1337');const canvas=page.locator('#app canvas');await expect(canvas).toBeVisible();
  await page.evaluate(()=>{(window as any).__POKEMON_SURVIVORS__.scene.start('game',{pokemon:'bulbasaur',fast:true});});await page.waitForFunction(min=>{const s=(window as any).__POKEMON_SURVIVORS__?.scene.getScene('game');return !!s?.scene.isActive()&&!!s.hpLayout&&!!s.player&&s.state?.time>=min;},.5);
  await page.waitForFunction(()=>(window as any).__POKEMON_SURVIVORS__.scene.getScene('game').state?.encounterPhase==='opening');
  const opening=await page.evaluate(()=>{const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');return{ranged:s.state.enemies.filter((e:any)=>e.behavior==='ranged').length,shots:s.state.projectiles.length,phase:s.state.encounterPhase};});expect(opening).toEqual({ranged:0,shots:0,phase:'opening'});
  await page.evaluate(()=>{const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');s.state.enemies=[];s.state.projectiles=[];s.state.pickups=[];s.nextSpawn=Infinity;s.miniIndex=99;});
  const move=async(keys:string[],name:string)=>{for(const key of keys)await page.keyboard.down(key);await page.waitForTimeout(260);await page.screenshot({path:`test-results/screenshots/motion-${name}.png`});for(const key of keys)await page.keyboard.up(key);await page.waitForTimeout(100);};
  await move(['w'],'north');await move(['s'],'south');await move(['a'],'west');await move(['d'],'east');await move(['w','d'],'northeast');
  await page.evaluate(()=>{const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');Object.assign(s.state.player,s.state.world.playerStart,{vx:0,vy:0});s.previousPlayer={...s.state.world.playerStart};});
  await page.keyboard.down('d');await page.waitForFunction(()=>(window as any).__POKEMON_SURVIVORS__.scene.getScene('game').playerAnimation.state==='walk');
  const samples=await page.evaluate(async()=>{const result=[];for(let i=0;i<12;i++){await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');result.push({sim:s.state.player.x,render:s.renderPlayer.x,camera:s.cameraTarget.x,state:s.playerAnimation.state});}return result;});await page.keyboard.up('d');
  expect(samples.every(sample=>sample.state==='walk'||sample.state==='attack')).toBe(true);expect(new Set(samples.map(sample=>sample.render.toFixed(2))).size).toBeGreaterThan(6);expect(samples.every(sample=>Math.abs(sample.camera-sample.render)<.01)).toBe(true);
  for(const motif of ['clearing','forest-wall','tall-grass','pond','rocky','corridor'] as const){await page.evaluate(async(wanted)=>{const {motifForChunk}=await import('/src/worldgen.ts'),s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');let chunk:{cx:number;cy:number}|undefined;for(let cy=-5;cy<5&&!chunk;cy++)for(let cx=-5;cx<5;cx++)if(motifForChunk(s.state.world.seed,cx,cy)===wanted){chunk={cx,cy};break;}if(!chunk)throw new Error(`Missing template ${wanted}`);s.state.enemies=[];s.state.projectiles=[];s.state.player.x=(chunk.cx+.5)*s.state.world.chunkSize;s.state.player.y=(chunk.cy+.5)*s.state.world.chunkSize;s.previousPlayer={x:s.state.player.x,y:s.state.player.y};},motif);await page.waitForTimeout(220);await page.screenshot({path:`test-results/screenshots/motif-${motif}.png`});}
  await page.evaluate(()=>{const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');s.state.player.x+=1600;s.state.player.y+=900;s.previousPlayer={x:s.state.player.x,y:s.state.player.y};});await page.waitForTimeout(300);await page.screenshot({path:'test-results/screenshots/long-travel-streamed-world.png'});
  const streaming=await page.evaluate(()=>{const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');return{loaded:s.chunkViews.size,total:Object.keys(s.state.world.chunks).length,cache:s.state.world.stream.cache.size,chunk:s.activeChunk};});expect(streaming.total).toBe(9);expect(streaming.loaded).toBeLessThanOrEqual(25);expect(streaming.loaded).toBeGreaterThan(0);expect(streaming.cache).toBeLessThanOrEqual(18);
});

test('complete trees and clean foliage survive chunk transitions',async({page})=>{
  await page.setViewportSize({width:1280,height:720});
  await page.goto('/?seed=1337');
  await expect(page.locator('#app canvas')).toBeVisible();
  await page.evaluate(()=>{(window as any).__POKEMON_SURVIVORS__.scene.start('game',{pokemon:'bulbasaur'});});
  await page.waitForFunction(()=>{
    const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');
    return s.player&&s.chunkViews.size>0;
  });

  const silhouettes=await page.evaluate(()=>{
    const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');
    return ['tree','tree_cluster'].map(name=>{
      const source=s.textures.get(`viridian-frlg/${name}`).getSourceImage();
      const canvas=document.createElement('canvas');canvas.width=source.width;canvas.height=source.height;
      const context=canvas.getContext('2d')!;context.drawImage(source,0,0);
      const pixels=context.getImageData(0,0,canvas.width,canvas.height).data;
      let borderOpaque=0,opaque=0;
      for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++){
        if(!pixels[(y*canvas.width+x)*4+3])continue;
        opaque++;
        if(x===0||y===0||x===canvas.width-1||y===canvas.height-1)borderOpaque++;
      }
      return{name,borderOpaque,opaque};
    });
  });
  for(const tree of silhouettes){
    expect(tree.borderOpaque,`${tree.name} must not end at an opaque cut edge`).toBe(0);
    expect(tree.opaque).toBeGreaterThan(500);
  }

  const foliage=await page.evaluate(()=>{
    const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');
    return ['tall_grass','grass_leaves','grass_flowers'].map(name=>{
      const source=s.textures.get(`viridian-frlg/${name}`).getSourceImage();
      const canvas=document.createElement('canvas');canvas.width=source.width;canvas.height=source.height;
      const context=canvas.getContext('2d')!;context.drawImage(source,0,0);
      const pixels=context.getImageData(0,0,canvas.width,canvas.height).data;
      let treeCapPixels=0;
      // The two lime colours belong to the neighbouring tree cap, not grass.
      for(let i=0;i<pixels.length;i+=4)if(pixels[i+3]&&((pixels[i]===184&&pixels[i+1]===248&&pixels[i+2]===136)||(pixels[i]===128&&pixels[i+1]===208&&pixels[i+2]===96)))treeCapPixels++;
      return{name,treeCapPixels};
    });
  });
  for(const tile of foliage)expect(tile.treeCapPixels,`${tile.name} includes a fragment of the neighbouring tree`).toBe(0);

  const position=async(destination:'forest-wall'|'landmark'|'seam-left'|'seam-right')=>{
    await page.evaluate(wanted=>{
      const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game'),map=s.state.world;
      const chunk=Object.values(map.chunks).filter((c:any)=>c.motif==='forest-wall').sort((a:any,b:any)=>Math.hypot(a.cx-8,a.cy-8)-Math.hypot(b.cx-8,b.cy-8))[0] as any;
      const landmark=map.landmarks.find((l:any)=>l.id==='ancient-tree');
      if(wanted==='seam-left'){const tree=map.decorations.find((d:any)=>d.id==='tree');(window as any).__TREE_SEAM_POINT__={x:Math.round(tree.x/512)*512,y:tree.y};}
      const seam=(window as any).__TREE_SEAM_POINT__;
      const x=wanted==='landmark'?landmark.x:wanted.startsWith('seam')?seam.x+(wanted==='seam-left'?-4:4):(chunk.cx+.5)*map.chunkSize;
      const y=wanted==='landmark'?landmark.y-50:wanted.startsWith('seam')?seam.y:(chunk.cy+.5)*map.chunkSize;
      s.overlay??=s.add.container(0,0);s.state.enemies=[];s.state.projectiles=[];s.syncViews(1);
      s.state.player.x=x;s.state.player.y=y;s.previousPlayer={x,y};
      s.applyPokemonAnimation(s.player,s.playerAnimation,s.state.pokemonId,'south',0,{x,y});
      s.playerShadow.setPosition(x,y+2);s.cameras.main.stopFollow();s.cameras.main.centerOn(x,y);s.syncWorldChunks(true);
    },destination);
    await page.waitForTimeout(100);
  };
  await position('forest-wall');
  await page.screenshot({path:'test-results/screenshots/trees-forest-wall.png'});
  await position('landmark');
  const layering=await page.evaluate(()=>{
    const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');
    const images=[...s.chunkViews.values()].flat() as any[];
    const trees=images.filter(image=>image.getData?.('forestTree'));
    const ground=images.filter(image=>['viridian-frlg/tall_grass','viridian-frlg/grass_flowers'].includes(image.texture?.key));
    return{groundCount:ground.length,belowTrees:ground.every(image=>trees.every(tree=>image.depth<tree.depth))};
  });
  expect(layering.groundCount).toBeGreaterThan(0);expect(layering.belowTrees).toBe(true);
  await page.screenshot({path:'test-results/screenshots/trees-landmark.png'});
  await position('seam-left');
  await page.evaluate(()=>{
    const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');
    (window as any).__TREE_SEAM_CHECK__=[...s.chunkViews.values()].flat().filter((object:any)=>object.getData?.('forestTree')&&Math.abs(object.x-s.state.player.x)<320&&Math.abs(object.y-s.state.player.y)<250);
  });
  await page.screenshot({path:'test-results/screenshots/trees-seam-before.png'});
  await position('seam-right');
  const retained=await page.evaluate(()=>{
    const trees=(window as any).__TREE_SEAM_CHECK__ as any[];
    return{count:trees.length,active:trees.every(tree=>tree.active)};
  });
  expect(retained.count).toBeGreaterThan(0);expect(retained.active).toBe(true);
  await page.screenshot({path:'test-results/screenshots/trees-seam-after.png'});
});

test('streamed forest survey covers authored props and distant wilderness with bounded views',async({page})=>{
  test.setTimeout(120_000);
  await page.setViewportSize({width:1280,height:720});await page.goto('/?seed=1337');
  await expect(page.locator('#app canvas')).toBeVisible();
  await page.evaluate(()=>{(window as any).__POKEMON_SURVIVORS__.scene.start('game',{pokemon:'bulbasaur'});});
  await page.waitForFunction(()=>(window as any).__POKEMON_SURVIVORS__.scene.getScene('game').player);
  const survey=await page.evaluate(async()=>{
    const {syncWorldChunks}=await import('/src/worldgen.ts');
    const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game'),map=s.state.world,errors:string[]=[],seen=new Set<string>();
    s.overlay=s.add.container(0,0);s.cameras.main.stopFollow();
    let visited=0;
    const destinations=[...map.features.camps,...map.features.ponds.slice(0,3),...map.decorations.filter((d:any)=>['tree','landRock','waterRock','bush','sapling'].includes(d.id)).slice(0,20),{x:-24000,y:-24000},{x:32000,y:32000}];
    for(const {x,y} of destinations){
      Object.assign(s.state.player,{x,y});syncWorldChunks(map,x,y);
      s.cameras.main.centerOn(x,y);s.syncWorldChunks(true);visited++;
      if(!s.chunkViews.size)errors.push('missing render pages');
      if(Object.keys(map.chunks).length!==9||map.stream.cache.size>18||s.chunkViews.size>25)errors.push('unbounded residency');
      for(const objects of s.chunkViews.values())for(const image of objects){
        if(image.type==='Image'&&!image.texture.key.startsWith('viridian-frlg/')&&!image.texture.key.startsWith('viridian-original/')&&image.texture.key!=='viridian-grass-opaque-blades')errors.push(`legacy texture ${image.texture?.key}`);
        if(image.getData?.('mapProp')||image.getData?.('forestTree')||image.getData?.('grass')){
          seen.add(image.getData('mapProp')??(image.getData('grass')?'grass':'ancient-tree'));
          const b=image.getBounds();
          if(!Number.isFinite(b.left)||!Number.isFinite(b.top)||b.width<=0||b.height<=0)errors.push(`invalid prop ${image.texture.key}`);
          if(image.mask||image.isCropped)errors.push(`clipped prop ${image.texture.key}`);
        }
      }
    }
    return{visited,errors:[...new Set(errors)],seen:[...seen]};
  });
  expect(survey.visited).toBeGreaterThanOrEqual(20);expect(survey.errors).toEqual([]);
  for(const kind of ['tree','landRock','waterRock','tent','bush','sapling'])expect(survey.seen).toContain(kind);
  for(const destination of ['pond','rocky','forest-wall','corridor','tall-grass','northwest','northeast','southwest','southeast']){
    await page.evaluate(async(wanted)=>{
      const {motifForChunk}=await import('/src/worldgen.ts');
      const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game'),map=s.state.world;
      const corners:Record<string,[number,number]>={northwest:[-16000,-16000],northeast:[16000,-16000],southwest:[-16000,16000],southeast:[16000,16000]};
      let chunk:{cx:number;cy:number}|undefined;for(let cy=-5;cy<5&&!chunk;cy++)for(let cx=-5;cx<5;cx++)if(motifForChunk(map.seed,cx,cy)===wanted){chunk={cx,cy};break;}
      const [x,y]=corners[wanted]??[(chunk!.cx+.25)*map.chunkSize,(chunk!.cy+.25)*map.chunkSize];
      Object.assign(s.state.player,{x,y});
      s.cameras.main.centerOn(x,y);s.syncWorldChunks(true);
    },destination);
    await page.waitForTimeout(60);await page.screenshot({path:`test-results/screenshots/map-pass-${destination}.png`});
  }
});

test('full tile catalog browses complete props and terrain separately',async({page})=>{
  await page.goto(pathToFileURL(resolve('assets/extracted/frlg/index.html')).href);
  await expect(page.locator('#summary')).toContainText('4,792 native cells');
  await page.locator('#kind').selectOption('prop');
  await expect(page.locator('.card')).toHaveCount(10);
  await page.waitForFunction(()=>[...document.querySelectorAll('img')].every(image=>image.complete&&image.naturalWidth>0));
  await page.screenshot({path:'test-results/screenshots/frlg-catalog-props.png',fullPage:true});
  await page.locator('#kind').selectOption('terrain');await page.locator('#search').fill('grass_patch_32');
  await expect(page.locator('.card')).toHaveCount(1);await expect(page.locator('.tag')).toContainText('32×32');
  await page.locator('#kind').selectOption('all');await page.locator('#search').fill('tile_r598_c07');
  await expect(page.locator('.card')).toHaveCount(1);
});

test('complete grass brushes around walking feet and settles when idle',async({page})=>{
  await page.setViewportSize({width:1280,height:720});await page.goto('/?seed=1337');
  await expect(page.locator('#app canvas')).toBeVisible();
  await page.evaluate(()=>{(window as any).__POKEMON_SURVIVORS__.scene.start('game',{pokemon:'bulbasaur'});});
  await page.waitForFunction(()=>(window as any).__POKEMON_SURVIVORS__.scene.getScene('game').player);
  await page.evaluate(()=>{
    const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game'),map=s.state.world,{x,y}=map.playerStart;
    s.state.player.x=x;s.state.player.y=y;s.state.player.vx=0;s.state.player.vy=0;s.previousPlayer={x,y};s.renderPlayer={x,y};
    s.state.enemies=[];s.state.projectiles=[];s.state.moveSlots=[];s.nextSpawn=Infinity;
    s.cameras.main.stopFollow();s.cameras.main.centerOn(x,y);s.syncWorldChunks(true);
    for(let offset=-32;offset<=160;offset+=32)s.addGrass(x+offset,y+8,Math.floor((x+offset)/32),Math.floor(y/32));
  });
  await page.waitForTimeout(200);
  await page.screenshot({path:'test-results/screenshots/grass-complete-idle.png'});
  await page.keyboard.down('d');
  const motion=[] as {bend:number;particles:number;brushes:number}[];
  for(let i=0;i<6;i++){
    await page.waitForTimeout(40);
    motion.push(await page.evaluate(()=>{const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');return{bend:Math.max(0,...[...s.grassViews.values()].map((v:any)=>Math.abs(v.back.rotation))),particles:s.grassParticles.size,brushes:s.grassBrushCount};}));
  }
  await page.screenshot({path:'test-results/screenshots/grass-brushing-walk.png'});
  await page.keyboard.up('d');
  expect(Math.max(...motion.map(m=>m.bend))).toBeGreaterThan(.03);
  expect(Math.max(...motion.map(m=>m.particles))).toBeGreaterThan(0);
  expect(Math.max(...motion.map(m=>m.particles))).toBeLessThanOrEqual(72);
  await page.waitForTimeout(950);
  const settled=await page.evaluate(()=>{const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');return{active:s.grassBrush.impulses.size,particles:s.grassParticles.size,bend:Math.max(0,...[...s.grassViews.values()].map((v:any)=>Math.abs(v.back.rotation))),brushes:s.grassBrushCount};});
  expect(settled.active).toBe(0);expect(settled.particles).toBe(0);expect(settled.bend).toBe(0);
  await page.waitForTimeout(250);
  expect(await page.evaluate(()=>(window as any).__POKEMON_SURVIVORS__.scene.getScene('game').grassBrushCount)).toBe(settled.brushes);
  await page.screenshot({path:'test-results/screenshots/grass-settled.png'});
});

test('walking animation restarts after stopping in every direction',async({page})=>{
  await page.goto('/?seed=1337');await expect(page.locator('#app canvas')).toBeVisible();
  await page.evaluate(()=>{(window as any).__POKEMON_SURVIVORS__.scene.start('game',{pokemon:'bulbasaur'});});
  await page.waitForFunction(()=>(window as any).__POKEMON_SURVIVORS__.scene.getScene('game').player);
  await page.evaluate(()=>{const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');s.state.enemies=[];s.state.moveSlots=[];s.nextSpawn=Infinity;});
  for(const keys of [['d'],['w'],['a'],['s'],['d','s'],['a','s'],['a','w'],['d','w']]){
    for(const key of keys)await page.keyboard.down(key);
    await page.waitForTimeout(160);
    for(const key of keys)await page.keyboard.up(key);
    await page.waitForTimeout(100);
    const idle=await page.evaluate(()=>{const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');return{playing:s.player.anims.isPlaying,key:s.player.anims.currentAnim.key,x:s.state.player.x,y:s.state.player.y};});
    expect(idle.playing).toBe(false);
    for(const key of keys)await page.keyboard.down(key);
    const frames=[] as string[];
    for(let i=0;i<4;i++){
      await page.waitForTimeout(85);
      const moving=await page.evaluate(()=>{const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');return{playing:s.player.anims.isPlaying,key:s.player.anims.currentAnim.key,frame:String(s.player.frame.name),x:s.state.player.x,y:s.state.player.y};});
      expect(moving.playing,`${keys.join('+')} restarted playback`).toBe(true);
      const facing:Record<string,string>={d:'east',w:'north',a:'west',s:'south','d+s':'southeast','a+s':'southwest','a+w':'northwest','d+w':'northeast'};
      expect(moving.key).toBe(`bulbasaur-walk-${facing[keys.join('+')]}`);if(keys.length===1)expect(moving.key).toBe(idle.key);frames.push(moving.frame);
      if(i===3)expect(Math.hypot(moving.x-idle.x,moving.y-idle.y)).toBeGreaterThan(20);
    }
    expect(new Set(frames).size,`${keys.join('+')} advances through walk frames`).toBeGreaterThan(1);
    for(const key of keys)await page.keyboard.up(key);
    await page.waitForTimeout(80);
  }
});

test('foreground grass preserves complete player and NPC bodies in every direction',async({page})=>{
  await page.setViewportSize({width:1280,height:720});await page.goto('/?seed=1337');
  await expect(page.locator('#app canvas')).toBeVisible();
  await page.evaluate(()=>{(window as any).__POKEMON_SURVIVORS__.scene.start('game',{pokemon:'charmander'});});
  await page.waitForFunction(()=>(window as any).__POKEMON_SURVIVORS__.scene.getScene('game').player);
  await page.evaluate(()=>{
    const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game'),{x,y}=s.state.world.playerStart;
    Object.assign(s.state.player,{x:x-48,y,vx:0,vy:0});s.previousPlayer={x:x-48,y};s.state.moveSlots=[];s.nextSpawn=Infinity;
    const enemy=s.state.enemies[0];Object.assign(enemy,{x:x+48,y,vx:0,vy:0});s.state.enemies=[enemy];s.previousEnemies.clear();s.syncViews(1);
    s.cameras.main.stopFollow();s.cameras.main.centerOn(x,y);s.syncWorldChunks(true);
    s.addGrass(x-48,y+8,Math.floor((x-48)/32),Math.floor(y/32));s.addGrass(x+48,y+8,Math.floor((x+48)/32),Math.floor(y/32));
    s.overlay=s.add.container(0,0);s.scene.manager.pause(s);
  });
  const audit=await page.evaluate(async()=>{
    const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');
    const enemy=s.state.enemies[0],npc=s.enemyViews.get(enemy.id),results=[];
    const snapshot=(x:number,y:number,width:number,height:number)=>new Promise<Uint8ClampedArray>(resolve=>s.game.renderer.snapshotArea(x,y,width,height,(image:any)=>{
      const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;const context=canvas.getContext('2d')!;
      context.drawImage(image,0,0);resolve(context.getImageData(0,0,width,height).data);
    }));
    for(const facing of ['south','southeast','east','northeast','north','northwest','west','southwest'])for(const [sprite,controller,species,ground] of [[s.player,s.playerAnimation,s.state.pokemonId,s.state.player],[npc,s.enemyAnimations.get(enemy.id),enemy.species,enemy]]){
      s.applyPokemonAnimation(sprite,controller,species,facing,0,ground);sprite.anims.stop();sprite.setAlpha(1);
      const box=sprite.getBounds(),cam=s.cameras.main,x=Math.floor(box.x-cam.scrollX),y=Math.floor(box.y-cam.scrollY),width=Math.ceil(box.width),height=Math.ceil(box.height),rows=s.visibleRows(sprite,species);
      const bottom=box.y+(rows.bottom)*sprite.scaleY-cam.scrollY-y,lower=bottom-(rows.bottom-rows.top)*sprite.scaleY*.25;
      const combined=await snapshot(x,y,width,height);sprite.setVisible(false);const foliage=await snapshot(x,y,width,height);sprite.setVisible(true);
      let visibleLegPixels=0;
      for(let py=Math.max(0,Math.floor(lower));py<Math.min(height,Math.ceil(bottom));py++)for(let px=0;px<width;px++){
        const p=(py*width+px)*4;if(combined[p]!==foliage[p]||combined[p+1]!==foliage[p+1]||combined[p+2]!==foliage[p+2])visibleLegPixels++;
      }
      results.push({species,facing,masked:!!sprite.mask,cropped:sprite.isCropped,alpha:sprite.alpha,coverage:sprite.getData('grassCoverage'),visibleLegPixels});
    }
    return{results,layers:[...s.grassViews.values()].map((v:any)=>({alpha:v.front.alpha,opaque:v.blades.alpha,back:v.back.depth,front:v.front.depth,blades:v.blades.depth}))};
  });
  expect(audit.results).toHaveLength(16);
  for(const result of audit.results){expect(result.masked,`${result.species} ${result.facing}`).toBe(false);expect(result.cropped).toBe(false);expect(result.alpha).toBe(1);expect(result.coverage).toBe(1);expect(result.visibleLegPixels).toBeGreaterThan(0);}
  for(const layer of audit.layers){expect(layer.alpha).toBeCloseTo(.58);expect(layer.opaque).toBe(1);expect(layer.front).toBeGreaterThan(layer.back);expect(layer.blades).toBeGreaterThan(layer.front);}
  await page.screenshot({path:'test-results/screenshots/grass-translucent-player-npc.png'});
});
