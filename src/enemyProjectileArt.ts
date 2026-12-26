import type Phaser from 'phaser';
import {NEAREST_PIXEL_FILTER} from './pixelFiltering';

/**
 * v0.8.0: enemy shots as small original pixel-art sprites instead of vector primitives. Each source
 * has its own silhouette: a wind crescent (Pidgey line), a spore orb (Butterfree) and a sting needle
 * (Weedle line and the Beedrill boss). Artwork faces +x; `turns` says whether it follows its heading.
 */
export interface EnemyShotArt {key:string;rows:readonly string[];palette:Readonly<Record<string,string>>;turns:boolean;scale:number;}
const GUST:EnemyShotArt={key:'fx:enemy-gust',turns:true,scale:2,palette:{o:'#3c7896',w:'#dff8ff',b:'#96d6ec'},rows:['...ooo...','.oowwwoo.','owwbbbwwo','.oowwwoo.','...ooo...']};
const SPORE:EnemyShotArt={key:'fx:enemy-spore',turns:false,scale:2,palette:{o:'#603478',p:'#c982d8',w:'#f6d6ff'},rows:['..ooo..','.opppo.','oppwppo','opwwppo','opppppo','.opppo.','..ooo..']};
const STING:EnemyShotArt={key:'fx:enemy-sting',turns:true,scale:2,palette:{o:'#3a1c54',p:'#9b62c7',w:'#f1d7ff'},rows:['..oooo...','oopppwwoo','..oooo...']};
export const ENEMY_SHOT_ART:Readonly<Record<string,EnemyShotArt>>={pidgey:GUST,pidgeotto:GUST,butterfree:SPORE};
/** v0.9.0: every other species fires a shot drawn for its type: an energy orb, a hard shard, a sting, a gust or a spore. */
const ORB_ROWS=['..ooo..','.obbbo.','obbwbbo','obwwbbo','obbbbbo','.obbbo.','..ooo..'],SHARD_ROWS=['..oo.....','.obboo...','obbwbboo.','.obbbbbbo','..oobboo.','....oo...'];
const TYPE_SHOT:Readonly<Record<string,{shape:'orb'|'shard'|'sting'|'gust'|'spore';o:string;b:string;w:string}>>={
 Normal:{shape:'shard',o:'#5a5648',b:'#c5bfa4',w:'#f4f0e0'},Fire:{shape:'orb',o:'#7a2a10',b:'#f08030',w:'#ffe08a'},Water:{shape:'orb',o:'#1c4a82',b:'#5aa8e8',w:'#dff3ff'},Electric:{shape:'orb',o:'#7a5a00',b:'#f4d040',w:'#fffbd0'},
 Grass:{shape:'spore',o:'#24602c',b:'#68c060',w:'#e0ffd0'},Ice:{shape:'shard',o:'#2a6a8a',b:'#98d8e8',w:'#ffffff'},Fighting:{shape:'shard',o:'#5a1c14',b:'#c0483c',w:'#ffd0c0'},Poison:{shape:'sting',o:'#3a1c54',b:'#9b62c7',w:'#f1d7ff'},
 Ground:{shape:'shard',o:'#5a4420',b:'#d8b860',w:'#fff0c0'},Flying:{shape:'gust',o:'#3c7896',b:'#96d6ec',w:'#dff8ff'},Psychic:{shape:'orb',o:'#7a1c50',b:'#f06098',w:'#ffd8ea'},Bug:{shape:'sting',o:'#3c5010',b:'#a0b830',w:'#f0ffb0'},
 Rock:{shape:'shard',o:'#3e3020',b:'#b09a60',w:'#ecdcb0'},Ghost:{shape:'orb',o:'#241640',b:'#7058a0',w:'#d8c8ff'},Dragon:{shape:'orb',o:'#2a1670',b:'#7048f0',w:'#d8c8ff'},Dark:{shape:'orb',o:'#1c1410',b:'#6a5648',w:'#c8b8a8'},
 Steel:{shape:'shard',o:'#40404c',b:'#b0b0c8',w:'#ffffff'},Fairy:{shape:'orb',o:'#7a3050',b:'#f0a0c0',w:'#fff0f6'},
};
const typeShots=new Map<string,EnemyShotArt>();
function typeShot(type:string):EnemyShotArt|undefined{
 const spec=TYPE_SHOT[type];if(!spec)return;let art=typeShots.get(type);
 if(!art){const base=spec.shape==='gust'?GUST:spec.shape==='spore'?SPORE:spec.shape==='sting'?STING:undefined;
  art=base?{...base,key:`fx:enemy-${spec.shape}-${type}`,palette:{o:spec.o,p:spec.b,b:spec.b,w:spec.w}}:{key:`fx:enemy-${spec.shape}-${type}`,turns:spec.shape==='shard',scale:2,palette:{o:spec.o,b:spec.b,w:spec.w},rows:spec.shape==='orb'?ORB_ROWS:SHARD_ROWS};
  typeShots.set(type,art);}
 return art;
}
export const enemyShotArt=(source:string,type?:string)=>ENEMY_SHOT_ART[source]??(LEGACY_STING_SOURCES.has(source)?STING:type?typeShot(type)??STING:STING);
const LEGACY_STING_SOURCES=new Set(['weedle','kakuna','beedrill','caterpie','metapod']);

export function enemyShotTexture(scene:Phaser.Scene,art:EnemyShotArt){
 if(scene.textures.exists(art.key))return art.key;
 const texture=scene.textures.createCanvas(art.key,art.rows[0].length,art.rows.length);if(!texture)return art.key;
 const ctx=texture.getContext();
 art.rows.forEach((row,y)=>{for(let x=0;x<row.length;x++){const colour=art.palette[row[x]];if(colour){ctx.fillStyle=colour;ctx.fillRect(x,y,1,1);}}});
 texture.refresh();texture.setFilter(NEAREST_PIXEL_FILTER);return art.key;
}
