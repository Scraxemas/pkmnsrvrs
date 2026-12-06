# v0.8.0 — Graphics & Visual Presentation Overhaul

This release changes how the game looks and feels and nothing about how it plays. The forest floor,
canopy light, landmarks, pickups, enemy shots, hit and defeat feedback, and the HUD frames were
reworked. No simulation file was edited, and a browser test checks that the same fight produces the
same `stateHash` with effects on and with reduced motion.

The branch is stacked on `v051-player-projectiles` (PR #10, v0.7.3), which was open and unmerged when
this work started. It contains everything in v0.6.0–v0.7.3: the endless forest, landmarks, canopy
lighting, audio and simulated projectiles.

- Before/after gallery: [qa/v080/index.html](qa/v080/index.html) (22 matched pairs)
- Recording: [qa/v080/v080-combat.gif](qa/v080/v080-combat.gif)
- Frame times: [before](qa/v080/before/frame-times.json), [after](qa/v080/after/frame-times.json)

![v0.8.0 combat: toned forest floor, dappled canopy light, pooled hit and defeat feedback](qa/v080/v080-combat.gif)

## 1. Problems identified

The baseline was captured on the v0.7.3 commit (`08c77de`) with fixed seeds before any change.

| Area | Finding |
| --- | --- |
| Ground | One grass tile repeated everywhere in a single tone. No regional variation and almost no ground detail. |
| Ground cost | Every visible grass, path and detail tile was its own image: 3,367 ground objects in dense combat and 4,541 while travelling. |
| Canopy | Shade was a flat two-tone mask with clean edges. No dapple and no warmth in the sunlit openings. |
| Props | Trees, rocks, bushes, tents and pickups had no ground contact, so they looked pasted on. |
| Landmarks | The campsite and ancient tree sat on plain grass. The hidden TM cache was a lone stump with nothing to draw the eye. |
| Enemy shots | Vector circles and triangles, drawn in a different style from the sprites around them. |
| Combat feedback | Enemies vanished on defeat with no effect. Each damage number created a new text object and tween. |
| HUD | Banners and notices used flat text backgrounds; the EXP and boss bars were plain rectangles. |

## 2. Art direction

- **Reference.** FireRed/LeafGreen overworld tiles for the ground, Mystery Dungeon sprites for the
  Pokémon, Vampire Survivors for scale and density.
- **Pixel density.** One ground texel is 2 world pixels, the same as the FRLG tiles. Ground detail,
  contact shadows, feedback sprites and enemy shots are all drawn on that grid with NEAREST filtering.
- **Palette.** Five grass tones sit close around the original FRLG grass, from deep moss to dry meadow.
  Transitions use a short ordered dither, not a gradient.
- **Light.** The forest stays mostly shaded. Light reads as warm flecks near the rim of openings and
  never reaches full brightness in the shade, so enemies and shots stay readable.
- **Restraint.** No bloom, no gradients, no rounded panels, no blur. Feedback is capped and thins out
  as the screen fills.

## 3. Changes by visual system

### Forest floor (`src/groundArt.ts`, `src/groundPageRenderer.ts`)

- **Tone regions.** A seeded field of three rotated, domain-warped noise octaves selects one of five
  grass bands. An earlier version used axis-aligned noise and produced boxy contours; it was replaced.
- **Tile variation.** Each cell uses one of four mirrored variants of the grass tile, and about a third
  of cells drop their tufts, which breaks the visible grid.
- **Details.** Each cell holds zero to two small details: tufts, leaves, pebbles, clover, twigs, buds
  and mushrooms. Leaf litter and mushrooms gather under dense canopy; clover and buds prefer meadow.
  The first pass looked like red confetti, so density was cut and leaf colours desaturated.
- **Contact shadows.** Trees, saplings, bushes, rocks, logs, tents, supplies, reeds and flowers get a
  flat pixel ellipse baked into the ground.
- **Seams.** Everything is a function of the world seed and absolute coordinates, and details stay
  inside their own cell, so pages meet without a seam in any streaming order.

### Canopy light (`src/forestCanopy.ts`, `src/forestCanopyRenderer.ts`)

- **Dapple.** Angled elliptical flecks of varied size appear within 170 units of an opening's rim.
  Fleck strength is capped at 0.62. Inside openings, a few leaf shadows fall near the edge.
- **Colour temperature.** Sunlit openings get a faint warm wash (halved on the Subtle setting).
- **Landmark clearings.** The cleared area around a landmark is 48 units wider, and a lobe reach bug
  that could cut a clearing along a straight line was fixed.
- **Settings.** Off, Subtle and Standard still work. Off draws no canopy at all.

### Landmarks

- **Campsite.** A trodden-earth patch with a wobbling outline and a stone fire ring.
- **Ancient tree.** Moss, leaf litter, exposed roots and mushrooms around the trunk.
- **Hidden TM cache.** A ring of stones on flattened grass, plus a small glint every 1.7 seconds while
  it is on screen (not shown with reduced motion). There is no floating text.

### Pickups (`src/pickupRenderer.ts`)

- Each pickup has a two-step pixel contact shadow.
- Collecting one plays a short sparkle in its colour (EXP blue, Poké Ball gold, healing green).

### Enemy shots (`src/enemyProjectileArt.ts`)

- Pidgey and Pidgeotto fire a gust crescent, Butterfree a spore, everything else a sting. They are
  pixel sprites in the world layer, rotated to their velocity and depth-sorted with actors.
- Position, speed, radius and damage still come from the simulation. Only the drawing changed.

### Combat feedback (`src/combatFeedback.ts`)

- **Hits.** Up to six shards per damage event in the move's type colour; heavy hits (55 or more) are
  larger. They spawn from the simulation's hit records, so nothing appears before a real collision.
- **Hit reaction.** Enemies squash slightly while they flash. Skipped with reduced motion.
- **Defeat.** An enemy that leaves the simulation while on screen leaves a puff sized to its sprite.
- **Player.** A brief warm tint when hurt and a white silhouette flash on evolution.
- **Evolution and level-up.** Rings and sparks around the player, with a framed evolution notice.
- **Damage numbers.** Now a pool of 40 reused text objects, with no per-hit allocation.
- **Budget.** At most 220 feedback sprites. Past 120 active, new requests are thinned. Reduced motion
  shows far fewer.

### HUD (`src/ui/pixelFrame.ts`)

- Event banners, the evolution notice and the TM discovery notice share one square pixel frame.
- The EXP bar and boss bar use a framed pixel bar with segment ticks. The player HP bar gained a
  highlight row.
- Layout, sizes and information are unchanged. This was polish, not a redesign.

### Reviewed and left alone

- **Camera.** Baseline and after captures gave no evidence that zoom, follow or look-ahead needed to
  change, so nothing was touched.
- **Pokémon sprites.** Authentic sprites, species hitboxes, anchoring and NEAREST filtering are as
  they were.
- **Entity shadows.** They stay off. `RENDER_SETTINGS.entityShadows=false` was a deliberate v0.3.6
  decision and `e2e/v036.spec.ts` asserts it. The spec asked for sprite shadows to be reviewed;
  turning them back on is a design reversal that needs an explicit decision. See section 9.

## 4. Architecture

- **Ground pages.** One 256×256 canvas texture is baked per 512-unit page and shown as a single image.
  The texture is removed when its image is destroyed, so streaming does not leak textures.
- **Pooling.** Feedback sprites and damage numbers are pooled and return to the pool when they expire.
- **Simulation boundary.** Rendering reads state and never writes it. Feedback uses its own small
  random generator, not the simulation's, so cosmetic variation cannot change a run.
- **Layering.** Ground at depth 0, canopy at 0.5, actors, props, pickups and shots y-sorted in the
  world layer, effects above. Pickup shadows sit at the bottom of the world layer.

## 5. Before and after

All pairs come from `e2e/v080Gallery.spec.ts`: same seed, player position, enemy placement and step
count. The scene is paused and stepped by hand, and the harness refreshes camera, chunks, canopy and
sprite views before each capture.

| Scene | Before | After |
| --- | --- | --- |
| Start clearing, seed 1337 | ![before](qa/v080/before/explore-1337.png) | ![after](qa/v080/after/explore-1337.png) |
| Campsite | ![before](qa/v080/before/landmark-campsite.png) | ![after](qa/v080/after/landmark-campsite.png) |
| Hidden TM cache | ![before](qa/v080/before/landmark-tm-cache.png) | ![after](qa/v080/after/landmark-tm-cache.png) |
| Dense combat | ![before](qa/v080/before/combat-dense.png) | ![after](qa/v080/after/combat-dense.png) |
| Boss fight | ![before](qa/v080/before/boss-combat.png) | ![after](qa/v080/after/boss-combat.png) |

The gallery page has the remaining 17 pairs, including three seeds, Charizard and Blastoise move
sets, pickups, evolution, level-up cards, canopy Off with reduced motion, and a phone viewport.

## 6. Performance

Measured in headless Chromium on the validating machine by the gallery spec's frame-time test. The
figures are for comparing before with after, not as absolute numbers.

| Scenario | Metric | Before | After |
| --- | --- | --- | --- |
| Dense combat (220 enemies) | Frame mean / p95 | 19.62 / 22.9 ms | 20.23 / 24.2 ms |
| | Update mean / p95 | 1.91 / 3.4 ms | 2.18 / 3.9 ms |
| | Ground objects | 3,367 | 35 |
| | Peak scene objects | 3,992 | 742 |
| Travelling (new chunks streaming) | Frame mean / p95 | 16.77 / 18.9 ms | 17.08 / 18.8 ms |
| | Update mean / p95 | 0.34 / 1.6 ms | 0.81 / 1.8 ms |
| | Ground objects | 4,541 | 85 |
| | Peak scene objects | 4,847 | 489 |

- **Frame time did not improve.** Dense combat is about 0.6 ms (3%) slower per frame in this run, and
  update time rose from 1.91 to 2.18 ms, which is the cost of the new hit and defeat feedback. Three
  after-runs of the same test measured 19.14, 19.90 and 20.23 ms; the baseline was measured once, so
  part of the gap may be run-to-run variation.
- **Scene object count fell by about 80–90%.** That did not turn into a frame-time gain here.
- **Page baking has a cost.** Mean update time while travelling rose from 0.34 to 0.81 ms, and its
  p95 from 1.6 to 1.8 ms.
- **Textures.** About 20–37 more live textures (one per visible ground page plus the feedback set).

## 7. Gameplay preservation

- No file under the simulation was changed: damage, cooldowns, hitboxes, projectile speeds, blast
  radii, enemy health, spawn rates, evolution, progression, moves, fusions, world generation, research
  rewards and the save format are untouched.
- `e2e/v080Graphics.spec.ts` runs a 150-step fight with 64 enemies twice from one cloned state, once
  with full effects and once with reduced motion, and requires identical `stateHash` and defeat count.
- All earlier unit tests pass unmodified, including the deterministic replay and projectile suites.
- While writing that test, two fights in one page first produced different hashes. The cause was
  research progress saved to the profile by the first fight feeding discovered TMs into the second. It
  is existing behaviour and unrelated to rendering; the test now restores the profile before each fight.

## 8. Validation

Run on the final branch state. `pnpm` is not installed on the validating machine, so each script was
run through `npx`.

| Check | Command | Result |
| --- | --- | --- |
| Typecheck | `tsc --noEmit` | Clean |
| Unit tests | `vitest run` | 44 files, 653 tests passing (v0.7.3: 43 files, 636; new: `tests/v080Graphics.test.ts`, 17) |
| Production build | `vite build` | Succeeds. Main bundle 1,824.06 kB (457.11 kB gzip), up from 1,804.95 kB; Vite still warns that it is over 500 kB. |
| Production-preview browser tests | `playwright test --config playwright.production.config.ts` | 19 of 19 passed |
| Browser tests | `playwright test` (4 workers) | 168 tests: 145 passed, 13 failed, 10 skipped, in 5.4 minutes |

- **The 13 failures are the same 13 tests that fail on `main` and on v0.7.3.** They are older specs
  written for the v0.3–v0.5 world and settings: `game.spec.ts` (5), `worldGallery.spec.ts` (2),
  `menu.spec.ts` (2), and one each in `forestStreaming`, `v036`, `movementInput` and
  `v050MoveSystem`. The list was compared by test name; the failure messages were not compared line
  by line. No assertion was changed, removed or skipped.
- **The 10 skipped tests are the capture harness** (`e2e/v080Gallery.spec.ts`). It only runs when
  `V080_OUT` names an output folder, so the ordinary suite does not rewrite the committed captures or
  measure frame times while other workers load the machine.
- **New browser coverage** (`e2e/v080Graphics.spec.ts`, 4 tests, all passing): baked ground pages
  replace per-tile images, the same seed bakes identical pixels, feedback is pooled, capped and fully
  retired without changing the simulation, and banners use the shared pixel frame.

## 9. Known limitations and remaining opportunities

**Limitations**

- Dense combat is slightly slower per frame than v0.7.3 (see section 6).
- Non-projectile move effects were reviewed but not redrawn. They already use the pooled v0.5.0 VFX set.
- Boss arrival and defeat use the general feedback; there is no bespoke boss sequence.
- Small ground details can still read as speckle at a glance in very dense litter areas.
- The ground is baked per page, so it cannot animate (no swaying grass).
- Frame-time figures come from one machine in headless Chromium.

**Opportunities**

- Decide whether to restore entity shadows now that props have contact shadows.
- Per-move impact art for the remaining non-projectile moves.
- A boss arrival and defeat sequence.
- Regional ground sets (for example a darker floor around ancient trees) once more biomes exist.
- Bake pages in idle time to remove the small travelling cost.
