import {SPRITE_FRAMES} from './content';
import {renderProfile} from './renderProfiles';

/**
 * Regenerate the table with `python tools/measure_hitboxes.py`.
 *
 * Ground-plane body circles for enemy collision (projectile contact, targeting and area effects).
 *
 * Radii are measured from the shipped PMD walk sheets, not guessed: for every frame, take the widest
 * opaque row (alpha > 64) in the lower half of the body, take the median across all frames and
 * directions, multiply by the species' render scale, halve it and keep 80 %. That excludes transparent
 * padding, antennae and wing tips (Butterfree and Beedrill hover; their body core is used, not the
 * wing span). The circle is centred on the entity's ground anchor, the same point the sprite's feet
 * are drawn at.
 *
 * Elites and bosses are drawn larger (`presentationScale`); their hitbox scales by exactly the same
 * factor, because that is how big they look, not because of their rank.
 */
export const BODY_RADIUS_BASIS=.8;
export const ENEMY_BODY_RADII:Readonly<Record<string,number>>={
 caterpie:13,weedle:12,metapod:15,kakuna:10.5,pidgey:12,butterfree:17,pikachu:16,pidgeotto:17.5,beedrill:20.5,
 // Starter families, should they ever appear as foes or be needed for player-side checks.
 bulbasaur:18,ivysaur:19,venusaur:26,charmander:14.5,charmeleon:17.5,charizard:25.5,squirtle:16.5,wartortle:18,blastoise:23,
};
/** The radius every pre-v0.5.1 check assumed. Retained as the player's body and the default footprint. */
export const LEGACY_BODY_RADIUS=14;
export const MIN_BODY_RADIUS=8,MAX_BODY_RADIUS=40;

/** Draw-size multiplier used by the renderer for elites and bosses. Simulation and renderer share it. */
export function presentationScale(e:{boss:boolean;elite:boolean}){return e.boss?1.38:e.elite?1.18:1;}

/** Species footprint before presentation scaling. Unknown species estimate from frame width and render scale. */
export function speciesBodyRadius(species:string){
 const known=ENEMY_BODY_RADII[species];if(known!==undefined)return known;
 const frame=SPRITE_FRAMES[species];if(!frame)return LEGACY_BODY_RADIUS;
 // Opaque bodies fill roughly 60 % of a PMD frame's width.
 return Math.round(frame.width*.6*renderProfile(species).scale/2*BODY_RADIUS_BASIS*2)/2;
}

export function bodyRadius(e:{species:string;boss:boolean;elite:boolean}){
 return Math.max(MIN_BODY_RADIUS,Math.min(MAX_BODY_RADIUS,speciesBodyRadius(e.species)*presentationScale(e)));
}

/**
 * How much further than the legacy radius-14 footprint a body reaches. Area and line checks that
 * were authored against centre distance with an implicit 14-unit body add this, so a 14-unit body
 * keeps exactly its previous membership and larger or smaller bodies gain or lose only their
 * visible difference.
 */
export function bodyExtent(e:{species:string;boss:boolean;elite:boolean}){return bodyRadius(e)-LEGACY_BODY_RADIUS;}
