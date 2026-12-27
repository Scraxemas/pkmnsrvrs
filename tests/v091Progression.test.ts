import {describe,expect,it} from 'vitest';
import {CAMPAIGN_MOVES,CAMPAIGN_POKEMON,MOVES,POKEMON,VIRIDIAN_BOSS} from '../src/content';
import {ALL_TM_IDS} from '../src/data/moveUnlocks';
import {chainsForSpecies} from '../src/data/moveChains';
import {MOVE_FUSIONS} from '../src/data/moveFusions';
import {aggregateItems} from '../src/items';
import {activate,combatTargetLimit,stepMoveRuntime} from '../src/moveCombat';
import {moveRankStats} from '../src/moveEffects';
import {canEvolveMove,canFuseMove,canLearnMove} from '../src/moveEligibility';
import {applyUpgrade,makeState,masteryOptions,moveCooldown,rewardRoll,spawnSpecies,upgradeOptions,type SimState} from '../src/simulation';
import {describeUpgrade} from '../src/upgrades';
import {generateMap} from '../src/worldgen';

const world=generateMap(91,'cave'),mods=aggregateItems([]);
const fresh=(id:string)=>makeState(POKEMON[id],91,world);
function target(s:SimState,species='rattata',dx=32){
 spawnSpecies(s,species);
 const enemy=s.enemies.at(-1)!;
 Object.assign(enemy,{x:s.player.x+dx,y:s.player.y,hp:10000,maxHp:10000});
 return enemy;
}

describe('v0.9.1 progression',()=>{
 it('offers every mastery from the first pick and retires Efficiency once capped',()=>{
  const s=fresh('eevee');
  s.level=20;
  expect(masteryOptions(s).map(option=>option.id)).toEqual(['overcharge','multicast','expansion','sustain','efficiency']);
  const cooldown=moveCooldown(s,s.moveSlots[0]);
  for(const level of [20,40,60]){
   s.level=level;
   expect(applyUpgrade(s,masteryOptions(s).find(u=>u.id==='efficiency')!)).toBe(true);
  }
  expect(moveCooldown(s,s.moveSlots[0])).toBeCloseTo(cooldown*.82);
  expect(masteryOptions(s).some(u=>u.id==='efficiency')).toBe(false);
 });

 it('always leaves a non-stone option, including single-card balls and exhausted builds',()=>{
  for(const pokemon of Object.values(POKEMON).filter(p=>p.stoneEvolutions?.length)){
   const s=fresh(pokemon.id);s.level=40;
   const single=rewardRoll(s,1);
   expect(single).toHaveLength(1);
   expect(single[0].kind).not.toBe('evolution');
   const draft=upgradeOptions(s);
   expect(draft.filter(u=>u.kind==='evolution').map(u=>u.id)).toEqual(pokemon.stoneEvolutions!.map(e=>e.to));
   const other=draft.find(u=>u.kind!=='evolution')!;
   expect(applyUpgrade(s,other)).toBe(true);
   expect(s.pokemonId).toBe(pokemon.id);
  }
  const s=fresh('eevee');s.level=40;
  s.moveSlots=['tackle','tailWhip','quickAttack'].map(id=>({id,rank:5}));
  s.items=['magnet','luckyEgg','leftovers','quickClaw'].map(id=>({id,rank:5}));
  for(const key of Object.keys(s.vitamins) as (keyof typeof s.vitamins)[])s.vitamins[key]=10;
  expect(upgradeOptions(s).map(u=>u.kind)).toEqual(['evolution','evolution','evolution','heal']);
 });

 it.each([
  ['vaporeon','waterGun','scald'],['jolteon','thunderShock','discharge'],['flareon','fireFang','flameWheel'],
 ])('%s retains the starter rank and gets its own signature and elemental pool',(branch,signature,extra)=>{
  const s=fresh('eevee');s.level=22;s.moveSlots[0].rank=4;
  const card=upgradeOptions(s).find(u=>u.id===branch)!;
  expect(describeUpgrade(s,card).benefit).toContain(MOVES[signature].name);
  expect(applyUpgrade(s,card)).toBe(true);
  expect(s.moveSlots[0]).toMatchObject({id:signature,rank:4,starter:true});
  expect(s.pokemon.startingMove).toBe(signature);
  expect(canLearnMove(s,extra)).toBe(true);
  expect(canLearnMove(s,'tackle')).toBe(false);
  for(const other of ['eevee','vaporeon','jolteon','flareon'].filter(id=>id!==branch)){
   expect(POKEMON[other].learnset).not.toContain(extra);
  }
 });

 it('covers every campaign move from a signature, legal draft, chain or fusion with all TMs',()=>{
  const covered=new Set<string>();
  for(const p of Object.values(CAMPAIGN_POKEMON)){
   const s=fresh(p.id);
   s.level=100;s.discoveredTms=[...ALL_TM_IDS];
   const available=new Set(s.moveSlots.map(slot=>slot.id));
   for(const id of p.learnset)if(canLearnMove(s,id))available.add(id);
   const upgrades=chainsForSpecies(p.id).filter(chain=>chain.kind==='upgrade');
   const fusions=MOVE_FUSIONS.filter(recipe=>recipe.family.includes(p.id));
   // Check the prerequisites recursively, leaving unrelated slots free.
   let previous=0;
   while(previous!==available.size){
    previous=available.size;
    for(const {stages} of upgrades)for(let i=1;i<stages.length;i++){
     const id=stages[i-1];
     if(available.has(id)&&canEvolveMove({...s,moveSlots:[{id,rank:5}]},stages[i]))available.add(stages[i]);
    }
    for(const {ingredients,result} of fusions){
     const moveSlots=ingredients.map(id=>({id,rank:5}));
     if(ingredients.every(id=>available.has(id))&&canFuseMove({...s,moveSlots},result))available.add(result);
    }
   }
   for(const id of available)covered.add(id);
  }
  expect(Object.keys(CAMPAIGN_MOVES).filter(id=>!covered.has(id))).toEqual([]);
 });
});

