/**
 * v0.9.0 stage themes, as pure data. A theme decides how the floor, the alternate floor (paths, carpets,
 * bridges), walls and liquid are painted. All of it is original, code-authored pixel art: no indoor, cave
 * or city tileset is available in this repository.
 */
export type Rgb=readonly [number,number,number];
export type FloorPattern='rock'|'tile'|'plank'|'carpet'|'sand'|'grass'|'metal'|'ash'|'snow'|'checker'|'mat';
export interface FloorStyle {pattern:FloorPattern;base:Rgb;light:Rgb;dark:Rgb;}
export interface LiquidStyle {kind:'water'|'lava'|'acid'|'void';base:Rgb;light:Rgb;dark:Rgb;}
export interface StageTheme {background:string;floor:FloorStyle;alt:FloorStyle;wall:{top:Rgb;face:Rgb;edge:Rgb};liquid:LiquidStyle;}

const hex=(value:number):Rgb=>[(value>>16)&255,(value>>8)&255,value&255];
const shade=(c:Rgb,f:number):Rgb=>[Math.max(0,Math.min(255,Math.round(c[0]*f))),Math.max(0,Math.min(255,Math.round(c[1]*f))),Math.max(0,Math.min(255,Math.round(c[2]*f)))];
const floor=(pattern:FloorPattern,base:number):FloorStyle=>({pattern,base:hex(base),light:shade(hex(base),1.14),dark:shade(hex(base),.82)});
const liquid=(kind:LiquidStyle['kind'],base:number):LiquidStyle=>({kind,base:hex(base),light:shade(hex(base),1.3),dark:shade(hex(base),.7)});
const WATER=liquid('water',0x4a90d8),LAVA=liquid('lava',0xe8742c),ACID=liquid('acid',0x9a58c8),VOID=liquid('void',0x141020);
const theme=(background:number,a:FloorStyle,b:FloorStyle,wall:number,fluid:LiquidStyle=WATER):StageTheme=>({background:'#'+background.toString(16).padStart(6,'0'),floor:a,alt:b,wall:{top:hex(wall),face:shade(hex(wall),.66),edge:shade(hex(wall),1.22)},liquid:fluid});

/** One theme per campaign art id (see CampaignArt). */
export const STAGE_THEMES={
 stoneGym:theme(0x4c4640,floor('tile',0xa89c8c),floor('rock',0x8c7c68),0x6c6258),
 moon:theme(0x1c2038,floor('rock',0x5c6488),floor('rock',0x7880a8),0x383c5c),
 waterGym:theme(0x2a5c8c,floor('tile',0xb8d8e8),floor('tile',0x88c0e0),0x4878a8),
 ship:theme(0x2c6ca8,floor('plank',0xc09868),floor('carpet',0xb04848),0xe8e4d8),
 electricGym:theme(0x2c2c34,floor('metal',0x8890a0),floor('checker',0xd8c048),0x50545c),
 tunnel:theme(0x181410,floor('rock',0x6c5c4c),floor('sand',0x8c7858),0x3c3028),
 rocket:theme(0x18181c,floor('metal',0x5c606c),floor('checker',0x8c3038),0x2c2c34),
 grassGym:theme(0x2c5c38,floor('grass',0x70c070),floor('tile',0xd8c8a0),0x386c40),
 tower:theme(0x1c1828,floor('tile',0x70688c),floor('carpet',0x5c3868),0x3c3454,VOID),
 safari:theme(0x5ca860,floor('grass',0x8cc868),floor('sand',0xd8c088),0x4c8848),
 poisonGym:theme(0x2c2038,floor('tile',0x8c78a8),floor('checker',0xb078c8),0x4c3c64,ACID),
 office:theme(0x30343c,floor('tile',0xc8ccd4),floor('carpet',0x4868a8),0x70788c),
 psychicGym:theme(0x38204c,floor('checker',0xc898d0),floor('carpet',0x8048a0),0x583470,VOID),
 mansion:theme(0x241c18,floor('plank',0x8c6848),floor('carpet',0x783038),0x4c3c34),
 fireGym:theme(0x3c1810,floor('tile',0xa85c48),floor('ash',0x58484c),0x5c2c24,LAVA),
 groundGym:theme(0x4c3c28,floor('sand',0xc8a868),floor('tile',0x9c8458),0x6c5438),
 victory:theme(0x1c1814,floor('rock',0x7c7060),floor('sand',0xa08c6c),0x443c34),
 league:theme(0x20283c,floor('tile',0xd0d4e0),floor('carpet',0xb03848),0x5c6480),
 cave:theme(0x101820,floor('rock',0x4c5c70),floor('rock',0x687c94),0x283440),
 burrow:theme(0x2c2018,floor('sand',0x9c7c54),floor('rock',0x7c6448),0x4c3828),
 arcade:theme(0x241830,floor('carpet',0x6848a0),floor('checker',0xd8a848),0x3c2850),
 power:theme(0x202428,floor('metal',0x70787c),floor('checker',0xc8a838),0x3c4448),
 dojo:theme(0x3c2c20,floor('plank',0xb89060),floor('mat',0x88a868),0x6c4c34),
 islands:theme(0x4878b0,floor('snow',0xd8e8f4),floor('rock',0x8898b0),0x6888a8),
 lab:theme(0x2c3438,floor('tile',0xd0dcd8),floor('metal',0x8c9c98),0x607478),
 volcano:theme(0x2c1410,floor('ash',0x6c5858),floor('rock',0x4c3c3c),0x3c2c2c,LAVA),
 garden:theme(0x4c9c5c,floor('grass',0x84cc74),floor('tile',0xd8d0b8),0x3c7c48),
 bridge:theme(0x3c80c8,floor('grass',0x84cc74),floor('plank',0xc8a468),0x4c8848),
 harbor:theme(0x3478b8,floor('plank',0xb0946c),floor('tile',0xb8bcc0),0x8c9098),
} as const satisfies Record<string,StageTheme>;
export type StageThemeId=keyof typeof STAGE_THEMES;
