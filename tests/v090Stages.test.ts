import {describe,expect,it} from 'vitest';
import {ENEMIES,POKEMON} from '../src/content';
import {KANTO_CAMPAIGN} from '../src/campaign/data';
import {KANTO_STAGES,resolveBossSpecies,stageDef,stageSpecies} from '../src/stages/kantoStages';
import {buildStageMap,stageMapMetrics,walkableTerrain,zoneLive,ZONE_TUNING} from '../src/stages/layout';
import {BOSS_KITS,bossHealth,bossShare,STAGE_OPENING_HP,STAGE_RAMP_END,stageScale,stageScaleAt} from '../src/stages/bossKits';
import {STAGE_THEMES} from '../src/stages/themes';
import {STAGE_PROPS} from '../src/stages/propAtlas';
import {FOREST_SPECIES,directStage,familyLine,isRangedRole,isVolatileRole,meleeFallback,runSpecies,stageEncounterPhase,stageIntensity,volatileCap,type StageDirector} from '../src/stages/stageEncounters';
import {beginStageBoss,enterStage,makeState,spawnSpecies,stateHash,tick,type SimState} from '../src/simulation';
import {collides} from '../src/worldgen';

const idle={x:0,y:0};
function run(id:string,pokemon='squirtle',seed=11):SimState{const def=stageDef(id)!,state=makeState(POKEMON[pokemon],seed,buildStageMap(seed,def.id,def.theme,def.layout));enterStage(state,id);return state;}
const immortal=(state:SimState)=>{state.hp=state.maxHp=1e9;};
function clearBosses(state:SimState,events:string[]){for(const e of state.enemies)if(e.boss)e.hp=0;events.push(...tick(state,1/30,idle));}

describe('v0.9.0 stage catalogue',()=>{
 it('covers every campaign destination except the forest, once each',()=>{
  const ids=KANTO_STAGES.map(s=>s.id),wanted=[...new Set([...KANTO_CAMPAIGN.nodes.map(n=>n.id).filter(id=>id!=='viridian'),...KANTO_CAMPAIGN.secrets.map(s=>s.id)])];
  expect(new Set(ids).size).toBe(ids.length);expect([...ids].sort()).toEqual([...wanted].sort());expect(ids).toHaveLength(31);
 });
 it('uses only registered species, themes and props, and the campaign art for its theme',()=>{
  for(const def of KANTO_STAGES){
   for(const id of stageSpecies(def))expect(ENEMIES[id],`${def.id}:${id}`).toBeDefined();
   expect(STAGE_THEMES[def.theme]).toBeDefined();for(const [prop] of def.layout.props)expect(STAGE_PROPS[prop]).toBeDefined();
   const node=KANTO_CAMPAIGN.nodes.find(n=>n.id===def.id);if(node)expect(def.theme).toBe(node.art);
   expect(def.waves.every(w=>w.length>=2)).toBe(true);expect(def.bosses.length).toBeGreaterThan(0);expect(def.intro.length).toBeGreaterThan(10);expect(def.warning.length).toBeGreaterThan(10);
   expect(meleeFallback(def)&&!isRangedRole(meleeFallback(def)),def.id).toBe(true);
  }
 });
 it('gives every stage its own resident mix and its own boss team',()=>{
  const residents=new Set(KANTO_STAGES.map(d=>[...d.waves.flat()].sort().join()));expect(residents.size).toBe(KANTO_STAGES.length);
  const bosses=new Set(KANTO_STAGES.map(d=>d.bosses.flat().map(b=>b.species+b.style).join()));expect(bosses.size).toBe(KANTO_STAGES.length);
  const titles=KANTO_STAGES.flatMap(d=>d.bosses.flat().map(b=>b.title));expect(new Set(titles).size).toBe(titles.length);
 });
 it('puts all 151 species somewhere in the campaign as a wild resident, elite or boss',()=>{
  const seen=new Set<string>([...FOREST_SPECIES,'pikachu',...KANTO_STAGES.flatMap(stageSpecies)]);
  expect(Object.keys(ENEMIES).filter(id=>!seen.has(id))).toEqual([]);
 });
 it('scales difficulty upward along the main route',()=>{
  const main=KANTO_CAMPAIGN.mainOrder.filter(id=>id!=='viridian').map(id=>stageDef(id)!.tier);
  for(let i=1;i<main.length;i++)expect(main[i]).toBeGreaterThanOrEqual(main[i-1]);
  expect(stageScale(1)).toEqual({hp:1,damage:1});expect(stageScale(12).hp).toBeGreaterThan(stageScale(6).hp);expect(bossHealth(12)).toBeGreaterThan(bossHealth(2));
  expect(bossShare(1,1)).toBe(1);expect(bossShare(5,1)*5).toBeGreaterThan(1);expect(bossShare(1,2)*2).toBeGreaterThan(1);expect(bossShare(1,2)).toBeLessThan(1);
 });
});

