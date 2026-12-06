import {describe,expect,it} from 'vitest';
import {ENEMIES,POKEMON} from '../src/content';
import {KANTO_SPECIES} from '../src/data/kantoSpecies';
import {STONE_LEVEL,type KantoPokemonDef} from '../src/data/kantoRoster';
import {applyUpgrade,evolveTo,isUpgradeAvailable,makeState,spawnSpecies,stoneEvolutionOptions,tick,upgradeOptions,EXPLODE_DAMAGE,EXPLODE_FUSE,EXPLODE_RADIUS,LOB_RADIUS,LOB_WARNING,SUPPORT_HEAL,type SimState} from '../src/simulation';
import {describeUpgrade} from '../src/upgrades';
import {enemyShotArt} from '../src/enemyProjectileArt';
import {generateMap} from '../src/worldgen';

const world=generateMap(909,'forest'),dt=1/30,idle={x:0,y:0};
const state=(id:string)=>makeState(POKEMON[id],909,world);
function foe(s:SimState,species:string,dx:number,dy=0){spawnSpecies(s,species);const e=s.enemies[s.enemies.length-1];Object.assign(e,{x:s.player.x+dx,y:s.player.y+dy,hp:500,maxHp:500});return e;}
const silence=(s:SimState)=>{s.moveSlots=[];};

describe('evolution keeps what the run has earned',()=>{
 it('adds only the base-HP difference, so HP Up and any other bonus survive every evolution',()=>{
  const s=state('charmander');for(let i=0;i<4;i++)applyUpgrade(s,{kind:'vitamin',id:'hpUp',label:''});
  s.maxHp+=37;s.hp=s.maxHp-10; // a bonus from a source the old formula did not know about
  const before=s.maxHp;evolveTo(s,'charmeleon');
  expect(s.maxHp).toBe(before+(POKEMON.charmeleon.stats.hp-POKEMON.charmander.stats.hp)*3);expect(s.hp).toBe(s.maxHp-10);
  const middle=s.maxHp;evolveTo(s,'charizard');expect(s.maxHp).toBe(middle+(POKEMON.charizard.stats.hp-POKEMON.charmeleon.stats.hp)*3);
  expect(s.maxHp).toBe(POKEMON.charizard.stats.hp*3+4*5+37);
 });
 it('never lowers max HP and matches the plain formula when nothing extra was earned',()=>{
  for(const species of KANTO_SPECIES.filter(entry=>entry.evolvesFrom)){
   const s=state(species.evolvesFrom!),before=s.maxHp;evolveTo(s,species.id);
   expect(s.pokemonId,species.id).toBe(species.id);expect(s.maxHp,species.id).toBeGreaterThanOrEqual(before);
   expect(s.maxHp,species.id).toBe(Math.max(before,POKEMON[species.id].stats.hp*3));
  }
 });
 it('grants the family evolution move when a slot is free and never duplicates it',()=>{
  // The balance runs showed a String Shot-only start can never defeat anything, so a damage-less start also brings the learnset's first damaging move.
  const s=state('caterpie');expect(s.moveSlots.map(slot=>slot.id)).toEqual(['stringShot','tackle']);expect(s.moveSlots[0].starter).toBe(true);
  evolveTo(s,'metapod');expect(s.moveSlots.map(slot=>slot.id)).toEqual(['stringShot','tackle','harden']);
  evolveTo(s,'butterfree');expect(s.moveSlots.map(slot=>slot.id)).toEqual(['stringShot','tackle','harden','gust']);
  const full=state('caterpie');full.moveSlots.push({id:'bugBite',rank:1});evolveTo(full,'metapod');
  expect(full.moveSlots.some(slot=>slot.id==='harden')).toBe(true); // Metapod's fourth slot is open
  const owned=state('caterpie');owned.moveSlots.push({id:'harden',rank:3});evolveTo(owned,'metapod');expect(owned.moveSlots.filter(slot=>slot.id==='harden')).toHaveLength(1);
 });
});

