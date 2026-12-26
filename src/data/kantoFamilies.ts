/**
 * v0.9.0 playable Kanto families. Access to moves lives here; the moves themselves are defined once in
 * the shared registries (content.ts, bulbasaurMoves.ts, kantoMoves.ts).
 *
 * signature  the starter slot's move at each stage. It transforms on evolution; repeating a move keeps it.
 * pool       moves any stage can draft (subject to TMs and lineage rules).
 * final      extra moves only the last stage can draft.
 * gains      a move granted on evolving into that species (equipped if a slot is free).
 * chains     ordinary upgrades: the earlier stage at Rank 5 can become the next stage in the same slot.
 * fusions    [ingredient, ingredient, result]; both at Rank 5.
 */
export interface KantoFamily {
 base:string;stages:readonly string[];archetype:string;signature:readonly string[];pool:readonly string[];final?:readonly string[];
 gains?:Readonly<Record<string,string>>;chains?:readonly (readonly string[])[];fusions?:readonly (readonly [string,string,string])[];
 /** Branching families list every possible final form after the base. */
 branches?:readonly string[];
 /** The first move replaces the starter. The rest are specific to that branch's draft pool. */
 branchMoves?:Readonly<Record<string,readonly [string,...string[]]>>;
}
const w=(text:string)=>text.split(/\s+/).filter(Boolean);
type Options=Pick<KantoFamily,'gains'|'chains'|'fusions'|'branchMoves'>&{final?:string};
const family=(stages:string,archetype:string,signature:string,pool:string,options:Options={}):KantoFamily=>{
 const ids=w(stages),branches=options.branchMoves?Object.keys(options.branchMoves):undefined;
 return{base:ids[0],stages:ids,archetype,signature:w(signature),pool:w(pool),...options,branches,final:options.final?w(options.final):undefined};
};

