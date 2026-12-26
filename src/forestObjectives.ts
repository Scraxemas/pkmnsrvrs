import type {StageMap} from './worldgen';
import {facingFromVector} from './direction';

/** Keep the direction beside the health bar while the guardian is out of view. */
export function forestGuardianBearing(player:{x:number;y:number},boss:{x:number;y:number},view:{contains(x:number,y:number):boolean}){
 if(view.contains(boss.x,boss.y))return '';
 return ' · '+facingFromVector(boss.x-player.x,boss.y-player.y).toUpperCase();
}

/** Only nearby optional discoveries are hinted at; no forced route or boss destination. */
export function forestObjectiveText(map:StageMap,player:{x:number;y:number},bossStarted=false){
 if(bossStarted)return '';
 const nearby=map.landmarks.filter(l=>l.id!=='entrance'&&l.id!=='clearing').map(l=>({...l,d:Math.hypot(l.x-player.x,l.y-player.y)})).sort((a,b)=>a.d-b.d)[0];
 if(!nearby||nearby.d>380)return '';
 return nearby.d<nearby.radius+60?'DISCOVERY NEARBY':`POINT OF INTEREST · ${Math.round(nearby.d/32)} tiles`;
}