describe('stone and branching evolutions are a choice',()=>{
 const stoneUsers=Object.values(POKEMON).filter(pokemon=>(pokemon as KantoPokemonDef).stoneEvolutions?.length) as KantoPokemonDef[];
 it('covers every stone evolution in the pinned data, and Eevee has three branches',()=>{
  const expected=KANTO_SPECIES.filter(species=>species.evolution?.method==='stone').map(species=>species.id).sort();
  expect(stoneUsers.flatMap(pokemon=>pokemon.stoneEvolutions!.map(option=>option.to)).sort()).toEqual(expected);expect(expected.length).toBeGreaterThanOrEqual(14);
  expect((POKEMON.eevee as KantoPokemonDef).stoneEvolutions!.map(option=>option.to).sort()).toEqual(['flareon','jolteon','vaporeon']);
 });
 it.each(stoneUsers.flatMap(pokemon=>pokemon.stoneEvolutions!.map(option=>[pokemon.id,option.to,option.level] as const)))('%s can choose %s from level %i, never before and never by force',(from,to,level)=>{
  const s=state(from);silence(s);s.level=level-1;
  expect(stoneEvolutionOptions(s)).toEqual([]);expect(isUpgradeAvailable(s,{kind:'evolution',id:to,label:''})).toBe(false);expect(applyUpgrade(s,{kind:'evolution',id:to,label:''})).toBe(false);
  s.level=level;expect(level).toBeGreaterThanOrEqual(STONE_LEVEL);
  for(let step=0;step<30;step++)tick(s,dt,idle);expect(s.pokemonId).toBe(from); // levelling alone never uses the stone
  const options=upgradeOptions(s);expect(options[0]).toMatchObject({kind:'evolution'});expect(options.some(option=>option.kind==='evolution'&&option.id===to)).toBe(true);
  const card=describeUpgrade(s,{kind:'evolution',id:to,label:''});expect(card.action).toBe('EVOLUTION');expect(card.name).toBe(POKEMON[to].name.toUpperCase());expect(card.portrait).toBe(to);
  const hp=s.maxHp;expect(applyUpgrade(s,{kind:'evolution',id:to,label:''})).toBe(true);expect(s.pokemonId).toBe(to);expect(s.maxHp).toBeGreaterThanOrEqual(hp);
  expect(upgradeOptions(s).some(option=>option.kind==='evolution')).toBe(false); // siblings are closed once a branch is taken
 });
});