describe('v0.9.1 combat',()=>{
 it('uses the displayed piercing upgrades for every rated move at each rank',()=>{
  const s=fresh('eevee');
  for(const move of Object.values(MOVES).filter(m=>m.kind==='piercing')){
   for(let rank=1;rank<5;rank++){
    s.moveSlots=[{id:move.id,rank}];
    const a=moveRankStats(move,rank).pierce,b=moveRankStats(move,rank+1).pierce;
    expect(combatTargetLimit(move,rank),move.id).toBe(a);
    expect(combatTargetLimit(move,rank+1),move.id).toBe(b);
    if(a!==b)expect(describeUpgrade(s,{kind:'move',id:move.id,label:''}).benefit).toContain(`Piercing targets ${a} → ${b}.`);
   }
  }
 });

 it('actually applies the new hit counts to projectile launches and charged beams',()=>{
  for(const [rank,beam,shot] of [[1,8,2],[3,10,3],[5,12,5]]){
   const s=fresh('eevee');
   s.moveSlots=[{id:'hyperBeam',rank},{id:'flamethrower',rank}];
   for(let n=0;n<16;n++)target(s,'rattata',40+10*n);
   activate(s,s.moveSlots[1],MOVES.flamethrower,mods);
   expect(s.playerProjectiles[0].maxHits).toBe(shot);
   activate(s,s.moveSlots[0],MOVES.hyperBeam,mods);
   s.time=1;stepMoveRuntime(s,1,mods);
   expect(s.attacks[0].hits).toHaveLength(beam);
  }
 });

 it('copies melee, projectile and delayed signatures with Transform and avoids self-recursion',()=>{
  for(const species of ['charmander','blastoise','vulpix','dugtrio','ditto']){
   const s=fresh('ditto'),foe=target(s,species);
   s.moveSlots[0].rank=3;
   const event=activate(s,s.moveSlots[0],MOVES.transform,mods);
   if(species==='ditto'){expect(event).toBeUndefined();continue;}
   expect(event?.moveId).toBe(POKEMON[species].startingMove);
   if(species==='vulpix')expect(s.playerProjectiles[0]).toMatchObject({moveId:'ember',rank:3});
   else if(species==='dugtrio'){
    expect(event?.phase).toBe('charge');
    s.time=1;stepMoveRuntime(s,1,mods);
    expect(s.attacks[0]).toMatchObject({moveId:'dig',phase:'fire',hits:[foe.id]});
    expect(foe.hp).toBeLessThan(10000);
   }else expect(event!.damage).toBeGreaterThan(0);
  }
 });

 it('makes Sticky Web hinder and poison enemies and Iron Defense grant protection',()=>{
  const s=fresh('caterpie'),foe=target(s);
  for(const id of ['stickyWeb','ironDefense'])activate(s,{id,rank:1},MOVES[id],mods);
  expect(s.combatRuntime.buffs).toContainEqual(expect.objectContaining({source:'ironDefense',kind:'protect'}));
  s.time=1;stepMoveRuntime(s,1,mods);
  expect(foe.statuses.map(status=>status.kind)).toEqual(expect.arrayContaining(['poison','slow']));
 });

 it('keeps guardian health and rewards out of ordinary wild encounters',()=>{
  const s=fresh('eevee');
  spawnSpecies(s,'beedrill');
  spawnSpecies(s,'beedrill',1,false,true);
  expect(s.enemies[0]).toMatchObject({boss:false,hp:115,xp:18});
  expect(s.enemies[1]).toMatchObject({boss:true,hp:VIRIDIAN_BOSS.hp,xp:100,speed:62});
 });
});
