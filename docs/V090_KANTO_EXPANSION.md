# v0.9.0 — The Kanto Expansion

This release turns the Kanto roster and campaign map from previews into playable content: all 151
species are combat definitions, 79 families can be chosen as partners, the move library has 290 moves,
and 31 new stages can be entered, fought and cleared from the campaign map.

The branch `feat/v090-kanto-expansion` is stacked on `feat/v080-graphics-overhaul` (PR #11), which was
open and unmerged when this work started.

This report separates what exists from what has been checked, and how. Read section 2 before trusting
any count in section 1.

- Catalogues (generated from game data, drift-tested): [v090/](v090/)
- Map captures, one per stage: [qa/v090/maps/](qa/v090/maps/)
- Other captures: [qa/v090/](qa/v090/)
- Recordings: [qa/v090/recordings/](qa/v090/recordings/)
- Balance runs: [qa/v090/balance.json](qa/v090/balance.json)
- Performance record: [qa/v090/performance.json](qa/v090/performance.json)

## 1. What was added

| Area | Before (v0.8.0) | Now |
| --- | --- | --- |
| Species with combat definitions | 15 playable forms, 9 wild species | 151, each both playable and wild |
| Playable families | 4 (3 starters, Weedle) | 79 (every Kanto evolution line) |
| Moves | 52 | 290 |
| Playable stages | 1 (Viridian Forest) | 32 (forest + 31 bounded stages) |
| Stage bosses | 1 | 1 forest boss + 62 titled boss entries across 31 stages, in 7 attack kits |
| Technical Machines with a source | 7 | 32 |
| Badges that can be earned | 0 | 8 |

Catalogues: [species](v090/SPECIES.md), [families](v090/FAMILIES.md), [moves](v090/MOVES.md),
[evolutions](v090/EVOLUTIONS.md), [stages and encounters](v090/STAGES.md), [bosses](v090/BOSSES.md),
[acquisition matrix](v090/ACQUISITION.md), [TM matrix](v090/TMS.md), [campaign matrix](v090/CAMPAIGN.md),
[asset coverage](v090/ASSETS.md). They are written by `tools/kantoCatalog.ts`; `tests/v090Catalog.test.ts`
fails if a catalogue no longer matches the data.

### Species and families

- Stats, types, genera, evolution links and learnsets come from the pinned PokeAPI snapshot. Wild
  roles, cooldowns, ranges and unlock rules are this game's own design.
- Every species has one of nine wild roles (pursue, fast, ranged, lob, charge, defend, support, ambush,
  explode) chosen for the species, not assigned in bulk.
- Each family has its own signature move per stage, draft pool, final-stage moves, upgrade chains and
  fusions (`src/data/kantoFamilies.ts`).
- Level and stone evolutions preserve earned max HP. Eevee is the only family with multiple stone
  targets in this data set. Trade evolutions use a level requirement.
- A partner whose starting move does no damage also starts with one damaging move: Caterpie (String
  Shot + Tackle), Abra (Teleport + Confusion, borrowed from Kadabra), Ditto (Transform + Pound). Without
  this they could not defeat anything; the balance runs found it.

### Stages

- 19 further main stops, 7 optional areas, 3 starter trails and 2 hidden areas. Each has its own layout
  shape and size, floor/wall/liquid theme, prop set, three resident waves, elites, hazard zones (burn,
  slow, pulse) and boss team.
- Gyms send trainer squads (pairs of elites) and end in the leader's team, one step after another. The
  Indigo Plateau runs the Elite Four and then the Champion, whose team depends on the player's starter.
- A stage opens gently whatever its tier: wild Pokémon start at half health and plain damage and reach
  the full tier scale by 45% of the run. Self-destructing residents (Geodude, Voltorb and their kin) do
  not appear in the first tenth and are capped afterwards. Both rules came from the balance runs.
- Only the species a run can show are loaded: the partner's line plus the stage's residents and bosses.

### Campaign and rewards

- The main route opens one stop at a time; side stops open from their parent. Clears award partners,
  25 Technical Machines and the eight badges. Six more machines come from research and one from the forest cache.
- The Mt. Moon Fossil Chamber and the Mansion Secret Laboratory are absent from the map until their
  entrance is found during a run of the parent stage.
- Legendary birds: clear Seafoam Islands, Power Plant, Mt. Ember. Mewtwo: clear Cerulean Cave (tier 12).
  Mew: clear the hidden Mansion Secret Laboratory, which also needs Cerulean Cave cleared.
- Saves: version 2 saves load unchanged. New progress is additive; nothing a save already holds is
  removed, and a save that somehow lacks a starter is left as it is.

### Tools

- Development only (never in a production build; `vite build` output contains neither
  `__KANTO_DEV__` nor `devStageTools`): `?stage=<id>&partner=<id>&boss` and
  `window.__KANTO_DEV__.{start, clearThrough, toBoss}`.
- `tests/v090Balance.test.ts` is a headless scripted player; `BALANCE=1` plays whole stages.
- `e2e/v090Recording.spec.ts` writes gameplay clips when `RECORD=1`.

## 2. Status by level of verification

"Registered" means a data record exists. "Implemented" means the game code uses it. "Playable" means a
player can use or fight it in a run. "Reachable" means ordinary play can get to it from a fresh save
without tools. The last four columns say what kind of check has actually been done.

| Content | Registered | Implemented | Playable | Reachable | Automatically tested | Visually inspected | Balance-tested |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 151 species as wild Pokémon | 151 | 151 | 151 | 151 (each is in at least one stage) | Yes: data, role, sprites, stage membership | 31 stage captures show residents; not every species individually | Indirectly, through stage runs |
| 79 playable families | 79 | 79 | 79 | 79 have a rule the save can meet | Yes: every rule is satisfiable; roster shows 79 | Roster screen | 3 starters on all stages; Pikachu, Caterpie, Abra, Ditto, Magikarp on a few; **71 families never played by the bot** |
| 290 moves | 290 | 290 | 290 | Depends on family and TMs | Yes: every move has a combat profile, an effect and an icon, and every family reference resolves; **not every move is cast in a test** | 52 older moves in earlier releases; **the 238 new ones not inspected one by one** | No per-move tuning pass |
| Evolutions (level, stone, branch, trade-equivalent) | all | all | all | Yes | Yes | Evolution cards from earlier releases only | No |
| 31 new stages | 31 | 31 | 31 | 29 by the map, 2 by discovery | Yes: map validity, connectivity, zones, bosses; each boots in a browser with no missing texture | Yes: one capture each, reviewed as contact sheets | Scripted bot only (below) |
| Boss teams | 62 entries | all | all | With their stage | Kits, phases, step order, single victory event | Brock's two steps captured; **others not inspected** | Bot only |
| Campaign unlocks, TMs, badges | all | all | all | Yes | Yes, unit and browser | Map and detail panel captures | Not applicable |
| Hidden areas | 2 | 2 | 2 | By finding the entrance | Yes, unit and browser | One discovery capture | Bot only |
| Save migration | — | Yes | — | — | Yes | — | — |

Looking at the captures found two presentation bugs that every automated test had passed: the boss bar
called every stage boss "BEEDRILL", and locked map cards still read "COMING SOON". Both are fixed and
now asserted in `e2e/v090Campaign.spec.ts`. Content marked as not inspected above may hide more of the
same kind.

### Balance runs

A scripted player that keeps its distance, collects experience and takes the first available upgrade
played every stage with Bulbasaur, Charmander and Squirtle (seed 4242). It never plans a build, so it is
a floor, not a stand-in for a person. No human has played these stages for balance.

| Stage | Tier | Minutes | Bulbasaur | Charmander | Squirtle | Wins |
| --- | --- | --- | --- | --- | --- | --- |
| pewterGym | 2 | 20 | Won at level 70 (boss 24 s) | Won at level 73 (boss 23 s) | Won at level 69 (boss 19 s) | 3/3 |
| mtMoon | 3 | 30 | Lost at 14:38 (level 47) | Boss not beaten in 7 min (level 94) | Lost at 28:18 (level 84) | 0/3 |
| ceruleanGym | 3 | 20 | Lost at 15:15 (level 53) | Won at level 77 (boss 168 s) | Won at level 80 (boss 143 s) | 2/3 |
| ssAnne | 4 | 30 | Won at level 100 (boss 156 s) | Won at level 100 (boss 150 s) | Won at level 100 (boss 208 s) | 3/3 |
| vermilionGym | 4 | 20 | Won at level 98 (boss 96 s) | Lost at 7:12 (level 40) | Won at level 92 (boss 161 s) | 2/3 |
| rockTunnel | 5 | 11 | Lost at 7:53 (level 30) | Won at level 46 (boss 47 s) | Won at level 45 (boss 10 s) | 2/3 |
| rocketHideout | 5 | 30 | Lost at 14:57 (level 49) | Lost at 26:22 (level 88) | Lost at 11:37 (level 40) | 0/3 |
| celadonGym | 6 | 20 | Lost at 15:28 (level 50) | Won at level 78 (boss 66 s) | Won at level 75 (boss 268 s) | 2/3 |
| pokemonTower | 6 | 30 | Lost at 15:01 (level 53) | Lost at 22:39 (level 75) | Won at level 100 (boss 10 s) | 1/3 |
| safariZone | 7 | 30 | Won at level 74 (boss 16 s) | Lost at 29:51 (level 100) | Won at level 86 (boss 10 s) | 2/3 |
| fuchsiaGym | 7 | 20 | Won at level 73 (boss 115 s) | Won at level 78 (boss 114 s) | Won at level 71 (boss 36 s) | 3/3 |
| silphCo | 8 | 30 | Lost at 12:30 (level 53) | Lost at 18:55 (level 76) | Lost at 21:10 (level 75) | 0/3 |
| saffronGym | 8 | 20 | Lost at 7:30 (level 34) | Won at level 82 (boss 167 s) | Won at level 92 (boss 270 s) | 2/3 |
| mansion | 9 | 30 | Lost at 7:24 (level 31) | Lost at 23:11 (level 82) | Lost at 18:07 (level 67) | 0/3 |
| cinnabarGym | 9 | 20 | Lost at 6:13 (level 31) | Won at level 88 (boss 65 s) | Won at level 88 (boss 16 s) | 2/3 |
| viridianGym | 10 | 20 | Lost at 9:14 (level 39) | Won at level 78 (boss 81 s) | Won at level 82 (boss 18 s) | 2/3 |
| victoryRoad | 10 | 30 | Lost at 10:07 (level 41) | Won at level 99 (boss 46 s) | Lost at 27:44 (level 99) | 1/3 |
| indigo | 11 | 20 | Lost at 11:33 (level 54) | Won at level 79 (boss 174 s) | Lost at 18:55 (level 68) | 1/3 |
| ceruleanCave | 12 | 30 | Lost at 13:59 (level 63) | Lost at 10:08 (level 52) | Lost at 13:00 (level 58) | 0/3 |
| diglettCave | 4 | 11 | Won at level 42 (boss 41 s) | Won at level 42 (boss 31 s) | Won at level 41 (boss 20 s) | 3/3 |
| gameCorner | 5 | 8 | Won at level 38 (boss 31 s) | Won at level 43 (boss 30 s) | Won at level 42 (boss 52 s) | 3/3 |
| powerPlant | 9 | 30 | Lost at 14:03 (level 60) | Lost at 17:44 (level 75) | Lost at 18:31 (level 77) | 0/3 |
| fightingDojo | 7 | 8 | Won at level 43 (boss 41 s) | Won at level 42 (boss 43 s) | Won at level 42 (boss 33 s) | 3/3 |
| seafoam | 9 | 30 | Lost at 29:03 (level 71) | Won at level 85 (boss 73 s) | Won at level 89 (boss 160 s) | 2/3 |
| fossilLab | 8 | 8 | Won at level 41 (boss 13 s) | Won at level 36 (boss 78 s) | Won at level 31 (boss 113 s) | 3/3 |
| mtEmber | 10 | 30 | Lost at 7:14 (level 34) | Lost at 14:28 (level 61) | Lost at 13:55 (level 62) | 0/3 |
| ceruleanGarden | 3 | 8 | Lost at 7:00 (level 24) | Won at level 41 (boss 26 s) | Lost at 4:53 (level 23) | 1/3 |
| nuggetBridge | 3 | 8 | Won at level 40 (boss 35 s) | Won at level 40 (boss 24 s) | Won at level 43 (boss 46 s) | 3/3 |
| vermilionHarbor | 4 | 8 | Won at level 42 (boss 61 s) | Won at level 41 (boss 70 s) | Lost at 9:27 (level 42) | 2/3 |
| mtMoonFossilChamber | 4 | 8 | Won at level 33 (boss 16 s) | Lost at 8:03 (level 35) | Won at level 37 (boss 20 s) | 2/3 |
| mansionSecretLab | 12 | 8 | Won at level 30 (boss 144 s) | Lost at 6:22 (level 31) | Won at level 43 (boss 34 s) | 2/3 |

Total: 52 wins in 93 runs. Stages with no bot win: mtMoon, rocketHideout, silphCo, mansion, ceruleanCave, powerPlant, mtEmber.

What this does and does not show:

- 24 of the 31 stages were won by at least one starter. No run ends in the first two minutes any more
  (several did before the opening rules were added).
- **Seven stages have no bot win**, including Mt. Moon, the third stop of the main route (an earlier
  sweep with slightly different spawn rules had two Mt. Moon wins, so results are sensitive). The other
  six are 30-minute stages of tier 5 and above.
- The curve is **uneven**. The 30-minute survival stages are harder for the bot than gyms of a higher
  tier, and outcomes swing a lot between partners. Tier numbers alone do not yet predict difficulty.
- Those seven are not proven winnable. They may be fine for a player who plans a build, or they may be
  too hard. That needs human play, and Mt. Moon should be looked at first because it gates the route.
- Boss fights last from under ten seconds to over four minutes for the bot. The short ones mean the
  three-phase kits are barely seen at that power level; boss budgets need a tuning pass.

### Performance

From [qa/v090/performance.json](qa/v090/performance.json) (1280×720, dev server, one machine):

| Run | Species sheets loaded | Species art loaded | Scene start | Simulation step (mean, 90 s of play) | Frame time (median / p95) |
| --- | --- | --- | --- | --- | --- |
| viridian (forest) | 17 | 0.65 MB | 2.1 s | 0.070 ms | 16.7 / 33.4 ms |
| pewterGym | 16 | 0.63 MB | 1.7 s | 0.087 ms | 16.7 / 33.4 ms |
| mtMoon | 19 | 0.71 MB | 1.8 s | 0.058 ms | 16.7 / 33.3 ms |
| silphCo | 24 | 0.96 MB | 1.8 s | 0.070 ms | 16.7 / 33.3 ms |
| ceruleanCave | 25 | 0.99 MB | 1.9 s | 0.088 ms | 16.7 / 33.4 ms |

Loading every species up front would be 6.8 MB of species art; a run loads between 0.63 and 0.99 MB.
A 30 Hz step has 33 ms available. v0.8.0's forest numbers are in `qa/v080/after/frame-times.json`; the
forest renderer was not changed in this release.

### Tests

- Unit: 1,276 passing, 0 failing, 1 skipped (the full balance sweep, which runs only with `BALANCE=1`) in 50 files, six of them new (`tests/v090*.test.ts`).
- Browser: 205 tests with four workers: 182 passed, 10 skipped, 13 failed. The 13 failures are exactly the legacy list recorded for v0.8.0 (`forestStreaming:9`, `game.spec:37,54,71,160,279`, `menu.spec:43,81`, `movementInput:93`, `v036:100`, `v050MoveSystem:131`, `worldGallery:28,49`); no test that passed on v0.8.0 fails now. The 10 skips are conditional tests in older specs; this release adds none. New browser tests: 31 stage boots (`v090Maps`), 5 campaign flows (`v090Campaign`) and the performance record.
- Type check: `tsc --noEmit` clean. Production build succeeds (one 2.2 MB chunk, as before).

Existing tests changed in this release, each with a `v0.9.0:` comment giving the reason: assertions that
the forest was the only playable stage, that there were 9 roster tiles, that Caterpie and Pikachu were
unavailable, and that the registry held 216 action animations. They were updated to the new facts, not
removed or loosened. One test that encoded the old Caterpie start (String Shot only) was changed after
the balance runs showed that start cannot win.

## 3. Conflicts with approved decisions

These are places where an earlier approved design note and the existing implementation disagree.
Nothing was dropped silently; both sides are kept unless stated.

| Decision | Conflict | What was done |
| --- | --- | --- |
| Squirtle: Water Gun → Water Pulse → Surf | The shipped signature slot is Tackle → Water Gun → Hydro Pump on evolution. | The signature slot is unchanged (existing saves and tests rely on it). Water Gun → Water Pulse → Surf is added as an upgrade chain. |
| Water Pulse + Whirlpool → Hydro Pump | Hydro Pump is also Blastoise's signature. | Both routes exist. |
| Rapid Spin → Gyro Ball or Ice Spinner | The chain system has one target per move. | Both chains are registered, so either upgrade can be offered for Rapid Spin. |
| Caterpie starts with String Shot | String Shot deals no damage, so the run cannot progress. | String Shot stays the starting move; Tackle is added beside it. |
| Starter trails as starter unlocks | The three starters are already available from the start. | The trails reward Oddish, Spearow and Krabby plus a TM instead. |

## 4. Not done, or done only in part

- **Human balance testing.** None. See the balance section.
- **Trainer, leader and Rocket sprites.** None exist in the project. Leaders appear as their Pokémon
  with a title banner ("BROCK · ONIX").
- **Items and item rewards.** No new held items. The save has an `unlockedItems` field that nothing
  reads, so stage rewards are partners, TMs and badges only.
- **Game Corner.** A combat challenge ("Coin Rush"), with no minigames and no gambling of any kind.
- **Fossil Lab.** A combat challenge. There is no fossil revival mechanic; Omanyte, Kabuto and
  Aerodactyl unlock on clearing the fossil stages.
- **Gym variety.** Gyms differ in theme, residents, hazards and boss team but share a small set of arena
  shapes, and some arenas look sparse in the captures.
- **Stage art.** Floors, walls and props are original code-drawn pixel art, plainer than the forest's
  FRLG tiles. No indoor or cave tileset was imported.
- **Move presentation.** New moves reuse 26 effect sheets with tints and patterns; icons are derived
  from those sheets. They are distinct and functional but not hand-drawn per move.
- **Music.** None, as before.
- **Recordings.** Three clips were produced automatically and have not been reviewed frame by frame.
- **Older browser specs.** The 13 specs that already failed on v0.8.0 and on `main` still fail; they
  were written for the v0.3–v0.5 world. This release adds no new failures to that list.

## 5. Asset provenance

See the "Kanto expansion — v0.9.0" section of [assets/ASSET_MANIFEST.md](../assets/ASSET_MANIFEST.md).
In short: species data from the pinned PokeAPI snapshot; sprites, portraits and action frames copied
from PMD Sprite Collab at a pinned revision with credits and hashes; stage art, props, seven effect
sheets and 238 move icons drawn by scripts in `tools/`. Nothing was hotlinked or generated by an image
model.
