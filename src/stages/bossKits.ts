import type {BossStyle} from './kantoStages';

/**
 * Boss attack vocabulary. A kit is three lists (one per health phase: above 66%, above 33%, below); the boss
 * cycles through its current list, telegraphing every attack with a wind-up.
 *  volley n  aimed fan of n shots        ring n    n shots in all directions     spiral n  ring that turns each cast
 *  spikes n  lingering slow hazards       blasts n  warned impact circles         slam      one large warned circle on the boss
 *  summon n  calls n minions              charge    a straight, fast rush         blink     reappears beside the player and fires
 */
export type BossAttack=readonly ['volley'|'ring'|'spiral'|'spikes'|'blasts'|'summon',number]|readonly ['charge'|'slam'|'blink'];
export const BOSS_KITS:Readonly<Record<BossStyle,readonly [readonly BossAttack[],readonly BossAttack[],readonly BossAttack[]]>>={
 shooter:[[['volley',3]],[['volley',5],['spikes',2]],[['ring',10],['volley',5],['spikes',3]]],
 caster:[[['ring',8]],[['spiral',10],['blasts',2]],[['spiral',12],['blasts',3],['ring',12]]],
 bruiser:[[['charge'],['volley',3]],[['charge'],['slam']],[['slam'],['charge'],['blasts',3]]],
 summoner:[[['volley',3],['summon',2]],[['ring',8],['summon',3]],[['summon',4],['spikes',3],['ring',10]]],
 trickster:[[['blink'],['volley',3]],[['blink'],['ring',8]],[['blink'],['blasts',3],['ring',10]]],
 artillery:[[['blasts',3]],[['blasts',4],['volley',3]],[['blasts',5],['ring',12]]],
 legend:[[['ring',10],['volley',5]],[['spiral',12],['blasts',4],['blink']],[['spiral',14],['blasts',5],['charge'],['ring',14]]],
};
/** Total boss health for a stage tier before the run-time scaling every enemy receives. */
export const bossHealth=(tier:number)=>1300+tier*330;
/** One boss's share when a stage has several steps and a step has several bosses. */
export const bossShare=(steps:number,group:number)=>1/(Math.pow(steps,.45)*Math.pow(group,.6));
/** Enemy toughness and damage by stage tier (tier 1 is Viridian Forest and is left exactly as it was). */
export const stageScale=(tier:number)=>({hp:1+.15*(tier-1),damage:1+.05*(tier-1)});
/** Every run starts at level 1, so a stage opens gently whatever its tier and reaches its full tier strength by this share of the run. */
export const STAGE_RAMP_END=.45,STAGE_OPENING_HP=.5;
/** Wild strength at a point in the run: half health and plain damage at the start, the full tier scale from STAGE_RAMP_END on. */
export const stageScaleAt=(tier:number,progress:number)=>{const peak=stageScale(tier),r=Math.max(0,Math.min(1,progress/STAGE_RAMP_END));return{hp:STAGE_OPENING_HP+(peak.hp-STAGE_OPENING_HP)*r,damage:1+(peak.damage-1)*r};};
