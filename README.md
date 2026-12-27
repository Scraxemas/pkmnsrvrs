# Pokémon Survivors · v0.9.2

Choose a partner, survive the waves and defeat the last boss to unlock the next stop. New profiles start with Bulbasaur, Charmander and Squirtle in Viridian Forest. The campaign has 32 destinations, 79 playable families, eight badges and 32 Technical Machines. The game runs locally in a browser with Phaser 3 and a seeded 30 Hz simulation.

[Save integrity and critical fixes](docs/V092_SAVE_INTEGRITY.md) · [Stabilization and balance notes](docs/V091_STABILIZATION.md) · [Campaign](docs/v090/CAMPAIGN.md) · [Partner unlocks](docs/v090/ACQUISITION.md) · [TM sources](docs/v090/TMS.md) · [Asset coverage](docs/v090/ASSETS.md)

## Start locally

Install Node.js and the pnpm version in `package.json`. From the project directory run `pnpm install --frozen-lockfile` once. On Windows, double-click `Launch Pokemon Survivors.bat`. For a terminal launch use the same origin as the shortcut.

```sh
pnpm dev --host 127.0.0.1 --port 5173 --strictPort
```

Open http://127.0.0.1:5173/ in your usual browser. If that port is busy, check for an existing session. A different host, port or browser has its own saves. Use **Settings → Export save** in the original profile and **Import save** in the destination to transfer progress. Use one tab per profile. The game warns you if progress is only being kept in memory.

## Protect your progress

- **Missing or damaged save** — The last usable backup stays protected while you play. In Settings, use **Restore previous** to recover the snapshot. To keep newer changes from this tab, export them first, then import the exported file.
- **Storage unavailable** — After resolving the storage problem, choose **Retry saving this session**. If saving still fails, export your progress before closing the tab.
- **Another tab changed the profile** — The old session cannot replace the new save. Export it if needed, then choose **Reload saved profile**. Imports replace a profile and do not merge two runs.
- **Starting over** — During recovery, **Start fresh** asks for confirmation. Keep an exported copy of any progress you want to retain.

## Play

- Move with WASD, arrow keys, a controller or a pointer drag. Attacks fire automatically. Collect EXP, choose upgrades, and survive until the boss arrives. The map timer excludes boss combat and pauses.
- Inspect moves with 1–5 and held items with 6–9. Controller shoulder buttons cycle details. Escape or B closes a description.
- Select upgrades by clicking or tapping, pressing 1–3 on the current page, or using arrows and Enter. On a controller use the D-pad or stick and A. Extra choices have more pages. Narrow screens use a scrollable list.
- Pause with the Pause button, P, Escape or Start. Leaving ends the run after confirmation. Research and discoveries persist. Active battles cannot be restored after a reload.
- In the Forest, follow the compass direction beside Beedrill’s health bar when the guardian leaves the screen.
- Start pauses or resumes combat. Use A to confirm choices and B to go back. A controller disconnect pauses combat. Reconnect and release held buttons, or resume with keyboard or touch.
- A victory records the stage, rewards and best run. Use the arrows or the reward pager for longer lists.

## National Dex

Open **Play → National Dex** or use the shortcut in the Pokédex. Search by name or number, filter by generation or type, or pick **Random**. All 1,025 species are available immediately, including evolved partners. Each National number has one playable entry.

Choose one to four of the 971 moves. Include at least one damaging attack. **Recommended** restores an opening pair where available. **Learnset** filters the list to the selected species’ moves across games. Turn it off to mix any moves. You can earn a fifth move during play, and the selected partner keeps its form.

- **Free Play** opens all 32 destinations for practice. Return to the destination list and select **Edit build** to change your moves.
- **Field Trials** uses the same six timed courses with separate National records. Retry keeps the build.

These runs leave campaign progression alone. See [National Dex coverage and data sources](docs/NATIONAL_DEX.md) for move rules, art credits and import instructions.

## Field Trials

Choose **Play → Field Trials**, select an unlocked partner, then pick one of six three-minute courses. Swift adds 20% speed, Power adds 25% attack, and Guard adds 50% starting HP. The Daily tag rotates at midnight UTC. The featured course uses the day’s seed and the other five have fixed layouts. Retry repeats the same course, seed, partner and perk.

