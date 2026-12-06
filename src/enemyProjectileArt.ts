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
export const enemyShotArt=(source:string)=>ENEMY_SHOT_ART[source]??STING;

export function enemyShotTexture(scene:Phaser.Scene,art:EnemyShotArt){
 if(scene.textures.exists(art.key))return art.key;
 const texture=scene.textures.createCanvas(art.key,art.rows[0].length,art.rows.length);if(!texture)return art.key;
 const ctx=texture.getContext();
 art.rows.forEach((row,y)=>{for(let x=0;x<row.length;x++){const colour=art.palette[row[x]];if(colour){ctx.fillStyle=colour;ctx.fillRect(x,y,1,1);}}});
 texture.refresh();texture.setFilter(NEAREST_PIXEL_FILTER);return art.key;
}
