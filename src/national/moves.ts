import type {MoveDef,RankEffect} from '../content';
import type {EnemyDebuffKind,MoveCombatProfile} from '../moveCombat';
import type {BuffKind} from '../combatRuntime';
import type {MoveVfxProfile} from '../moveVfx';
import type {ProjectileProfile} from '../playerProjectiles';
import {build} from '../data/kantoMoves';
import {NEW_MOVES,type MoveRow} from './moveData';

/** Turn-based metadata drives real-time archetypes. The Kanto builder supplies the same
 * hit shapes, flight rules, type palettes and five-rank progression as the campaign. */
type Extra=NonNullable<Parameters<typeof build>[0][9]>;
type Pattern=MoveCombatProfile['pattern'];
const round=(n:number)=>Math.round(n*20)/20;
// Higher PP translates to a shorter cooldown. Missing PP stays neutral.
const cadence=(m:MoveRow)=>1+Math.max(-.12,Math.min(.1,(15-(m.pp||15))*.006));

// Keys are PokeAPI meta ailment IDs. Effects with no turn-based equivalent use
// the closest crowd-control status understood by the real-time enemy simulation.
const ailments:Record<number,EnemyDebuffKind>={
 1:'paralysis',2:'sleep',3:'freeze',4:'burn',5:'poison',6:'confusion',7:'confusion',
 8:'rooted',9:'toxic',12:'weaken',13:'worried',14:'sleep',15:'exposed',17:'exposed',
 18:'seeded',19:'weaken',20:'toxic',24:'worried',42:'slow',
};
const debuff:Record<number,EnemyDebuffKind>={2:'weaken',3:'defenseBreak',4:'weaken',5:'defenseBreak',6:'slow',7:'worried',8:'exposed'};
const buff:Record<number,BuffKind>={2:'swordsDance',3:'protect',4:'calmMind',5:'protect',6:'trailblaze',7:'growth',8:'protect'};
const debuffText:Record<EnemyDebuffKind,string>={
 paralysis:'paralyzes',sleep:'sedates',freeze:'freezes',burn:'burns',poison:'poisons',confusion:'confuses',
 rooted:'roots',toxic:'badly poisons',slow:'slows',weaken:'weakens',worried:'distracts',exposed:'exposes',
 defenseBreak:'breaks the guard of',seeded:'saps HP from',
};
const buffText:Partial<Record<BuffKind,string>>={growth:'damage',helpingHand:'damage',swordsDance:'physical power',calmMind:'special power',protect:'damage resistance',trailblaze:'speed',rain:'Water damage',sunlight:'Fire and Grass damage'};

