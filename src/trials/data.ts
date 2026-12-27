export const TRIAL_SECONDS=180;
export const SURVIVAL_BONUS=500;
export const TRIAL_MEDALS=[5000,14000,24000] as const;
export function medalFor(score:number){
 return score>=TRIAL_MEDALS[2]?'Gold':score>=TRIAL_MEDALS[1]?'Silver':score>=TRIAL_MEDALS[0]?'Bronze':undefined;
}

export type TrialPhase='shards'|'gates'|'beacon';
export const PHASES:Record<TrialPhase,{name:string;hint:string}>={
 shards:{name:'Shards',hint:'Collect the crystals'},
 gates:{name:'Gates',hint:'Run through each gate'},
 beacon:{name:'Beacon',hint:'Hold the ring for 1.5s'},
};
export type TrialPerk='swift'|'power'|'guard';
export const PERKS:{id:TrialPerk;name:string;hint:string}[]=[
 {id:'swift',name:'Swift',hint:'+20% speed'},
 {id:'power',name:'Power',hint:'+25% attack'},
 {id:'guard',name:'Guard',hint:'+50% HP'},
];

export interface TrialCourse {
 /** Uses the stage's terrain and resident pool, never its campaign rewards. */
 id:string;
 name:string;
 location:string;
 color:string;
 phases:readonly [TrialPhase,TrialPhase,TrialPhase];
}
export const COURSES:TrialCourse[]=[
 {id:'ceruleanGarden',name:'Petal Run',location:'Cerulean Garden',color:'#75e9ac',phases:['shards','gates','beacon']},
 {id:'vermilionHarbor',name:'High Tide',location:'Vermilion Harbor',color:'#69d3ff',phases:['gates','beacon','shards']},
 {id:'mtMoon',name:'Moonfall',location:'Mt. Moon',color:'#c49aff',phases:['beacon','shards','gates']},
 {id:'gameCorner',name:'Jackpot',location:'Game Corner',color:'#ffbd59',phases:['shards','beacon','gates']},
 {id:'vermilionGym',name:'Live Wire',location:'Vermilion Gym',color:'#fbeb68',phases:['gates','shards','beacon']},
 {id:'mtEmber',name:'Heatwave',location:'Mt. Ember',color:'#ff8b76',phases:['beacon','gates','shards']},
];

export interface TrialEntry {course:string;perk:TrialPerk;seed:number;}
/** The featured course rotates at midnight UTC. A retry keeps its original seed. */
export function trialRotation(now=Date.now()){
 const day=Math.floor(now/86_400_000);
 const featured=COURSES[day%COURSES.length].id;
 return {featured,seedFor:(id:string)=>id===featured?day:1000+COURSES.findIndex(course=>course.id===id)};
}
