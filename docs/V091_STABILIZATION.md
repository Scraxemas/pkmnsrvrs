# Pokémon Survivors v0.9.1 — Stabilization and Balance

**Local playtest build** · Based on `5dee7d2` from the Kanto expansion. The [current run guide](../README.md) covers setup, controls and save transfers.

## What changed for players

- **Starting a run.** The Windows shortcut serves the full game at `http://127.0.0.1:5173/`. The forest timer is 30 minutes. Pewter Gym and Indigo Plateau run 20 minutes. The atlas now reads the actual stage durations. A busy port is reported so that the browser does not silently open another save. The development-only `?fast=1` mode has a visible label, separate storage and a consistent 90-second clock for the timer and scaling.
- **Saves.** Version 1 and 2 profiles retain prior progress. Settings supports JSON export, import after validation and confirmation, and restoring the previous snapshot. A damaged original is preserved on explicit recovery. If a write fails the game warns you and keeps an exportable session in memory. Defeats and Poké Balls are checkpointed every 15 simulated seconds, at relevant research thresholds, on pause, when the page is hidden and at the end of a run. Sudden power loss can still lose events after the last checkpoint.
- **Controls.** P, Escape, Start and the on-screen button pause the game. Losing focus pauses active play. Escape dismisses a tooltip first. Quitting asks for confirmation and keeps earned research. Paused runs can resume in the open tab. You cannot reload a battle. Gamepads can inspect slots, select upgrades, navigate reward pages and return from results. Small screens use scrollable upgrade and results panels.
- **HUD and menus.** Move and item hit areas stay fixed as the camera moves. Pikachu Hollow loads its encounter art on the first visit. Paired bosses show separate health bars. Results identify the actual stage and show all new badges, partners and TMs. The SFX slider responds to arrow keys and menu panels can scroll at 720p.
- **Build choices.** All five mastery types can appear from level 20. Stone evolutions always leave an alternative. Eevee has three distinct branches and elemental move pools. The roster displays siblings separately. All 290 moves have a source through a signature, draft, chain or fusion when prerequisites are met. The 34 inconsistent piercing comparisons now use the combat limit. Transform supports copied attacks, including delayed ones. Ordinary Beedrill no longer inherits guardian durability.
- **Campaign records.** The generated catalogues and older expansion notes now reflect the real durations, encounter pools, branching evolutions and reward sources. Stage clears supply 25 TMs, research supplies six and the forest cache supplies one. No external assets were added.

## How the balance changed

The scene and simulator now use the same opening wave. Opening residents cannot shoot or self-destruct. Each ordinary batch respects remaining enemy and role capacity. Tier scaling is gentler and long survival waves get more space between late batches. Before bosses on bounded maps, contact damage ramps up over two minutes, at most two contact hits apply per simulation tick, and overlapping projectile hits have a 250 ms guard. On 30-minute bounded stages, level-ups restore 3.5% of max HP with a minimum of three before the boss. Power Whip restores one base HP per successful sweep, subject to the common healing budget.

### Fresh runs on seed 4242

The scripted player won **67 of 93 runs**, up from 52. The largest gain came on survival stages. The bot reached 68 boss fights and won 67. Squirtle reached the seven-minute boss limit in the Mt. Moon Fossil Chamber. The other 25 losses happened before the boss. Median boss time in wins was 52 seconds, up from 46.

| Measure | v0.9.0 | v0.9.1 |
|---|---:|---:|
| All wins | 52 / 93 | 67 / 93 |
| Stages with at least one win | 24 / 31 | 30 / 31 |
| Survival wins | 9 / 36 | 20 / 36 |
| Gym wins | 18 / 24 | 18 / 24 |
| Expedition wins | 5 / 6 | 5 / 6 |
| Challenge wins | 19 / 24 | 22 / 24 |
| League wins | 1 / 3 | 2 / 3 |
| Bulbasaur wins | 13 / 31 | 18 / 31 |
| Charmander wins | 19 / 31 | 24 / 31 |
| Squirtle wins | 20 / 31 | 25 / 31 |

The [older experiment](qa/v090/balance.json) and [new 93-run experiment](qa/v091/balance.json) cover three starters on each of the 31 bounded stages. Viridian Forest has a separate streaming director. These are scripted outcomes. The old runner omitted the initial wave. The new runner also resolves victory or lethal damage before applying queued upgrades. The change in win count reflects those corrections as well as tuning. It does not estimate a human win rate.

### Five difficult destinations

Each cell lists the starters that won. The [additional campaign runs](qa/v091/campaign.json) use seeds 90 and 1337 with only the TMs from prerequisite clears. They exclude optional research payouts and the forest cache. The extra four partner runs use the same rule on Cerulean Garden. Pikachu, Eevee and Weedle cleared it. Ditto lost at 7 minutes 38 seconds.

