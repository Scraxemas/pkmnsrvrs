import type Phaser from 'phaser';
import {POKEMON} from './content';
import {KANTO_CAMPAIGN} from './campaign/data';
import {stageDef} from './stages/kantoStages';
import {loadSave,writeSave} from './save';

/**
 * Development-only stage tools, imported only behind import.meta.env.DEV (never part of a production build).
 *   ?stage=<id>&partner=<id>   start straight in a stage with any registered species
 *   &boss                      jump to a few seconds before the stage's boss
 *   window.__KANTO_DEV__.clearThrough(id) / .start(stage, partner)
 */
export function installStageDevelopmentTools(game:Phaser.Game){
 if(!import.meta.env.DEV)return;
 const start=(stage:string,partner='squirtle')=>{if(stage!=='viridian'&&!stageDef(stage))throw new Error(`Unknown stage ${stage}`);if(!POKEMON[partner])throw new Error(`Unknown species ${partner}`);game.scene.start('game',{pokemon:partner,stage:stage==='viridian'?undefined:stage});};
 /** Marks the main route up to and including a stop as cleared in the local save (for testing later stages). */
 const clearThrough=(stage:string)=>{const index=KANTO_CAMPAIGN.mainOrder.indexOf(stage);if(index<0)throw new Error(`Not a main stop: ${stage}`);const save=loadSave();save.completedStages=[...new Set([...(save.completedStages??[]),...KANTO_CAMPAIGN.mainOrder.slice(0,index+1)])];writeSave(save);return save.completedStages;};
 const toBoss=()=>{const scene=game.scene.getScene('game') as unknown as {state:{time:number};duration:number};scene.state.time=scene.duration-6;};
 (window as unknown as {__KANTO_DEV__:unknown}).__KANTO_DEV__={start,clearThrough,toBoss};
 const query=new URLSearchParams(location.search),stage=query.get('stage');
 if(!stage)return;
 const go=()=>{start(stage,query.get('partner')??'squirtle');if(query.has('boss'))setTimeout(toBoss,2500);};
 // The import resolves after boot in practice; wait for the menu either way.
 if(game.isBooted)setTimeout(go,300);else game.events.once('ready',()=>setTimeout(go,300));
}
