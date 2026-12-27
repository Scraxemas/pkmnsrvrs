import {describe,expect,it} from 'vitest';
import {MOVES,POKEMON} from '../src/content';
import {hurtPlayer,moveDamage} from '../src/itemCombat';
import {aggregateItems} from '../src/items';
import {hasLineOfSight} from '../src/navigation';
import {applyUpgrade,enterStage,evolveTo,makeState,playerMovementFactor,tick,upgradeOptions} from '../src/simulation';
import {stageDef} from '../src/stages/kantoStages';
import {buildStageMap} from '../src/stages/layout';
import {spawnOpening} from '../src/stages/stageEncounters';
import {COURSES,SURVIVAL_BONUS,TRIAL_SECONDS,type TrialPerk} from '../src/trials/data';
import {scheduleTrial,startTrial,stepTrial} from '../src/trials/game';
import {collides} from '../src/worldgen';

const dt=1/30;
function setup(index=0,perk:TrialPerk='power',pokemon='bulbasaur',seed=1000+index){
 const course=COURSES[index],def=stageDef(course.id)!;
 const s=makeState(POKEMON[pokemon],seed,buildStageMap(seed,def.id,def.theme,def.layout));
 enterStage(s,def.id);
 s.stage!.tier=1;s.stage!.duration=TRIAL_SECONDS;
 const trial=startTrial(s,course,perk);
 return {s,trial,def};
}