export const KANTO_FAMILIES:readonly KantoFamily[]=[
 // The three original starters keep their v0.5.0 definitions in content.ts; these rows only widen Charmander and Squirtle.
 family('charmander charmeleon charizard','Aggressive fire damage that scales hard and feeds on burns.','scratch metalClaw dragonClaw',
  'ember dragonRage tackle fireFang fireSpin flameWheel willOWisp slashMove bite leer swordsDance protect',
  {final:'airSlash wingAttack heatWave flareBlitz dragonPulse blastBurn fly',chains:[['ember','flamethrower','fireBlast'],['fireFang','firePunch'],['flameWheel','flareBlitz']],fusions:[['fireSpin','heatWave','blastBurn']]}),
 family('squirtle wartortle blastoise','Defensive utility, water projectiles and battlefield control.','tackle waterGun hydroPump',
  'bubble rapidSpin withdraw bite aquaJet aquaTail whirlpool rainDance aquaRing mudShot protect tailWhip',
  {final:'skullBash flashCannon iceBeam',chains:[['waterGun','waterPulse','surf'],['bubble','bubbleBeam'],['rapidSpin','gyroBall'],['rapidSpin','iceSpinner'],['hydroPump','hydroCannon']],
   fusions:[['waterPulse','whirlpool','hydroPump'],['surf','rainDance','waterSpout'],['surf','mudShot','muddyWater'],['aquaRing','rainDance','lifeDew']]}),
 family('caterpie metapod butterfree','A fragile opening that turns into powders, sleep and strong special damage.','stringShot stringShot stringShot',
  'tackle bugBite protect stickyWeb',{final:'confusion psybeam psychic sleepPowder stunSpore poisonPowder bugBuzz quiverDance silverWind airSlash signalBeam whirlwind',
   gains:{metapod:'harden',butterfree:'gust'},chains:[['stringShot','infestation'],['confusion','psybeam']],fusions:[['sleepPowder','psychic','dreamEater'],['bugBuzz','quiverDance','pollenPuff']]}),
 family('weedle kakuna beedrill','Stacking poison, rapid jabs and piercing offense.','tackle tackle tackle',
  'poisonSting poisonPowder stringShot bugBite harden',{final:'twineedle furyAttack pinMissile poisonJab xScissor agility pursuit swordsDance toxicSpikes aerialAce drillPeck',
   gains:{kakuna:'harden'},chains:[['furyAttack','drillPeck'],['bugBite','xScissor']],fusions:[['pinMissile','toxicSpikes','crossPoison']]}),
 family('pidgey pidgeotto pidgeot','Mobility, wind and control of where the crowd stands.','gust gust airSlash',
  'tackle quickAttack sandAttack wingAttack whirlwind featherDance tailwind roost aerialAce airCutter',
  {final:'hurricane braveBird skyAttack fly steelWing',chains:[['wingAttack','aerialAce']],fusions:[['whirlwind','tailwind','hurricane']]}),
 family('rattata raticate','Fast, cheap bites that add up.','quickAttack hyperFang','tackle tailWhip bite pursuit focusEnergy furySwipes doubleEdge swordsDance screech',
  {chains:[['bite','crunch'],['pursuit','suckerPunch']],fusions:[['furySwipes','crunch','superFang']]}),
 family('spearow fearow','A relentless diving pecker.','peck drillPeck','furyAttack leer pursuit aerialAce agility quickAttack wingAttack roost fly braveBird focusEnergy',
  {chains:[['wingAttack','aerialAce','braveBird']]}),
 family('ekans arbok','Holds foes still, then poisons them.','wrap wrap','poisonSting leer bite glare acid screech poisonFang crunch gunkShot sludge toxicSpikes dig',
  {chains:[['poisonSting','poisonFang'],['acid','sludge','gunkShot'],['bite','crunch']],fusions:[['glare','poisonFang','crossPoison']]}),
 family('pikachu raichu','Rapid attacks, electricity that jumps between foes, and paralysis.','thunderShock thunderbolt',
  'quickAttack tailWhip thunderWave spark agility slam swift electroBall discharge thunder ironTail voltTackle',
  {chains:[['spark','voltTackle'],['electroBall','discharge']],fusions:[['thunderWave','discharge','thunder'],['voltTackle','agility','zapCannon']]}),
 family('sandshrew sandslash','A rolling defender that slashes and buries.','scratch slashMove','defenseCurl sandAttack poisonSting rollout furySwipes swift dig sandTomb bulldoze earthquake swordsDance sandstorm rapidSpin',
  {chains:[['rapidSpin','gyroBall'],['bulldoze','earthquake']],fusions:[['sandTomb','sandstorm','fissure']]}),
 family('nidoranF nidorina nidoqueen','A sturdy poison bruiser with wide ground attacks.','scratch bite slam','tailWhip doubleKick poisonSting furySwipes poisonFang toxicSpikes helpingHand crunch',
  {final:'earthPower sludgeBomb superFang bulldoze stomp',chains:[['poisonSting','poisonFang'],['bite','crunch'],['bulldoze','earthquake']],fusions:[['toxicSpikes','earthPower','sludgeWave']]}),
 family('nidoranM nidorino nidoking','A faster, sharper poison attacker built around its horn.','peck hornAttack megahorn','leer doubleKick poisonSting furyAttack focusEnergy poisonJab toxicSpikes',
  {final:'earthPower sludgeBomb megaKick bulldoze strength',chains:[['doubleKick','megaKick'],['poisonSting','poisonJab'],['bulldoze','earthquake']],fusions:[['poisonJab','earthPower','sludgeWave']]}),
 family('clefairy clefable','Unpredictable: Metronome, moonlight and odd special attacks.','pound pound','sing metronome defenseCurl minimize disarmingVoice moonlight charm sweetKiss cometPunch lightScreen calmMind bodySlam fairyWind',
  {final:'moonblast',chains:[['disarmingVoice','dazzlingGleam'],['cometPunch','megaPunch']],fusions:[['moonlight','dazzlingGleam','moonblast']]}),
 family('vulpix ninetales','Burns and curses many foes at once.','ember flamethrower','tailWhip quickAttack willOWisp confuseRay fireSpin hex heatWave fireBlast calmMind hypnosis darkPulse',
  {chains:[['flamethrower','fireBlast'],['confuseRay','hex']],fusions:[['willOWisp','hex','curse']]}),
 family('jigglypuff wigglytuff','Puts crowds to sleep, then hits them hard.','pound doubleEdge','sing defenseCurl disarmingVoice rollout bodySlam rest hyperBeam charm dazzlingGleam playRough sweetKiss',
  {chains:[['disarmingVoice','dazzlingGleam']],fusions:[['sing','rest','dreamEater']]}),
 family('zubat golbat','Draining bites and confusing sound.','leechLife leechLife','supersonic bite wingAttack confuseRay airCutter poisonFang screech airSlash crunch roost aerialAce',
  {chains:[['bite','crunch'],['airCutter','airSlash'],['wingAttack','aerialAce']]}),
 family('oddish gloom vileplume','Spores, drains and a carpet of status.','absorb absorb petalDance','poisonPowder stunSpore sleepPowder acid sweetScent growth toxic',
  {final:'sludgeBomb moonlight energyBall sunnyDay',chains:[['acid','sludge'],['absorb','megaDrain','gigaDrain']],fusions:[['energyBall','sunnyDay','solarBeam'],['stunSpore','sleepPowder','spore']]}),
 family('paras parasect','Mushroom spores and draining claws.','scratch slashMove','stunSpore poisonPowder leechLife furyCutter spore growth gigaDrain xScissor absorb crossPoison',
  {chains:[['absorb','megaDrain','gigaDrain'],['furyCutter','xScissor']]}),
 family('venonat venomoth','Scale powders and psychic beams.','tackle psybeam','confusion poisonPowder stunSpore sleepPowder leechLife signalBeam psychic bugBuzz quiverDance silverWind supersonic',
  {chains:[['leechLife','signalBeam']],fusions:[['sleepPowder','psychic','dreamEater'],['bugBuzz','quiverDance','pollenPuff']]}),
 family('diglett dugtrio','Burrows under the crowd and erupts.','scratch dig','sandAttack mudSlap magnitude bulldoze suckerPunch earthPower earthquake slashMove sandTomb fissure rockPolish',
  {chains:[['mudSlap','mudShot'],['bulldoze','earthquake']],fusions:[['magnitude','sandTomb','fissure']]}),
 family('meowth persian','Fast claws and coins.','scratch slashMove','payDay bite furySwipes screech feintAttack nightSlash swift focusEnergy powerGem quickAttack',
  {chains:[['feintAttack','nightSlash'],['bite','crunch']]}),
 family('psyduck golduck','Water bolts with a psychic headache.','scratch waterGun','tailWhip confusion furySwipes waterPulse psybeam screech aquaTail psychic hydroPump amnesia calmMind',
  {chains:[['confusion','psybeam'],['waterPulse','surf']],fusions:[['psychic','amnesia','futureSight']]}),
 family('mankey primeape','Furious close-range chains.','scratch karateChop','lowKick leer furySwipes focusEnergy seismicToss crossChop screech closeCombat megaPunch outrage bulkUp',
  {chains:[['karateChop','crossChop'],['furySwipes','closeCombat']]}),
 family('growlithe arcanine','A charging fire hound.','bite fireFang','ember leer flameWheel flamethrower crunch agility heatWave flareBlitz takeDown helpingHand',
  {chains:[['ember','flamethrower'],['flameWheel','flareBlitz'],['bite','crunch']]}),
 family('poliwag poliwhirl poliwrath','Bubbles and hypnosis that become heavy punches.','bubble bubbleBeam dynamicPunch','waterGun hypnosis bodySlam rainDance mudShot aquaRing',
  {final:'submission brickBreak waterfall bulkUp focusPunch',chains:[['waterGun','waterPulse','surf'],['mudShot','muddyWater']],fusions:[['hypnosis','bodySlam','dreamEater']]}),
 family('abra kadabra alakazam','Fragile and evasive at first, then overwhelming psychic power.','teleport confusion psychic','',
  {final:'psybeam psychoCut futureSight calmMind recover reflect kinesis shadowBall energyBall',gains:{kadabra:'kinesis'},chains:[['psybeam','psychoCut']],fusions:[['futureSight','calmMind','psystrike']]}),
 family('machop machoke machamp','Close-range physical power.','karateChop karateChop crossChop','lowKick leer focusEnergy seismicToss submission bulkUp brickBreak',
  {final:'dynamicPunch closeCombat strength rockSlide earthquake focusPunch',chains:[['lowKick','brickBreak'],['seismicToss','submission']],fusions:[['dynamicPunch','bulkUp','closeCombat']]}),
 family('bellsprout weepinbell victreebel','Vines, acid and a carnivorous finish.','vineWhip vineWhip leafBlade','growth wrap poisonPowder sleepPowder stunSpore acid sweetScent razorLeaf',
  {final:'sludgeBomb leafStorm gigaDrain swordsDance',chains:[['acid','sludge'],['razorLeaf','leafStorm']]}),
 family('tentacool tentacruel','Stings, binds and floods.','poisonSting acid','supersonic wrap bubbleBeam waterPulse toxicSpikes barrier screech hex sludgeWave surf hydroPump',
  {chains:[['waterPulse','surf']],fusions:[['toxicSpikes','surf','sludgeWave']]}),
 family('geodude graveler golem','Durable, with rock artillery and huge area blasts.','tackle rockThrow rockSlide','defenseCurl rollout mudSlap magnitude selfDestruct bulldoze rockPolish rockBlast',
  {final:'earthquake stoneEdge explosion stealthRock',chains:[['rockBlast','rockTomb'],['selfDestruct','explosion'],['bulldoze','earthquake']],fusions:[['rockTomb','stealthRock','stoneEdge']]}),
 family('ponyta rapidash','Speed and trampling fire.','ember flameWheel','tailWhip stomp fireSpin takeDown agility flamethrower megahorn flareBlitz fireBlast quickAttack',
  {chains:[['ember','flamethrower'],['flameWheel','flareBlitz']]}),
 family('slowpoke slowbro','Slow, very tough, and psychic.','tackle waterGun','confusion headbutt waterPulse psychic amnesia rest surf psybeam withdraw iceBeam',
  {chains:[['confusion','psybeam'],['waterPulse','surf']],fusions:[['amnesia','psychic','futureSight']]}),
 family('magnemite magneton','Steel bolts and locking fields.','thunderShock thunderbolt','supersonic sonicBoom thunderWave spark mirrorShot magnetBomb flashCannon discharge zapCannon screech lightScreen ironDefense',
  {chains:[['mirrorShot','flashCannon'],['spark','discharge']],fusions:[['thunderWave','discharge','zapCannon']]}),
 family('farfetchd','A duelist with a leek: precise slashes and swords dances.','peck','sandAttack leer furyAttack aerialAce swordsDance slashMove airCutter nightSlash airSlash braveBird agility leafBlade',
  {chains:[['furyAttack','slashMove','nightSlash'],['airCutter','airSlash']]}),
 family('doduo dodrio','Two or three beaks pecking at once.','peck drillPeck','quickAttack furyAttack pursuit agility triAttack aerialAce braveBird swordsDance roost',
  {chains:[['furyAttack','triAttack'],['aerialAce','braveBird']]}),
 family('seel dewgong','Icy breath and gentle recovery.','headbutt auroraBeam','icyWind aquaJet rest aquaRing iceShard waterfall iceBeam sheerCold surf powderSnow',
  {chains:[['powderSnow','icyWind','blizzard'],['iceShard','iceBeam']],fusions:[['iceBeam','blizzard','sheerCold']]}),
 family('grimer muk','A walking hazard: pools of sludge everywhere.','pound sludge','poisonGas harden minimize smog screech sludgeBomb acidArmor toxicSpikes gunkShot toxic',
  {chains:[['smog','poisonGas'],['sludge','sludgeBomb','gunkShot']],fusions:[['toxic','sludgeBomb','sludgeWave']]}),
 family('shellder cloyster','A shell that fires spikes and ice.','tackle spikeCannon','withdraw supersonic iceShard clamp auroraBeam iceBeam protect toxicSpikes hydroPump rapidSpin icyWind',
  {chains:[['iceShard','iceBeam'],['rapidSpin','iceSpinner']]}),
 family('gastly haunter gengar','Odd movement, curses and spectral attacks.','lick lick shadowPunch','hypnosis confuseRay nightShade curse smog hex ominousWind',
  {final:'shadowBall darkPulse sludgeBomb phantomForce willOWisp shadowSneak shadowClaw',chains:[['nightShade','shadowBall'],['smog','poisonGas']],fusions:[['hypnosis','hex','dreamEater']]}),
 family('onix','A huge, slow body that charges and drops rocks.','rockThrow','tackle harden wrap screech rockTomb slam dig rockSlide ironTail sandstorm stoneEdge stealthRock dragonBreath',
  {chains:[['rockTomb','rockSlide','stoneEdge']]}),
 family('drowzee hypno','Sleep first, then feed.','pound headbutt','hypnosis confusion meditate poisonGas psybeam psychic futureSight calmMind barrier',
  {chains:[['confusion','psybeam']],fusions:[['hypnosis','psychic','dreamEater']]}),
 family('krabby kingler','One enormous claw.','bubble crabhammer','leer harden mudShot stomp bubbleBeam clamp brine slam protect swordsDance xScissor',
  {chains:[['bubble','bubbleBeam'],['mudShot','muddyWater']]}),
 family('voltorb electrode','Very fast, and happy to blow itself up.','tackle spark','sonicBoom screech rollout chargeBeam swift selfDestruct lightScreen discharge thunderbolt electroBall',
  {chains:[['selfDestruct','explosion'],['spark','discharge']]}),
 family('exeggcute exeggutor','Egg barrages and heavy psychic power.','barrage eggBomb','hypnosis leechSeed confusion stunSpore sleepPowder poisonPowder psychic solarBeam sunnyDay energyBall stomp',
  {chains:[['confusion','psybeam']],fusions:[['energyBall','sunnyDay','solarBeam']]}),
 family('cubone marowak','A bone that goes out and comes back.','boneClub bonemerang','growl tailWhip headbutt leer focusEnergy boneRush doubleEdge bulldoze earthquake stoneEdge',
  {chains:[['headbutt','doubleEdge']]}),
 family('hitmonlee','Long, fast kicks.','doubleKick','meditate rollingKick focusEnergy brickBreak highJumpKick megaKick closeCombat feintAttack bulkUp',
  {chains:[['rollingKick','highJumpKick']]}),
 family('hitmonchan','A boxer with a punch for every element.','cometPunch','agility machPunch firePunch icePunch thunderPunch megaPunch focusPunch counter closeCombat bulkUp',
  {chains:[['machPunch','megaPunch','focusPunch']]}),
 family('lickitung','A long tongue that sweeps and paralyzes.','lick','supersonic defenseCurl stomp wrap slam screech rollout hyperBeam rest bulldoze',
  {chains:[['slam','bodySlam']]}),
 family('koffing weezing','Clouds of gas and reluctant explosions.','smog sludge','tackle poisonGas selfDestruct sludgeBomb toxic darkPulse willOWisp protect',
  {chains:[['smog','poisonGas'],['selfDestruct','explosion'],['sludge','sludgeBomb']],fusions:[['toxic','sludgeBomb','sludgeWave']]}),
 family('rhyhorn rhydon','An armoured charge that rarely stops.','hornAttack megahorn','tailWhip stomp furyAttack rockBlast takeDown bulldoze stoneEdge earthquake rockPolish dragonRush',
  {chains:[['rockBlast','rockSlide','stoneEdge'],['bulldoze','earthquake']]}),
 family('chansey','Enormous HP, healing and a thrown egg.','pound','softBoiled eggBomb defenseCurl sing doubleEdge minimize lightScreen helpingHand hyperBeam charm',
  {fusions:[['softBoiled','helpingHand','lifeDew']]}),
 family('tangela','A knot of vines that binds and drains.','vineWhip','absorb growth sleepPowder stunSpore poisonPowder megaDrain ancientPower gigaDrain powerWhip grassKnot wrap',
  {chains:[['absorb','megaDrain','gigaDrain'],['vineWhip','powerWhip']]}),
 family('kangaskhan','Relentless physical pressure.','cometPunch','leer bite tailWhip megaPunch dizzyPunch crunch doubleEdge outrage suckerPunch focusEnergy stomp',
  {chains:[['bite','crunch'],['megaPunch','dizzyPunch']]}),
 family('horsea seadra','A small, accurate water gun.','bubble waterGun','leer twister focusEnergy bubbleBeam agility dragonPulse hydroPump dragonDance rainDance iceBeam',
  {chains:[['bubble','bubbleBeam'],['twister','dragonPulse']]}),
 family('goldeen seaking','A horn that drills.','peck hornAttack','tailWhip supersonic waterPulse furyAttack waterfall aquaTail megahorn agility drillPeck',
  {chains:[['furyAttack','drillPeck'],['waterPulse','surf']]}),
 family('staryu starmie','Spinning gems, light and water.','tackle swift','harden waterGun rapidSpin recover psywave bubbleBeam powerGem lightScreen psychic hydroPump thunderbolt minimize waterShuriken',
  {chains:[['rapidSpin','gyroBall'],['waterGun','waterPulse','surf']]}),
 family('mrMime','Walls and screens first, then psychic pressure from behind them.','confusion','barrier reflect lightScreen psychic meditate dazzlingGleam calmMind teleport magicalLeaf charm doubleKick',
  {chains:[['confusion','psybeam']],fusions:[['psychic','calmMind','futureSight']]}),
 family('scyther','Blades at high speed.','quickAttack','leer focusEnergy pursuit agility wingAttack furyCutter slashMove swordsDance xScissor nightSlash airSlash aerialAce',
  {chains:[['furyCutter','xScissor'],['slashMove','nightSlash']]}),
 family('jynx','Ice, kisses and psychic song.','pound','lick lovelyKiss powderSnow icePunch confusion sing iceBeam psychic calmMind drainingKiss',
  {chains:[['powderSnow','icyWind','blizzard'],['confusion','psybeam']],fusions:[['lovelyKiss','psychic','dreamEater']]}),
 family('electabuzz','Fast electric fists.','quickAttack','leer thunderShock lowKick swift thunderWave thunderPunch lightScreen discharge thunderbolt thunder screech',
  {chains:[['thunderShock','thunderbolt']],fusions:[['thunderWave','discharge','thunder']]}),
 family('magmar','Fire fists and smog.','ember','leer smog feintAttack fireSpin firePunch confuseRay flamethrower sunnyDay fireBlast lowKick',
  {chains:[['ember','flamethrower','fireBlast']],fusions:[['fireSpin','sunnyDay','blastBurn']]}),
 family('pinsir','Horns that grab and crush.','wrap','focusEnergy seismicToss harden brickBreak xScissor submission swordsDance bugBite megahorn closeCombat',
  {chains:[['bugBite','xScissor'],['seismicToss','submission']]}),
 family('tauros','A stampede in one body.','tackle','tailWhip hornAttack pursuit rest takeDown strength doubleEdge bulldoze earthquake outrage stomp',
  {chains:[['tackle','takeDown','doubleEdge'],['bulldoze','earthquake']]}),
 family('magikarp gyarados','Almost helpless, then a rampaging sea dragon.','tackle bite','',
  {final:'dragonRage leer twister aquaTail crunch hydroPump dragonDance hurricane hyperBeam rainDance waterfall',gains:{gyarados:'dragonRage'},chains:[['bite','crunch']]}),
 family('lapras','A gentle, sturdy ferry with ice and song.','waterGun','sing mist iceShard bodySlam confuseRay rainDance waterPulse iceBeam hydroPump sheerCold surf',
  {chains:[['waterPulse','surf'],['iceShard','iceBeam']],fusions:[['iceBeam','mist','sheerCold']]}),
 family('ditto','Transformation: it fights with whatever it meets, so its build is ranks, items and positioning.','transform','pound recover protect helpingHand',{}),
 family('eevee','Flexible, with three evolutions to specialise into.','tackle','tailWhip sandAttack quickAttack bite swift helpingHand takeDown charm doubleEdge',
  {branchMoves:{
   vaporeon:['waterGun','scald','aquaRing','surf'],
   jolteon:['thunderShock','thunderWave','discharge','thunderbolt'],
   flareon:['fireFang','flameWheel','firePunch','flareBlitz'],
  },chains:[['bite','crunch']]}),
 family('porygon','A program that sharpens itself.','tackle','conversion sharpen psybeam agility recover magnetBomb signalBeam triAttack thunderWave discharge hyperBeam',
  {chains:[['psybeam','signalBeam']],fusions:[['thunderWave','discharge','zapCannon']]}),
 family('omanyte omastar','An ancient shell with spikes and brine.','waterGun spikeCannon','withdraw bite mudShot rollout brine protect ancientPower rockBlast hydroPump iceBeam',
  {chains:[['rockBlast','rockSlide'],['bite','crunch']]}),
 family('kabuto kabutops','Ancient scythes that drain.','scratch slashMove','harden absorb leer mudShot sandAttack aquaJet megaDrain ancientPower nightSlash stoneEdge xScissor',
  {chains:[['absorb','megaDrain'],['slashMove','nightSlash']]}),
 family('aerodactyl','A prehistoric dive bomber.','wingAttack','bite supersonic ancientPower agility crunch takeDown rockSlide ironTail hyperBeam stoneEdge skyAttack',
  {chains:[['bite','crunch'],['rockSlide','stoneEdge']]}),
 family('snorlax','Huge HP, rest, and very heavy impacts.','tackle','defenseCurl amnesia lick bodySlam rest rollout hyperBeam bite stomp recover',
  {chains:[['bite','crunch'],['stomp','bulldoze','earthquake']]}),
 family('articuno','Legendary: freezing fields and blizzards.','iceBeam','gust powderSnow mist iceShard agility ancientPower reflect roost blizzard sheerCold hurricane',
  {chains:[['powderSnow','icyWind']],fusions:[['iceShard','blizzard','sheerCold']]}),
 family('zapdos','Legendary: lightning that owns the whole field.','thunderShock','peck thunderWave agility ancientPower chargeBeam drillPeck discharge lightScreen roost thunder zapCannon',
  {chains:[['thunderShock','thunderbolt']],fusions:[['thunder','discharge','zapCannon']]}),
 family('moltres','Legendary: firestorms and steady area pressure.','ember','wingAttack fireSpin agility ancientPower airSlash heatWave roost sunnyDay skyAttack hurricane',
  {chains:[['ember','flamethrower','fireBlast']],fusions:[['heatWave','sunnyDay','blastBurn']]}),
 family('dratini dragonair dragonite','A patient climb to a dragon that does everything.','wrap dragonRage dragonRush','leer thunderWave twister slam agility dragonTail aquaTail dragonDance',
  {final:'wingAttack outrage hyperBeam hurricane dracoMeteor fly thunderbolt',chains:[['twister','dragonPulse'],['dragonTail','outrage']],fusions:[['dragonPulse','dragonDance','dracoMeteor']]}),
 family('mewtwo','Legendary: psychic power that escalates without limit.','confusion','swift barrier psychoCut futureSight amnesia recover psychic shadowBall auroraBeam calmMind',
  {chains:[['confusion','psybeam']],fusions:[['psychic','calmMind','psystrike']]}),
 family('mew','Mythical: it can learn a little of everything.','pound','transform metronome psychic ancientPower flamethrower surf thunderbolt iceBeam shadowBall energyBall earthquake calmMind recover',{}),
];