describe('v0.9.0 stage maps',()=>{
 for(const def of KANTO_STAGES)it(`${def.id}: open, fully reachable and populated`,()=>{
  const map=buildStageMap(7,def.id,def.theme,def.layout),m=stageMapMetrics(map);
  expect(m.startOpen).toBe(true);expect(m.reachable).toBe(1);expect(m.landmarksReachable).toBe(true);expect(m.propsOnFloor).toBe(true);
  // Wide spaces, not corridors: nearly every walkable tile sits inside a clear 4x4 block.
  expect(m.roomy).toBeGreaterThan(.97);expect(m.share).toBeGreaterThan(.3);expect(m.walkable).toBeGreaterThan(1200);
  expect(map.landmarks).toHaveLength(def.layout.landmarks?.length??0);
  expect(map.decorations.length).toBeGreaterThan(def.layout.props.reduce((n,p)=>n+p[1],0)*.35);
  expect(collides(map,map.playerStart.x,map.playerStart.y,14)).toBe(false);
  for(const d of map.decorations)if(d.solid)expect(Math.hypot(d.x-map.playerStart.x,d.y-map.playerStart.y)).toBeGreaterThan(100);
  for(const z of map.zones!)expect(Math.hypot(z.x-map.playerStart.x,z.y-map.playerStart.y)).toBeGreaterThan(z.radius+60);
  // Four spawn zones exist and the map is deterministic for a seed and different for another.
  expect(map.spawnZones).toHaveLength(4);
  const again=buildStageMap(7,def.id,def.theme,def.layout),other=buildStageMap(8,def.id,def.theme,def.layout);
  expect(JSON.stringify([again.terrain.cells,again.decorations,again.zones,again.landmarks])).toBe(JSON.stringify([map.terrain.cells,map.decorations,map.zones,map.landmarks]));
  expect(JSON.stringify(other.decorations)).not.toBe(JSON.stringify(map.decorations));
 });
 it('never repeats one layout under two names',()=>{
  const prints=new Set(KANTO_STAGES.map(d=>JSON.stringify([d.theme,d.layout.shape,d.layout.feature,d.layout.props])));expect(prints.size).toBe(KANTO_STAGES.length);
 });
 it('treats walls and liquid as the only blocking terrain',()=>{expect(walkableTerrain(0)).toBe(true);const def=stageDef('seafoam')!,map=buildStageMap(3,def.id,def.theme,def.layout);expect(collides(map,16,16,10)).toBe(true);});
});

