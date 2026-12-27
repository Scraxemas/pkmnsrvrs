import type Phaser from 'phaser';
import type {NativeAction} from '../data/nativeActions';

// The importer leaves the original sheets in place. Consecutive x,y pairs
// locate the feet in each frame, ordered by direction and then by column.
type Sheet=Pick<NativeAction,'action'|'sourceAction'|'frameWidth'|'frameHeight'|'durations'>&{anchors:number[]};
export type NationalAction=Sheet&Pick<NativeAction,'path'|'frames'|'durationSeconds'|'native'>;
type Tables<T>=Partial<Record<'physical'|'special'|'hurt',T>>;
const base='assets/national/actions/';

/** Enqueue only the selected species' sheets during the scene's existing preload.
 * Phaser caches both the small metadata table and its textures across retries. */
export function loadNationalActions(scene:Phaser.Scene,dex:number,ready:(actions:Tables<NationalAction>)=>void){
 const key='national-actions:'+dex;
 function read(){
  const sheets:Tables<Sheet>=scene.cache.json.get(key);
  const actions:Tables<NationalAction>={};
  for(const kind of ['physical','special','hurt'] as const){
   const sheet=sheets[kind];
   if(!sheet)continue;
   actions[kind]={...sheet,path:base+dex+'-'+sheet.sourceAction+'.png',frames:sheet.durations.length,
    durationSeconds:sheet.durations.reduce((sum,ticks)=>sum+ticks,0)/60,native:true};
  }
  ready(actions);
 }
 if(scene.cache.json.exists(key))return read();
 // A filecomplete callback runs before Phaser closes its load queue.
 scene.load.once('filecomplete-json-'+key,read);
 scene.load.json(key,import.meta.env.BASE_URL+base+dex+'.json');
}
