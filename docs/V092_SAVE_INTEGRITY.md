# Pokémon Survivors v0.9.2 — Save Integrity and Critical Fixes

This update keeps version 1 and 2 profiles compatible. The normal and development test profiles still use separate storage. To make a portable backup, open **Settings → Export save** in the original browser and at the original address.

## Recovery and progression

**K01 · Keep the last usable save.** If the primary is missing, damaged, unsupported or empty, the game checks the previous snapshot. A warning identifies temporary recovery. Ordinary settings and gameplay changes stay in memory until the player decides how to recover. **Restore previous** reinstates the snapshot. To keep the newer changes, export the active session and import that file. **Start fresh** is a confirmed option during recovery. Export an important backup independently before starting over. The previous snapshot is a rotating safety copy.

**K02 · Preserve earned victories.** During migration, a victory recorded only in the last run becomes a permanent clear for a known stage. Research that already meets a TM threshold grants the reward immediately. Migration repairs missing or duplicate history for those rewards and preserves existing sources. It also retains favorites, custom research and safe extra fields. A saved unlock alone still cannot bypass an unearned stage requirement.

**K05 · Keep sessions separate.** Each run monitors the stored profile it started with. Writes check the observed revision, including after another tab imports an identical profile. If another tab changes the save, the old tab keeps its progress in memory. Export it before choosing **Reload saved profile**. Imports replace profiles and never merge runs. Use one active tab for play. If a write fails because storage is unavailable, restore storage access and choose **Retry saving this session**. The game checks that the current save still matches before retrying.

A save stores permanent progress. Reloading still ends the current battle. Changes made only in memory will be lost when the tab closes unless you save or export them first.

## The first run and controls

**K03 · Viridian Forest.** Beedrill’s bar shows a direction when the guardian is outside the camera. If the guardian leaves loaded terrain or falls more than 1,024 world units behind, the same enemy returns on reachable ground at a safe distance. Health and phase persist. Stale volleys and spikes are cleared and the next attack gives a fresh warning.

**K04 · Small screens.** Partner confirmation and Back stay accessible on narrow or short screens. The atlas gives the map and destination details separate columns on short landscape displays, with the launch action outside the scrolling description.

**K06 · Controller behavior.** Start pauses and resumes combat. Confirm menu items, upgrades and results with A. B dismisses details or goes back. Directional controls page through rewards. A held button does not spend the next choice or close a new scene. Disconnecting the controller pauses combat, including after a pending upgrade. Release held buttons when reconnecting, or continue with keyboard or touch.

## Regression checks

Run the [full verification sequence](../README.md#development-and-verification) in a clean working copy. Some historical browser tests write captures under `docs/qa`. The following checks target this patch.

```sh
pnpm exec vitest run tests/v092Save.test.ts tests/v092Guardian.test.ts
pnpm exec playwright test e2e/v092Save.spec.ts e2e/v092Guardian.spec.ts e2e/v092Touch.spec.ts e2e/v092Controls.spec.ts --project=chromium --workers=2
pnpm run build
pnpm exec playwright test --config playwright.production.config.ts --project=chromium --workers=2
```

The browser checks exercise disposable profiles, simulated storage failures, touch gestures, controller inputs and the production web build. The guardian regression advances the timer and lowers the boss’s health to exercise the victory path. The isolated simulation tests verify pursuit, safe re-entry and single rewards on seeds 90, 1337 and 4242.

Before hardware sign-off, play through the first upgrade with a physical controller, disconnect during combat and during a choice, reconnect while holding A, and confirm that the next choice stays unspent. On phones, select a partner, rotate on the atlas, return to the roster and launch the Forest using touch alone. Verify both orientations with browser chrome and safe areas visible.
