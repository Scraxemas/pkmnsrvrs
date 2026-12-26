import type {StageLayout,StageShape,StageFeature,StageZone} from './layout';
import type {StagePropId} from './propAtlas';
import type {StageThemeId} from './themes';

/**
 * v0.9.0 stage catalogue. One row per destination: where it is, how it is laid out, who lives there and who
 * guards it. Viridian Forest keeps its own streaming generator and encounter table and is not listed here.
 *
 * Gym leaders, the rival, the Elite Four and Team Rocket appear as their Pokémon teams: there is no trainer
 * artwork in this repository, so no trainer sprite is shown or implied.
 */
export type BossStyle='shooter'|'caster'|'bruiser'|'summoner'|'trickster'|'artillery'|'legend';
export interface BossSpec {
 /** A species id, or 'rival' / 'champion' (the rival's starter line, chosen against the player's type) or 'mimic' (Ditto as the player's species). */
 species:string;title:string;style:BossStyle;minion?:string;
}
/** Bosses in one step fight together; steps follow each other (a trainer's team, the Elite Four). */
export type BossStep=readonly BossSpec[];
export type StageMode='survival'|'gym'|'expedition'|'challenge'|'finale';
export interface StageDef {
 id:string;name:string;theme:StageThemeId;mode:StageMode;tier:number;duration:number;layout:StageLayout;
 /** Wild residents by stage of the run: early, middle and late. */
 waves:readonly [readonly string[],readonly string[],readonly string[]];
 elites:readonly string[];bosses:readonly BossStep[];
 intro:string;warning:string;landmarkNames:Readonly<Record<string,string>>;
}

const DURATION:Record<StageMode,number>={survival:1800,gym:1200,expedition:660,challenge:480,finale:1200};
const SIZE:Record<StageMode,[number,number]>={survival:[112,84],gym:[78,60],expedition:[96,70],challenge:[72,56],finale:[100,72]};
type Props=readonly (readonly [StagePropId,number])[];
type Zones=readonly (readonly [StageZone['kind'],number,number])[];
interface Extra {feature?:StageFeature;pools?:number;grass?:number;paths?:boolean;zones?:Zones;landmarks?:Readonly<Record<string,string>>;size?:[number,number];}
const words=(text:string)=>text.split(' ').filter(Boolean);
const boss=(species:string,title:string,style:BossStyle,minion?:string):BossSpec=>({species,title,style,...(minion?{minion}:{})});
function stage(id:string,name:string,theme:StageThemeId,mode:StageMode,tier:number,shape:StageShape,props:Props,waves:[string,string,string],elites:string,bosses:readonly BossStep[],intro:string,warning:string,extra:Extra={}):StageDef{
 const [cols,rows]=extra.size??SIZE[mode];
 return{id,name,theme,mode,tier,duration:DURATION[mode],layout:{shape,cols,rows,feature:extra.feature,pools:extra.pools,grass:extra.grass,paths:extra.paths,props,zones:extra.zones,landmarks:Object.keys(extra.landmarks??{})},
  waves:[words(waves[0]),words(waves[1]),words(waves[2])],elites:words(elites),bosses,intro,warning,landmarkNames:extra.landmarks??{}};
}

