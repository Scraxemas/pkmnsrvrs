import type {Entity,SimState} from './simulation';
import {collides} from './worldgen';

/**
 * Optional, move-specific displacement applied after a contact resolves.
 * - Bosses keep 15 % and elites 50 % of the authored distance.
 * - A pushed body gains a short immunity window, so repeated hits cannot pin it permanently.
 * - The push advances in small increments and stops before the first step that would put the
 *   body inside walking collision (the same radius-14 test enemies walk with), so knockback can
 *   never carry an enemy through a cliff, tree, rock or into water.
 * - Pure function of state: no randomness, no wall-clock time.
 */
export const KNOCKBACK_RESISTANCE={boss:.15,elite:.5,normal:1} as const;
export const KNOCKBACK_IMMUNITY_SECONDS=.4;
const STEP=4,WALK_RADIUS=14;

export function knockbackScale(e:Pick<Entity,'boss'|'elite'>){return e.boss?KNOCKBACK_RESISTANCE.boss:e.elite?KNOCKBACK_RESISTANCE.elite:KNOCKBACK_RESISTANCE.normal;}

/** Returns the distance actually moved. */
export function applyKnockback(state:SimState,e:Entity,dirX:number,dirY:number,distance:number){
 if(distance<=0||e.hp<=0||(e.knockbackImmuneUntil??-Infinity)>state.time)return 0;
 const length=Math.hypot(dirX,dirY);if(length<1e-6)return 0;
 const total=distance*knockbackScale(e),ux=dirX/length,uy=dirY/length;let moved=0;
 while(moved<total){
  const step=Math.min(STEP,total-moved),x=e.x+ux*step,y=e.y+uy*step;state.collisionChecks++;
  if(collides(state.world,x,y,WALK_RADIUS))break;
  e.x=x;e.y=y;moved+=step;
 }
 e.knockbackImmuneUntil=state.time+KNOCKBACK_IMMUNITY_SECONDS;return moved;
}