| Stage | Fresh, 4242 | Prerequisite TMs, 90 | Prerequisite TMs, 1337 |
|---|---|---|---|
| Mt. Moon | Bulbasaur, Charmander, Squirtle | Charmander, Squirtle | Charmander |
| Rocket Hideout | Charmander | Bulbasaur, Charmander, Squirtle | Bulbasaur, Charmander, Squirtle |
| Silph Co. | Bulbasaur | Squirtle | None |
| Pokémon Mansion | Charmander, Squirtle | Squirtle | Squirtle |
| Cerulean Cave | None | Charmander, Squirtle | None |

### Survival over time

Runs still alive during the 30-minute survival waves, across the same 12 destinations and three starters. Times are rounded to the nearest second. The final column counts runs that triggered the boss.

| Version | 5 min | 10 min | 15 min | 20 min | 25 min | Reached boss |
|---|---:|---:|---:|---:|---:|---:|
| 0.9.0 | 36 | 34 | 23 | 18 | 15 | 10 |
| 0.9.1 | 36 | 34 | 30 | 26 | 24 | 20 |

**Remaining balance risks.** The bot cleared 14 of 30 additional campaign runs. It won at least once at each of the five destinations, but went 0 for 3 at Silph Co. and Cerulean Cave on seed 1337. Bulbasaur improved from 0 to 2 wins in these 10 trials after Power Whip gained recovery. Charmander won 5 and Squirtle won 7. The grass starter remains the highest priority for human playtesting. An individual run can get worse after a change because altered health affects the bot’s movement, pickups and later build choices.

## Verification

| Check | Result |
|---|---|
| TypeScript and production build | Passed. Vite reported a large JavaScript chunk, 2,225 kB or 559 kB gzipped. |
| Vitest with the opt-in simulation enabled | 1,339 passed in 53 files, including 310 bounded stage and seed combinations, mastery and move access, piercing targets, saves and campaign checks. |
| Terrain and map assets | 5 Python tests passed. |
| Development browser suite | 204 regular cases and 10 optional gallery checks passed across the full run and targeted reruns, including the 13 older failures from the review. |
| Production preview | 25 passed together, including normal timing with the fast flag, first-visit encounters, reward persistence, paired bosses, controls and texture sampling. |
| Balance results | 93 fresh runs, 30 prerequisite-TM runs and 4 additional partner runs. Each used the shared opening and terminal-event rules. |

The fresh production Bulbasaur forest probe on seed 1337 counted **536 requests, including 43 move icons**, down from 1,092 and 290 in the earlier review. The loader now scopes native actions and portraits to possible partner forms and limits move icons to the relevant move pool. Encounter sprites include special spawns. These counts cover page navigation through the first playable frames. Network speed and phone performance require separate measurement.

Browser checks used installed headless Chrome on Windows. Touch and controller input were emulated. Some scenarios advance the clock or force boss defeats to check UI and persistence. The scripted balance runs play the simulation at 30 Hz with a seven-minute boss allowance. The bot dodges, collects EXP and prioritizes evolutions and moves. The development suite ran in an isolated copy because several older tests overwrite tracked galleries. Failures were investigated and rerun, including video captures with a local encoder. Counts exclude duplicate attempts.

### Reproduce the balance checks

Run from the project directory in PowerShell. The output paths below keep new trials separate from the recorded evidence.

```powershell
$env:BALANCE = '1'
$env:BALANCE_PARTNERS = 'bulbasaur,charmander,squirtle'
$env:BALANCE_SEED = '4242'
$env:BALANCE_OUT = 'docs/qa/v091/recheck-4242.json'
pnpm exec vitest run tests/v090Balance.test.ts
$env:BALANCE_CAMPAIGN = '1'
$env:BALANCE_STAGES = 'silphCo,ceruleanCave,mtMoon,rocketHideout,mansion'
foreach ($seed in '90','1337') {
  $env:BALANCE_SEED = $seed
  $env:BALANCE_OUT = "docs/qa/v091/recheck-$seed.json"
  pnpm exec vitest run tests/v090Balance.test.ts
}
Remove-Item Env:BALANCE, Env:BALANCE_CAMPAIGN, Env:BALANCE_PARTNERS, Env:BALANCE_STAGES, Env:BALANCE_SEED, Env:BALANCE_OUT
```

## Release boundaries

The updated workflows run the campaign and stability checks and gate GitHub Pages on quality checks against the built artifact. The hosted workflows and public site have not been exercised. No upstream branches were merged or published. Check physical phones, controllers and a full human campaign before public release. Review the existing asset credits and permissions before distribution.