describe('v0.9.0 stage openings',()=>{
 it('keeps self-destructing residents out of the opening and caps them afterwards',()=>{
  expect(volatileCap(0)).toBe(0);expect(volatileCap(.099)).toBe(0);expect(volatileCap(.1)).toBe(2);expect(volatileCap(1)).toBe(10);
  for(const id of ['vermilionGym','powerPlant','pewterGym','silphCo']){
   const def=stageDef(id)!,state=run(id),director:StageDirector={duration:def.duration,fast:false,nextSpawn:0,miniIndex:0,bossWarningShown:false};immortal(state);
   expect(isVolatileRole(meleeFallback(def)),id).toBe(false);expect(isRangedRole(meleeFallback(def)),id).toBe(false);
   let peak=0;for(let i=0;i<30*def.duration*.6;i++){directStage(state,def,director);state.time+=1/30;const alive=state.enemies.filter(e=>!e.elite&&isVolatileRole(e.species)).length; // elites arrive on their own schedule
    if(state.time<def.duration*.1)expect(alive,`${id} at ${state.time.toFixed(1)}s`).toBe(0);else expect(alive).toBeLessThanOrEqual(volatileCap(state.time/def.duration));peak=Math.max(peak,alive);}
   // They are still part of the stage once the opening is over.
   expect(peak,id).toBeGreaterThan(0);
  }
 });
});
describe('v0.9.0 stage rules',()=>{
 it('a stage run is deterministic',()=>{
  const play=()=>{const s=run('rocketHideout');for(let i=0;i<240;i++){if(i%20===0)spawnSpecies(s,'rattata',2);tick(s,1/30,{x:i%60<30?1:-1,y:.3});}return stateHash(s);};
  expect(play()).toBe(play());
 });
 it('toughens wild Pokémon by tier but leaves the forest untouched',()=>{
  const def=stageDef('ceruleanCave')!,peak=stageScale(def.tier),forest=makeState(POKEMON.squirtle,5);spawnSpecies(forest,'zubat');const late=run('ceruleanCave');spawnSpecies(late,'zubat');
  // Every run starts at level 1, so even the last stage opens at half health and plain damage.
  expect(forest.stage).toBeUndefined();expect(late.enemies[0].maxHp/forest.enemies[0].maxHp).toBeCloseTo(STAGE_OPENING_HP,5);expect(late.stage!.damageScale).toBe(1);
  expect(stageScaleAt(def.tier,0)).toEqual({hp:STAGE_OPENING_HP,damage:1});expect(stageScaleAt(def.tier,STAGE_RAMP_END)).toEqual(peak);expect(stageScaleAt(def.tier,1)).toEqual(peak);expect(stageScaleAt(def.tier,STAGE_RAMP_END/2).hp).toBeCloseTo((STAGE_OPENING_HP+peak.hp)/2,5);
  // From the ramp's end on, the full tier scale applies in the running simulation.
  const at=def.duration*STAGE_RAMP_END+1;immortal(late);late.time=at;forest.time=at;tick(late,1/30,{x:0,y:0});late.enemies.length=0;spawnSpecies(late,'zubat');forest.enemies.length=0;spawnSpecies(forest,'zubat');
  expect(late.stage!.damageScale).toBeCloseTo(peak.damage,5);expect(late.enemies[0].maxHp/forest.enemies[0].maxHp).toBeCloseTo(peak.hp,2);
 });
 it('burn zones hurt, slow zones slow, pulse zones only hurt while live',()=>{
  const state=run('cinnabarGym');immortal(state);const zones=state.world.zones!;expect(zones.length).toBeGreaterThan(0);
  const burn=zones.find(z=>z.kind==='burn')!;expect(burn).toBeDefined();
  const before=state.hp;tick(state,1/30,idle);expect(state.hp).toBe(before);
  state.player.x=burn.x;state.player.y=burn.y;const hp=state.hp;for(let i=0;i<30;i++)tick(state,1/30,idle);expect(hp-state.hp).toBeGreaterThan(ZONE_TUNING.burn.damage*.5);
  const pulse={period:3.6,active:.9};expect(zoneLive(pulse,0)).toBe(false);expect(zoneLive(pulse,2.6)).toBe(false);expect(zoneLive(pulse,2.8)).toBe(true);expect(zoneLive(pulse,3.5)).toBe(true);
  const slowStage=KANTO_STAGES.find(d=>d.layout.zones?.some(z=>z[0]==='slow'))!,s=run(slowStage.id);immortal(s);const slow=s.world.zones!.find(z=>z.kind==='slow')!;
  const walk=(st:SimState)=>{const x=st.player.x;for(let i=0;i<10;i++)tick(st,1/30,{x:1,y:0});return st.player.x-x;};
  const free=walk(s);s.player.x=slow.x-20;s.player.y=slow.y;expect(walk(s)).toBeLessThan(free*.8);
 });
 it('every boss kit has three phases built from attacks the boss AI implements',()=>{
  const known=new Set(['volley','ring','spiral','spikes','blasts','summon','charge','slam','blink']);
  for(const kit of Object.values(BOSS_KITS)){expect(kit).toHaveLength(3);for(const phase of kit){expect(phase.length).toBeGreaterThan(0);for(const attack of phase)expect(known.has(attack[0])).toBe(true);}}
  const used=new Set(KANTO_STAGES.flatMap(d=>d.bosses.flat().map(b=>b.style)));expect([...used].sort()).toEqual(Object.keys(BOSS_KITS).sort());
 });
 for(const def of KANTO_STAGES)it(`${def.id}: every boss step arrives, fights and the last one ends the stage`,()=>{
  const state=run(def.id);immortal(state);state.time=def.duration;
  expect(beginStageBoss(state)).toBe(true);expect(beginStageBoss(state)).toBe(false);
  const events:string[]=[];let steps=0;
  for(let guard=0;guard<def.bosses.length+1&&!events.includes('boss-defeated');guard++){
   const bosses=state.enemies.filter(e=>e.boss),step=def.bosses[steps];
   expect(bosses).toHaveLength(step.length);
   bosses.forEach((b,i)=>{expect(b.name).toBe(step[i].title);expect(b.bossStyle).toBe(step[i].style);expect(b.species).toBe(resolveBossSpecies(step[i],state.pokemonId,state.pokemon.types));expect(collides(state.world,b.x,b.y,20)).toBe(false);expect(b.maxHp).toBeGreaterThan(400);});
   // The boss acts: it telegraphs, then attacks, and its attacks put something dangerous on the field.
   const seen:string[]=[];let danger=0;for(let i=0;i<360;i++){seen.push(...tick(state,1/30,idle));danger=Math.max(danger,state.projectiles.length+state.hazards.length+state.enemies.length-bosses.length);immortal(state);}
   expect(seen).toContain('boss-windup');expect(seen).toContain('boss-attack');expect(danger).toBeGreaterThan(0);
   clearBosses(state,events);steps++;
   if(steps<def.bosses.length){expect(events.at(-1)==='boss-defeated').toBe(false);expect(events).toContain('boss-step-defeated');for(let i=0;i<90&&!state.enemies.some(e=>e.boss);i++){events.push(...tick(state,1/30,idle));immortal(state);}expect(events).toContain('boss-arrive');}
  }
  expect(steps).toBe(def.bosses.length);expect(events.filter(e=>e==='boss-defeated')).toHaveLength(1);expect(state.stage!.queue).toHaveLength(0);
 });
 it('boss phases change the attack list as health falls',()=>{
  const state=run('saffronGym');immortal(state);beginStageBoss(state);const boss=state.enemies.find(e=>e.boss)!,events:string[]=[];
  boss.hp=boss.maxHp*.5;for(let i=0;i<5;i++)events.push(...tick(state,1/30,idle));boss.hp=boss.maxHp*.2;for(let i=0;i<5;i++)events.push(...tick(state,1/30,idle));
  expect(events).toContain('boss-phase:2');expect(events).toContain('boss-phase:3');
 });
 it('the rival and the champion counter the player, and the mimic copies them',()=>{
  expect(resolveBossSpecies({species:'rival',title:'',style:'shooter'},'bulbasaur',['Grass','Poison'])).toBe('charmeleon');
  expect(resolveBossSpecies({species:'champion',title:'',style:'legend'},'squirtle',['Water'])).toBe('venusaur');
  expect(resolveBossSpecies({species:'champion',title:'',style:'legend'},'pikachu',['Electric'])).toBe('blastoise');
  const state=run('mansion','pikachu');immortal(state);beginStageBoss(state);const mimic=state.enemies.find(e=>e.boss)!;expect(mimic.species).toBe('pikachu');expect(mimic.types).toEqual(['Electric']);expect(mimic.name).toMatch(/DITTO/);
 });
});

