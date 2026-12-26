# Implementation status (v0.9.0)

This page describes the current repository, checked against the code and the test suite. The
per-version reports in this folder hold the detail and the history; this page says what is true now.
Anything not listed under "Implemented" should be treated as not done.

## Implemented

### The Kanto expansion (v0.9.0)

The full account, including what is and is not verified, is in
[V090_KANTO_EXPANSION.md](V090_KANTO_EXPANSION.md); the generated catalogues are in [v090/](v090/).
Where a bullet further down this page describes the pre-v0.9.0 state, this section supersedes it.

- **Species.** All 151 Kanto species are combat definitions with stats, a wild role, native walk,
  attack, special and hurt frames and a portrait. Every one appears in at least one stage.
- **Playable families.** 79 families (every Kanto evolution line) can be chosen as a starting partner
  once unlocked. Bulbasaur, Charmander and Squirtle are available from the start; the other 76 have a
  requirement the save can meet (a stage clear or a wild defeat count). The legendary birds, Mewtwo and
  Mew are tied to the late optional stages.
- **Moves.** 290 moves, each with gameplay, an effect, an icon and a description. Family pools, upgrade
  chains and fusions are data in `src/data/kantoFamilies.ts`.
- **Evolution.** Level, stone, branching (Eevee, Oddish/Gloom, Poliwhirl, Slowpoke) and trade-equivalent
  evolutions. Evolving now keeps the max HP a run has earned.
- **Stages.** 32 destinations are playable: Viridian Forest plus 31 bounded stages (19 further main
  stops, 7 optional areas, 3 starter trails, 2 hidden areas), each with its own layout, theme, props,
  residents, hazard zones, elites and boss team.
- **Campaign.** The main route opens stop by stop. Clears award partners, Technical Machines and the
  eight badges. The two hidden areas appear on the map only after their entrance is found in play.
- **Saves.** Version 2 saves load unchanged; new progress is additive.


### Playable Pokémon

- **Starters.** A fresh save can play Bulbasaur, Charmander and Squirtle. (v0.9.0 adds 76 more families; see above.)
- **Evolution.** Each starter evolves at level 16 and again at level 36, giving 9 forms:
  - Bulbasaur → Ivysaur → Venusaur
  - Charmander → Charmeleon → Charizard
  - Squirtle → Wartortle → Blastoise
- **Weedle line (unlockable).** Weedle → Kakuna (level 7) → Beedrill (level 10). Defeating the Viridian
  Forest Beedrill adds Weedle to the save. Character Selection then shows it as unlocked and selectable,
  with Tackle as its starting move. Verified in this pass: a browser test starts a real Weedle run, which
  attacks, defeats enemies, levels up and evolves with the matching sprite and no console errors. Unit
  tests cover the unlock and both evolutions. Its learnset is only Tackle and Poison Powder; a fuller
  Weedle-line moveset is not part of this release.
- **Character Selection** shows registered base forms only. The Pokédex shows the numbered
  151-species grid with discoveries.

### Moves and progression

- **Registry.** Before v0.9.0 there were 52 moves (290 now). The Bulbasaur family has the approved 43-move catalogue. Charmander
  and Squirtle keep their earlier, smaller catalogues.
- **Signature moves** transform on evolution and keep their slot, rank and cooldown progress:
  - Vine Whip → Power Whip
  - Scratch → Metal Claw → Dragon Claw
  - Tackle → Water Gun → Hydro Pump
- **Optional upgrade chains.** There are six, gated by rank 5 and TM discoveries. See
  [V050_MOVE_SYSTEM.md](V050_MOVE_SYSTEM.md).
- **Fusions.** There are four rare fusions; both ingredients must be at rank 5:
  - Razor Leaf + Petal Dance → Petal Blizzard (Venusaur only)
  - Energy Ball + Sunny Day → Solar Beam
  - Toxic + Sludge Bomb → Sludge Wave
  - Synthesis + Grassy Terrain → Ingrain