export const KANTO_STAGES:readonly StageDef[]=[
 stage('pewterGym','Pewter Gym','stoneGym','gym',2,'arena',[['boulder',14],['pillar',6],['statue',4],['rubble',18]],
  ['geodude sandshrew','geodude sandshrew diglett rhyhorn','graveler onix sandslash rhyhorn'],'graveler sandslash',
  [[boss('geodude','BROCK · GEODUDE','bruiser')],[boss('onix','BROCK · ONIX','artillery','geodude')]],
  'Pewter Gym · Hold the stone floor against Brock\'s trainers.','Brock steps onto the arena floor!',{feature:'pillars'}),
 stage('mtMoon','Mt. Moon','moon','survival',3,'cavern',[['stalagmite',34],['boulder',26],['moonstone',12],['crystal',14],['fossil',10],['rubble',30]],
  ['zubat geodude paras','zubat clefairy paras geodude sandshrew jigglypuff','golbat clefairy parasect graveler'],'clefairy golbat parasect',
  [[boss('clefable','CLEFABLE · MOONLIGHT DANCER','caster','clefairy')]],
  'Mt. Moon · Moonlit caverns. Something is dancing deeper in.','The moonlight gathers... Clefable descends!',
  {pools:3,landmarks:{'moon-stone-altar':'Moon Stone Altar','fossil-chamber-entrance':'Sealed Fossil Chamber','rocket-dig-site':'Abandoned Dig Site'}}),
 stage('ceruleanGym','Cerulean Gym','waterGym','gym',3,'arena',[['pillar',6],['statue',4],['plant',10],['lifebuoy',8]],
  ['horsea goldeen psyduck magikarp','staryu goldeen shellder poliwag psyduck','seaking seadra golduck poliwhirl poliwrath'],'seaking golduck',
  [[boss('staryu','MISTY · STARYU','shooter')],[boss('starmie','MISTY · STARMIE','caster')]],
  'Cerulean Gym · Fight between the pools.','Misty dives in!',{feature:'pools'}),
 stage('ssAnne','S.S. Anne','ship','survival',4,'deck',[['crate',22],['barrel',18],['deckChair',14],['lifebuoy',12],['bollard',12],['table',8],['lamp',10]],
  ['rattata meowth tentacool pidgey','raticate growlithe machop pidgeotto tentacool farfetchd','machoke persian tentacruel pidgeotto raticate'],'machoke persian',
  [[boss('raticate','RIVAL · RATICATE','bruiser')],[boss('kadabra','RIVAL · KADABRA','trickster')],[boss('rival','RIVAL · STARTER','shooter')]],
  'S.S. Anne · The deck is crowded tonight.','Your rival blocks the gangway!',{paths:true,landmarks:{'captains-cabin':'Captain\'s Cabin','ship-kitchen':'Ship\'s Kitchen'}}),
 stage('vermilionGym','Vermilion Gym','electricGym','gym',4,'arena',[['coil',10],['generator',4],['machine',4],['lamp',8]],
  ['voltorb magnemite pikachu','pikachu magnemite voltorb electabuzz','raichu magneton electrode electabuzz'],'magneton electrode',
  [[boss('voltorb','LT. SURGE · VOLTORB','trickster')],[boss('pikachu','LT. SURGE · PIKACHU','shooter')],[boss('raichu','LT. SURGE · RAICHU','caster')]],
  'Vermilion Gym · Watch the charged floor plates.','Lt. Surge throws the switch!',{feature:'lanes',zones:[['pulse',7,70]]}),
 stage('rockTunnel','Rock Tunnel','tunnel','expedition',5,'cavern',[['stalagmite',30],['boulder',30],['rubble',26],['lamp',6]],
  ['zubat geodude machop','cubone geodude machop zubat mankey','graveler golbat machoke marowak'],'graveler machoke',
  [[boss('onix','ONIX · TUNNEL COLOSSUS','bruiser','geodude')]],
  'Rock Tunnel · A short, dark passage. Keep moving.','The tunnel shakes... Onix bursts through!',{landmarks:{'tunnel-camp':'Hiker\'s Camp'}}),
 stage('rocketHideout','Rocket Hideout','rocket','survival',5,'rooms',[['crate',26],['machine',14],['console',12],['barrel',14],['lamp',10],['table',8]],
  ['rattata zubat ekans koffing','raticate grimer koffing ekans drowzee','arbok weezing golbat muk hypno'],'arbok muk hypno',
  [[boss('arbok','TEAM ROCKET · ARBOK','bruiser','ekans'),boss('weezing','TEAM ROCKET · WEEZING','artillery','koffing')]],
  'Rocket Hideout · Guarded rooms below Celadon.','The executives send in Arbok and Weezing!',{zones:[['pulse',5,64]],landmarks:{'lift-key-room':'Lift Key Room','boss-office':'Boss\'s Office'}}),
 stage('celadonGym','Celadon Gym','grassGym','gym',6,'arena',[['bush',16],['plant',12],['flowerBed',16],['fountain',2]],
  ['oddish bellsprout exeggcute','gloom weepinbell tangela paras','vileplume victreebel parasect exeggutor'],'gloom weepinbell tangela',
  [[boss('victreebel','ERIKA · VICTREEBEL','shooter')],[boss('tangela','ERIKA · TANGELA','summoner','oddish')],[boss('vileplume','ERIKA · VILEPLUME','caster')]],
  'Celadon Gym · A garden with teeth.','Erika wakes from her nap!',{feature:'hedges',grass:10}),
 stage('pokemonTower','Pokémon Tower','tower','survival',6,'rooms',[['gravestone',46],['candle',30],['statue',8],['lamp',8]],
  ['gastly zubat cubone','gastly haunter cubone drowzee','haunter gengar golbat marowak'],'haunter marowak',
  [[boss('marowak','GHOST MAROWAK · RESTLESS GUARDIAN','trickster','gastly')]],
  'Pokémon Tower · Quiet floors, cold air.','A grieving spirit bars the stairs... Marowak!',{zones:[['slow',6,80]],landmarks:{'channeler-shrine':'Channeler\'s Shrine','top-floor':'Top Floor Memorial'}}),
 stage('safariZone','Safari Zone','safari','survival',7,'field',[['bush',40],['palm',22],['reeds',26],['fence',16],['boulder',10]],
  ['nidoranF nidoranM exeggcute paras doduo','nidorina nidorino rhyhorn venonat doduo psyduck lickitung','scyther pinsir tauros chansey dodrio rhydon snorlax'],'tauros scyther pinsir',
  [[boss('kangaskhan','KANGASKHAN · MATRIARCH','bruiser','cubone')]],
  'Safari Zone · Open grassland and watering holes.','The herd scatters... Kangaskhan charges!',{pools:7,grass:18,paths:true,landmarks:{'rest-house':'Rest House','secret-house':'Secret House','warden-teeth':'Glinting Gold Teeth'}}),
 stage('fuchsiaGym','Fuchsia Gym','poisonGym','gym',7,'arena',[['pillar',6],['statue',4],['plant',8],['lamp',6]],
  ['koffing venonat grimer ekans','weezing venomoth muk arbok','venomoth weezing muk golbat'],'weezing venomoth',
  [[boss('koffing','KOGA · KOFFING','artillery')],[boss('muk','KOGA · MUK','bruiser')],[boss('weezing','KOGA · WEEZING','artillery','koffing')],[boss('venomoth','KOGA · VENOMOTH','caster')]],
  'Fuchsia Gym · Mind the acid.','Koga appears from nowhere!',{feature:'rings',pools:4}),
 stage('silphCo','Silph Co.','office','survival',8,'rooms',[['table',22],['console',20],['machine',16],['plant',18],['bookshelf',12],['lamp',10]],
  ['magnemite voltorb grimer porygon','electrode magneton hypno machoke kadabra','muk weezing arbok electrode porygon hypno'],'hypno magneton machoke',
  [[boss('nidoqueen','ROCKET BOSS · NIDOQUEEN','bruiser')],[boss('nidoking','ROCKET BOSS · NIDOKING','bruiser','nidorino')]],
  'Silph Co. · Rocket has taken the tower.','Giovanni sends his finest... Nidoking!',{zones:[['pulse',6,64]],paths:true,landmarks:{'presidents-office':'President\'s Office','card-key-room':'Card Key Room','lapras-gift':'Quiet Break Room'}}),
 stage('saffronGym','Saffron Gym','psychicGym','gym',8,'arena',[['orbPillar',10],['warpPad',12],['statue',4]],
  ['abra drowzee mrMime slowpoke','kadabra hypno mrMime jynx exeggcute','alakazam hypno jynx slowbro'],'kadabra hypno',
  [[boss('kadabra','SABRINA · KADABRA','trickster')],[boss('mrMime','SABRINA · MR. MIME','caster')],[boss('alakazam','SABRINA · ALAKAZAM','legend')]],
  'Saffron Gym · The room does not stay still.','Sabrina was expecting you.',{feature:'rings',zones:[['slow',4,70]]}),
 stage('mansion','Pokémon Mansion','mansion','survival',9,'rooms',[['bookshelf',22],['table',16],['statue',14],['tube',12],['lamp',10],['rubble',20],['crate',10]],
  ['growlithe vulpix grimer rattata','ponyta koffing magmar raticate growlithe','magmar muk weezing ninetales rapidash'],'magmar ninetales muk',
  [[boss('mimic','DITTO · PERFECT COPY','shooter','ditto')]],
  'Pokémon Mansion · Burned halls and forgotten notes.','Something in the basement is copying you...',{zones:[['burn',6,58]],landmarks:{'secret-door':'Hidden Laboratory Door','mew-journal':'Researcher\'s Journal','statue-switch':'Statue Switch'}}),
 stage('cinnabarGym','Cinnabar Gym','fireGym','gym',9,'arena',[['lavaRock',14],['torch',10],['statue',4],['vent',10]],
  ['growlithe vulpix ponyta','ponyta magmar ninetales growlithe','rapidash arcanine magmar ninetales'],'magmar rapidash',
  [[boss('ninetales','BLAINE · NINETALES','caster')],[boss('rapidash','BLAINE · RAPIDASH','bruiser')],[boss('arcanine','BLAINE · ARCANINE','legend')]],
  'Cinnabar Gym · Hot floor. Hotter questions.','Blaine has a riddle for you!',{feature:'pools',zones:[['burn',6,56]]}),
 stage('viridianGym','Viridian Gym','groundGym','gym',10,'arena',[['boulder',12],['statue',6],['pillar',6],['rubble',16]],
  ['sandshrew diglett rhyhorn cubone','dugtrio sandslash nidorina nidorino rhyhorn','rhydon nidoqueen nidoking dugtrio marowak'],'rhydon sandslash dugtrio',
  [[boss('dugtrio','GIOVANNI · DUGTRIO','trickster')],[boss('nidoqueen','GIOVANNI · NIDOQUEEN','bruiser')],[boss('nidoking','GIOVANNI · NIDOKING','bruiser')],[boss('rhydon','GIOVANNI · RHYDON','artillery')]],
  'Viridian Gym · The last badge.','Giovanni is done running.',{feature:'pillars',zones:[['slow',5,74]]}),
 stage('victoryRoad','Victory Road','victory','survival',10,'cavern',[['stalagmite',36],['boulder',36],['rubble',30],['torch',10],['crystal',8]],
  ['machop geodude zubat onix','machoke graveler golbat marowak primeape','machamp golem onix rhydon golbat'],'golem machoke marowak',
  [[boss('machamp','MACHAMP · GATEKEEPER','bruiser','machop')]],
  'Victory Road · The last climb before the League.','Four fists block the exit... Machamp!',{pools:2,landmarks:{'strength-boulder':'Great Boulder','league-gate':'League Gate'}}),
 stage('indigo','Indigo Plateau','league','finale',11,'hall',[['pillar',18],['banner',14],['torch',14],['statue',8]],
  ['dewgong cloyster machoke golbat haunter','slowbro jynx hitmonlee hitmonchan arbok onix','gyarados dragonair aerodactyl gengar machamp lapras'],'dragonair gengar machamp',
  [[boss('lapras','LORELEI · LAPRAS','caster')],[boss('machamp','BRUNO · MACHAMP','bruiser')],[boss('gengar','AGATHA · GENGAR','trickster','haunter')],[boss('dragonite','LANCE · DRAGONITE','legend')],[boss('champion','CHAMPION · RIVAL','legend')]],
  'Indigo Plateau · Four rooms and a Champion.','The Elite Four takes the field!',{feature:'pillars',paths:true}),
 stage('ceruleanCave','Cerulean Cave','cave','survival',12,'cavern',[['crystal',40],['stalagmite',32],['boulder',22],['rubble',22]],
  ['ditto zubat magneton parasect','golbat kadabra hypno electrode rhydon arbok raichu','alakazam wigglytuff chansey dodrio venomoth rhydon'],'alakazam rhydon electrode',
  [[boss('mewtwo','MEWTWO · THE EXPERIMENT','legend')]],
  'Cerulean Cave · Something vast is thinking in the dark.','The water goes still... Mewtwo.',{pools:5,zones:[['slow',4,80]],landmarks:{'deep-pool':'Deepest Pool'}}),

 stage('diglettCave','Diglett\'s Cave','burrow','expedition',4,'cavern',[['boulder',24],['rubble',34],['stalagmite',12]],
  ['diglett zubat','diglett sandshrew zubat','dugtrio diglett sandshrew'],'dugtrio',
  [[boss('dugtrio','DUGTRIO · TUNNEL KINGS','trickster','diglett')]],
  'Diglett\'s Cave · The floor keeps moving.','Three heads surface at once... Dugtrio!'),
 stage('gameCorner','Celadon Game Corner','arcade','challenge',5,'hall',[['slotMachine',34],['table',10],['plant',8],['lamp',8]],
  ['meowth rattata voltorb porygon','persian electrode abra clefairy eevee','persian porygon dratini vaporeon jolteon flareon'],'persian electrode',
  [[boss('porygon','PORYGON · GRAND PRIZE','caster')]],
  'Game Corner · Coin Rush: clear the floor to claim the prize. No wagers, no purchases.','The prize case opens... Porygon!',{paths:true}),
 stage('powerPlant','Power Plant','power','survival',9,'rooms',[['generator',18],['coil',22],['machine',16],['console',12],['crate',10]],
  ['voltorb magnemite pikachu','electrode magneton electabuzz raichu','electabuzz magneton electrode raichu'],'electabuzz magneton',
  [[boss('zapdos','ZAPDOS · STORM LEGEND','legend')]],
  'Power Plant · The generators never stopped.','The lights fail... Zapdos descends!',{zones:[['pulse',10,70]],landmarks:{'main-generator':'Main Generator'}}),
 stage('fightingDojo','Fighting Dojo','dojo','challenge',7,'arena',[['dummy',14],['banner',8],['torch',6]],
  ['machop mankey','machoke primeape mankey','machoke primeape machamp'],'machoke primeape',
  [[boss('hitmonlee','KARATE MASTER · HITMONLEE','bruiser'),boss('hitmonchan','KARATE MASTER · HITMONCHAN','shooter')]],
  'Fighting Dojo · A straight fight on the mats.','The Karate Master bows... and sends both!',{feature:'lanes'}),
 stage('seafoam','Seafoam Islands','islands','survival',9,'islands',[['iceSpike',40],['snowRock',30],['crystal',10]],
  ['seel shellder horsea zubat psyduck','dewgong slowpoke golduck staryu krabby','cloyster slowbro seadra jynx kingler'],'dewgong cloyster jynx',
  [[boss('articuno','ARTICUNO · FROZEN LEGEND','legend')]],
  'Seafoam Islands · Ice floes and cold currents.','The air freezes... Articuno!',{zones:[['slow',8,72]],landmarks:{'frozen-altar':'Frozen Altar'}}),
 stage('fossilLab','Cinnabar Fossil Lab','lab','challenge',8,'hall',[['tube',20],['console',12],['machine',12],['fossil',16],['table',8]],
  ['omanyte kabuto','omanyte kabuto porygon','omastar kabutops'],'omastar kabutops',
  [[boss('aerodactyl','AERODACTYL · REVIVED PREDATOR','shooter')]],
  'Fossil Lab · The revival machine is running by itself.','The amber cracks... Aerodactyl!',{paths:true}),
 stage('mtEmber','Mt. Ember','volcano','survival',10,'cavern',[['lavaRock',40],['ashTree',26],['vent',24],['boulder',16]],
  ['ponyta growlithe geodude vulpix','rapidash graveler magmar ninetales','arcanine golem magmar rapidash'],'magmar arcanine golem',
  [[boss('moltres','MOLTRES · FLAME LEGEND','legend')]],
  'Mt. Ember · Ash, vents and a long way up.','The crater glows... Moltres rises!',{pools:6,zones:[['burn',8,60]],landmarks:{'summit-nest':'Summit Nest'}}),

 stage('ceruleanGarden','Cerulean Garden','garden','challenge',3,'field',[['hedge',18],['flowerBed',26],['bush',18],['fountain',3],['fence',10]],
  ['oddish bellsprout caterpie weedle','gloom weepinbell butterfree paras','gloom weepinbell beedrill parasect'],'gloom butterfree',
  [[boss('venusaur','VENUSAUR · GARDEN ELDER','summoner','bulbasaur')]],
  'Cerulean Garden · The garden\'s Bulbasaur are hiding. Clear the swarm.','The oldest tree stirs... Venusaur!',{grass:16,pools:2,paths:true}),
 stage('nuggetBridge','Nugget Bridge','bridge','challenge',3,'bridge',[['fence',16],['bush',10],['lamp',8]],
  ['rattata pidgey spearow ekans charmander','mankey oddish bellsprout nidoranM nidoranF','raticate pidgeotto primeape fearow pidgeot'],'pidgeotto primeape',
  [[boss('pidgeotto','BRIDGE TRAINER · PIDGEOTTO','shooter')],[boss('primeape','BRIDGE TRAINER · PRIMEAPE','bruiser')],[boss('arbok','ROCKET RECRUITER · ARBOK','bruiser')],[boss('charizard','BRIDGE CHAMPION · CHARIZARD','legend')]],
  'Nugget Bridge · Four opponents and a prize at the far end.','The last trainer steps forward!',{size:[100,44]}),
 stage('vermilionHarbor','Vermilion Harbor','harbor','challenge',4,'deck',[['crate',26],['barrel',16],['bollard',16],['anchor',8],['lifebuoy',10]],
  ['krabby tentacool shellder squirtle','kingler tentacool wartortle horsea squirtle','tentacruel kingler wartortle seadra'],'kingler wartortle',
  [[boss('wartortle','SQUIRTLE SQUAD · LEFT','shooter'),boss('wartortle','SQUIRTLE SQUAD · RIGHT','shooter')],[boss('blastoise','SQUIRTLE SQUAD · BOSS','artillery','squirtle')]],
  'Vermilion Harbor · The Squirtle Squad owns this dock.','Sunglasses on. The Squad lines up!'),

 stage('mtMoonFossilChamber','Mt. Moon Fossil Chamber','moon','challenge',4,'cavern',[['fossil',30],['moonstone',10],['stalagmite',16],['rubble',20]],
  ['omanyte kabuto paras zubat','omanyte kabuto clefairy golbat','omastar kabutops clefairy'],'omastar kabutops',
  [[boss('omastar','OMASTAR · ANCIENT SHELL','artillery'),boss('kabutops','KABUTOPS · ANCIENT BLADE','bruiser')]],
  'Fossil Chamber · The stone here is full of sleepers.','The fossils wake... Omastar and Kabutops!'),
 stage('mansionSecretLab','Mansion Secret Laboratory','lab','challenge',12,'rooms',[['tube',30],['console',16],['machine',16],['bookshelf',8],['rubble',14]],
  ['ditto porygon grimer magneton','muk electrode kadabra hypno','alakazam hypno magmar electrode'],'alakazam magmar',
  [[boss('mew','MEW · THE ORIGINAL','legend')]],
  'Secret Laboratory · The notes end here.','A pink shape drifts between the tanks... Mew.',{zones:[['pulse',5,64]]}),
];
export const KANTO_STAGE_BY_ID:Readonly<Record<string,StageDef>>=Object.fromEntries(KANTO_STAGES.map(entry=>[entry.id,entry]));
export const stageDef=(id:string):StageDef|undefined=>KANTO_STAGE_BY_ID[id];