describe('v0.9.0 stage encounters and loading',()=>{
 it('paces short stages below the forest peak and keeps an opening breather',()=>{
  expect(stageIntensity(1800)).toBe(1);expect(stageIntensity(480)).toBeLessThan(.6);
  for(const def of KANTO_STAGES){
   const open=stageEncounterPhase(def,0,def.duration),end=stageEncounterPhase(def,def.duration,def.duration);
   expect(open.maxRanged).toBe(0);expect(open.projectileCap).toBe(0);expect(end.maxAlive).toBeGreaterThan(open.maxAlive);expect(end.spawnInterval).toBeLessThan(open.spawnInterval);
   expect(open.species.map(s=>s.id).sort()).toEqual([...new Set(def.waves[0])].sort());
   for(const id of end.species.map(s=>s.id))expect([...def.waves[1],...def.waves[2]]).toContain(id);
   if(def.duration<1800)expect(end.maxAlive).toBeLessThan(230);
  }
 });
 it('loads only the run\'s own species',()=>{
  expect(familyLine('eevee').sort()).toEqual(['eevee','flareon','jolteon','vaporeon']);expect(familyLine('squirtle')).toEqual(['squirtle','wartortle','blastoise']);
  for(const def of KANTO_STAGES){const ids=runSpecies('eevee',def);expect(ids.size).toBeLessThan(36);for(const id of stageSpecies(def))expect(ids.has(id)).toBe(true);}
  expect(runSpecies('bulbasaur').size).toBeLessThan(16);
 });
});