- **Slots.** A Pokémon has 3, then 4, then 5 move slots as it evolves. Ranks go from 1 to 5. Five
  masteries become available at every 20th level.
- **Combat.** Moves resolve through data-driven combat profiles: line, homing, multishot, explosion,
  cyclone, columns, charge, drain, cloud, beam, radial and support. These provide statuses, buffs,
  terrain zones, charge-ups and recovery.

### Player projectiles (v0.5.1, integrated in v0.7.3)

Twelve moves are real travelling bodies whose damage resolves only on contact:

- Charmander line: Ember, Dragon Rage
- Squirtle line: Bubble
- Bulbasaur line: Razor Leaf, Magical Leaf, Bullet Seed, Seed Bomb, Acid Spray, Sludge Bomb, Energy
  Ball, Leech Seed, Worry Seed

Their behaviour includes:

- Swept, tunnel-free enemy contact with a grid broad phase.
- Measured per-species enemy hitboxes, scaled by elite/boss draw size, used consistently by projectile
  contact, targeting and area effects. A `?debug=1` view draws them.
- One terrain rule for player and enemy shots: over water, stopped by cliffs and solid props, with
  per-move and per-source overrides.
- Lobbed Seed Bomb and Sludge Bomb: they arc to the target's position over a ground shadow and detonate
  on landing. Energy Ball stays a straight explosive.
- Optional per-move knockback (Seed Bomb, Energy Ball, Dragon Rage, Sludge Bomb). Bosses and elites
  resist it, it never pushes through terrain, and a 0.4 s immunity prevents pinning.
- Turn-limited homing.
- Piercing with each enemy hit at most once per shot.
- Straight explosives that detonate at an enemy, a wall or the end of their range.
- A cap of 256 flights.
- Move-specific silhouettes, trails and contact bursts.

- Integrated with the v0.7.x streamed forest: shots stop at solid trees, rocks and logs and at
  unloaded space, pass through landmark set pieces exactly where walking does, and draw in the world
  layer above the canopy shade with pixel-sharp (NEAREST) textures.

See [V073_PLAYER_PROJECTILES.md](V073_PLAYER_PROJECTILES.md).

### Items and pickups

- 40 held items, with up to 4 equipped (shown in the HUD).
- 8 slotless consumables: Potion, Super Potion, Hyper Potion, Full Restore, Oran Berry, Sitrus Berry,
  Lum Berry, Rare Candy.
- 6 vitamins.
- EXP Candy in five sizes, attracted from 64 units (up to 289 with Magnet rank 5).
- Poké, Great and Ultra Ball reward tiers.

### Stages and world

- **Viridian Forest** (the only playable stage before v0.9.0) streams 64 × 64-tile chunks, built from the run's
  seed. Each run gets a fresh seed; `?seed=` replays one.
  - The forest is endless and open (v0.7.0): sparse seeded trees, rocks and logs on grass, with no
    water, cliffs or maze walls, and regional motifs. Old maze saves migrate without restoring walls.
  - Terrain and rock polish (v0.7.1) keeps prop footprints apart across chunk seams.
  - Optional landmarks stream in any direction: campsites, ancient trees and TM caches, drawn as
    walkable set pieces with one-time discovery banners (v0.7.2).
  - Procedural canopy lighting (v0.7.2): deterministic rounded shade with sunlit openings and lit
    landmark patches, set by a canopy intensity setting (default: shaded).
  - Enemies navigate on a shared flow field.
  - A 30-minute run (v0.6.0) with encounter phases, four earnable TM field-research rewards, and a
    three-phase Beedrill boss that arrives near the player with readable windups.
- **Rendering (v0.6.2).** Pokémon, attack and VFX sprites use NEAREST filtering, and missing pickup,
  item or prop textures fall back to generated art instead of Phaser's placeholder squares.
- **Presentation (v0.8.0).** The forest floor is baked into one texture per 512-unit page with five
  grass tones, ground details and prop contact shadows. The canopy has dappled light and a warm wash
  in openings. Landmarks have ground dressing, pickups have contact shadows, enemy shots are pixel
  sprites, and hit, defeat, pickup, level-up and evolution feedback is pooled and capped. Entity
  shadows remain off. See [V080_GRAPHICS_OVERHAUL.md](V080_GRAPHICS_OVERHAUL.md).