const RIVAL_LINES:Record<string,readonly [string,string]>={Grass:['charmeleon','charizard'],Fire:['wartortle','blastoise'],Water:['ivysaur','venusaur']};
/** The rival always holds the starter line that beats the player's first type (Squirtle's line otherwise). */
export function resolveBossSpecies(spec:BossSpec,playerSpecies:string,playerTypes:readonly string[]):string{
 if(spec.species==='mimic')return playerSpecies;
 if(spec.species==='rival'||spec.species==='champion'){const line=RIVAL_LINES[playerTypes[0]]??RIVAL_LINES.Fire;return line[spec.species==='rival'?0:1];}
 return spec.species;
}
/** Every species a stage can put on screen (residents, elites, bosses and their minions), for scoped loading and the encounter matrix. */
export function stageSpecies(def:StageDef):string[]{
 const ids=new Set<string>([...def.waves.flat(),...def.elites]);
 for(const step of def.bosses)for(const spec of step){if(spec.minion)ids.add(spec.minion);
  if(spec.species==='mimic')ids.add('ditto');else if(spec.species==='rival'||spec.species==='champion')for(const line of Object.values(RIVAL_LINES))ids.add(line[spec.species==='rival'?0:1]);else ids.add(spec.species);}
 return [...ids];
}
