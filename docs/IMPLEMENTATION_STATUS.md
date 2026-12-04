# Implementation status (v0.5.1)

This page describes the current repository, checked against the code and the test suite. The
per-version reports in this folder hold the detail and the history; this page says what is true now.
Anything not listed under "Implemented" should be treated as not done.

## Implemented

### Playable Pokémon

- **Starters.** A fresh save can play Bulbasaur, Charmander and Squirtle.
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

- **Registry.** There are 52 moves. The Bulbasaur family has the approved 43-move catalogue. Charmander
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

### Player projectiles (v0.5.1)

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

See [V051_PLAYER_PROJECTILES.md](V051_PLAYER_PROJECTILES.md).

### Items and pickups

- 40 held items, with up to 4 equipped (shown in the HUD).
- 8 slotless consumables: Potion, Super Potion, Hyper Potion, Full Restore, Oran Berry, Sitrus Berry,
  Lum Berry, Rare Candy.
- 6 vitamins.
- EXP Candy in five sizes, attracted from 64 units (up to 289 with Magnet rank 5).
- Poké, Great and Ultra Ball reward tiers.

### Stages and world

- **Viridian Forest is the only playable stage.** It streams 64 × 64-tile chunks, built from the run's
  seed. Each run gets a fresh seed; `?seed=` replays one.
  - The world feels open-ended, with regional groves, ponds, cliffs, campsites and landmarks.
  - Enemies navigate on a shared flow field.
  - Encounters come in phases, followed by a three-phase Beedrill boss in its own arena.
- **Campaign map.** A Kanto map shows 27 locations, each with artwork. Every location except Viridian
  Forest is a labelled preview.

### Menus, input and accessibility

- **Menus.** The title screen, Play mode selection (multiplayer is explicitly unavailable), Character
  Selection, the Pokédex, Research/Statistics and Settings.
- **Input.** Menus work with mouse, keyboard and controller. Gameplay supports keyboard, controller and
  touch/pointer drag movement.
- **Saved settings.** Reduced motion, damage numbers, screen shake and fullscreen state. Reduced motion
  simplifies menu motion and combat effects without changing simulation outcomes.

### Save system

- **Format.** The save is in `localStorage` as save version 2, with migration from version 1. It
  stores unlocks, the Pokédex, research counters, personal bests, settings, favourites, campaign
  progress and TM discoveries.

## Validation

These results are for the v0.5.1 release branch (`v051-player-projectiles`, code as of `84b0378`).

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
- Evolution resets max HP to the new form's base value (`evolveTo` in `src/simulation.ts`), discarding
  the max HP gained from earlier level-ups. Current HP shifts by the max-HP difference, which is positive
  for every evolution in the current roster under normal progression.
- Older melee, beam and charge pushes keep fixed distances and do not use the shared knockback
  resistance and immunity rules.

## Not implemented

- Any playable stage other than Viridian Forest (Mt. Moon, S.S. Anne and the later Kanto stops are
  previews only).
- The full Charmander and Squirtle movesets (the equivalent of the Bulbasaur family's 43 moves).
- Caterpie or any other new playable family.
- Audio.
- Multiplayer.
- Resuming a run mid-way.
- The full achievement reward UI.
- Pokédex search and filtering.
- National catalogue or official move-data import.