Each course changes objectives twice, at 2:00 and 1:00 remaining. Keep moving between targets to chain them within six seconds, up to 4× points. Every fourth target in a chain releases a shockwave that pushes nearby enemies away and clears nearby enemy shots. Each capture also heals you, drops EXP and grants a four-second boost.

| Target | Action | Base points | Boost |
| --- | --- | ---: | --- |
| Crystal | Collect a blue shard | 40 | Attack |
| Gate | Run between the gold posts | 60 | Speed |
| Beacon | Hold the purple ring for 1.5 seconds without leaving | 100 | Protection |

Earn 10 points per ordinary KO, 110 per elite and 500 for surviving the timer. Earn Bronze at 5,000 points, Silver at 14,000 and Gold at 24,000. Victory and defeat both count toward your personal best for that course. Leaving early forfeits the score. The bests travel with your exported profile. Trials leave campaign clears, unlocks, research and last-run records alone.

## Development and verification

Use `?seed=1337` to repeat a layout and `?debug=1` for diagnostics. Only the development server accepts `?fast=1` for a 90-second campaign test timer. Field Trials always last three minutes. Test mode uses its own save. Production ignores the flag.

```sh
pnpm run typecheck
pnpm test
pnpm run build
pnpm exec playwright install chromium
pnpm exec playwright test --project=chromium
pnpm exec playwright test --config playwright.production.config.ts --project=chromium
```

Build before the browser suite because it tests the production subpath too. Several older capture tests write galleries under `docs/qa`. Review those changes separately from source changes. The balance experiments are documented in the [v0.9.1 notes](docs/V091_STABILIZATION.md).

## Earlier releases

The following notes describe their respective versions. The current controls and setup are above.

See [the v0.3.6 world and UI report](docs/V036_WORLD_AND_UI.md) for the ten-seed
gallery, asset classification, campsite/cliff features, and browser validation.

The [Viridian Forest improvements report](docs/VIRIDIAN_FOREST_IMPROVEMENTS.md)
documents translucent foreground grass, stable NPC collision, deterministic
64×64-tile wilderness chunks, protected encounters, boss rewards and validation.

The [v0.3.7 menu redesign](docs/V037_MENU_REDESIGN.md) uses the supplied Viridian
Forest background and location artwork. Menu controls support mouse, keyboard,
and controller. Settings save reduced motion, damage numbers, and screen shake;
fullscreen reports the browser's actual state. Audio and later Kanto stages are
clearly labeled as future content.

The [v0.3.8 title screen](docs/V038_CENTERED_MENU.md) centers the logo and
arcade controls over a forest with local leaf sway, pond ripples, and sun shafts.
The camera stays fixed. Play opens Single Player / Multiplayer
mode selection; multiplayer is explicitly unavailable. Personal bests and saved
totals are in Research → Statistics. The report includes actual animation footage.

The [v0.3.9 character roster](docs/V039_CHARACTER_ROSTER.md) replaces the
large partner cards with a scrollable portrait grid and selected-partner panel.
Original PMD portraits, actual level-one stats and starting moves, discovery and
unlock states, sorting, filters, and saved favorites are supported. One Select
button continues to Stage Selection. Only the three existing starters are
playable; other catalogue slots do not grant new characters.

The [v0.3.10 corrections](docs/V0310_CHARACTER_CORRECTIONS.md) restrict
Character Selection to registered base forms, remove roster numbers, and keep
the complete portrait/move/stat summary visible without right-panel scrolling.
Hover no longer changes selection. The separate Pokédex retains the numbered
151-species grid, evolved discoveries, and family information. Saves and artwork
are preserved; the same three starters remain playable.

The [v0.4.0 item and candy overhaul](docs/V040_ITEMS_AND_CANDIES.md) adds
40 functional held items, actual local PokéSprite artwork, four item HUD slots,
slotless consumables, and five EXP Candy sizes with smooth homing. Every Pokémon
attracts nearby candy from 64 units; Magnet increases that to 289 at Rank 5.
Zap Plate supplies Electric damage, and Lucky Egg supplies bonus EXP. Cards show
the exact shared effect formulas. See the report for balance, provenance and QA.

The [v0.4.1 progression and upgrade polish](docs/V041_MOVE_PROGRESSION.md)
unlocks 3 → 4 → 5 move slots through evolution, preserves starter-move ranks through
the three evolution chains, and guarantees an existing-build improvement in the
draft whenever one is available. Selection now pauses the whole gameplay scene;
280 × 394 cards sit over a lighter overlay. The HUD shows locked future slots,
and world consumables use smaller sprites. Held items remain limited to four.

