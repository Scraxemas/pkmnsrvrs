# v0.7.3 — Projectile Combat Overhaul & Stabilization

Player projectile moves now travel as real simulated bodies. A launch only starts the character's
attack animation and creates the flights. Damage, status, healing, kill credit, rewards and every
other combat effect happen only when the fixed-step simulation detects contact.

**Release history.** This work was developed as v0.5.1 on `v051-player-projectiles` (code as of
`84b0378`), on top of v0.5.0. Meanwhile `main` shipped v0.6.0–v0.7.2: the 30-minute run polish and
audio cues, the compact HUD, pixel-sharp sprites, the endless open Viridian Forest, terrain and rock
polish, landmark set pieces and canopy lighting. For v0.7.3 the branch was merged with `main` at
`82351d9` and adapted to that architecture; see [Integration with v0.7.2](#integration-with-v072).
Sections below that describe the design apply unchanged. Measurements are labelled **pre-integration**
(v0.5.1, `84b0378`) or **post-integration** (v0.7.3).

## Integration with v0.7.2

![v0.7.3: Razor Leaf, Sludge Bomb and Seed Bomb in flight beside a campsite under the default shaded canopy](qa/v073/forest-1337-flight.png)

![v0.7.3: Seed Bomb and Sludge Bomb detonating on an elite Beedrill and Caterpie](qa/v073/forest-1337-impact.png)

![v0.7.3: second seed, mid-flight, with a Seed Bomb landing ring under a Caterpie](qa/v073/forest-20261102-flight.png)

![v0.7.3: canopy Off with reduced motion; arcs, shadows and contacts unchanged, no trails](qa/v073/forest-reduced-motion.png)

![v0.7.3 recording: Venusaur's projectiles in the streamed forest under the canopy](qa/v073/forest-projectiles.gif)

The `docs/qa/v073/` captures come from `e2e/v073ForestProjectiles.spec.ts`, which stages each shot in
the real v0.7.2 scene beside the nearest campsite or ancient-tree landmark. The `docs/qa/v051/`
captures further down are kept as the pre-integration record; they were taken in the v0.5.0 forest.

**Conflicts resolved** (four files; each side's intent kept, neither side taken wholesale):

| File | `main` (v0.7.2) | Branch (projectiles) | Resolution |
| --- | --- | --- | --- |
| `src/ui/menuData.ts` | `v0.7.2` | `v0.5.1` | `v0.7.3` |
| `src/moveVfx.ts` | Every VFX texture forced to NEAREST filtering (v0.6.2 sharpness fix) | Flight sprites draw only flight frames | Both: flight frame selection plus NEAREST |
| `src/simulation.ts` (boss) | The Beedrill boss arrives on a clear ring around the player; no teleport, no arena | Clear player flights on boss transfer | `main`'s in-place arrival, which also clears player flights along with enemy shots and hazards |
| `src/simulation.ts` (tick) | Forest discovery events each tick | `stepPlayerProjectiles` after enemy movement | Discovery first, then the unchanged projectile step order |
| `src/main.ts` | Audio cues, TM cache, discovery banners, victory/defeat after research sync | Projectile rendering sync each frame | `main`'s event loop kept intact, with the projectile sync inserted before it |

**Semantic incompatibilities found outside the conflicts:**

1. **Pixel filtering.** Projectile bodies and trail ghosts set LINEAR filtering on their textures. That
   undid v0.6.2's NEAREST requirement for every `vfx:` sheet as soon as a shot was drawn. Both now use
   `NEAREST_PIXEL_FILTER` from `src/pixelFiltering.ts`. A browser test checks that no `vfx:` texture is
   LINEAR after flights render.
2. **Boss arrival.** With the boss now arriving beside the player, a flight cleared at the transfer
   would otherwise survive and hit the new boss in its arrival frame. The arrival clears flights, and a
   unit test checks the player is not moved.
3. **Landmark ids.** v0.7.x streamed landmarks are prefixed (`campsite:`, `ancient-tree:`, `tm-cache:`)
   and are walkable, non-blocking set pieces. `blocksProjectile` and walking collision both still check
   only the exact `ancient-tree` id of the legacy fixed map, so shots pass through set pieces exactly
   where the player can walk. The solid trees, rocks and logs placed around them still stop shots.
4. **No water or cliffs.** The open forest has none, and `setWorldTerrain` rejects water and cliff
   edits. The `flying`/`grounded` difference therefore only applies on other maps and in unit tests.
   The rule is kept unchanged; no forest geometry was added for it.
5. **Rendering layers.** Ground terrain is depth 0, canopy shade 0.5, the world layer 1 and screen
   effects 2. Projectile bodies, lobbed shadows and landing rings live in the world layer, sorted by
   ground `y` with Pokémon and landmark art, so canopy shade falls on the ground under them and never
   on top of a shot. A browser test checks the order on two seeds.
6. **Streaming.** Flights already retire with other transient actors more than 1,600 units from the
   player. Unloaded chunks block shots, and a flight crossing a chunk seam keeps going as the world
   re-streams (unit tests).
7. **Local test runs.** `playwright.config.ts` from `main` starts Vite through `pnpm exec`. The
   four-worker setting is kept, and the config is unchanged.

**Unchanged by the merge:** canopy generation and its settings, landmark presentation and discovery,
regional generation, the 30-minute pacing, research rewards, audio, HUD layout, save version 2 and its
migrations, controls and accessibility settings. No balance values changed on either side.

## Pre-integration captures (v0.5.1)

![Ember, Razor Leaf, Bullet Seed, Seed Bomb and Sludge Bomb: launch, travel, impact](qa/v051/featured-launch-travel-impact.png)

![All twelve projectile moves in flight](qa/v051/all-moves-travel.png)

![Seed Bomb mid-arc: body above its ground shadow, faint landing ring on the target](qa/v051/lobbed-seedBomb-arc.png)

![Sludge Bomb detonating on its landing point](qa/v051/lobbed-sludgeBomb-landing.png)

![Recording (?debug=1, 30 Hz simulation steps): Seed Bomb and Sludge Bomb arc above their yellow ground-position circle to the target and detonate on landing; Energy Ball flies straight along the ground line](qa/v051/lobbed-and-straight-explosives.gif)

![Debug view (?debug=1): species hitboxes in orange, the player body in green, projectiles in white/yellow](qa/v051/hitboxes-debug.png)

The pre-integration `docs/qa/v051/` captures above come from `e2e/projectileShowcase.spec.ts` and `e2e/v051Refinement.spec.ts`.
There are launch, travel and impact frames for Ember, Razor Leaf, Bullet Seed, Seed Bomb and Sludge Bomb,
a travel frame for every move, mid-arc and landing frames for both lobbed moves, the hitbox debug view, and
an animated recording of the three explosives stepped through the real renderer.

## Architecture

| Layer | File | Responsibility |
| --- | --- | --- |
| Flight data | `src/playerProjectiles.ts` → `PLAYER_PROJECTILE_PROFILES` | Speed, body radius, trajectory (straight or lobbed), arc height, guidance, turn rate, detonation, volley spacing, terrain rule, knockback, per move |
| Enemy hitboxes | `src/hitboxes.ts` → `ENEMY_BODY_RADII`, `bodyRadius`, `bodyExtent` | Measured per-species ground circles, scaled by elite/boss presentation size |
| Knockback | `src/knockback.ts` → `applyKnockback` | Resistance, immunity window, terrain-safe stepping |
| Lobbed arc | `src/projectileArc.ts` → `projectileHeight` | Visual height above the ground position (shared by renderer and tests) |
| Flight simulation | `src/playerProjectiles.ts` → `launchPlayerProjectiles`, `stepPlayerProjectiles` | Launch, release, steering, swept enemy and terrain contact, expiry, the cap |
| Contact resolution | `src/moveCombat.ts` → `resolveProfileProjectileImpact`; `src/simulation.ts` → `resolveLegacyProjectileImpact` | The only code paths that apply projectile damage and effects |
| Terrain rule | `src/worldgen.ts` → `blocksProjectile` | What stops a shot, player and enemy alike (separate from walking collision) |
| Presentation data | `src/projectileVisuals.ts` → `PROJECTILE_VISUALS` | Artwork frames, size, orientation, trail, launch flash, contact burst |
| Presentation | `src/moveVfx.ts` → `MoveVfxRenderer.syncProjectiles`, `emitContact` | Pooled sprites drawn at interpolated simulated positions |

Principles kept:

- **Fixed step.** Flights advance only inside `tick()` at 30 Hz, after enemy movement and before
  enemy projectiles. Rendering interpolates `previousX/Y → x/y` and never writes to simulation state.
- **Determinism.** Contacts are sorted by entry time, then enemy id. All rolls (critical hits, status
  chances) use the seeded run RNG at the moment of contact. Flight state is included in `stateHash`.
- **Data-driven.** A future Charmander, Squirtle or Caterpie projectile needs one
  `PLAYER_PROJECTILE_PROFILES` entry and, optionally, one `PROJECTILE_VISUALS` entry. Moves without a
  hand-made visual entry get a flight-frame-only fallback.

### What is captured at launch and what is evaluated at contact

| Captured when the projectile is created | Evaluated at contact |
| --- | --- |
| Move id, rank and signature flag | Target typing, defence and current HP |
| Speed, radius, guidance, turn rate, detonation | Held items, masteries and active buffs (`aggregateItems` for that tick) |
| Range budget, pierce budget (`maxHits`), expiry time | Critical hit and status rolls (seeded) |
| Launch time, origin, initial aim; landing point for lobbed moves (fixed on release) | Which enemies are inside an explosive blast, and how far knockback can move them |

So a shot fired before an evolution, a rank-up, a fusion or a slot replacement still resolves as the
move and rank that fired it. Items picked up mid-flight apply at contact, the same way they apply to
any strike that resolves on that tick.

## Supported moves

| Move | Owner | Speed | Radius | Behaviour | Silhouette |
| --- | --- | --- | --- | --- | --- |
| Ember | Charmander line | 600 | 6 | Straight; one shot per target, up to the rank's count | Flame comet facing its heading, with an ember trail |
| Dragon Rage | Charmander line | 560 | 9 | Straight, fixed damage; knockback 12 | Large violet comet with a long tail |
| Bubble | Squirtle line | 260 | 8 | Slow spread, 0.05 s between bubbles, slows on hit | Round bubble that gently breathes and pops into a ring |
| Razor Leaf | Bulbasaur line | 600 | 5 | Straight piercing shot (pierce budget = target limit), each enemy hit at most once | Single fast-spinning leaf, with a green cut on each pierce |
| Magical Leaf | Bulbasaur line | 440 | 6 | Homing, turn rate 7 rad/s rising with age | Leaf banking along its curve, with a sparkle trail |
| Bullet Seed | Bulbasaur line | 700 | 4 | Rapid volley, 0.035 s apart | Small seeds with their own motion streak |
| Seed Bomb | Bulbasaur line | 380 | 8 | **Lobbed** (arc 62): lands on the target's position at release and bursts there; knockback 18 | Large tumbling seed above a ground shadow; burst scaled to the real blast radius |
| Acid Spray | Bulbasaur line | 500 | 5 | Straight piercing line (up to 3) with Defence Break | Flattened purple acid splash with drips |
| Sludge Bomb | Bulbasaur line | 340 | 9 | **Lobbed** (arc 74), poisons, bonus vs. poisoned targets; knockback 10 | Tumbling toxic glob above a ground shadow; poison ring at the real blast radius |
| Energy Ball | Bulbasaur line | 420 | 9 | Straight explosive (deliberately not lobbed); knockback 14 | Ringed green orb, nose-first, star burst |
| Leech Seed | Bulbasaur line | 500 | 5 | Homing; seeds and heals only on contact | Spinning seed with green drain motes |
| Worry Seed | Bulbasaur line | 430 | 5 | Homing status shot (Worried) | Pale spinning seed with a faint halo trail |

Each move is distinguished by artwork frame, size, orientation mode and trail, not by tint. A unit test
enforces that no two moves share the same silhouette signature.

## Flight behaviour

- **Release.** The first shot of an activation leaves from the user's position on the cast tick.
  Queued volley shots (Bullet Seed, Bubble, multi-target Ember) are *released* on their own tick: they
  leave from the user's current position, aimed at the target's current position. Before, they left
  from where the user had stood at cast time.
- **Straight shots** keep their release heading. A target that sidesteps is missed. An enemy that
  walks into the path is hit, whichever enemy was the intended target.
- **Homing shots** turn by at most `turnRate × (1 + 3 × age) × dt` per step. They bank visibly at
  first and are guaranteed to converge on circling targets. If the target dies, they retarget to the
  nearest live enemy within their remaining range that they have not already hit. With no candidate,
  they fly straight and only rescan every 0.1 s.
- **Piercing shots** record each enemy they hit. An enemy is never struck twice by one shot, even while
  the shot overlaps its body for several steps. The shot ends when its pierce budget is spent.
- **Lobbed shots** (Seed Bomb, Sludge Bomb) are described in [Lobbed trajectories](#lobbed-trajectories).
- **Straight explosives** (Energy Ball) detonate where they stop: on an enemy, on blocking terrain, or at the end of their
  range. The blast takes the struck enemy first, then others by distance (ties broken by id), up to the
  move's target limit. A blast with no enemies inside still shows its burst, but deals no damage.
- **Non-explosives** that reach their range or hit terrain emit one damage-free terminal event
  (`contact: 'range' | 'terrain'`). The renderer shows a small fizzle for it.
- **Knockback** is described in [Knockback](#knockback).
- **Defeat.** If the user is at 0 HP, every flight is retired before contacts are tested. There are no
  posthumous kills, lifesteal or rewards.

## Collision handling

- **Enemies.** Each flight sweeps the segment travelled this step against a circle of radius
  `projectile radius + bodyRadius(enemy)` around each candidate (`segmentCircleEntry`); see
  [Species hitboxes](#species-hitboxes). Contact resolves at the exact entry point. An overlap at the
  muzzle resolves at `t = 0`.
- **Broad phase.** Live enemies go into a 64-unit uniform grid, rebuilt once per step. Each flight only
  tests enemies in the cells covering its swept bounding box, padded by the largest live body radius
  (tracked during the rebuild). A fuzz test with 40 random scenes checks
  that the grid finds exactly the same first contact as an exhaustive sweep.
- **Terrain.** See [Projectile terrain rules](#projectile-terrain-rules). The sweep samples every 6
  units or less and then bisects six times, so fast shots cannot skip a wall corner.
- **Tunnelling.** Enemy contact is analytic, so speed does not matter. A shot moved 10,000 units per
  second still hits three enemies in nearest-first order.
- **Chunk streaming.** When chunks stream, flights more than 1,600 units from the user are retired
  along with other transient actors.
- **Simultaneous shots.** Several shots can strike one enemy on the same step. A shot whose victim has
  already died this step passes through the body and can hit the enemy behind it. Kill credit is
  awarded once, by the main simulation's death sweep.

## Species hitboxes

Every enemy used to be a radius-14 circle, whatever its size. Each species now has a measured ground
circle (`src/hitboxes.ts`), centred on the same ground anchor its sprite's feet are drawn at.

**How the radii were measured.** `python tools/measure_hitboxes.py` reads the shipped PMD walk
sheets. For every frame in every direction it takes the widest opaque row (alpha > 64) in the lower half
of the body. It then takes the median over all frames, multiplies by the species' render scale, halves
it and keeps 80 %. That excludes transparent padding, antennae and wing tips: Butterfree and Beedrill
use their body core, not their wingspan.

| Species | Radius | vs. 14 | Species | Radius | vs. 14 |
| --- | --- | --- | --- | --- | --- |
| Kakuna | 10.5 | −3.5 | Pikachu | 16 | +2 |
| Weedle | 12 | −2 | Butterfree | 17 | +3 |
| Pidgey | 12 | −2 | Pidgeotto | 17.5 | +3.5 |
| Caterpie | 13 | −1 | Beedrill | 20.5 | +6.5 |
| Metapod | 15 | +1 | | | |

Starter families have entries too (Bulbasaur 18 … Venusaur 26, Charmander 14.5 … Charizard 25.5,
Squirtle 16.5 … Blastoise 23), and an unknown species falls back to an estimate from its frame width, or
14. Results are clamped to 8–40.

**Elites and bosses.** The renderer draws elites at ×1.18 and bosses at ×1.38. The hitbox scales by
exactly that factor, through one shared `presentationScale` function, so it follows how big a body looks,
not its rank. Elite Pidgeotto is 20.7; the Beedrill boss is 28.3.

**Where it applies.**

| Check | Before | Now |
| --- | --- | --- |
| Projectile contact | `p.radius + 14` | `p.radius + bodyRadius(e)` |
| Auto-target range, line/beam/charge width, explosion, columns, terrain-zone membership (`moveCombat.ts`) | centre distance with an implicit 14 body | the same, plus `bodyExtent(e) = bodyRadius(e) − 14` |
| Explosive blast membership | centre distance ≤ blast radius | ≤ blast radius + `bodyExtent(e)` |
| Legacy moves: piercing aim, Wide Lens splash (`simulation.ts`) | `mods.impact + 14` | `mods.impact + bodyRadius(e)` |
| Unchanged | | Player body (14), enemy melee reach, enemy separation, all walking collision |

Adding `bodyExtent` rather than replacing the formulas keeps a radius-14 body's membership exactly as it
was: only the visible size difference moves.

**Debug view.** In a development build, `?debug=1` adds to the existing diagnostics overlay: orange
enemy hitbox circles with their ground anchor, the player's green body circle, white circles for
straight projectiles, yellow circles plus a landing cross for lobbed ones, and magenta circles for
enemy projectiles. All are drawn at simulation positions, not interpolated ones.

**Balance impact.** Measured over five seeded 30-second Venusaur runs against a mixed roster of 74
Caterpie, Weedle, Kakuna, Metapod, Pidgey, Butterfree and two elite Beedrill. The same runs were made
with every species forced back to 14:

| Move set (rank 3) | Enemies hit, radius 14 → species | Defeated, radius 14 → species |
| --- | --- | --- |
| Razor Leaf, Bullet Seed, Magical Leaf | 1,313 → 1,350 (+2.8 %) | 293 → 293 |
| Seed Bomb, Sludge Bomb, Energy Ball | 441 → 449 (+1.8 %) | 273 → 271 |
| Ember, Dragon Rage, Bubble | 885 → 908 (+2.6 %) | 272 → 275 |

Overall output is essentially unchanged. The difference is where it lands: small, fast bodies (Kakuna,
Weedle, Pidgey) are a little harder to hit, and large ones (Beedrill, Butterfree, elites, the boss) are
noticeably easier. The Beedrill boss's contact reach doubles for a radius-6 shot (20 → 34), which matches
what the player sees.

## Projectile terrain rules

One rule now covers player and enemy shots: `blocksProjectile(map, x, y, radius, rule)` in
`src/worldgen.ts`.

| Rule | Water | Cliffs | Solid props (trees, rocks, logs), ancient tree | Unloaded space |
| --- | --- | --- | --- | --- |
| `flying` (default) | passes over | stops | stops | stops |
| `grounded` | stops | stops | stops | stops |

- **Player shots** take the rule from `PLAYER_PROJECTILE_PROFILES[move].terrain` (default `flying`). The
  rule is copied onto each flight, so a single shot can also be overridden.
- **Enemy shots** take it from `ENEMY_PROJECTILE_TERRAIN[sourceSpecies]` (default `flying`). Before,
  enemy shots used walking collision and burst on water; they now cross ponds like player shots.
- **Lobbed shots** are airborne and ignore terrain in flight. Only their landing point is checked; see
  below.
- **Walking collision** (`collides`) is untouched and still treats water and cliffs as solid.
- **v0.7.x open forest.** The endless forest has no water or cliffs, so there both rules behave the
  same: solid trees, rocks and logs and unloaded space stop shots; landmark set pieces do not.

## Lobbed trajectories

A reusable, data-driven flight mode. A move opts in with `trajectory: 'lobbed'` and an `arcHeight` in
its `PLAYER_PROJECTILE_PROFILES` entry. Seed Bomb and Sludge Bomb use it. Energy Ball deliberately does
not. Rock Throw, Mud Bomb or a similar move would need only a profile entry (and optionally a visual).

- **Landing point.** Chosen on release: the target's ground position, clamped to the move's range. If
  that point is inside blocking terrain, it is pulled back along the throw line in 8-unit steps to the
  last clear point (or the user's own position). A target that walks away after the throw is missed.
- **Flight.** The ground position moves linearly from origin to landing over
  `max(0.32 s, distance / speed)`, measured from the launch time, so the landing step is the same at 20,
  30, 60 or 144 Hz (to within one step). Queued volley shots re-aim on release like straight shots.
- **No interception.** Enemies under the arc are not hit. A move can opt in with
  `interceptable: true`, in which case the first body the ground track touches takes the contact.
- **Terrain.** Nothing in flight stops a lobbed shot: it arcs over cliffs, trees and water. Its landing
  point is always clear ground.
- **Detonation.** On landing it ends with `contact: 'land'` and resolves its area damage through the
  same `resolveProfileProjectileImpact` path as every explosive, on that same simulation step. The burst
  visual is placed on that point and sized to the authoritative blast radius.
- **Height is presentation only.** `projectileHeight` in `src/projectileArc.ts` gives
  `4 × arcHeight × u × (1 − u)`, where `u` is ground progress. The simulation's `x, y` stays on the ground
  plane; collision, area damage and debug circles use it. The renderer draws the body `14 + height` px
  above its ground position.
- **Depth cues.** A pooled ground shadow under the body shrinks and fades as it climbs. A faint ring
  marks the landing point. The body grows by up to 18 % at the top of the arc and faces along its
  on-screen arc, so the climb and the fall read clearly.
- **Reduced motion.** The arc, shadow, landing ring and size cue all stay, because they show where the
  bomb will land. Tumbling spin and the trail are turned off, as for other projectiles.
- **Determinism.** No randomness; landing point, flight time and landing step depend only on state.
  Flight state is part of `stateHash`.

**Balance impact.** The same five seeded runs, Seed Bomb and Sludge Bomb only:

| Variant | Detonations | Enemies hit | Damage | Defeated |
| --- | --- | --- | --- | --- |
| Straight explosives (the earlier v0.5.1 behaviour) | 143 | 310 | 21,469 | 224 |
| Lobbed, with knockback (shipped) | 145 | 341 | 24,454 | 240 |
| Lobbed, no knockback | 143 | 347 | 24,507 | 241 |

Lobbing raises area hits by about 10 % and defeats by about 7 %, because a bomb is no longer spent on
the first small body in its path. It lands in the crowd it was aimed at. The trade-off is that a moving
target can walk out of the landing zone.

## Knockback

An optional, per-move `knockback` distance in `PLAYER_PROJECTILE_PROFILES`. Moves without it push
nothing, exactly as before.

| Move | Knockback |
| --- | --- |
| Seed Bomb | 18 |
| Energy Ball | 14 |
| Dragon Rage | 12 |
| Sludge Bomb | 10 |
| Every other projectile | none |

- **Direction.** Along the shot's velocity for a direct hit; outward from the centre for a blast (an
  enemy exactly at the centre is pushed along the velocity).
- **Order.** Applied after damage, to survivors only.
- **Resistance.** Bosses keep 15 % of the distance, elites 50 %.
- **No permanent crowd control.** A pushed body is immune to further knockback for 0.4 s, so sustained
  fire can move it at most `knockback × (seconds ÷ 0.4 + 1)`; a unit test checks that bound.
- **Terrain safety.** The push advances in 4-unit steps. It stops before the first step that would put
  the body inside walking collision (radius 14, the same test enemies walk with), so knockback can never
  carry an enemy into water or through a cliff, tree or rock.
- **Determinism.** No randomness or wall-clock time. The immunity time is part of the enemy state and
  of `stateHash`.
- **Unchanged.** The older melee/beam/charge pushes in `moveCombat.ts` and the legacy charge, piercing
  and spin pushes in `simulation.ts` keep their existing distances.

## Run lifecycle

| Situation | Behaviour |
| --- | --- |
| Pause, level-up and reward cards | The game scene pauses, so neither the simulation nor flights advance. On resume they continue on the same path (browser test). |
| Boss arrival | `beginBossEncounter` clears all flights when the Beedrill boss arrives beside the player (v0.7.x; earlier it teleported the player to an arena). Its later phase changes do not need to. |
| Evolution, upgrades, fusion | In-flight shots keep the move and rank they were fired with (unit test). |
| Victory, defeat, return to menu | The game scene's shutdown destroys every projectile, trail and effect sprite. A new run starts with an empty flight list and a fresh renderer (browser test). |
| Cap | At most 256 simultaneous flights; launches beyond that are dropped, never queued. At most 24 shots per activation. |

## Visual implementation

- **Frames.** Every VFX sheet is a four-frame life cycle: spawn, travel, burst, dissipate. Before this
  change, flights cycled through all four frames, so an in-flight Ember flashed its own explosion. Now
  flights draw only frames 0–1 and contact bursts draw only frames 2–3. A unit test and a browser test
  both enforce this.
- **Position.** The body is drawn at the interpolated simulated ground position, raised 14 px plus,
  for lobbed shots, the arc height. The browser test checks 12 moves × 2 motion settings at `alpha` 0.5
  and 1, with a tolerance of under 0.01 px. It also checks that only the two lobbed moves leave the
  ground line (peak lift over 30 px) and that every shadow is released after the run.
- **Orientation.** Artwork faces +x. `heading` bodies rotate to their velocity, so homing shots
  visibly bank. `spin` bodies tumble. `upright` bodies (Bubble) never rotate.
- **Trails** are pooled after-images placed backwards along the real last swept segment, never behind
  the launch origin. Cap: 384.
- **Launch flash.** A 0.12 s spark at the origin.
- **Contact bursts.** These sit on the exact contact point. Explosive bursts are sized to the
  authoritative blast radius so the visible area matches the damage area. Sludge Bomb adds a small poison
  core but keeps the ring transparent, so enemies and telegraphs stay visible.
- **Hit flash.** Struck enemies get a white silhouette flash, replacing the old 50 % alpha dip. It lasts
  0.07 s for projectile contacts and 0.1 s for other strikes. No screen shake was added.
- **Reduced motion.**
  - Off: spin, size pulsing, trails, launch flashes, the secondary blast layer and the white flash.
    Under reduced motion, a hit is shown as a gentle 60 % alpha dip instead.
  - Shortened: contact bursts.
  - Kept: the projectile body, its heading and its exact path, and the lobbed arc, shadow and landing
    ring. Collision and simulation outcomes are identical, because presentation never feeds back into
    the simulation.

## Performance

These timings are from Vitest on the development machine, so treat them as relative, not absolute.
Post-integration numbers are in [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md#validation); the
table below is the pre-integration (v0.5.1) record.

| Scenario | Result (pre-integration) |
| --- | --- |
| 256-flight cap saturated (Bullet Seed, Razor Leaf, Magical Leaf, Sludge Bomb at rank 5) against 600 enemies, 90 ticks | 2.9–3.4 ms per tick including enemy AI, after the hitbox, lobbed and knockback changes; peak 5,433 enemy collision tests per tick (an exhaustive sweep would need ≥ 153,600) |
| Existing 400-enemy projectile-heavy battle, 10 simulated seconds (includes lobbed Seed Bomb and Sludge Bomb) | 440–800 ms in total across runs |
| Renderer | Projectile sprites are pooled (cap 256), as are trails (cap 384), effects (cap 192) and lobbed shadow/landing-ring pairs (one per live lobbed flight, reused); the per-step code reuses scratch arrays and the grid |

Per-species radii cost one table lookup per candidate; the grid query pads by the largest live body
radius (28.3 for the boss) rather than a fixed 14, which is why the check count did not rise. Lobbed
flights skip the terrain sweep and the enemy sweep entirely while airborne, so they are cheaper than
straight shots.

## Tests

New or extended unit tests live in `tests/playerProjectiles.test.ts` (48 tests),
`tests/v050Rendering.test.ts` and `tests/v050Combat.test.ts`. They cover:

- Damage only at contact, for every move.
- Misses, dodges and interceptors.
- Water versus cliff.
- Explosive detonation at a wall and at range end.
- Harmless expiry.
- Bounded homing turns and convergence.
- Retarget throttling.
- Volley release position and aim.
- Defeat cleanup.
- Simultaneous shots.
- Point-blank contact.
- Pierce caps in a crowd.
- Broad-phase parity with an exhaustive sweep (fuzz).
- Capture at launch versus evaluation at contact.
- Deterministic replay.
- Time-step independence (20, 30, 60 and 144 Hz).
- Saturation at the cap.
- The flight/burst frame contract and silhouette uniqueness.

`tests/v051Refinement.test.ts` (25 tests) covers the refinement pass:

- Measured radii, elite/boss presentation scaling and the legacy-14 neutrality of `bodyExtent`.
- Off-centre shots that hit a Beedrill but miss a Kakuna or Caterpie at the same offset; a boss struck
  at the edge of its drawn body.
- Blast membership by body edge, not centre.
- Player and enemy shots over water and stopped by cliffs, with per-source and per-shot overrides;
  walking collision unchanged.
- Lobbed flight: no hits on bodies underneath, landing on the release-time target position, range
  clamp, arcing over a cliff, landing pulled off blocking terrain, opt-in interception, the height
  curve, identical landing step at 20/30/60/144 Hz, and the renderer's body/shadow/landing ring with
  reduced motion on and off.
- Knockback resistance, immunity, terrain safety, direct versus radial direction, no push for moves
  without knockback, and the displacement bound under sustained fire.
- Deterministic replay of lobbed and knockback combat.

The browser tests are `e2e/projectileContact.spec.ts` (lethal contact timing and visual alignment,
with reduced motion on and off) and `e2e/projectileShowcase.spec.ts`. The showcase spec covers:

- All 12 moves stay in sync and never show burst frames, with reduced motion on and off.
- Screenshots of launch, travel and impact.
- Flights freeze during the level-up pause and continue on the same path afterwards.
- Return to menu and a new run leave nothing behind.

`e2e/v051Refinement.spec.ts` covers:

- Seed Bomb and Sludge Bomb arcing more than 40 px above a shadow at their ground position, the landing
  ring on the release-time target, no hit on the body underneath, and detonation with area damage on the
  marked point, with reduced motion on and off.
- The `?debug=1` hitbox view, including a boss drawn at ×1.38 of the same species' radius.
- A real Weedle run that attacks, defeats enemies, levels and evolves without console errors.

v0.7.3 adds projectile × world regression tests. `tests/v073WorldIntegration.test.ts` (8 tests) runs in
the default streamed forest:

- A straight shot stops at a solid forest tree or rock exactly where walking is blocked; a lobbed Seed
  Bomb arcs over the same tree and hits the enemy behind it.
- Landmark set pieces are non-blocking for shots, matching walking collision.
- No water or cliffs appear in the forest, even from rejected legacy terrain edits, so `grounded` and
  `flying` agree everywhere there.
- A flight crosses a chunk seam while the player moves and the world re-streams.
- Unloaded space stops shots, and flights left far behind are retired.
- The boss arrival clears flights without moving the player.
- Boss volleys and player projectiles replay deterministically together.

`e2e/v073ForestProjectiles.spec.ts` (3 tests) checks, in the real scene on two seeds and with the
canopy Off under reduced motion: layer order (ground < canopy < world), projectiles in the world layer,
one shadow per lobbed flight, NEAREST filtering on every `vfx:` texture, and landings that deal damage.

Validation results are listed in [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md#validation).

## Remaining limitations

- Hitboxes are circles on the ground plane. Tall or hovering species (Butterfree, Beedrill) are hit
  through their ground footprint, not their airborne silhouette, and a projectile is always drawn a
  fixed 14 px above the ground. There is no per-species muzzle point or vertical hit test.
- The hitbox table is measured offline (`tools/measure_hitboxes.py`); a new species without an entry
  uses an estimate from its frame width until the table is regenerated.
- Lobbed shots commit to their landing point on release, with no lead on a moving target. Their arc is
  drawn on the ground track with screen-space height, not a 3D trajectory, so a throw straight up or
  down the screen shows the arc as vertical lift only.
- Knockback is applied only by player projectiles. The older melee, charge and beam pushes keep their own
  fixed distances and do not use the resistance or immunity rules.
- Enemy shots use the shared terrain rule but are still point-sampled once per step (not swept), as
  before; a very fast enemy shot could pass a thin prop corner.
- Evolution resets max HP to the new form's base value, discarding max HP gained from level-ups. This
  predates v0.5.1 and was found while verifying Weedle; it is not changed here.
- The production bundle is still a single chunk over 500 kB (Vite warning).
- Thirteen older browser specs fail on `main` as well as on this branch (see
  [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md#validation)); they are outside this integration.
- Charmander and Squirtle still have only their legacy projectile moves (Ember, Dragon Rage, Bubble).
  Their full movesets are not part of this release.