- **Campaign map.** A Kanto map shows 30 locations (32 once both hidden areas are found). Since v0.9.0
  every one can be entered when its requirement is met.

### Menus, input and accessibility

- **Menus.** The title screen, Play mode selection (multiplayer is explicitly unavailable), Character
  Selection, the Pokédex, Research/Statistics and Settings.
- **Input.** Menus work with mouse, keyboard and controller. Gameplay supports keyboard, controller and
  touch/pointer drag movement.
- **HUD.** A compact combat HUD keeps the battlefield clear (v0.6.1); narrow phones get a native-size
  HTML move and item panel.
- **Saved settings.** Reduced motion, damage numbers, screen shake, sound effects and volume, canopy
  intensity and fullscreen state. Reduced motion
  simplifies menu motion and combat effects without changing simulation outcomes.

### Save system

- **Format.** The save is in `localStorage` as save version 2, with migration from version 1. It
  stores unlocks, the Pokédex, research counters, personal bests, settings, favourites, campaign
  progress and TM discoveries.

## Validation

### Graphics overhaul (v0.8.0)

Typecheck clean; 44 unit test files, 653 tests passing; production build succeeds (1,824.06 kB main
bundle); production-preview browser tests 19 of 19; full browser suite 145 passed, 13 failed and 10
skipped of 168. The 13 failures are the same pre-existing legacy tests listed below, and the 10
skipped tests are the opt-in capture harness. Details: [V080_GRAPHICS_OVERHAUL.md](V080_GRAPHICS_OVERHAUL.md).

### Post-integration (v0.7.3)

These results are for the merged branch (`v051-player-projectiles` merged with `main` at `82351d9`).

| Check | Command | Result |
| --- | --- | --- |
| Typecheck | `pnpm typecheck` (`tsc --noEmit`) | Clean |
| Unit tests | `pnpm test` (`vitest run`) | 43 files, 636 tests passing (`main` alone: 42 files, 628; new: `tests/v073WorldIntegration.test.ts`, 8) |
| Production build | `pnpm build` | Succeeds. The main bundle is 1,804.95 kB (449.24 kB gzip); Vite warns that it is over 500 kB. |
| Production-preview browser tests | `playwright test --config playwright.production.config.ts` | 19 of 19 passed (v0.6.2 diagnostics and sprite sharpness, v0.7.1 rocks, v0.7.2 landmarks and canopy) |
| Browser tests | `playwright test` (bundled Chromium, 4 workers) | 154 tests: 141 passed, 13 failed, in 5.0 minutes (second run). The first run had 137 passed and 17 failed; the 4 extra failures passed when re-run on their own. |

**The 13 browser failures are pre-existing on `main`.** The same 13 tests also fail on an unmodified
checkout of `main` at `82351d9`, run with the same 4 workers. They are older specs written for the
v0.3–v0.5 world and settings, which v0.6.0–v0.7.2 intentionally changed:

- ponds, cliffs, the Beedrill Nest and maze templates in `game.spec.ts` (5 tests), `worldGallery.spec.ts`
  (2) and `forestStreaming.spec.ts` (1);
- the settings shape with sound and canopy fields, and the research layout, in `menu.spec.ts` (2);
- one test each in `v036.spec.ts` (shadows and chunk unloading) and `movementInput.spec.ts` (HUD controls),
  which fail with the same assertion on `main`;
- a LINEAR player-sprite filter in `v050MoveSystem.spec.ts` (1), which v0.6.2 made NEAREST.

`main`'s CI runs only the newer subsets, and they all pass here. This integration does not modify or
skip those older specs; updating them to the v0.7 world is separate work.

**The 4 timing-dependent failures** (first run only) are `game.spec.ts` "menu to deterministic run",
`items.spec.ts` "baseline, Magnet ranks", `campaign.spec.ts` "completed forest" and
`characterRoster.spec.ts` "four supported resolutions". All four use fixed `waitForTimeout` sleeps.
They passed when re-run, and they passed in the second full run.