describe('Field Trials',()=>{
 it.each(COURSES.map((c,i)=>[i,c.name] as const))('course %i %s places reachable goals and rotates all three rules',(index)=>{
  const {s,trial}=setup(index);
  const phases=new Set<string>();
  for(const time of [0,60,120]){
   s.time=time;
   const events:string[]=[];
   stepTrial(s,trial,events,dt);
   expect(events.includes('trial-phase')).toBe(time>0);
   phases.add(trial.phase);
   expect(trial.targets).toHaveLength(trial.phase==='shards'?3:1);
   for(const target of trial.targets){
    expect(collides(s.world,target.x,target.y,14)).toBe(false);
    expect(hasLineOfSight(s.world,s.player.x,s.player.y,target.x,target.y)).toBe(true);
    for(const zone of s.world.zones??[])expect(Math.hypot(zone.x-target.x,zone.y-target.y)).toBeGreaterThanOrEqual(zone.radius+target.radius);
   }
  }
  expect(phases.size).toBe(3);
 });

 it('keeps placement deterministic and independent from combat and upgrade rolls',()=>{
  const {s,trial}=setup();
  const other=setup();
  expect(s.seed).toBe(1000);
  other.s.seed=12345;
  for(let i=0;i<10;i++){
   for(const run of [{s,trial},other]){
    const {x,y}=run.trial.targets[0];
    Object.assign(run.s.player,{x,y});
    stepTrial(run.s,run.trial,[],dt);
   }
   expect(trial.targets).toEqual(other.trial.targets);
   expect(trial.targets.length).toBeLessThanOrEqual(3);
  }
 });

 it('ramps waves with projectile caps, one elite slot per minute and no campaign boss',()=>{
  const {s,trial,def}=setup();
  spawnOpening(s,def);
  const arrivals:number[]=[];
  for(let second=0;second<=TRIAL_SECONDS;second++){
   s.time=second;
   const events:string[]=[];
   scheduleTrial(s,trial);stepTrial(s,trial,events,1);
   if(events.includes('trial-elite'))arrivals.push(second);
   expect(s.enemies.length).toBeLessThanOrEqual(second<60?25:second<120?37:53);
   if(second<18)expect(s.maxEnemyProjectiles).toBe(0);
   if(second===30||second===90||second===150)expect(s.maxEnemyProjectiles).toBe(second===30?6:second===90?9:12);
  }
  expect(arrivals).toEqual([45,105,165]);
  expect(s.bossSpawned).toBe(false);
 });

 it('rewards a chain once per objective, caps its multiplier and expires on game time',()=>{
  const {s,trial}=setup(1);
  s.hp-=30;
  for(let i=1;i<=5;i++){
   const {x,y,id}=trial.targets[0];
   Object.assign(s.player,{x,y});
   s.time=i;
   stepTrial(s,trial,[],dt);
   expect(trial.targets[0].id).toBeGreaterThan(id);
  }
  expect(trial.score).toBe(60*(1+2+3+4+4));
  expect(trial.collected).toBe(5);
  expect(s.hp).toBe(s.maxHp-15);
  expect(s.combatRuntime.buffs).toMatchObject([{kind:'trailblaze',strength:.2}]);
  expect(playerMovementFactor(s)).toBeCloseTo(1.2);
  expect(s.pickups.reduce((xp,p)=>xp+p.value,0)).toBe(30);
  s.time=11;stepTrial(s,trial,[],dt);
  expect(trial.combo).toBe(1);expect(trial.bestCombo).toBe(4);
 });

 it('releases a local, non-damaging shockwave on each fourth consecutive target',()=>{
  const {s,trial,def}=setup();
  spawnOpening(s,def);
  const near=s.enemies[0],far=s.enemies[1];
  const hp=near.hp;
  for(let i=1;i<=8;i++){
   const {x,y}=trial.targets[0];
   s.time=i;Object.assign(s.player,{x,y});
   Object.assign(near,{x:x+15,y});Object.assign(far,{x:x+300,y});
   s.projectiles=[15,300].map((offset,id)=>({id,x:x+offset,y,vx:0,vy:0,radius:5,damage:1,ttl:3,type:'Bug',source:'caterpie'}));
   stepTrial(s,trial,[],dt);
   expect(s.projectiles.map(p=>p.id)).toEqual(i%4===0?[1]:[0,1]);
   if(i%4===0)expect(near.x).toBeGreaterThan(x+15);
   else expect(near.x).toBe(x+15);
   expect(far.x).toBe(x+300);expect(near.hp).toBe(hp);expect(s.defeated).toBe(0);
  }
  s.time+=7;stepTrial(s,trial,[],dt);expect(trial.chain).toBe(0);
 });

 it('needs a continuous 1.5-second hold to bank a beacon',()=>{
  const {s,trial}=setup(2);
  const {x,y}=trial.targets[0];
  Object.assign(s.player,{x,y});
  stepTrial(s,trial,[],.75);
  expect(trial.targets[0].progress).toBeCloseTo(.5);
  s.player.x+=100;stepTrial(s,trial,[],dt);
  expect(trial.targets[0].progress).toBe(0);
  s.player.x=x;
  for(let i=1;i<45;i++)stepTrial(s,trial,[],dt);
  expect(trial.score).toBe(0);
  stepTrial(s,trial,[],dt);
  expect(trial.score).toBe(100);
  expect(s.combatRuntime.buffs[0].kind).toBe('protect');
  expect(hurtPlayer(s,10,'terrain',aggregateItems(s.items))).toBeCloseTo(5.5);
 });

 it('combines Power with one shard boost, renews it on pickup and expires it in combat',()=>{
  const {s,trial,def}=setup();
  spawnOpening(s,def);
  const enemy=s.enemies[0];
  const amount=()=>moveDamage(s,MOVES.tackle,enemy,1,aggregateItems([]),true).amount;
  const base=amount();
  s.powerBonus=1;
  expect(base).toBeCloseTo(amount()*1.25);
  s.powerBonus=1.25;
  for(let i=0;i<2;i++){
   const {x,y}=trial.targets[0];Object.assign(s.player,{x,y});
   stepTrial(s,trial,[],dt);
   expect(amount()).toBeCloseTo(base*1.25);
   for(let frame=0;frame<80;frame++)tick(s,dt,{x:0,y:0});
  }
  expect(amount()).toBeCloseTo(base*1.25);
  for(let frame=0;frame<41;frame++)tick(s,dt,{x:0,y:0});
  expect(amount()).toBeCloseTo(base);
 });

 it('applies one perk to the run without modifying shared species, even after evolution',()=>{
  const speed=POKEMON.bulbasaur.speed;
  const {s,trial}=setup(0,'swift');
  expect(s.pokemon.speed).toBeCloseTo(speed*1.2);
  expect(POKEMON.bulbasaur.speed).toBe(speed);
  evolveTo(s,'ivysaur');
  scheduleTrial(s,trial);scheduleTrial(s,trial);
  expect(s.pokemon.speed).toBeCloseTo(POKEMON.ivysaur.speed*1.2);
  const power=setup(0,'power').s,guard=setup(0,'guard').s;
  expect(power.powerBonus).toBe(1.25);
  expect(guard.hp).toBe(Math.round(power.hp*1.5));
  expect(guard.maxHp).toBe(guard.hp);
  expect(guard.powerBonus).toBe(1);
 });

 it('counts KO and elite rewards once and only grants a finish bonus if alive',()=>{
  for(const alive of [false,true]){
   const {s,trial}=setup();
   s.time=45;const events:string[]=[];
   stepTrial(s,trial,events,dt);
   expect(events).toContain('trial-elite');
   expect(s.enemies.filter(e=>e.elite)).toHaveLength(1);
   s.time=TRIAL_SECONDS;
   if(!alive)s.hp=0;
   for(let i=0;i<2;i++)stepTrial(s,trial,['enemy-defeated','elite-defeated'],dt);
   expect(trial.score).toBe(120+(alive?SURVIVAL_BONUS:0));
   expect(trial.finished).toBe(true);
   expect(s.bossSpawned).toBe(false);
  }
 });

 it('plays a full three-minute course with normal simulation and controls',()=>{
  const {s,trial,def}=setup(0,'swift');
  spawnOpening(s,def);
  for(let i=0;i<=TRIAL_SECONDS*30&&!trial.finished;i++){
   scheduleTrial(s,trial);
   const d=(p:{x:number;y:number})=>Math.hypot(p.x-s.player.x,p.y-s.player.y);
   const target=[...trial.targets].sort((a,b)=>d(a)-d(b))[0];
   const input=target&&d(target)>10?{x:target.x-s.player.x,y:target.y-s.player.y}:{x:0,y:0};
   const events=tick(s,dt,input);
   stepTrial(s,trial,events,dt);
   for(const event of events)if(event==='level-up'){
    const options=upgradeOptions(s);
    if(options.length)applyUpgrade(s,options.find(o=>o.kind==='move')??options[0]);
   }
  }
  expect(s.hp).toBeGreaterThan(0);
  expect(s.time).toBeGreaterThanOrEqual(TRIAL_SECONDS);
  expect(s.bossSpawned).toBe(false);
  expect(trial.collected).toBeGreaterThan(20);
  expect(trial.finished).toBe(true);
 },15_000);
});