The [v0.4.2 Kanto adventure atlas](docs/V042_CAMPAIGN_ATLAS.md) replaces
the stage grid with a left-to-right 20-stop journey and seven vertical side trails.
Drag, wheel, keyboard and controller navigation keep the selected destination in
view beside its information panel. Future locations remain previews; Viridian
Forest is the only playable stage. Legacy progress and starter selection remain
compatible, and the production build is tested under a repository subpath.

The [Stage Art follow-up](docs/STAGE_ART.md) adds the supplied location artwork to
all 27 map cards and detail panels, with lazy loading and original-file provenance.

[Character Selection and Pokédex now use a compact charcoal interface](docs/CHARCOAL_ROSTER.md),
with flat portrait tiles, shared neutral controls and responsive roster scrolling.
The animated forest, Pokémon artwork and existing progression are preserved.

The [v0.4.3 move artwork pass](docs/V043_MOVE_ICONS.md) adds original AI-generated
32×32 transparent pixel-art icons for every registered move. Upgrade cards, the
five-slot move HUD, and evolution notifications share one asset registry. Browse
the [style study and comparison gallery](docs/qa/v043/index.html) for native-size
and enlarged previews, before/after cards, and existing-item comparisons.

The [v0.5.0 move system](docs/V050_MOVE_SYSTEM.md) implements all 43 approved
Bulbasaur-family moves, permanent TM discoveries, Rank-5 transformations and four
two-move fusions. Shared ancestry validation prevents obsolete moves from returning.
All nine starter forms use native attack actions, with pooled animated combat VFX
and an expanded [art and gameplay review gallery](docs/qa/v050/index.html).

The [v0.7.3 projectile overhaul](docs/V073_PLAYER_PROJECTILES.md) turns twelve moves
into real simulated projectiles that deal damage only on swept contact, with
per-species enemy hitboxes, one terrain rule for player and enemy shots, lobbed
Seed Bomb and Sludge Bomb, configurable knockback and a `?debug=1` hitbox view.
It was built as v0.5.1 and integrated with the v0.6.0–v0.7.2 endless forest,
landmarks and canopy lighting without changing them.

The [v0.8.0 graphics overhaul](docs/V080_GRAPHICS_OVERHAUL.md) repaints the forest
floor in five dithered grass tones with ground details and contact shadows, adds
dappled canopy light, dresses the campsite, ancient tree and hidden TM cache,
redraws enemy shots as pixel sprites, and adds pooled hit, defeat, pickup and
evolution feedback. It changes no gameplay values; see the
[before/after gallery](docs/qa/v080/index.html).

The [v0.9.0 Kanto expansion](docs/V090_KANTO_EXPANSION.md) makes all 151 Kanto species
real combat definitions, opens 79 playable families with save-driven unlocks, grows the
move library to 290, and makes the whole campaign playable: 31 new bounded stages with
their own layouts, residents, hazards and boss teams, eight badges, stage Technical
Machines and two hidden areas. The generated [catalogues](docs/v090/) list every
species, family, move, evolution, stage, boss, unlock and machine; the report says
plainly what has and has not been verified.

Runs also support a [floating touch/click-and-drag joystick](docs/TOUCH_MOVEMENT.md),
alongside WASD, arrow keys, and controller left-stick/D-pad movement. Touch or
left-click empty gameplay space, drag to move at proportional speed, and release
to stop. Joystick dimensions and appearance are configurable in `src/movementVector.ts`.

## FRLG asset library

The complete supplied tileset is extracted into [assets/extracted/frlg](assets/extracted/frlg/README.md). Open its `index.html` locally to browse all 4,792 native cells, complete props, and reusable terrain. Names include dimensions and source coordinates; unverified semantic identities are explicitly labeled for review. Complete assembled props are separated from raw prop parts.

Regenerate the runtime subset with `python tools/extract_frlg_tiles.py assets/source/frlg/outdoors-c.png`, then the complete library with `python tools/extract_frlg_catalog.py`. Both require Pillow. Run `python tools/test_map_assets.py` for lossless extraction, prop-margin, and terrain-seam verification.