**Stress and replay** (post-integration):

- 256 flights against 600 enemies: 2.89 ms per tick, peak 5,433 collision tests per tick.
- 400 enemies with projectile moves for 10 simulated seconds: 0.92 s.
- Boss volleys and player projectiles in the open streamed forest replay with identical state hashes
  (new test). The crowded, lobbed and knockback replays and the 20/30/60/144 Hz landing checks still pass.
- The v0.7.x world-generation, streaming, canopy and landmark suites (`endlessForest`,
  `forestStreaming`, `forestMilestone`, `v071TerrainPolish`, `v072Canopy`, `v072Landmarks`) all pass.

### Pre-integration (v0.5.1, historical)

These results are for the v0.5.1 branch before the merge (code as of `84b0378`), in the v0.5.0 forest.

| Check | Command | Result |
| --- | --- | --- |
| Typecheck | `pnpm typecheck` (`tsc --noEmit`) | Clean |
| Unit tests | `pnpm test` (`vitest run`) | 37 files, 602 tests passing |
| Production build | `pnpm build` | Succeeds. Vite warns that the main bundle is over 500 kB. |
| Browser tests | `npx playwright test` | 122 tests, 122 passed, in 6.0 minutes (bundled Chromium, 4 workers) |

**Browser-test environment.** Playwright's bundled Chromium, headless shell and ffmpeg are installed,
so the recording tests run. `playwright.config.ts` now fixes `workers: 4`. Playwright's default (half the
CPU cores, 16 on the validating machine) starved each WebGL game loop. Under that load, tests that slept
for a fixed time and then asserted state failed depending on order, and some browsers crashed. The
separate Chrome-channel config was removed.

**Order-dependent failures fixed at their root.** The two `e2e/game.spec.ts` failures ("no enemies yet",
"`hpLayout` not ready") were fixed by waiting for the scene's simulated time and readiness instead of
fixed sleeps. The dense-combat healing check in `e2e/v050MoveSystem.spec.ts` now arms and steps the
moves inside one paused block and measures Synthesis's own HP change, instead of racing live frames. No
test was skipped, no assertion weakened and no timeout raised.

**Stress and replay.** These are part of the unit suite:

- 256 flights against 600 enemies: 3.4 ms per tick, peak 5,433 collision tests per tick.
- 400 enemies with projectile moves for 10 simulated seconds: 0.8 s.
- Crowded projectile replay, and lobbed plus knockback replay, both reproduce identical state hashes.
- Landing and contact times match at 20, 30, 60 and 144 Hz.

## Known limitations

- Most Pokémon have only their imported walk sheets and native action frames. Dedicated hit and
  evolution animation sheets remain an asset-pipeline task.
- Enemy hitboxes are ground-plane circles; hovering species are hit through their ground footprint.
- Enemy projectiles share the projectile terrain rule but are still point-sampled per step, not swept.
- Lobbed shots do not lead moving targets.
- The production bundle is a single chunk over 500 kB.
- Thirteen older browser specs (written for the v0.3–v0.5 world and settings) fail on `main` as well as
  here; see [Validation](#validation). `main`'s CI runs only the newer browser subsets.
- Older melee, beam and charge pushes keep fixed distances and do not use the shared knockback
  resistance and immunity rules.

## Not implemented

- Trainer, Gym Leader and Team Rocket character sprites: leaders appear as their Pokémon teams.
- New held items or item rewards from stages (rewards are partners, Technical Machines and badges).
- Game Corner minigames and fossil revival: both stops are combat challenges.
- Human balance testing of the 31 new stages (a scripted bot has played them; see the v0.9.0 report).
- Music. (Gameplay sound effects are synthesized Web Audio cues since v0.6.0.)
- Multiplayer.
- Resuming a run mid-way.
- The full achievement reward UI.
- Pokédex search and filtering.
- Species beyond the first 151.
