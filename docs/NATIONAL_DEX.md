# National Dex

The selector covers National numbers 0001 through 1025. Each uses its standard entry, base stats, types and learnset. Regional variants and battle transformations do not have their own slots. Kanto campaign encounters, partner unlocks and TM rewards keep the original 151 species and 290 tuned moves. Free Play and National Field Trials use a copy of the selected partner, so a custom loadout cannot modify a campaign partner.

## Moves

There are 971 selectable entries, including the 290 campaign moves. The pinned [PokéAPI tables](https://github.com/PokeAPI/pokeapi/tree/f38eb24b70f8462976154f534e79bf2bdd7af847/data/v2/csv) provide moves 1–919 and the 18 Shadow moves. The selector distinguishes physical and special versions of the same Z-Move. [G-Max moves](https://bulbapedia.bulbagarden.net/wiki/List_of_moves) use local keys 20001–20033. [Nihil Light](https://bulbapedia.bulbagarden.net/wiki/Nihil_Light_%28move%29) uses 920.

All entries use five ranks. Each card shows the real-time effect in this game. Turn-based mechanics use equivalents such as timed buffs, healing areas, projectile clearing, copied attacks and crowd control. Attacks can share patterns and effects. Variable attacks use arcade power values, and Shadow attacks use Dark on the eighteen-type chart. Special moves can be equipped without transforming. Learnsets combine records for standard forms across versions plus the extra signature moves. A recommended kit can include Tackle for a species with no damaging attack.

## Local artwork

The game loads the selected partner’s sheets on demand. The supplied [SpriteCollab](https://github.com/PMDCollab/SpriteCollab/tree/448d3af85e2cfa85a8c5ead076eddb145251b473) library provides portraits for all 874 additions, walk sheets for 821 and 2,448 action sheets. The 53 entries without a walk sheet use their own portrait as a moving token. A missing action falls back to walking art. The original PNGs are unchanged.

See the [portrait and walk credits](../assets/pmdcollab/national/source.json), [action credits](../assets/pmdcollab/national/actions.json), [artist directory](../assets/pmdcollab/kanto/credit_names.txt) and [asset license](../assets/pmdcollab/kanto/LICENSE.md). National move icons are generated locally as 32px pixel glyphs.

## Rebuilding the tables

The generated tables and game assets are included. Ordinary builds need no external checkout. For a content refresh, run the following from the project root with Python 3.10+, Pillow, Node 22 and the data revisions linked above. Replace the sample paths with local directories.

```sh
python tools/import_national_catalog.py /path/to/pokeapi/data/v2/csv
node tools/make_national_icons.mjs
python tools/import_national_art.py --repo /path/to/SpriteCollab
python tools/import_national_actions.py --repo /path/to/SpriteCollab
```

Both art importers and the icon generator accept `--check` for read-only verification. The catalogue importer uses the species tables in `assets/data/pokeapi` and the move tables from the supplied CSV directory. Run `pnpm test` and `pnpm exec playwright test e2e/national.spec.ts` after updating content.