function status(m:MoveRow){
 const {id,name,type,damageClass}=m;
 const make=(description:string,profile:MoveCombatProfile,cooldown:number,range:number)=>{
  const ranks:RankEffect[]=[{statusChance:1},{duration:1.15},{cooldown:.85},{duration:1.3},{cooldown:.85}];
  if(!profile.duration)for(const i of [1,3])ranks[i]={cooldown:.92};
  return build([id,name,type,damageClass,0,round(cooldown*cadence(m)),range,description,profile,{ranks}]);
 };
 const aura=(kind:BuffKind,strength=.2,duration=4)=>
  make(`Raises ${buffText[kind]} for ${duration}s.`,{pattern:'support',support:kind,strength,duration},8-Math.max(0,m.priority)*.35,135);
 const cloud=(effect:EnemyDebuffKind,duration=4)=>
  make(`A wave that ${debuffText[effect]} nearby foes for ${duration}s.`,{pattern:'cloud',effect,duration,targets:12},5.5,185);
 const field=(description:string,terrain:MoveCombatProfile['terrain'],effect?:EnemyDebuffKind)=>
  make(description,{pattern:'support',terrain,effect,duration:6},9,180);

 switch(id){
  case 'mimic':case 'mirrorMove':case 'sketch':case 'rolePlay':case 'meFirst':case 'copycat':case 'doodle':
   return make('Copies the nearest foe’s starting attack. Falls back to a quick strike.',{pattern:'support',call:'foe'},3.6,290);
  case 'assist':case 'sleepTalk':case 'instruct':case 'naturePower':
   return make('Repeats another equipped attack, or strikes if none is available.',{pattern:'support',call:'equipped'},4.8,280);
  case 'happyHour':case 'celebrate':case 'snatch':
   return make('Attracts nearby XP and raises movement speed.',{pattern:'support',attractXp:true,support:'trailblaze',strength:.14,duration:3},8,id==='happyHour'?320:245);
  case 'bestow':case 'holdHands':case 'dragonCheer':return aura('helpingHand',.18,4);
  case 'powerTrick':case 'powerShift':return aura('swordsDance',.25,4);
  case 'powerSwap':return cloud('weaken',5);
  case 'defog':case 'courtChange':case 'haze':case 'tidyUp':case 'shadowShed':
   return make('Sweeps away nearby hostile shots and weakens enemies.',{pattern:'cloud',clearShots:true,effect:'weaken',duration:3,targets:14},7,220);
  case 'healBell':case 'refresh':case 'aromatherapy':case 'lunarBlessing':case 'takeHeart':case 'jungleHealing':case 'purify':
   return make('Cures poison and slow, then restores HP.',{pattern:'support',cleanse:true,healFlat:14},9,120);
  case 'wish':case 'lunarDance':case 'healingWish':case 'recycle':case 'teatime':case 'revivalBlessing':case 'stuffCheeks':
   return make('Restores HP and leaves a patch of healing ground.',{pattern:'support',healFlat:12,terrain:'grass',duration:6},11,140);
  case 'painSplit':case 'strengthSap':
   return make('Saps nearby foes, restoring HP and weakening their attacks.',{pattern:'cloud',effect:'weaken',healFlat:14,duration:4,targets:8},7,165);
  case 'spikes':return field('A bed of spikes damages foes that cross it.','hazard');
  case 'electricTerrain':case 'ionDeluge':return field('A charged field damages and paralyzes enemies.','hazard','paralysis');
  case 'psychicTerrain':return field('A psychic field damages and confuses enemies.','hazard','confusion');
  case 'mistyTerrain':return field('A patch of mist steadily heals you while inside.','grass');
  case 'hail':case 'snowscape':case 'chillyReception':return field('An icy squall follows you, damaging and slowing foes.','storm','slow');
  case 'shadowSky':case 'destinyBond':case 'grudge':return field('Dark energy follows you, searing and exposing nearby foes.','storm','exposed');
  case 'spikyShield':case 'banefulBunker':case 'burningBulwark':case 'silkTrap':
   return make('A brief guard retaliates with a damaging field.',{pattern:'support',support:'protect',strength:.38,duration:3,
    terrain:'hazard',effect:id==='burningBulwark'?'burn':id==='banefulBunker'?'poison':'rooted'},8,145);
  case 'spiderWeb':case 'block':case 'meanLook':case 'fairyLock':case 'octolock':case 'shadowHold':case 'imprison':case 'telekinesis':
   return cloud('rooted',2.5);
  case 'trickRoom':case 'gravity':case 'quash':case 'shadowMist':case 'roar':return cloud('slow',4);
  case 'wonderRoom':case 'shadowDown':case 'corrosiveGas':case 'gastroAcid':case 'guardSplit':case 'guardSwap':case 'spicyExtract':
   return cloud('defenseBreak',5);
  case 'trick':case 'switcheroo':case 'heartSwap':case 'topsyTurvy':case 'psychoShift':case 'magicPowder':case 'entrainment':case 'shadowPanic':
   return cloud('confusion',3);
  case 'lockOn':case 'mindReader':case 'laserFocus':case 'spotlight':case 'soak':case 'powder':case 'simpleBeam':case 'electrify':
  case 'trickOrTreat':case 'forestsCurse':return cloud('exposed',5);
  case 'spite':case 'taunt':case 'encore':case 'magicRoom':case 'followMe':case 'ragePowder':case 'skillSwap':case 'powerSplit':
   return cloud('weaken',4);
  case 'wideGuard':case 'quickGuard':case 'craftyShield':case 'matBlock':case 'magicCoat':case 'kingsShield':case 'maxGuard':
   return make('Clears nearby enemy shots and guards against damage.',{pattern:'support',support:'protect',strength:.42,duration:2,clearShots:true},7,190);
  case 'batonPass':case 'allySwitch':case 'afterYou':case 'magnetRise':case 'speedSwap':case 'shedTail':case 'splash':case 'shiftGear':
   return aura('trailblaze',.23,4);
  case 'safeguard':case 'luckyChant':case 'mudSport':case 'waterSport':case 'detect':case 'endure':case 'substitute':case 'camouflage':
  case 'shelter':case 'reflectType':case 'obstruct':case 'auroraVeil':case 'conversion2':return aura('protect',.35,3);
  case 'shellSmash':case 'bellyDrum':case 'victoryDance':case 'filletAway':case 'extremeEvoboost':case 'clangorousSoul':case 'noRetreat':
   return aura('growth',.34,4);
 }
 if(m.category===3)return make('Restores HP, with extra recovery in sunlight.',{pattern:'support',healFlat:Math.max(12,Math.round(m.healing*.4))},9,120);
 const effect=ailments[m.ailment]??(m.change<0?debuff[m.stat]:undefined);
 if(effect)return cloud(effect,effect==='sleep'?2.5:effect==='toxic'?6:4);
 if(m.change>0&&buff[m.stat])return aura(buff[m.stat],.14+.05*Math.min(3,m.change));
 return aura('growth',.16,5);
}

