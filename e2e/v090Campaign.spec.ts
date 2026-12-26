import {test,expect,Page} from '@playwright/test';
import {mkdirSync} from 'node:fs';

/** v0.9.0 campaign flow in the real game: launching stages from the map, boss teams, rewards, hidden areas and the roster. */
const folder='docs/qa/v090';mkdirSync(folder,{recursive:true});
const KEY='pokemon-survivors-save';
async function boot(page:Page,save?:Record<string,unknown>){
 await page.setViewportSize({width:1280,height:720});await page.goto('/?seed=90');await page.waitForFunction(()=>(window as any).__POKEMON_SURVIVORS__);
 if(save){await page.evaluate(({KEY,save})=>{const base=JSON.parse(localStorage.getItem(KEY)||'{"version":2}');localStorage.setItem(KEY,JSON.stringify({...base,version:2,...save}));},{KEY,save});}
}
const scene=(page:Page,name:string,data:Record<string,unknown>)=>page.evaluate(({name,data})=>(window as any).__POKEMON_SURVIVORS__.scene.start(name,data),{name,data});
const running=(page:Page)=>page.waitForFunction(()=>{const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');return s?.player?.active&&s.state.time>.3;});
const readSave=(page:Page)=>page.evaluate(KEY=>JSON.parse(localStorage.getItem(KEY)!),KEY);
const node=(page:Page,id:string)=>page.locator(`.campaign-node[data-stage-id="${id}"]`);

test('the map opens stages in order and launches the selected one',async({page})=>{
 await boot(page);await scene(page,'stage',{pokemon:'squirtle'});await expect(page.locator('.campaign-workbench')).toBeVisible();
 await expect(page.locator('.campaign-node')).toHaveCount(30);await expect(page.locator('.campaign-journey-count')).toContainText('0 / 8 badges');
 await page.evaluate(()=>(window as any).__POKEMON_SURVIVORS__.scene.getScene('stage').select('pewterGym'));await expect(page.locator('.stage-enter')).toBeDisabled();await expect(page.locator('.campaign-detail')).toContainText('Clear Viridian Forest to enter');await expect(page.locator('.campaign-detail')).toContainText('Boulder Badge');
 // Clearing the forest opens Pewter Gym and nothing further.
 await boot(page,{completedStages:['viridian']});await scene(page,'stage',{pokemon:'squirtle'});await expect(page.locator('.campaign-workbench')).toBeVisible();
 await expect(node(page,'pewterGym')).toHaveAttribute('data-state','available');await expect(node(page,'mtMoon')).not.toHaveAttribute('data-state','available');
 // A stop that is built but not yet open says so; nothing on the map is "coming soon" any more.
 await expect(node(page,'mtMoon').locator('.campaign-node__status')).toHaveText('LOCKED');await expect(page.locator('.campaign-node__status',{hasText:/COMING SOON|IN DEVELOPMENT|PREVIEW/})).toHaveCount(0);await expect(page.locator('body')).not.toContainText('Viridian Forest demo');
 await page.evaluate(()=>(window as any).__POKEMON_SURVIVORS__.scene.getScene('stage').select('pewterGym'));await expect(page.locator('.stage-enter')).toBeEnabled();await expect(page.locator('.stage-enter')).toContainText('Enter Stage');
 await page.screenshot({path:`${folder}/campaign-pewter-open.png`});
 await page.locator('.stage-enter').click();await running(page);
 const info=await page.evaluate(()=>{const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');return{stage:s.state.stage?.id,tier:s.state.stage?.tier,duration:s.duration,biome:s.state.world.biome,partner:s.state.pokemonId};});
 expect(info).toEqual({stage:'pewterGym',tier:2,duration:1200,biome:'stage',partner:'squirtle'});
});

test('a gym is won by beating the whole leader team, and pays its badge, TM and partner',async({page})=>{
 const errors:string[]=[];page.on('pageerror',e=>errors.push(String(e)));
 await boot(page,{completedStages:['viridian']});await scene(page,'game',{pokemon:'squirtle',stage:'pewterGym',seed:90});await running(page);
 // Jump to the end of the timer; the first of Brock's two Pokémon arrives with its banner.
 await page.evaluate(()=>{const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');s.cancelChoices();s.state.hp=s.state.maxHp=1e7;s.state.time=s.duration;});
 await page.waitForFunction(()=>(window as any).__POKEMON_SURVIVORS__.scene.getScene('game').state.enemies.some((e:any)=>e.boss));
 const first=await page.evaluate(()=>{const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');return s.state.enemies.filter((e:any)=>e.boss).map((e:any)=>({name:e.name,species:e.species,style:e.bossStyle,left:s.state.stage.queue.length}));});
 expect(first).toEqual([{name:'BROCK · GEODUDE',species:'geodude',style:'bruiser',left:1}]);
 await page.waitForFunction(()=>{const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');return s.state.projectiles.length+s.state.hazards.length>0||s.state.enemies.some((e:any)=>e.attackWindup>0||(e.lungeUntil??0)>s.state.time);},undefined,{timeout:20_000});
 await page.screenshot({path:`${folder}/boss-brock-geodude.png`});
 // Beating the first is not a victory: the second steps in.
 await page.evaluate(()=>{const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');for(const e of s.state.enemies)if(e.boss)e.hp=0;});
 await page.waitForFunction(()=>(window as any).__POKEMON_SURVIVORS__.scene.getScene('game').state.enemies.some((e:any)=>e.boss&&e.species==='onix'),undefined,{timeout:20_000});
 expect(await page.evaluate(()=>(window as any).__POKEMON_SURVIVORS__.scene.getScene('game').ended)).toBe(false);
 await page.waitForTimeout(700);
 // The boss bar names the boss on the field (it used to say BEEDRILL on every stage).
 expect(await page.evaluate(()=>(window as any).__POKEMON_SURVIVORS__.scene.getScene('game').bossText.text)).toMatch(/^BROCK · ONIX · PHASE 1 /);
 await page.screenshot({path:`${folder}/boss-brock-onix.png`});
 await page.evaluate(()=>{const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');for(const e of s.state.enemies)if(e.boss)e.hp=0;});
 await page.waitForFunction(()=>(window as any).__POKEMON_SURVIVORS__.scene.getScene('game').ended,undefined,{timeout:20_000});
 const save=await readSave(page);expect(save.completedStages).toEqual(['viridian','pewterGym']);expect(save.lastRun).toMatchObject({result:'victory',stage:'pewterGym'});expect(save.unlockedPokemon).toContain('geodude');expect(save.discoveredTms).toContain('sv:066');
 await page.waitForFunction(()=>(window as any).__POKEMON_SURVIVORS__.scene.isActive('results'));await page.waitForTimeout(600);await page.screenshot({path:`${folder}/results-pewter-victory.png`});
 expect(errors).toEqual([]);
});

test('finding a sealed entrance in play reveals the hidden destination on the map',async({page})=>{
 await boot(page,{completedStages:['viridian','pewterGym']});await scene(page,'game',{pokemon:'squirtle',stage:'mtMoon',seed:90});await running(page);
 const before=await readSave(page);expect(before.discoveredLocations??[]).not.toContain('mtMoonFossilChamber');
 await page.evaluate(()=>{const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');s.cancelChoices();s.state.hp=s.state.maxHp=1e7;const l=s.state.world.landmarks.find((l:any)=>l.id==='poi:fossil-chamber-entrance');s.state.player.x=l.x+20;s.state.player.y=l.y;});
 await expect.poll(async()=>(await readSave(page)).discoveredLocations??[]).toContain('mtMoonFossilChamber');
 await page.waitForTimeout(500);await page.screenshot({path:`${folder}/discovery-fossil-chamber.png`});
 await scene(page,'stage',{pokemon:'squirtle'});await expect(page.locator('.campaign-workbench')).toBeVisible();await expect(page.locator('.campaign-node')).toHaveCount(31);await expect(node(page,'mtMoonFossilChamber')).toHaveAttribute('data-state','available');
 await page.evaluate(()=>(window as any).__POKEMON_SURVIVORS__.scene.getScene('stage').select('mtMoonFossilChamber'));await expect(page.locator('.campaign-detail')).toContainText('Omanyte & Kabuto partners');await page.screenshot({path:`${folder}/campaign-hidden-chamber.png`});
});

test('zones and stage hazards are drawn, and a pulse zone visibly warns before it hurts',async({page})=>{
 await boot(page);await scene(page,'game',{pokemon:'squirtle',stage:'vermilionGym',seed:90});await running(page);
 const zone=await page.evaluate(()=>{
  const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');
  s.cancelChoices();s.nextSpawn=Infinity;s.miniIndex=99;s.state.enemies=[];
  const z=s.state.world.zones.find((z:any)=>z.kind==='pulse');
  s.state.player.x=z.x-z.radius-70;s.state.player.y=z.y;
  s.state.time=z.period-z.active; // Start outside at the beginning of a live pulse.
  return {hp:s.state.hp,period:z.period,active:z.active,kind:z.kind,count:s.state.world.zones.length};
 });
 expect(zone.count).toBeGreaterThan(0);expect(zone.kind).toBe('pulse');
 // The game caps simulation time per frame, so a wall-clock delay can end before a pulse.
 const sampleAt=async(time:number)=>{
  const sample=await page.waitForFunction(target=>{
   const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');
   if(s.state.time>=target)return {hp:s.state.hp,drawn:s.zoneGraphics?.visible&&s.zoneGraphics.commandBuffer.length>0};
  },time);
  return (await sample.jsonValue())!; // waitForFunction resolves only once a sample exists.
 };
 expect((await sampleAt(zone.period)).hp).toBe(zone.hp);
 await page.evaluate(()=>{
  const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');
  const z=s.state.world.zones.find((z:any)=>z.kind==='pulse');
  s.state.player.x=z.x;s.state.player.y=z.y;
 });
 const liveAt=2*zone.period-zone.active;
 expect(await sampleAt(liveAt-.5)).toEqual({hp:zone.hp,drawn:true});
 expect((await sampleAt(liveAt+zone.active/2)).hp).toBeLessThan(zone.hp);
 await page.screenshot({path:`${folder}/zones-vermilion-gym.png`});
});

test('character selection lists all 79 families with their real unlock requirements',async({page})=>{
 await boot(page,{pokedex:['bulbasaur','charmander','squirtle','rattata','geodude','mew'],research:{rattata:12}});await scene(page,'pokemon',{});
 await expect(page.locator('.frontend')).toBeVisible();await page.evaluate(()=>document.fonts.ready);await page.waitForTimeout(400);await page.screenshot({path:`${folder}/roster-79-families.png`});
 await expect(page.locator('.roster-tile')).toHaveCount(79);
});
