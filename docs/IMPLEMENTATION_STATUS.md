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
- **Weedle line.** Records exist for Weedle → Kakuna → Beedrill. Weedle is added to the save's unlocked
  list after the Viridian Forest boss. Its playability was not re-verified in this pass.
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
- Terrain stops at cliffs and solid props; shots fly over water.
- Turn-limited homing.
- Piercing with each enemy hit at most once per shot.
- Explosives that detonate at an enemy, a wall or the end of their range.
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

These results are for the v0.5.1 working tree.

| Check | Command | Result |
| --- | --- | --- |
| Typecheck | `pnpm typecheck` (`tsc --noEmit`) | Clean |
| Unit tests | `pnpm test` (`vitest run`) | 36 files, 577 tests passing |
| Production build | `pnpm build` | Succeeds. Vite warns that the main bundle is over 500 kB. |
| Browser tests | `npx playwright test -c playwright.chrome.local.config.ts` | 118 tests: 113 passed, 5 failed. All 5 failures are pre-existing or environmental; see below. |

**Browser-test environment.** Playwright's bundled browsers were not installed on the validating
machine. The suite was run against the installed Google Chrome through
`playwright.chrome.local.config.ts`, which reuses `playwright.config.ts` with `channel: 'chrome'`.
Three recording tests need Playwright's ffmpeg binary, which was not installed, so they could not run.
Installing it (`npx playwright install ffmpeg chromium`) downloads files and was not done without
approval.

The other two failures are in `e2e/game.spec.ts`:

- "menu to deterministic Viridian Forest run": no enemies had spawned yet when the check ran.
- "grounding … pond boundary": `hpLayout` was not ready yet.

Both fail in the same way at the previous commit (`faa3152`) during a full-suite run. Both pass when
`game.spec.ts` runs on its own (10/10), so they depend on timing and test order and were not caused by
this change. Every projectile spec passes, including `projectileContact` (2/2) and
`projectileShowcase` (5/5).

## Known limitations

- Most Pokémon have only their imported walk sheets and native action frames. Dedicated hit and
  evolution animation sheets remain an asset-pipeline task.
- Every enemy uses a radius-14 body for contact and projectile collision, regardless of its sprite size.
- Enemy projectiles still treat water as solid.
- The production bundle is a single chunk over 500 kB.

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
