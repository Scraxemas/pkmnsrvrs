# v0.5.1 — Player projectiles

Player projectile moves now travel as real simulated bodies. A launch only starts the character's
attack animation and creates the flights. Damage, status, healing, kill credit, rewards and every
other combat effect happen only when the fixed-step simulation detects contact.

![Ember, Razor Leaf, Bullet Seed and Sludge Bomb: launch, travel, impact](qa/v051/featured-launch-travel-impact.png)

![All twelve projectile moves in flight](qa/v051/all-moves-travel.png)

The `docs/qa/v051/` captures come from `e2e/projectileShowcase.spec.ts`. There are launch, travel and
impact frames for Ember, Razor Leaf, Bullet Seed and Sludge Bomb, and a travel frame for every move.

## Architecture

| Layer | File | Responsibility |
| --- | --- | --- |
| Flight data | `src/playerProjectiles.ts` → `PLAYER_PROJECTILE_PROFILES` | Speed, body radius, guidance, turn rate, detonation, volley spacing, per move |
| Flight simulation | `src/playerProjectiles.ts` → `launchPlayerProjectiles`, `stepPlayerProjectiles` | Launch, release, steering, swept enemy and terrain contact, expiry, the cap |
| Contact resolution | `src/moveCombat.ts` → `resolveProfileProjectileImpact`; `src/simulation.ts` → `resolveLegacyProjectileImpact` | The only code paths that apply projectile damage and effects |
| Terrain rule | `src/worldgen.ts` → `blocksProjectile` | What stops a shot (separate from walking collision) |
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
| Launch time, origin, initial aim | Which enemies are inside an explosive blast |

So a shot fired before an evolution, a rank-up, a fusion or a slot replacement still resolves as the
move and rank that fired it. Items picked up mid-flight apply at contact, the same way they apply to
any strike that resolves on that tick.

## Supported moves

| Move | Owner | Speed | Radius | Behaviour | Silhouette |
| --- | --- | --- | --- | --- | --- |
| Ember | Charmander line | 600 | 6 | Straight; one shot per target, up to the rank's count | Flame comet facing its heading, with an ember trail |
| Dragon Rage | Charmander line | 560 | 9 | Straight, fixed damage | Large violet comet with a long tail |
| Bubble | Squirtle line | 260 | 8 | Slow spread, 0.05 s between bubbles, slows on hit | Round bubble that gently breathes and pops into a ring |
| Razor Leaf | Bulbasaur line | 600 | 5 | Straight piercing shot (pierce budget = target limit), each enemy hit at most once | Single fast-spinning leaf, with a green cut on each pierce |
| Magical Leaf | Bulbasaur line | 440 | 6 | Homing, turn rate 7 rad/s rising with age | Leaf banking along its curve, with a sparkle trail |
| Bullet Seed | Bulbasaur line | 700 | 4 | Rapid volley, 0.035 s apart | Small seeds with their own motion streak |
| Seed Bomb | Bulbasaur line | 420 | 8 | Explosive: area blast at contact, at a wall, or at the end of its range | Large tumbling seed; burst scaled to the real blast radius |
| Acid Spray | Bulbasaur line | 500 | 5 | Straight piercing line (up to 3) with Defence Break | Flattened purple acid splash with drips |
| Sludge Bomb | Bulbasaur line | 380 | 9 | Explosive, poisons, bonus vs. poisoned targets | Tumbling toxic glob; poison ring at the real blast radius |
| Energy Ball | Bulbasaur line | 420 | 9 | Explosive | Ringed green orb, nose-first, star burst |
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
- **Explosives** detonate where they stop: on an enemy, on blocking terrain, or at the end of their
  range. The blast takes the struck enemy first, then others by distance (ties broken by id), up to the
  move's target limit. A blast with no enemies inside still shows its burst, but deals no damage.
- **Non-explosives** that reach their range or hit terrain emit one damage-free terminal event
  (`contact: 'range' | 'terrain'`). The renderer shows a small fizzle for it.
- **Defeat.** If the user is at 0 HP, every flight is retired before contacts are tested. There are no
  posthumous kills, lifesteal or rewards.

## Collision handling

- **Enemies.** Each flight sweeps the segment travelled this step against a circle of radius
  `projectile radius + 14` around each candidate (`segmentCircleEntry`). The radius-14 body matches the
  existing contact and targeting code. Contact resolves at the exact entry point. An overlap at the
  muzzle resolves at `t = 0`.
