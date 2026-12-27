import type {MoveDef,PokemonType,RankEffect} from '../content';
import type {MoveCombatProfile} from '../moveCombat';
import type {ProjectileProfile} from '../playerProjectiles';
import type {MoveVfxProfile,VfxMotion} from '../moveVfx';

/**
 * v0.9.0 shared Kanto move library. One row defines a move once: its registry entry, combat profile,
 * projectile profile (when it is a real simulated projectile) and visual profile. Species access lives
 * in kantoFamilies.ts, never here. Moves that already exist in content.ts or bulbasaurMoves.ts are not
 * redefined; the content validation test rejects duplicates.
 */
type Pattern=MoveCombatProfile['pattern'];
interface Extra {
 /** true: straight simulated projectile; 'lob': arcing explosive; or explicit overrides. */
 proj?:true|'lob'|Partial<ProjectileProfile>;
 vfx?:Partial<MoveVfxProfile>;
 /** Deals its listed power regardless of attack and defense stats. */
 fixed?:true;
 ranks?:RankEffect[];
}
type Row=[id:string,name:string,type:PokemonType,damageClass:MoveDef['damageClass'],power:number,cooldown:number,range:number,description:string,profile:MoveCombatProfile,extra?:Extra];

const direct:RankEffect[]=[{},{damage:1.15},{count:2},{cooldown:.88},{damage:1.2,range:1.15}];
const area:RankEffect[]=[{},{damage:1.15},{area:1.2},{cooldown:.9},{damage:1.2,count:3}];
const support:RankEffect[]=[{duration:1},{duration:1.15},{cooldown:.9},{range:1.15},{duration:1.3}];
const piercing:RankEffect[]=[{pierce:2},{range:1.15,pierce:3},{damage:1.2},{cooldown:.85},{pierce:5,damage:1.2}];
const volley=(n:number):RankEffect[]=>[{count:n},{count:n+1},{damage:1.15},{cooldown:.85},{count:n+3,range:1.15}];

const KIND:Record<Pattern,MoveDef['kind']>={single:'slash',line:'sweep',radial:'spin',multishot:'spread',homing:'projectile',explosion:'projectile',cyclone:'spin',columns:'sweep',charge:'charge',drain:'drain',cloud:'cloud',beam:'piercing',support:'cloud',chain:'projectile',cone:'sweep'};
/** Effect sheet and tint per type; the second entry is used for melee strikes. */
const TYPE_FX:Record<PokemonType,{asset:string;melee:string;tint?:number;meleeTint?:number}>={
 Normal:{asset:'star',melee:'impact',meleeTint:0xf4ead0},Fire:{asset:'fire',melee:'slash',meleeTint:0xff9a4a},Water:{asset:'water',melee:'slash',meleeTint:0x7fd2ff},
 Electric:{asset:'bolt',melee:'slash',meleeTint:0xffe066},Grass:{asset:'leaf',melee:'slash',meleeTint:0x9be07a},Ice:{asset:'ice',melee:'slash',meleeTint:0xbdeeff},
 Fighting:{asset:'impact',melee:'impact',tint:0xffb48a,meleeTint:0xffb48a},Poison:{asset:'poison',melee:'slash',meleeTint:0xc88cf0},Ground:{asset:'ground',melee:'ground'},
 Flying:{asset:'gust',melee:'slash',meleeTint:0xdff3f8},Psychic:{asset:'psy',melee:'slash',meleeTint:0xf5a6e0},Bug:{asset:'seed',melee:'slash',tint:0xcfe86a,meleeTint:0xcfe86a},
 Rock:{asset:'rock',melee:'rock'},Ghost:{asset:'ghost',melee:'slash',meleeTint:0xa98ae0},Dragon:{asset:'dragonEnergy',melee:'slash',meleeTint:0xb89cff},
 Dark:{asset:'ghost',melee:'slash',tint:0x8a7a9a,meleeTint:0x7c6f8c},Steel:{asset:'star',melee:'slash',tint:0xd6e6f2,meleeTint:0xd6e6f2},Fairy:{asset:'star',melee:'slash',tint:0xffb6e0,meleeTint:0xffc4e6},
};
const MOTION:Record<Pattern,VfxMotion>={single:'slash',line:'sweep',radial:'burst',multishot:'travel',homing:'travel',explosion:'travel',cyclone:'orbit',columns:'roots',charge:'burst',drain:'drain',cloud:'cloud',beam:'beam',support:'aura',chain:'travel',cone:'sweep'};

export function build(row:Row){
 const [id,name,type,damageClass,power,cooldown,range,description,profile,extra={}]=row,pattern=profile.pattern;
 const isProjectile=!!extra.proj||pattern==='homing'||pattern==='multishot'||pattern==='explosion';
 const ranks=extra.ranks??(damageClass==='Status'?support:pattern==='multishot'?volley(profile.strikes??3):pattern==='beam'||(pattern==='line'&&isProjectile)?piercing:['radial','explosion','cyclone','columns','cone'].includes(pattern)?area:direct);
 const move:MoveDef={id,name,type,damageClass,kind:extra.fixed?'fixed':pattern==='line'&&isProjectile?'piercing':KIND[pattern],power,cooldown,range,description,ranks:ranks.map(rank=>({...rank})),...(profile.effect==='poison'||profile.effect==='burn'||profile.effect==='slow'||profile.effect==='seeded'?{status:profile.effect}:{})};
 let projectile:ProjectileProfile|undefined;
 if(isProjectile){
  const base:ProjectileProfile=extra.proj==='lob'?{speed:360,radius:9,trajectory:'lobbed',arcHeight:66,detonates:true,knockback:14}
   :pattern==='homing'?{speed:440,radius:6,guidance:'homing',turnRate:7}
   :pattern==='multishot'?{speed:640,radius:4,volleySpacing:.04}
   :pattern==='explosion'?{speed:430,radius:9,detonates:true,knockback:12}
   :{speed:600,radius:6};
  projectile={...base,...(typeof extra.proj==='object'?extra.proj:{})};
 }
 const palette=TYPE_FX[type],melee=pattern==='single'||pattern==='charge'||(pattern==='line'&&!isProjectile)||pattern==='cone'&&damageClass==='Physical';
 const asset=pattern==='beam'?'beam':pattern==='support'?'aura':pattern==='drain'?'drain':pattern==='columns'&&type==='Grass'?'root':melee?palette.melee:palette.asset;
 const tint=pattern==='beam'||pattern==='support'||pattern==='drain'?TYPE_TINT[type]:melee?palette.meleeTint:palette.tint;
 const size=pattern==='support'?100:pattern==='radial'||pattern==='cyclone'?Math.min(230,Math.max(90,range*.75)):pattern==='beam'?Math.min(130,60+power*.7):pattern==='columns'?100:pattern==='cloud'?80:pattern==='explosion'?Math.min(84,44+power*.5):melee?Math.min(130,62+power*.9):Math.min(60,30+power*.5);
 const count=pattern==='cyclone'?8:pattern==='radial'?5:pattern==='cloud'?4:pattern==='columns'?4:pattern==='multishot'?profile.strikes??3:pattern==='chain'?profile.targets??3:pattern==='single'||pattern==='cone'?2:1;
 const duration=pattern==='cloud'?1.2:pattern==='cyclone'?1:pattern==='beam'?.8:pattern==='support'?.9:pattern==='radial'?.6:pattern==='columns'?.8:.45;
 const vfx:MoveVfxProfile={asset,motion:MOTION[pattern],size,duration,count,...(tint!==undefined?{tint}:{}),...(pattern==='columns'||pattern==='chain'?{anchor:'target' as const}:{}),...(pattern==='cyclone'?{spin:9}:{}),...(isProjectile&&pattern!=='multishot'?{impact:palette.asset}:{}),...extra.vfx};
 return{move,profile,projectile,vfx};
}
/** Flat tints for beams, auras and drains, which use shared neutral sheets. */
export const TYPE_TINT:Record<PokemonType,number>={Normal:0xf4ead0,Fire:0xff9a4a,Water:0x7fd2ff,Electric:0xffe066,Grass:0x9be07a,Ice:0xbdeeff,Fighting:0xffb48a,Poison:0xc88cf0,Ground:0xe0c080,Flying:0xdff3f8,Psychic:0xf5a6e0,Bug:0xcfe86a,Rock:0xcdb894,Ghost:0xa98ae0,Dragon:0xb89cff,Dark:0x8a7a9a,Steel:0xd6e6f2,Fairy:0xffc4e6};