// Recent releases and Shadow moves are missing some or all of move_meta.
// Keep overrides by stable move ID so a later data refresh stays deterministic.
const secondary:Record<string,EnemyDebuffKind>={
 direClaw:'poison',springtideStorm:'weaken',bleakwindStorm:'slow',wildboltStorm:'paralysis',sandsearStorm:'burn',
 barbBarrage:'poison',bitterMalice:'weaken',tripleArrows:'defenseBreak',infernalParade:'burn',axeKick:'confusion',
 luminaCrash:'defenseBreak',saltCure:'toxic',mortalSpin:'poison',pounce:'slow',chillingWater:'weaken',
 blazingTorque:'burn',wickedTorque:'sleep',noxiousTorque:'poison',combatTorque:'paralysis',magicalTorque:'confusion',
 matchaGotcha:'burn',syrupBomb:'slow',alluringVoice:'confusion',psychicNoise:'worried',upperHand:'rooted',malignantChain:'toxic',
 shadowBolt:'paralysis',shadowChill:'freeze',shadowFire:'burn',maxFlutterby:'weaken',maxStrike:'slow',maxPhantasm:'defenseBreak',
 maxWyrmwind:'weaken',maxDarkness:'defenseBreak',maxLightning:'paralysis',maxHailstorm:'slow',maxMindstorm:'confusion',
 gMaxDepletion:'weaken',gMaxGravitas:'slow',gMaxTartness:'exposed',gMaxMeltdown:'worried',gMaxFoamBurst:'slow',
 gMaxDrumSolo:'defenseBreak',gMaxFireball:'burn',gMaxHydrosnipe:'exposed',gMaxOneBlow:'defenseBreak',gMaxRapidFlow:'slow',
};
const bonuses:Record<string,BuffKind>={
 psyshieldBash:'protect',mysticalPower:'calmMind',esperWing:'trailblaze',orderUp:'growth',torchSong:'calmMind',
 aquaStep:'trailblaze',electroShot:'calmMind',maxFlare:'sunlight',maxKnuckle:'swordsDance',maxOoze:'calmMind',
 maxGeyser:'rain',maxAirstream:'trailblaze',maxQuake:'protect',maxSteelspike:'protect',maxStarfall:'protect',
 gMaxChiStrike:'swordsDance',gMaxResonance:'protect',
};
const attacks:Record<Exclude<Pattern,'support'|'cloud'>,string>={
 single:'Strikes the closest foe',line:'Cuts through a line of foes',radial:'Blasts nearby foes',
 multishot:'Launches a volley',homing:'Fires seeking shots',explosion:'Detonates on impact',
 cyclone:'Sweeps a circle around you',columns:'Strikes several positions',charge:'Rushes through foes',
 drain:'Siphons HP from foes',beam:'Pierces foes in a beam',chain:'Jumps between foes',cone:'Sweeps a wide arc',
};

function statusName(effect:EnemyDebuffKind){
 return ({defenseBreak:'reduced defense',rooted:'immobilization',toxic:'severe poison',weaken:'weakened attacks',exposed:'vulnerability',worried:'distraction',seeded:'HP drain'} as Partial<Record<EnemyDebuffKind,string>>)[effect]??effect;
}