const distinct=(ids:readonly string[])=>ids.filter((id,index)=>index===0||id!==ids[index-1]);
export const familyMembers=(entry:KantoFamily):readonly string[]=>[...entry.stages,...(entry.branches??[])];
const FAMILY_BY_SPECIES=new Map<string,KantoFamily>(KANTO_FAMILIES.flatMap(entry=>familyMembers(entry).map(id=>[id,entry] as const)));
export const kantoFamilyOf=(species:string)=>FAMILY_BY_SPECIES.get(species);
/** Signature chains (the starter slot through evolution) and ordinary Rank-5 upgrade chains, per family. */
export const KANTO_MOVE_CHAINS=KANTO_FAMILIES.flatMap(entry=>{
 const members=familyMembers(entry),signature=distinct(entry.signature),own=['bulbasaur','charmander','squirtle'].includes(entry.base);
 return[
  ...(signature.length>1&&!own?[{id:`${entry.base}-signature`,kind:'signature' as const,family:members,stages:signature,requiredRank:0,independentAncestors:false}]:[]),
  ...Object.entries(entry.branchMoves??{}).map(([branch,[move]])=>({
   id:`${branch}-signature`,kind:'signature' as const,family:[branch],stages:[...signature,move],requiredRank:0,independentAncestors:false,
  })),
  ...(entry.chains??[]).map(stages=>({id:`${entry.base}:${stages.join('>')}`,kind:'upgrade' as const,family:members,stages,requiredRank:5,independentAncestors:false})),
 ];
});
export const KANTO_MOVE_FUSIONS=KANTO_FAMILIES.flatMap(entry=>(entry.fusions??[]).map(([a,b,result])=>({id:`${entry.base}:${result}`,ingredients:[a,b] as const,result,requiredRank:5,family:familyMembers(entry),rarity:'rare' as const})));
/** Starter-slot transformations when a family member evolves and its signature move changes. */
export const KANTO_MOVE_EVOLUTIONS=KANTO_FAMILIES.filter(entry=>!['bulbasaur','charmander','squirtle'].includes(entry.base)).flatMap(entry=>[
 ...entry.stages.slice(1).flatMap((to,index)=>entry.signature[index]!==entry.signature[index+1]?[{fromSpecies:entry.stages[index],toSpecies:to,fromMove:entry.signature[index],toMove:entry.signature[index+1]}]:[]),
 ...Object.entries(entry.branchMoves??{}).map(([toSpecies,[toMove]])=>({
  fromSpecies:entry.stages[entry.stages.length-1],toSpecies,fromMove:entry.signature[entry.signature.length-1],toMove,
 })),
]);
/** The moves a member can ever hold: its signature so far, the pool, final-stage extras, gains, chain stages and fusion results. */
export function familyLearnset(entry:KantoFamily,species:string):string[]{
 const stage=entry.stages.indexOf(species),last=stage===entry.stages.length-1||!!entry.branches?.includes(species),reached=stage<0?entry.stages.length-1:stage;
 const gains=Object.entries(entry.gains??{}).filter(([member])=>entry.stages.indexOf(member)<=reached).map(([,move])=>move);
 const ids=[...entry.signature.slice(0,reached+1),...entry.pool,...(last?entry.final??[]:[]),...gains,...(entry.branchMoves?.[species]??[])];
 for(let pass=0;pass<3;pass++){
  for(const chain of entry.chains??[])if(ids.includes(chain[0]))ids.push(...chain);
  for(const [a,b,result] of entry.fusions??[])if(ids.includes(a)&&ids.includes(b))ids.push(result);
 }
 return[...new Set(ids)];
}