const ROWS:Row[]=[
 // ---- Normal -------------------------------------------------------------------------------------
 ['pound','Pound','Normal','Physical',16,.6,66,'A quick, plain strike on the nearest foe.',{pattern:'single',targets:1}],
 ['quickAttack','Quick Attack','Normal','Physical',16,.5,120,'A darting strike that carries the user a short way forward.',{pattern:'charge',targets:2,radius:20,advance:34}],
 ['furySwipes','Fury Swipes','Normal','Physical',9,.7,74,'Several rapid claw swipes rake the closest foes.',{pattern:'single',targets:2,strikes:3},{ranks:volley(3)}],
 ['furyAttack','Fury Attack','Normal','Physical',10,.75,84,'Repeated jabs strike along a short line.',{pattern:'line',targets:3,radius:18}],
 ['hyperFang','Hyper Fang','Normal','Physical',34,.9,70,'Huge front teeth bite one foe for heavy damage.',{pattern:'single',targets:1}],
 ['superFang','Super Fang','Normal','Physical',30,2.4,76,'A gnawing bite that deals more damage to large foes.',{pattern:'single',targets:1,sizeBonus:1.2}],
 ['slam','Slam','Normal','Physical',30,1.1,120,'A long tail or body sweeps a line of foes.',{pattern:'line',targets:4,radius:26}],
 ['headbutt','Headbutt','Normal','Physical',30,1.2,96,'A lowered-head charge that can briefly stop its target.',{pattern:'charge',targets:3,radius:24,advance:30,effect:'rooted',duration:.8}],
 ['hornAttack','Horn Attack','Normal','Physical',26,.85,96,'A horn thrust through a narrow line.',{pattern:'line',targets:3,radius:16}],
 ['stomp','Stomp','Normal','Physical',28,1.5,105,'A heavy stamp shakes foes standing close by.',{pattern:'radial',targets:8,effect:'slow',duration:1.5}],
 ['megaPunch','Mega Punch','Normal','Physical',38,1.3,78,'A committed punch with real weight behind it.',{pattern:'single',targets:1}],
 ['megaKick','Mega Kick','Normal','Physical',52,2.3,96,'A slow, very strong kick along a short line.',{pattern:'line',targets:2,radius:24}],
 ['cometPunch','Comet Punch','Normal','Physical',8,.8,78,'A flurry of punches lands on the nearest foes.',{pattern:'single',targets:2,strikes:4},{ranks:volley(4)}],
 ['dizzyPunch','Dizzy Punch','Normal','Physical',30,1.3,80,'A rhythmic punch that can leave a foe confused.',{pattern:'single',targets:2,effect:'confusion',duration:2.5}],
 ['doubleEdge','Double-Edge','Normal','Physical',54,2.2,130,'A reckless charge. The user takes a little recoil.',{pattern:'charge',targets:5,radius:32,advance:52,recoil:.02}],
 ['skullBash','Skull Bash','Normal','Physical',62,3.4,170,'The user tucks in, then launches a heavy charge.',{pattern:'charge',targets:6,radius:34,advance:70,chargeSeconds:.6,support:'protect',strength:.2,duration:.6}],
 ['strength','Strength','Normal','Physical',36,1.6,110,'A shove with great force that throws foes back.',{pattern:'charge',targets:4,radius:30,advance:18}],
 ['slashMove','Slash','Normal','Physical',34,.95,92,'A wide claw arc across nearby foes.',{pattern:'cone',targets:4,radius:42}],
 ['wrap','Wrap','Normal','Physical',14,1.6,110,'The user binds a foe in place for a moment.',{pattern:'line',targets:2,radius:20,effect:'rooted',duration:2}],
 ['swift','Swift','Normal','Special',15,.9,330,'Star-shaped rays that always curve onto their targets.',{pattern:'homing',targets:3},{proj:{speed:520,radius:6,guidance:'homing',turnRate:10},vfx:{spin:8}}],
 ['triAttack','Tri Attack','Normal','Special',22,1.5,320,'Three shots fan out; each can burn its target.',{pattern:'multishot',targets:3,strikes:3,effect:'burn',duration:3}],
 ['hyperBeam','Hyper Beam','Normal','Special',96,7,640,'A devastating beam. The user needs a moment to recover.',{pattern:'beam',targets:24,radius:42,chargeSeconds:.7,recoverySeconds:1.4},{ranks:[{pierce:8},{damage:1.15},{pierce:10},{cooldown:.9},{damage:1.2,pierce:12}]}],
 ['eggBomb','Egg Bomb','Normal','Physical',44,2.3,300,'A large egg is lobbed and bursts on landing.',{pattern:'explosion',radius:62,targets:12},{proj:'lob'}],
 ['barrage','Barrage','Normal','Physical',14,1.4,280,'Round objects are lobbed in quick succession.',{pattern:'explosion',radius:34,targets:5},{proj:{speed:400,radius:7,trajectory:'lobbed',arcHeight:50,detonates:true},ranks:volley(2)}],
 ['spikeCannon','Spike Cannon','Normal','Physical',11,.8,300,'A burst of sharp spikes.',{pattern:'multishot',targets:3,strikes:3}],
 ['payDay','Pay Day','Normal','Physical',14,.9,290,'Thrown coins strike several foes.',{pattern:'multishot',targets:3,strikes:3},{vfx:{tint:0xffd866}}],
 ['selfDestruct','Self-Destruct','Normal','Physical',110,9,220,'A huge blast all around. The user is hurt by it.',{pattern:'radial',targets:24,recoil:.12},{vfx:{asset:'fire',size:230}}],
 ['explosion','Explosion','Normal','Physical',150,12,260,'An enormous blast all around. The user is badly hurt by it.',{pattern:'radial',targets:24,recoil:.18},{vfx:{asset:'fire',size:230}}],
 ['sing','Sing','Normal','Status',0,7,150,'A soothing song puts ordinary foes to sleep. Bosses resist.',{pattern:'cloud',effect:'sleep',duration:2.5,targets:12}],
 ['lovelyKiss','Lovely Kiss','Normal','Status',0,7,170,'A startling kiss sends nearby foes to sleep.',{pattern:'cloud',effect:'sleep',duration:3,targets:8}],
 ['screech','Screech','Normal','Status',0,6,170,'A piercing cry sharply lowers nearby foes\' defenses.',{pattern:'cloud',effect:'defenseBreak',duration:4,targets:16}],
 ['leer','Leer','Normal','Status',0,6,170,'An intimidating stare leaves nearby foes exposed.',{pattern:'cloud',effect:'exposed',duration:4,targets:16}],
 ['tailWhip','Tail Whip','Normal','Status',0,6,150,'A wagging tail lowers the guard of nearby foes.',{pattern:'cloud',effect:'defenseBreak',duration:3.5,targets:12}],
 ['glare','Glare','Normal','Status',0,7,190,'A frightening stare paralyzes foes in front of the user.',{pattern:'cloud',effect:'paralysis',duration:4,targets:10}],
 ['supersonic','Supersonic','Normal','Status',0,6,200,'Odd sound waves confuse nearby foes so they wander off.',{pattern:'cloud',effect:'confusion',duration:3,targets:10}],
 ['softBoiled','Soft-Boiled','Normal','Status',0,9,110,'Restores a good amount of HP.',{pattern:'support',healFlat:22}],
 ['recover','Recover','Normal','Status',0,9,110,'Restores HP by regenerating cells.',{pattern:'support',healFlat:18}],
 ['rest','Rest','Psychic','Status',0,14,110,'A deep rest restores a lot of HP, then leaves the user sluggish.',{pattern:'support',healFlat:40,recoverySeconds:2}],
 ['harden','Harden','Normal','Status',0,7,100,'The body stiffens to soften incoming damage.',{pattern:'support',support:'protect',strength:.3,duration:1.6}],
 ['defenseCurl','Defense Curl','Normal','Status',0,7,100,'The user curls up to soften incoming damage.',{pattern:'support',support:'protect',strength:.3,duration:1.6}],
 ['withdraw','Withdraw','Water','Status',0,7,100,'The user pulls into its shell to soften incoming damage.',{pattern:'support',support:'protect',strength:.34,duration:1.6}],
 ['minimize','Minimize','Normal','Status',0,9,100,'The user shrinks, taking less damage for a while.',{pattern:'support',support:'protect',strength:.26,duration:2.6}],
 ['focusEnergy','Focus Energy','Normal','Status',0,10,100,'Deep focus raises all move damage for a short time.',{pattern:'support',support:'growth',strength:.14,duration:4}],
 ['sharpen','Sharpen','Normal','Status',0,10,100,'Edges are sharpened to raise Physical damage.',{pattern:'support',support:'swordsDance',strength:.2,duration:3.5}],
 ['conversion','Conversion','Normal','Status',0,11,100,'The user recompiles itself, raising all move damage.',{pattern:'support',support:'growth',strength:.16,duration:4.5}],
 ['metronome','Metronome','Normal','Status',0,2.6,300,'Waggles a finger and uses one random move from the library.',{pattern:'support'}],
 ['transform','Transform','Normal','Status',0,6,260,'Copies the nearest foe and uses that species\' own signature move at this rank.',{pattern:'support'}],
 // ---- Fire ---------------------------------------------------------------------------------------
 ['flamethrower','Flamethrower','Fire','Special',34,1.15,320,'A stream of fire scorches a line of foes and can burn.',{pattern:'line',targets:5,radius:22,effect:'burn',duration:3},{proj:{speed:560,radius:8}}],
 ['fireBlast','Fire Blast','Fire','Special',68,3.4,340,'A huge star of fire bursts on impact and burns.',{pattern:'explosion',radius:78,targets:16,effect:'burn',duration:4},{proj:{speed:400,radius:11,detonates:true,knockback:16}}],
 ['fireSpin','Fire Spin','Fire','Special',16,3,170,'A ring of flame burns around the user for a while.',{pattern:'cyclone',targets:14,terrain:'storm',duration:3,effect:'burn'}],
 ['firePunch','Fire Punch','Fire','Physical',32,1,84,'A burning punch that can leave a burn.',{pattern:'single',targets:2,effect:'burn',duration:3}],
 ['flameWheel','Flame Wheel','Fire','Physical',30,1.2,120,'The user rolls forward wrapped in fire.',{pattern:'charge',targets:4,radius:28,advance:42,effect:'burn',duration:3}],
 ['heatWave','Heat Wave','Fire','Special',44,3,220,'Hot breath washes over everything nearby.',{pattern:'radial',targets:20,effect:'burn',duration:3}],
 ['willOWisp','Will-O-Wisp','Fire','Status',0,4.5,280,'Ghostly flames seek out foes and burn them.',{pattern:'homing',targets:4,effect:'burn',duration:6}],
 ['fireFang','Fire Fang','Fire','Physical',30,.95,74,'A bite with flame-cloaked fangs.',{pattern:'single',targets:1,effect:'burn',duration:3}],
 ['flareBlitz','Flare Blitz','Fire','Physical',62,2.6,150,'A blazing full-body charge with some recoil.',{pattern:'charge',targets:6,radius:34,advance:60,recoil:.02,effect:'burn',duration:3}],
 ['blastBurn','Blast Burn','Fire','Special',98,9,340,'Rare ultimate: pillars of fire erupt, then the user must recover.',{pattern:'columns',targets:18,radius:80,chargeSeconds:.6,recoverySeconds:1.2,effect:'burn',duration:4},{vfx:{asset:'fire',size:170}}],
 // ---- Water --------------------------------------------------------------------------------------
 ['waterPulse','Water Pulse','Water','Special',30,1.1,320,'A pulsing ring of water that can confuse what it hits.',{pattern:'explosion',radius:44,targets:8,effect:'confusion',duration:2},{proj:{speed:440,radius:9,detonates:true,knockback:10}}],
 ['surf','Surf','Water','Special',52,3,240,'A great wave rolls outward in every direction.',{pattern:'radial',targets:24}],
 ['bubbleBeam','Bubble Beam','Water','Special',14,.85,300,'A fast stream of bubbles that slows what it hits.',{pattern:'multishot',targets:3,strikes:4,effect:'slow',duration:2},{vfx:{asset:'bubble'}}],
 ['whirlpool','Whirlpool','Water','Special',14,5,150,'A whirlpool forms where the user stands and traps foes.',{pattern:'cyclone',targets:14,terrain:'hazard',duration:4,effect:'rooted'}],
 ['hydroCannon','Hydro Cannon','Water','Special',100,9,640,'Rare ultimate: a cannon blast of water, then a recovery.',{pattern:'beam',targets:24,radius:44,chargeSeconds:.6,recoverySeconds:1.3},{ranks:[{pierce:8},{damage:1.15},{pierce:10},{cooldown:.9},{damage:1.2,pierce:12}]}],
 ['rainDance','Rain Dance','Water','Status',0,10,150,'Summons rain that strengthens Water moves.',{pattern:'support',support:'rain',strength:.14,duration:5}],
 ['waterSpout','Water Spout','Water','Special',60,3.6,300,'Fusion: geysers erupt beneath many foes.',{pattern:'columns',targets:12,radius:48},{vfx:{asset:'water',size:120}}],
 ['muddyWater','Muddy Water','Water','Special',56,3.4,250,'Fusion: a murky wave that leaves foes dealing less damage.',{pattern:'radial',targets:24,effect:'weaken',duration:4},{vfx:{tint:0xb8a070}}],
 ['aquaRing','Aqua Ring','Water','Status',0,9,120,'A veil of water steadily restores HP.',{pattern:'support',terrain:'grass',duration:6,healFlat:6}],
 ['lifeDew','Life Dew','Water','Status',0,10,130,'Fusion: healing water restores HP and softens damage.',{pattern:'support',support:'ingrain',strength:.13,terrain:'roots',duration:7,healFlat:12}],
 ['aquaJet','Aqua Jet','Water','Physical',22,.6,130,'A very fast lunge inside a jet of water.',{pattern:'charge',targets:3,radius:22,advance:44}],
 ['aquaTail','Aqua Tail','Water','Physical',40,1.4,130,'A tail like a breaking wave sweeps a line.',{pattern:'line',targets:5,radius:30}],
 ['waterfall','Waterfall','Water','Physical',40,1.5,130,'A charge with the force of a waterfall.',{pattern:'charge',targets:4,radius:30,advance:48}],
 ['crabhammer','Crabhammer','Water','Physical',50,1.6,84,'A heavy pincer blow on one foe.',{pattern:'single',targets:1,effect:'defenseBreak',duration:2}],
 ['clamp','Clamp','Water','Physical',18,1.6,90,'The shell clamps shut on a foe and holds it.',{pattern:'single',targets:1,effect:'rooted',duration:2.5}],
 ['scald','Scald','Water','Special',34,1.3,300,'Boiling water that can burn.',{pattern:'line',targets:4,radius:20,effect:'burn',duration:3},{proj:true}],
 ['brine','Brine','Water','Special',30,1.2,300,'Salt water that is stronger against large foes.',{pattern:'line',targets:3,radius:18,sizeBonus:.8},{proj:true}],
 ['waterShuriken','Water Shuriken','Water','Special',12,.7,300,'Thin discs of water thrown in a quick fan.',{pattern:'multishot',targets:3,strikes:3}],
 // ---- Electric -----------------------------------------------------------------------------------
 ['thunderShock','Thunder Shock','Electric','Special',18,.75,260,'A jolt that jumps between a few close foes.',{pattern:'chain',targets:2,effect:'paralysis',duration:1.5}],
 ['thunderbolt','Thunderbolt','Electric','Special',34,1.15,300,'A strong bolt that arcs from foe to foe.',{pattern:'chain',targets:4,effect:'paralysis',duration:2}],
 ['thunder','Thunder','Electric','Special',64,3.4,340,'Lightning strikes down on several foes at once.',{pattern:'columns',targets:8,radius:44,effect:'paralysis',duration:2.5},{vfx:{asset:'bolt',size:120}}],
 ['thunderWave','Thunder Wave','Electric','Status',0,6,190,'A weak pulse that paralyzes nearby foes.',{pattern:'cloud',effect:'paralysis',duration:5,targets:14}],
 ['spark','Spark','Electric','Physical',28,1,116,'An electrically charged tackle.',{pattern:'charge',targets:3,radius:26,advance:36,effect:'paralysis',duration:1.5}],
 ['thunderPunch','Thunder Punch','Electric','Physical',32,1,84,'An electrified punch that can paralyze.',{pattern:'single',targets:2,effect:'paralysis',duration:2}],
 ['discharge','Discharge','Electric','Special',42,2.8,210,'Electricity bursts out in every direction.',{pattern:'radial',targets:20,effect:'paralysis',duration:2}],
 ['electroBall','Electro Ball','Electric','Special',30,1.2,320,'A ball of electricity that seeks its target.',{pattern:'homing',targets:2},{vfx:{asset:'psy',tint:0xffe066}}],
 ['chargeBeam','Charge Beam','Electric','Special',26,1.1,320,'A thin beam; landing it raises Special damage briefly.',{pattern:'line',targets:4,radius:16,support:'calmMind',strength:.08,duration:3},{proj:true}],
 ['zapCannon','Zap Cannon','Electric','Special',84,6,340,'A slow, enormous orb that paralyzes everything it bursts on.',{pattern:'explosion',radius:84,targets:16,effect:'paralysis',duration:4},{proj:{speed:300,radius:12,detonates:true,knockback:18},vfx:{asset:'psy',tint:0xffe066,size:84}}],
 ['voltTackle','Volt Tackle','Electric','Physical',60,2.6,150,'A full-speed electric charge with some recoil.',{pattern:'charge',targets:6,radius:32,advance:60,recoil:.02,effect:'paralysis',duration:2}],
 ['agility','Agility','Psychic','Status',0,9,100,'The body relaxes and movement speed rises.',{pattern:'support',support:'trailblaze',strength:.2,duration:5}],
 // ---- Ice ----------------------------------------------------------------------------------------
 ['iceBeam','Ice Beam','Ice','Special',38,1.5,340,'A freezing beam that can stop foes solid.',{pattern:'line',targets:5,radius:18,effect:'freeze',duration:1.6},{proj:{speed:640,radius:6}}],
 ['blizzard','Blizzard','Ice','Special',58,3.6,250,'A howling snowstorm surrounds the user.',{pattern:'cyclone',targets:24,terrain:'storm',duration:3,effect:'freeze'}],
 ['icePunch','Ice Punch','Ice','Physical',32,1,84,'An icy punch that can freeze.',{pattern:'single',targets:2,effect:'freeze',duration:1.2}],
 ['auroraBeam','Aurora Beam','Ice','Special',30,1.2,320,'A rainbow beam that weakens what it hits.',{pattern:'line',targets:4,radius:18,effect:'weaken',duration:3},{proj:true}],
 ['powderSnow','Powder Snow','Ice','Special',16,1.3,190,'A gust of snow that slows foes in front of the user.',{pattern:'cone',targets:6,radius:50,effect:'slow',duration:3}],
 ['iceShard','Ice Shard','Ice','Physical',12,.6,290,'Quick chunks of ice.',{pattern:'multishot',targets:3,strikes:3}],
 ['icyWind','Icy Wind','Ice','Special',24,1.6,220,'A chilling wind that slows a wide arc of foes.',{pattern:'cone',targets:10,radius:70,effect:'slow',duration:3}],
 ['iceSpinner','Ice Spinner','Ice','Physical',30,1.5,120,'A spinning strike sheathed in thin ice.',{pattern:'radial',targets:12,effect:'slow',duration:2},{ranks:[{count:2},{range:1.2,count:3},{damage:1.25},{cooldown:.8,count:4},{range:1.25,count:6}]}],
 ['mist','Mist','Ice','Status',0,9,110,'A white mist softens incoming damage.',{pattern:'support',support:'protect',strength:.28,duration:2.4}],
 ['sheerCold','Sheer Cold','Ice','Special',90,9,300,'Rare ultimate: absolute cold erupts under many foes.',{pattern:'columns',targets:16,radius:70,chargeSeconds:.6,effect:'freeze',duration:2.5},{vfx:{asset:'ice',size:150}}],
 // ---- Fighting -----------------------------------------------------------------------------------
 ['karateChop','Karate Chop','Fighting','Physical',26,.7,76,'A sharp chop on the nearest foe.',{pattern:'single',targets:1}],
 ['lowKick','Low Kick','Fighting','Physical',24,.9,84,'A sweeping kick that hurts large foes more.',{pattern:'single',targets:2,sizeBonus:1}],
 ['doubleKick','Double Kick','Fighting','Physical',16,.8,84,'Two fast kicks.',{pattern:'single',targets:2,strikes:2},{ranks:volley(2)}],
 ['machPunch','Mach Punch','Fighting','Physical',20,.45,104,'A punch thrown at blinding speed.',{pattern:'charge',targets:2,radius:20,advance:26}],
 ['submission','Submission','Fighting','Physical',44,1.7,96,'A reckless body throw with a little recoil.',{pattern:'charge',targets:3,radius:26,advance:26,recoil:.015}],
 ['seismicToss','Seismic Toss','Fighting','Physical',34,1.6,96,'A throw that always deals the same solid damage.',{pattern:'single',targets:1},{fixed:true}],
 ['brickBreak','Brick Break','Fighting','Physical',34,1.1,84,'A chop that breaks through defenses.',{pattern:'single',targets:2,effect:'defenseBreak',duration:3}],
 ['rollingKick','Rolling Kick','Fighting','Physical',30,1.1,96,'A spinning kick that hits all around.',{pattern:'radial',targets:8}],
 ['highJumpKick','High Jump Kick','Fighting','Physical',66,2.6,150,'A leaping knee strike. It costs the user a little HP.',{pattern:'charge',targets:4,radius:30,advance:64,recoil:.025}],
 ['crossChop','Cross Chop','Fighting','Physical',50,1.8,100,'Two crossing chops through nearby foes.',{pattern:'cone',targets:5,radius:44},{vfx:{motion:'cross'}}],
 ['dynamicPunch','Dynamic Punch','Fighting','Physical',58,3,96,'An all-out punch that bursts and confuses.',{pattern:'radial',targets:10,effect:'confusion',duration:3}],
 ['focusPunch','Focus Punch','Fighting','Physical',84,4.5,96,'The user focuses, then lands an enormous punch.',{pattern:'charge',targets:3,radius:28,advance:24,chargeSeconds:.8}],
 ['closeCombat','Close Combat','Fighting','Physical',20,2.4,90,'A storm of blows on everything in reach.',{pattern:'single',targets:4,strikes:5},{ranks:volley(5)}],
 ['counter','Counter','Fighting','Physical',34,3,110,'The user braces, then strikes back at everything close.',{pattern:'radial',targets:12,support:'protect',strength:.3,duration:.8}],
 ['bulkUp','Bulk Up','Fighting','Status',0,10,100,'Tensed muscles raise Physical damage.',{pattern:'support',support:'swordsDance',strength:.22,duration:4}],
 // ---- Poison -------------------------------------------------------------------------------------
 ['poisonSting','Poison Sting','Poison','Physical',10,.6,270,'Small barbs that poison.',{pattern:'multishot',targets:2,strikes:2,effect:'poison',duration:4}],
 ['acid','Acid','Poison','Special',22,1,270,'A spray of acid that eats at defenses.',{pattern:'line',targets:3,radius:20,effect:'defenseBreak',duration:3},{proj:true}],
 ['smog','Smog','Poison','Special',14,2.6,150,'Filthy gas hangs around the user and poisons.',{pattern:'cloud',effect:'poison',terrain:'poison',duration:4,targets:12}],
 ['sludge','Sludge','Poison','Special',34,1.7,290,'A lobbed glob of sludge that poisons where it lands.',{pattern:'explosion',radius:50,targets:8,effect:'poison',duration:4},{proj:'lob'}],
 ['poisonGas','Poison Gas','Poison','Status',0,5,170,'A cloud of poison gas.',{pattern:'cloud',effect:'poison',terrain:'poison',duration:5,targets:14}],
 ['toxicSpikes','Toxic Spikes','Poison','Status',0,8,170,'Poison spikes cover the ground where the user stands.',{pattern:'support',terrain:'poison',duration:8}],
 ['crossPoison','Cross Poison','Poison','Physical',40,1.3,96,'A crossing poison slash.',{pattern:'cone',targets:4,radius:40,effect:'poison',duration:4},{vfx:{motion:'cross'}}],
 ['gunkShot','Gunk Shot','Poison','Physical',76,5,320,'A lobbed mass of garbage that bursts and badly poisons.',{pattern:'explosion',radius:82,targets:16,effect:'toxic',duration:6},{proj:{speed:330,radius:12,trajectory:'lobbed',arcHeight:80,detonates:true,knockback:16}}],
 ['twineedle','Twineedle','Bug','Physical',16,.65,100,'Two needle jabs that can poison.',{pattern:'line',targets:2,radius:16,strikes:2,effect:'poison',duration:4}],
 ['acidArmor','Acid Armor','Poison','Status',0,8,100,'The body liquefies to soften incoming damage.',{pattern:'support',support:'protect',strength:.36,duration:1.8}],
 ['poisonFang','Poison Fang','Poison','Physical',26,.9,74,'A bite that badly poisons.',{pattern:'single',targets:1,effect:'toxic',duration:5}],
 // ---- Ground -------------------------------------------------------------------------------------
 ['mudSlap','Mud-Slap','Ground','Special',12,.8,260,'Flung mud that leaves foes dealing less damage.',{pattern:'multishot',targets:2,strikes:2,effect:'weaken',duration:3}],
 ['mudShot','Mud Shot','Ground','Special',16,.9,290,'Balls of mud that slow what they hit.',{pattern:'multishot',targets:3,strikes:3,effect:'slow',duration:2.5}],
 ['dig','Dig','Ground','Physical',52,2.6,200,'The user burrows, then bursts up under its target.',{pattern:'charge',targets:5,radius:34,advance:90,chargeSeconds:.5,support:'protect',strength:.5,duration:.5}],
 ['boneClub','Bone Club','Ground','Physical',30,.9,84,'A swing with a bone club.',{pattern:'single',targets:2}],
 ['bonemerang','Bonemerang','Ground','Physical',24,1.3,260,'A thrown bone that strikes on the way out and on the way back.',{pattern:'line',targets:4,radius:20,strikes:2}],
 ['boneRush','Bone Rush','Ground','Physical',14,1,110,'Several rapid strikes with a long bone.',{pattern:'line',targets:3,radius:20,strikes:3}],
 ['sandAttack','Sand Attack','Ground','Status',0,6,160,'Kicked-up sand leaves nearby foes dealing less damage.',{pattern:'cloud',effect:'weaken',duration:4,targets:14}],
 ['magnitude','Magnitude','Ground','Physical',44,2.8,210,'A ground tremor of varying strength.',{pattern:'radial',targets:20}],
 ['bulldoze','Bulldoze','Ground','Physical',34,2.2,190,'Stamping the ground slows everything nearby.',{pattern:'radial',targets:18,effect:'slow',duration:3}],
 ['sandTomb','Sand Tomb','Ground','Physical',14,5,150,'A pit of swirling sand traps foes where the user stood.',{pattern:'cyclone',targets:12,terrain:'hazard',duration:4,effect:'rooted'}],
 ['fissure','Fissure','Ground','Physical',92,9,300,'Rare ultimate: the ground splits open beneath many foes.',{pattern:'columns',targets:16,radius:70,chargeSeconds:.6},{vfx:{size:160}}],
 // ---- Flying -------------------------------------------------------------------------------------
 ['gust','Gust','Flying','Special',20,.9,200,'A gust of wind blows back a wide arc of foes.',{pattern:'cone',targets:6,radius:60}],
 ['peck','Peck','Flying','Physical',20,.6,76,'A sharp jab with a beak or horn.',{pattern:'single',targets:1}],
 ['wingAttack','Wing Attack','Flying','Physical',28,.95,110,'Broad wings sweep across nearby foes.',{pattern:'cone',targets:5,radius:50}],
 ['drillPeck','Drill Peck','Flying','Physical',16,1,110,'A spinning beak drills through a line.',{pattern:'line',targets:3,radius:18,strikes:3}],
 ['aerialAce','Aerial Ace','Flying','Physical',30,.8,150,'A blindingly fast pass that never misses.',{pattern:'charge',targets:3,radius:24,advance:54}],
 ['airSlash','Air Slash','Flying','Special',32,1.1,320,'A blade of air cuts through a line.',{pattern:'line',targets:4,radius:16},{proj:{speed:680,radius:6}}],
 ['airCutter','Air Cutter','Flying','Special',14,.8,290,'Several razor gusts.',{pattern:'multishot',targets:3,strikes:3}],
 ['hurricane','Hurricane','Flying','Special',56,3.6,250,'A violent storm wraps around the user and confuses.',{pattern:'cyclone',targets:24,terrain:'storm',duration:3,effect:'confusion'}],
 ['fly','Fly','Flying','Physical',56,3,230,'The user soars up out of reach, then dives.',{pattern:'charge',targets:5,radius:34,advance:110,chargeSeconds:.6,support:'protect',strength:.6,duration:.6}],
 ['skyAttack','Sky Attack','Flying','Physical',92,8,260,'Rare ultimate: a glowing dive that tears through everything.',{pattern:'charge',targets:12,radius:46,advance:140,chargeSeconds:.8}],
 ['braveBird','Brave Bird','Flying','Physical',62,2.6,170,'A low, reckless dive with some recoil.',{pattern:'charge',targets:6,radius:34,advance:80,recoil:.02}],
 ['featherDance','Feather Dance','Flying','Status',0,6,170,'A shower of down leaves nearby foes dealing less damage.',{pattern:'cloud',effect:'weaken',duration:5,targets:14}],
 ['whirlwind','Whirlwind','Flying','Special',10,3,200,'A strong wind throws nearby foes back.',{pattern:'radial',targets:24}],
 ['tailwind','Tailwind','Flying','Status',0,9,100,'A following wind raises movement speed.',{pattern:'support',support:'trailblaze',strength:.2,duration:5}],
 ['roost','Roost','Flying','Status',0,9,110,'The user lands and restores HP.',{pattern:'support',healFlat:18}],
 // ---- Psychic ------------------------------------------------------------------------------------
 ['confusion','Confusion','Psychic','Special',20,.85,290,'A weak telekinetic push that seeks a foe and may confuse it.',{pattern:'homing',targets:2,effect:'confusion',duration:2}],
 ['psybeam','Psybeam','Psychic','Special',30,1.1,320,'A peculiar ray that pierces a line and may confuse.',{pattern:'line',targets:4,radius:18,effect:'confusion',duration:2},{proj:true}],
 ['psychic','Psychic','Psychic','Special',48,2,320,'A strong telekinetic burst that lowers defenses.',{pattern:'explosion',radius:60,targets:12,effect:'defenseBreak',duration:3},{proj:{speed:460,radius:10,detonates:true,knockback:14}}],
 ['psywave','Psywave','Psychic','Special',26,1.1,300,'An odd wave that ignores the foe\'s defenses.',{pattern:'line',targets:3,radius:18},{proj:true,fixed:true}],
 ['psychoCut','Psycho Cut','Psychic','Physical',34,1,300,'A blade of psychic power cuts through a line.',{pattern:'line',targets:4,radius:16},{proj:{speed:660,radius:6}}],
 ['hypnosis','Hypnosis','Psychic','Status',0,7,170,'Hypnotic suggestion puts nearby foes to sleep.',{pattern:'cloud',effect:'sleep',duration:3,targets:8}],
 ['dreamEater','Dream Eater','Psychic','Special',48,2.2,280,'Fusion: eats the dreams of foes and restores HP.',{pattern:'drain',healRatio:.3,targets:4},{ranks:[{count:3},{damage:1.15},{count:4},{cooldown:.9},{count:5,damage:1.2}]}],
 ['teleport','Teleport','Psychic','Status',0,6,150,'The user phases out and is very hard to hurt for a moment.',{pattern:'support',support:'protect',strength:.6,duration:.8}],
 ['barrier','Barrier','Psychic','Status',0,8,100,'A sturdy wall softens incoming damage.',{pattern:'support',support:'protect',strength:.36,duration:1.8}],
 ['reflect','Reflect','Psychic','Status',0,10,110,'A wall of light softens damage for longer.',{pattern:'support',support:'protect',strength:.22,duration:4}],
 ['lightScreen','Light Screen','Psychic','Status',0,10,110,'A screen of light softens damage for longer.',{pattern:'support',support:'protect',strength:.22,duration:4}],
 ['kinesis','Kinesis','Psychic','Status',0,6,170,'A bent spoon distracts nearby foes so they deal less damage.',{pattern:'cloud',effect:'weaken',duration:4,targets:14}],
 ['meditate','Meditate','Psychic','Status',0,10,100,'Meditation raises Physical damage.',{pattern:'support',support:'swordsDance',strength:.2,duration:3.5}],
 ['calmMind','Calm Mind','Psychic','Status',0,10,100,'A quiet mind raises Special damage.',{pattern:'support',support:'calmMind',strength:.2,duration:4}],
 ['amnesia','Amnesia','Psychic','Status',0,10,100,'The user forgets its worries; Special damage rises sharply.',{pattern:'support',support:'calmMind',strength:.26,duration:3.5}],
 ['futureSight','Future Sight','Psychic','Special',70,5,340,'Psychic power strikes several foes a moment later.',{pattern:'columns',targets:10,radius:50,chargeSeconds:1},{vfx:{asset:'psy',size:120}}],
 ['psystrike','Psystrike','Psychic','Special',104,8,640,'Rare ultimate: a psychic wave made solid tears through a line.',{pattern:'beam',targets:24,radius:46,chargeSeconds:.5},{ranks:[{pierce:8},{damage:1.15},{pierce:10},{cooldown:.9},{damage:1.2,pierce:12}]}],
 // ---- Bug ----------------------------------------------------------------------------------------
 ['stringShot','String Shot','Bug','Status',0,1,250,'Sticky silk slows the foes it catches.',{pattern:'line',targets:3,radius:20,effect:'slow',duration:3}],
 ['infestation','Infestation','Bug','Special',18,1.4,250,'A swarm clings to foes, holding and hurting them.',{pattern:'line',targets:4,radius:24,effect:'seeded',duration:4}],
 ['bugBite','Bug Bite','Bug','Physical',26,.7,74,'A quick bite.',{pattern:'single',targets:1}],
 ['leechLife','Leech Life','Bug','Physical',26,1.3,110,'A draining bite that restores HP.',{pattern:'drain',healRatio:.25}],
 ['pinMissile','Pin Missile','Bug','Physical',11,.75,300,'A burst of sharp pins.',{pattern:'multishot',targets:3,strikes:4}],
 ['furyCutter','Fury Cutter','Bug','Physical',18,.5,80,'Very fast scythe cuts.',{pattern:'single',targets:2}],
 ['xScissor','X-Scissor','Bug','Physical',42,1.3,100,'Two crossing scythe slashes.',{pattern:'cone',targets:5,radius:44},{vfx:{motion:'cross'}}],
 ['signalBeam','Signal Beam','Bug','Special',32,1.2,320,'A strange beam of light that can confuse.',{pattern:'line',targets:4,radius:18,effect:'confusion',duration:2},{proj:true}],
 ['bugBuzz','Bug Buzz','Bug','Special',44,2.6,210,'A damaging buzz of vibrating wings spreads all around.',{pattern:'radial',targets:20,effect:'defenseBreak',duration:2}],
 ['silverWind','Silver Wind','Bug','Special',30,1.6,220,'Powdery scales blown on the wind.',{pattern:'cone',targets:8,radius:64}],
 ['megahorn','Megahorn','Bug','Physical',64,2.6,140,'A brutal horn charge.',{pattern:'charge',targets:5,radius:32,advance:54}],
 ['quiverDance','Quiver Dance','Bug','Status',0,10,100,'A mystic dance raises Special damage.',{pattern:'support',support:'calmMind',strength:.22,duration:4}],
 ['pollenPuff','Pollen Puff','Bug','Special',52,2.2,320,'Fusion: a pollen ball bursts on foes and restores a little HP.',{pattern:'explosion',radius:62,targets:12,healFlat:6},{proj:{speed:420,radius:10,detonates:true,knockback:12},vfx:{asset:'bloom',tint:0xfff0a0}}],
 ['stickyWeb','Sticky Web','Bug','Status',0,8,170,'A web on the ground poisons and hampers foes that cross it.',{pattern:'support',terrain:'poison',effect:'slow',duration:8}],
 // ---- Rock ---------------------------------------------------------------------------------------
 ['rockThrow','Rock Throw','Rock','Physical',26,1.1,290,'A thrown rock that lands with a thud.',{pattern:'explosion',radius:36,targets:5},{proj:{speed:400,radius:8,trajectory:'lobbed',arcHeight:54,detonates:true,knockback:14}}],
 ['rockBlast','Rock Blast','Rock','Physical',14,1,300,'Several rocks fired in a row.',{pattern:'multishot',targets:3,strikes:3},{proj:{speed:560,radius:6,volleySpacing:.07}}],
 ['rockSlide','Rock Slide','Rock','Physical',40,2.4,300,'Boulders drop on several foes.',{pattern:'columns',targets:6,radius:40},{vfx:{asset:'rock',size:110}}],
 ['rollout','Rollout','Rock','Physical',18,1.1,150,'The user rolls through a line again and again.',{pattern:'charge',targets:5,radius:28,advance:60,strikes:2}],
 ['rockTomb','Rock Tomb','Rock','Physical',30,1.6,290,'Lobbed boulders pin foes and slow them.',{pattern:'explosion',radius:46,targets:6,effect:'slow',duration:3},{proj:'lob'}],
 ['stoneEdge','Stone Edge','Rock','Physical',60,3,320,'Sharp stones stab up from the ground.',{pattern:'columns',targets:8,radius:40},{vfx:{asset:'rock',size:120}}],
 ['ancientPower','Ancient Power','Rock','Special',20,1.2,300,'Primeval rocks; landing them raises all move damage briefly.',{pattern:'multishot',targets:3,strikes:3,support:'growth',strength:.06,duration:3}],
 ['powerGem','Power Gem','Rock','Special',34,1.2,320,'A ray of light that sparkles like a gem and seeks its target.',{pattern:'homing',targets:2},{vfx:{asset:'star',tint:0xffc0a0}}],
 ['stealthRock','Stealth Rock','Rock','Status',0,8,170,'Pointed stones float around the user and hurt foes that close in.',{pattern:'support',terrain:'storm',duration:7}],
 ['sandstorm','Sandstorm','Rock','Special',10,8,190,'A sandstorm follows the user and scours foes.',{pattern:'cyclone',targets:16,terrain:'storm',duration:6}],
 ['rockPolish','Rock Polish','Rock','Status',0,9,100,'A polished body moves faster.',{pattern:'support',support:'trailblaze',strength:.22,duration:5}],
 // ---- Ghost --------------------------------------------------------------------------------------
 ['lick','Lick','Ghost','Physical',16,.7,78,'A long tongue that can paralyze.',{pattern:'single',targets:1,effect:'paralysis',duration:2.5}],
 ['nightShade','Night Shade','Ghost','Special',28,1.1,280,'A frightening mirage that always deals the same damage.',{pattern:'homing',targets:2},{fixed:true}],
 ['confuseRay','Confuse Ray','Ghost','Status',0,5,280,'A sinister ray seeks out foes and confuses them.',{pattern:'homing',targets:4,effect:'confusion',duration:4}],
 ['shadowBall','Shadow Ball','Ghost','Special',44,1.7,320,'A shadowy blob bursts and lowers defenses.',{pattern:'explosion',radius:56,targets:10,effect:'defenseBreak',duration:3}],
 ['shadowPunch','Shadow Punch','Ghost','Physical',30,.8,150,'A punch from the shadows that never misses.',{pattern:'charge',targets:2,radius:22,advance:34}],
 ['shadowClaw','Shadow Claw','Ghost','Physical',36,.95,90,'A sharp claw made of shadow.',{pattern:'cone',targets:4,radius:40}],
 ['shadowSneak','Shadow Sneak','Ghost','Physical',22,.55,140,'The user strikes from its own stretched shadow.',{pattern:'charge',targets:2,radius:20,advance:40}],
 ['hex','Hex','Ghost','Special',34,1.5,300,'A curse that hurts far more if the foe is poisoned.',{pattern:'explosion',radius:40,targets:6,poisonBonus:1.9}],
 ['curse','Curse','Ghost','Status',0,7,190,'A curse that eats away at nearby foes more and more.',{pattern:'cloud',effect:'toxic',duration:7,targets:10}],
 ['ominousWind','Ominous Wind','Ghost','Special',30,1.6,220,'A repulsive wind blows across a wide arc.',{pattern:'cone',targets:8,radius:64}],
 ['phantomForce','Phantom Force','Ghost','Physical',60,3,220,'The user vanishes, then strikes from nowhere.',{pattern:'charge',targets:5,radius:32,advance:100,chargeSeconds:.5,support:'protect',strength:.6,duration:.5}],
 // ---- Dragon -------------------------------------------------------------------------------------
 ['twister','Twister','Dragon','Special',24,2.4,170,'A vicious tornado spins around the user.',{pattern:'cyclone',targets:12,terrain:'storm',duration:2.5}],
 ['dragonBreath','Dragon Breath','Dragon','Special',30,1.2,220,'A mighty breath over an arc of foes that can paralyze.',{pattern:'cone',targets:6,radius:56,effect:'paralysis',duration:2}],
 ['dragonPulse','Dragon Pulse','Dragon','Special',44,1.6,340,'A shock wave from the mouth pierces a line.',{pattern:'line',targets:6,radius:22},{proj:{speed:600,radius:9}}],
 ['dragonTail','Dragon Tail','Dragon','Physical',36,1.4,130,'A tail swipe that throws foes back.',{pattern:'radial',targets:10}],
 ['dragonRush','Dragon Rush','Dragon','Physical',58,2.4,160,'A menacing full-body charge.',{pattern:'charge',targets:6,radius:34,advance:70}],
 ['outrage','Outrage','Dragon','Physical',30,3,150,'A rampage of blows on everything close, then a recovery.',{pattern:'single',targets:5,strikes:4,recoverySeconds:1.2},{ranks:volley(4)}],
 ['dragonDance','Dragon Dance','Dragon','Status',0,10,100,'A mystic dance raises Physical damage and speed.',{pattern:'support',support:'swordsDance',strength:.2,duration:4}],
 ['dracoMeteor','Draco Meteor','Dragon','Special',96,9,340,'Rare ultimate: comets fall on many foes, then a recovery.',{pattern:'columns',targets:18,radius:78,chargeSeconds:.6,recoverySeconds:1.4},{vfx:{asset:'dragonEnergy',size:170}}],
 // ---- Dark ---------------------------------------------------------------------------------------
 ['bite','Bite','Dark','Physical',24,.75,74,'A bite with sharp fangs that can make a foe hesitate.',{pattern:'single',targets:1,effect:'weaken',duration:2}],
 ['crunch','Crunch','Dark','Physical',40,1.2,78,'A crushing bite that lowers defenses.',{pattern:'single',targets:1,effect:'defenseBreak',duration:3}],
 ['pursuit','Pursuit','Dark','Physical',26,.8,150,'A chasing strike.',{pattern:'charge',targets:2,radius:22,advance:46}],
 ['feintAttack','Feint Attack','Dark','Physical',30,.9,150,'The user draws close, then strikes without fail.',{pattern:'charge',targets:2,radius:22,advance:40}],
 ['nightSlash','Night Slash','Dark','Physical',38,1,92,'A slash the instant an opening appears.',{pattern:'cone',targets:4,radius:42}],
 ['darkPulse','Dark Pulse','Dark','Special',44,2.6,210,'A horrible aura spreads out and makes foes hesitate.',{pattern:'radial',targets:20,effect:'weaken',duration:2.5}],
 ['suckerPunch','Sucker Punch','Dark','Physical',34,.7,120,'A strike that lands first.',{pattern:'charge',targets:2,radius:22,advance:30}],
 // ---- Steel --------------------------------------------------------------------------------------
 ['ironTail','Iron Tail','Steel','Physical',46,1.7,130,'A steel-hard tail sweep that lowers defenses.',{pattern:'line',targets:4,radius:30,effect:'defenseBreak',duration:3}],
 ['flashCannon','Flash Cannon','Steel','Special',44,1.6,340,'Gathered light is fired through a line.',{pattern:'line',targets:6,radius:20},{proj:{speed:640,radius:8}}],
 ['magnetBomb','Magnet Bomb','Steel','Physical',30,1.3,320,'Steel bombs that stick to their targets.',{pattern:'homing',targets:3},{vfx:{asset:'rock',tint:0xd6e6f2}}],
 ['mirrorShot','Mirror Shot','Steel','Special',16,.9,300,'Flashes of energy that leave foes dealing less damage.',{pattern:'multishot',targets:3,strikes:3,effect:'weaken',duration:2.5}],
 ['gyroBall','Gyro Ball','Steel','Physical',34,1.5,120,'A high-speed spin that hits harder than it looks.',{pattern:'radial',targets:12},{ranks:[{count:2},{range:1.2,count:3},{damage:1.25},{cooldown:.8,count:4},{range:1.25,count:6}]}],
 ['steelWing','Steel Wing','Steel','Physical',32,1,110,'Wings of steel sweep across nearby foes.',{pattern:'cone',targets:5,radius:50}],
 ['ironDefense','Iron Defense','Steel','Status',0,8,100,'The body hardens like iron.',{pattern:'support',support:'protect',strength:.38,duration:1.8}],
 ['sonicBoom','Sonic Boom','Normal','Special',22,1,300,'A shock wave that always deals the same damage.',{pattern:'line',targets:3,radius:20},{proj:{speed:700,radius:7},vfx:{asset:'gust'},fixed:true}],
 // ---- Fairy --------------------------------------------------------------------------------------
 ['fairyWind','Fairy Wind','Fairy','Special',20,.9,200,'A fairy wind across an arc of foes.',{pattern:'cone',targets:6,radius:56}],
 ['disarmingVoice','Disarming Voice','Fairy','Special',22,1.4,170,'A charming cry that never misses anything close.',{pattern:'radial',targets:12}],
 ['drainingKiss','Draining Kiss','Fairy','Special',26,1.4,220,'A kiss that steals HP.',{pattern:'drain',healRatio:.3}],
 ['dazzlingGleam','Dazzling Gleam','Fairy','Special',44,2.6,210,'A powerful flash strikes everything nearby.',{pattern:'radial',targets:20}],
 ['moonblast','Moonblast','Fairy','Special',54,2.2,330,'Borrowed moonlight bursts and leaves foes dealing less damage.',{pattern:'explosion',radius:60,targets:12,effect:'weaken',duration:3}],
 ['playRough','Play Rough','Fairy','Physical',44,1.4,90,'Rough play on the nearest foes.',{pattern:'single',targets:3}],
 ['moonlight','Moonlight','Fairy','Status',0,9,110,'Moonlight restores HP.',{pattern:'support',healFlat:18}],
 ['charm','Charm','Fairy','Status',0,6,170,'A charming look leaves nearby foes dealing much less damage.',{pattern:'cloud',effect:'weaken',duration:5,targets:14}],
 ['sweetKiss','Sweet Kiss','Fairy','Status',0,6,190,'An angelic kiss confuses nearby foes.',{pattern:'cloud',effect:'confusion',duration:3.5,targets:10}],
 // ---- Grass and others not in the Bulbasaur catalogue -------------------------------------------
 ['absorb','Absorb','Grass','Special',16,1.4,220,'A small draining attack.',{pattern:'drain',healRatio:.2}],
 ['stunSpore','Stun Spore','Grass','Status',0,6,150,'Paralyzing spores drift over nearby foes.',{pattern:'cloud',effect:'paralysis',duration:4,targets:12}],
 ['spore','Spore','Grass','Status',0,8,170,'Thick spores put a crowd to sleep.',{pattern:'cloud',effect:'sleep',duration:3.5,targets:16}],
 ['leafBlade','Leaf Blade','Grass','Physical',40,1.1,96,'A sharp-edged leaf slashes nearby foes.',{pattern:'cone',targets:4,radius:42}],
];
const BUILT=ROWS.map(build);
export const KANTO_MOVES:Record<string,MoveDef>=Object.fromEntries(BUILT.map(entry=>[entry.move.id,entry.move]));
export const KANTO_COMBAT_PROFILES:Record<string,MoveCombatProfile>=Object.fromEntries(BUILT.map(entry=>[entry.move.id,entry.profile]));
export const KANTO_PROJECTILE_PROFILES:Record<string,ProjectileProfile>=Object.fromEntries(BUILT.filter(entry=>entry.projectile).map(entry=>[entry.move.id,entry.projectile!]));
export const KANTO_VFX_PROFILES:Record<string,MoveVfxProfile>=Object.fromEntries(BUILT.map(entry=>[entry.move.id,entry.vfx]));
/** Damaging moves Metronome may call: ordinary attacks only, no ultimates, fusions or self-destructing moves. */
export const METRONOME_POOL:readonly string[]=BUILT.filter(({move,profile})=>move.damageClass!=='Status'&&move.cooldown<=3.6&&!profile.recoil&&!profile.chargeSeconds&&!/^Fusion|^Rare/.test(move.description)).map(({move})=>move.id);