function attack(m:MoveRow){
 const {id,name,type,damageClass}=m;
 const physical=damageClass==='Physical',max=id.startsWith('max')||id.startsWith('gMax');
 const ultimate=max||(m.number>=622&&m.pp===1);
 const ohko=m.category===9;
 // Variable-power and instant-KO moves cannot bypass the survival boss health budget.
 const raw=ohko?170:ultimate?Math.max(155,m.power):m.power||85;
 const multi=m.minHits>1?Math.ceil((m.minHits+m.maxHits)/2):({populationBomb:6,tripleDive:3,tripleArrows:3,twinBeam:2,tachyonCutter:2} as Record<string,number>)[id]??1;
 const base=Math.min(114,Math.max(9,Math.round(raw*.52)));
 const power=multi>1?Math.max(7,Math.round(base*.82)):base;
 const drain=m.drain>0||id==='bitterBlade'||id==='matchaGotcha';
 const wide=[6,9,11,12,14].includes(m.target);
 const speed=m.priority>0?.72:m.accuracy>0&&m.accuracy<85?1.12:1;
 const cooldown=round((.38+power*.024)*speed*cadence(m));
 let range:number,cd:number,profile:MoveCombatProfile;
 const extra:Extra={};
 if(ultimate){
  range=physical?230:350;cd=6;
  profile={pattern:physical?'radial':'columns',targets:18,radius:84};
 }else if(ohko){
  range=170;cd=4.8;profile={pattern:'line',targets:2,radius:24,sizeBonus:.6,chargeSeconds:.45};
 }else if(drain){
  range=physical?124:264;cd=cooldown*1.25;profile={pattern:'drain',targets:physical?2:3,healRatio:Math.min(.4,(m.drain||50)/180)};
 }else if(multi>1){
  const melee=physical&&/kick|slap|thrust|chop|axel|wingbeat|hit|bash|swipes|strikes|dive/i.test(id);
  range=melee?110:320;cd=Math.max(1.1,cooldown*multi*.78);
  profile=melee?{pattern:'single',strikes:multi,targets:1}:{pattern:'multishot',strikes:multi,targets:multi};
 }else if(/beam|cannon|blastBurn|solarBlade|prismaticLaser|nihilLight|aquaCutter|hyperDrill/i.test(id)){
  range=390;cd=cooldown*1.4;profile={pattern:'beam',radius:16+(raw>120?9:0)};
  if(raw>120||id==='meteorBeam')profile.chargeSeconds=.55;
 }else if(/storm|tornado|vortex|spin|whirl|ragingFury|mortalSpin/i.test(id)){
  range=180;cd=cooldown*1.75;profile={pattern:'cyclone',targets:13,terrain:'storm',duration:2.8};
 }else if(/arrows|waves|blades|eruption|doomDesire|avalanche|makeItRain|starstorm|glacialLance/i.test(id)){
  range=316;cd=cooldown*1.8;profile={pattern:'columns',targets:9,radius:52};
  if(id==='doomDesire')profile.chargeSeconds=.65;
 }else if(wide||/voice|boomburst|uproar|song|explode|discharge|explosion|mindBlown|round|rageFist|steelRoller/i.test(id)){
  range=physical?153:213;cd=cooldown*1.8;profile={pattern:'radial',targets:14};
 }else if(/bomb|shot|ball|flare|spitUp|fling|rockWrecker|present|leafage/i.test(id)){
  range=330;cd=cooldown*1.35;profile={pattern:'explosion',targets:8,radius:40+Math.round(raw*.24)};
  if(/bomb|fling|present|rockWrecker/i.test(id))extra.proj='lob';
 }else if(physical){
  if(m.priority>0||/rush|turn|charge|speed|dive|bounce|slide|pounce|gigaImpact|crash|lunge|tackle|blitz|collision|highHorsepower/i.test(id)){
   range=150;cd=cooldown*.95;profile={pattern:'charge',advance:32,radius:20,targets:3};
  }else if(/claw|cut|edge|blade|axe|cleave|slash|sword|sweep|tail|hammer|smash|swing|wing/i.test(id)){
   range=118;cd=cooldown*1.08;profile={pattern:'cone',radius:38,targets:5};
  }else if(/drill|lance|anchor|shackle|hook|press|thorn|bind|strike/i.test(id)){
   range=148;cd=cooldown;profile={pattern:'line',radius:22,targets:4};
  }else{
   range=96;cd=cooldown*.77;profile={pattern:'single',targets:2};
  }
 }else if(type==='Electric'||/pulse|glare|judgment|noise/i.test(id)){
  range=280;cd=cooldown*1.2;profile={pattern:'chain',targets:4};
 }else if(/fire|water|wind|flame|steam|blast|light|wave|mist|smog|chill/i.test(id)){
  range=322;cd=cooldown*1.12;profile={pattern:'line'};extra.proj={speed:575,radius:7,knockback:10};
 }else{
  range=316;cd=cooldown;profile={pattern:'homing',targets:2};
 }

 const sideEffect=secondary[id]??ailments[m.ailment]??(m.category===6?debuff[m.stat]:undefined);
 const effect=sideEffect??(m.flinch?'rooted':undefined);
 if(effect){
  profile.effect=effect;
  profile.duration=effect==='rooted'||effect==='freeze'?.95:effect==='sleep'?1.4:3.5;
 }
 const boost=bonuses[id]??(m.change>0?buff[m.stat]:undefined);
 if(boost){profile.support=boost;profile.strength=.15;profile.duration??=2.4;}
 if(m.drain<0||m.healing<0||/waveCrash|chloroblast|shadowRush|shadowEnd|headlongRush|glaiveRush|mindBlown|steelBeam|finalGambit/i.test(id)){
  profile.recoil=Math.min(.09,Math.max(.018,Math.abs(m.drain||m.healing||30)/820));
 }
 if(m.change<0&&m.category===7&&m.stat===4)profile.recoverySeconds=1.4;
 if(/hardPress|crushGrip|wringOut|heatCrash|heavySlam|ruination|guardianOfAlola|naturesMadness|endeavor|shadowHalf/.test(id))profile.sizeBonus=.55;
 if(id==='barbBarrage'||id==='venoshock')profile.poisonBonus=1.75;
 if(id==='maxOvergrowth'||id==='gMaxReplenish')Object.assign(profile,{terrain:'grass',duration:4});
 if(['maxRockfall','ceaselessEdge','stoneAxe','gMaxStonesurge','gMaxVolcalith','gMaxSteelsurge','gMaxVineLash','gMaxCannonade','gMaxWildfire'].includes(id)){
  profile.terrain='hazard';profile.duration=4;
 }
 if(id==='gMaxFinale')profile.healFlat=16;
 if(id==='gMaxGoldRush')profile.attractXp=true;
 if(id==='gMaxSweetness'||id==='mortalSpin')profile.cleanse=true;
 if(id==='gMaxWindRage'||id==='iceSpinner')profile.clearShots=true;
 if(id==='flail'||id==='reversal'||id==='rageFist')profile.desperation=true;
 const chance=m.chance||m.flinch||(max?100:60);
 const info=[
  attacks[profile.pattern as keyof typeof attacks],
  effect?chance+'% chance of '+statusName(effect):'',
  boost?'raises '+buffText[boost]:'',profile.recoil?'costs HP':'',profile.sizeBonus?'stronger against large foes':'',
  profile.desperation?'stronger at low HP':'',profile.poisonBonus?'extra damage against poison':'',
  profile.terrain==='hazard'?'leaves a damaging field':'',profile.terrain==='grass'?'leaves healing ground':'',
  profile.healFlat?'restores HP':'',profile.cleanse?'cleanses ailments':'',profile.clearShots?'clears nearby shots':'',profile.attractXp?'attracts XP':'',
 ].filter(Boolean);
 const result=build([id,name,type,damageClass,power,round(cd),range,info.join(', ')+'.',profile,extra]);
 if(effect)result.move.ranks[0].statusChance=chance/100;
 return result;
}

const built=NEW_MOVES.map(move=>move.damageClass==='Status'?status(move):attack(move));
export const NATIONAL_MOVES:Record<string,MoveDef>=Object.fromEntries(built.map(entry=>[entry.move.id,entry.move]));
export const NATIONAL_COMBAT_PROFILES:Record<string,MoveCombatProfile>=Object.fromEntries(built.map(entry=>[entry.move.id,entry.profile]));
export const NATIONAL_PROJECTILE_PROFILES:Record<string,ProjectileProfile>=Object.fromEntries(built.filter(entry=>entry.projectile).map(entry=>[entry.move.id,entry.projectile!]));
export const NATIONAL_VFX_PROFILES:Record<string,MoveVfxProfile>=Object.fromEntries(built.map(entry=>[entry.move.id,entry.vfx]));