describe('wild behaviours',()=>{
 it('every wild definition uses a behaviour the simulation implements',()=>{
  const known=new Set(['pursue','fast','defend','ranged','charge','lob','ambush','explode','support']);
  for(const enemy of Object.values(ENEMIES))expect(known.has(enemy.behavior),`${enemy.id}: ${enemy.behavior}`).toBe(true);
  for(const behaviour of ['lob','ambush','explode','support'])expect(Object.values(ENEMIES).some(enemy=>enemy.behavior===behaviour),behaviour).toBe(true);
 });
 const species=(behaviour:string)=>Object.values(ENEMIES).find(enemy=>enemy.behavior===behaviour)!.id;
 it('a lobber warns, then lands one blast where the player stood; walking out avoids it',()=>{
  const s=state('bulbasaur');silence(s);const e=foe(s,species('lob'),220);e.aiCooldown=0;e.baseSpeed=e.speed=0;
  let events:string[]=[];for(let step=0;step<40&&!s.hazards.length;step++)events=events.concat(tick(s,dt,idle));
  expect(events.some(event=>event.startsWith('enemy-windup:'))).toBe(true);expect(s.hazards).toHaveLength(1);
  const blast=s.hazards[0];expect(blast).toMatchObject({kind:'blast',radius:LOB_RADIUS});expect(blast.armedAt-s.time).toBeCloseTo(LOB_WARNING,1);
  const stay=structuredClone({hp:s.hp});for(let step=0;step<60;step++)tick(s,dt,idle);expect(s.hp).toBeLessThan(stay.hp);expect(s.hazards.filter(hazard=>hazard.kind==='blast').length).toBeLessThanOrEqual(1);
  const t=state('bulbasaur');silence(t);const f=foe(t,species('lob'),220);f.aiCooldown=0;f.baseSpeed=f.speed=0;
  for(let step=0;step<40&&!t.hazards.length;step++)tick(t,dt,idle);const target=t.hazards[0],hp=t.hp;f.aiCooldown=99;
  for(let step=0;step<45;step++)tick(t,dt,{x:-1,y:0});expect(Math.hypot(t.player.x-target.x,t.player.y-target.y)).toBeGreaterThan(LOB_RADIUS);expect(t.hp).toBe(hp);
 });
 it('an exploder lights a fuse in reach, hurts only inside its marked radius and removes itself',()=>{
  const near=state('bulbasaur');silence(near);const a=foe(near,species('explode'),40);a.baseSpeed=a.speed=0;const hp=near.hp;let events:string[]=[];
  for(let step=0;step<Math.ceil(EXPLODE_FUSE/dt)+4;step++)events=events.concat(tick(near,dt,idle));
  expect(events.some(event=>event.startsWith('enemy-blast:'))).toBe(true);expect(near.enemies.some(enemy=>enemy.id===a.id)).toBe(false);
  expect(hp-near.hp).toBeGreaterThan(EXPLODE_DAMAGE*.5);expect(hp-near.hp).toBeLessThan(EXPLODE_DAMAGE+8);
  const far=state('bulbasaur');silence(far);const b=foe(far,species('explode'),40);b.baseSpeed=b.speed=0;const start=far.hp;tick(far,dt,idle);expect(b.attackWindup).toBeGreaterThan(0);
  far.player.x-=EXPLODE_RADIUS+40;for(let step=0;step<Math.ceil(EXPLODE_FUSE/dt)+4;step++)tick(far,dt,idle);
  expect(far.enemies.some(enemy=>enemy.id===b.id)).toBe(false);expect(far.hp).toBe(start);
 });
 it('a support restores nearby wounded allies, but not itself, a boss or distant allies',()=>{
  const s=state('bulbasaur');silence(s);const healer=foe(s,species('support'),300),near=foe(s,'rattata',340),distant=foe(s,'rattata',300,600);
  for(const e of [healer,near,distant]){e.baseSpeed=e.speed=0;e.hp=200;}healer.aiCooldown=0;
  const events=tick(s,dt,idle);expect(events.some(event=>event.startsWith('enemy-support:'))).toBe(true);
  expect(near.hp).toBeCloseTo(200+near.maxHp*SUPPORT_HEAL);expect(distant.hp).toBe(200);expect(healer.hp).toBe(200);
 });
 it('an ambusher creeps, then lunges when the player comes close',()=>{
  const s=state('bulbasaur');silence(s);const e=foe(s,species('ambush'),400);e.aiCooldown=0;const base=e.speed;
  tick(s,dt,idle);const creep=Math.hypot(e.vx,e.vy);e.x=s.player.x+140;e.y=s.player.y;const events=tick(s,dt,idle);
  expect(events.some(event=>event.startsWith('enemy-lunge:'))).toBe(true);expect(e.lungeUntil).toBeGreaterThan(s.time);
  const before=e.x;tick(s,dt,idle);expect((before-e.x)/dt).toBeGreaterThan(base*1.5);expect(creep).toBeLessThan(base*.8);
 });
 it('gives each attack type its own enemy shot art while the forest shooters keep theirs',()=>{
  expect(enemyShotArt('pidgey','Flying').key).toBe('fx:enemy-gust');expect(enemyShotArt('weedle','Bug').key).toBe('fx:enemy-sting');
  const keys=new Set(['Fire','Water','Electric','Rock','Psychic','Ghost','Ice','Grass'].map(type=>enemyShotArt('someone',type).key));expect(keys.size).toBe(8);
  for(const type of ['Fire','Rock'])for(const row of enemyShotArt('someone',type).rows)expect(row).toHaveLength(enemyShotArt('someone',type).rows[0].length);
 });
});