- **Broad phase.** Live enemies go into a 64-unit uniform grid, rebuilt once per step. Each flight only
  tests enemies in the cells covering its swept bounding box. A fuzz test with 40 random scenes checks
  that the grid finds exactly the same first contact as an exhaustive sweep.
- **Terrain.** `blocksProjectile` stops shots at cliffs, solid props, the ancient tree and unloaded
  space. **Shots now fly over water**, which `collides()` treats as solid for walking. Before, a shot
  aimed across a pond burst at the shoreline. The sweep samples every 6 units or less and then bisects
  six times, so fast shots cannot skip a wall corner.
- **Tunnelling.** Enemy contact is analytic, so speed does not matter. A shot moved 10,000 units per
  second still hits three enemies in nearest-first order.
- **Chunk streaming.** When chunks stream, flights more than 1,600 units from the user are retired
  along with other transient actors.
- **Simultaneous shots.** Several shots can strike one enemy on the same step. A shot whose victim has
  already died this step passes through the body and can hit the enemy behind it. Kill credit is
  awarded once, by the main simulation's death sweep.

## Run lifecycle

| Situation | Behaviour |
| --- | --- |
| Pause, level-up and reward cards | The game scene pauses, so neither the simulation nor flights advance. On resume they continue on the same path (browser test). |
| Boss arena transfer | `beginBossEncounter` clears all flights. Beedrill's later phase changes do not need to. |
| Evolution, upgrades, fusion | In-flight shots keep the move and rank they were fired with (unit test). |
| Victory, defeat, return to menu | The game scene's shutdown destroys every projectile, trail and effect sprite. A new run starts with an empty flight list and a fresh renderer (browser test). |
| Cap | At most 256 simultaneous flights; launches beyond that are dropped, never queued. At most 24 shots per activation. |

## Visual implementation

- **Frames.** Every VFX sheet is a four-frame life cycle: spawn, travel, burst, dissipate. Before this
  change, flights cycled through all four frames, so an in-flight Ember flashed its own explosion. Now
  flights draw only frames 0–1 and contact bursts draw only frames 2–3. A unit test and a browser test
  both enforce this.
- **Position.** The body is drawn at the interpolated simulated ground position, raised 14 px. The
  browser test checks 12 moves × 2 motion settings at `alpha` 0.5 and 1, with a tolerance of under
  0.01 px.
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
  - Kept: the projectile body, its heading and its exact path. Collision and simulation outcomes are
    identical, because presentation never feeds back into the simulation.

## Performance

These timings are from Vitest on the development machine, so treat them as relative, not absolute.

| Scenario | Result |
| --- | --- |
| 256-flight cap saturated (Bullet Seed, Razor Leaf, Magical Leaf, Sludge Bomb at rank 5) against 600 enemies, 90 ticks | 2.9–3.9 ms per tick including enemy AI; peak 5,574 enemy collision tests per tick (an exhaustive sweep would need ≥ 153,600) |
| Existing 400-enemy projectile-heavy battle, 10 simulated seconds | ~720–760 ms in total |
| Renderer | Projectile sprites are pooled (cap 256), as are trails (cap 384) and effects (cap 192); the per-step code reuses scratch arrays and the grid |

## Tests

New or extended unit tests live in `tests/playerProjectiles.test.ts` (48 tests) and
`tests/v050Rendering.test.ts`. They cover:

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

The browser tests are `e2e/projectileContact.spec.ts` (lethal contact timing and visual alignment,
with reduced motion on and off) and `e2e/projectileShowcase.spec.ts`. The showcase spec covers:

- All 12 moves stay in sync and never show burst frames, with reduced motion on and off.
- Screenshots of launch, travel and impact.
- Flights freeze during the level-up pause and continue on the same path afterwards.
- Return to menu and a new run leave nothing behind.

Validation results are listed in [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md#validation).

## Remaining limitations

- Every enemy uses a radius-14 body for projectile contact, including the visually larger elite and
  boss sprites. This matches the existing targeting and contact code. A per-species hit radius would
  be a balance change.
- Enemy projectiles still treat water as solid. Only player projectiles were changed.
- Projectile shots do not knock enemies back. Damage still staggers enemies as before.
- Explosives detonate at the end of their full range, not at the aim point. There is no lobbed arc.
- The projectile is drawn a fixed 14 px above the ground for every species. There is no per-species
  muzzle point.
- Charmander and Squirtle still have only their legacy projectile moves (Ember, Dragon Rage, Bubble).
  Their full movesets are not part of this release.
