"""Import the 151 Kanto species: pinned PokeAPI data plus PMDCollab walk sheets and portraits.

Data comes from the PokeAPI CSV snapshot in assets/data/pokeapi (revision in source.json). Sprites are
copied byte-for-byte from a local checkout of PMDCollab/SpriteCollab (assets/external/SpriteCollabRepo,
not tracked). Nothing is redrawn, resized or invented: a species with no upstream sheet is reported.

Outputs
  src/data/kantoSpecies.ts          generated species records (stats, types, evolution, walk frames)
  public/assets/pmdcollab/sprites   <id>.png   (Walk-Anim.png)
  public/assets/pmdcollab/portraits <id>.png   (Normal.png)
  assets/pmdcollab/kanto/source.json provenance, hashes and per-species credits
"""
import csv
import hashlib
import json
import shutil
import subprocess
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / 'assets/data/pokeapi'
REPO = ROOT / 'assets/external/SpriteCollabRepo'
SPRITES = ROOT / 'public/assets/pmdcollab/sprites'
PORTRAITS = ROOT / 'public/assets/pmdcollab/portraits'
ARCHIVE = ROOT / 'assets/pmdcollab/kanto'
FIRST, LAST = 1, 151
ENGLISH = '9'
COLOURS = {1: 0x4a4a52, 2: 0x5a9fd6, 3: 0xa9794f, 4: 0x9a9aa2, 5: 0x68b85a, 6: 0xf0a0c0, 7: 0x9b72c4, 8: 0xe0584a, 9: 0xe8e8e0, 10: 0xf4d44f}
SPECIAL_IDS = {'nidoran-f': 'nidoranF', 'nidoran-m': 'nidoranM', 'mr-mime': 'mrMime'}


def rows(name):
    with open(DATA / f'{name}.csv', encoding='utf-8', newline='') as handle:
        return list(csv.DictReader(handle))


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def main():
    species = {int(r['id']): r for r in rows('pokemon_species') if FIRST <= int(r['id']) <= LAST}
    names = {int(r['pokemon_species_id']): r for r in rows('pokemon_species_names') if r['local_language_id'] == ENGLISH}
    type_names = {r['id']: r['identifier'].capitalize() for r in rows('types')}
    stat_names = {r['id']: r['identifier'] for r in rows('stats')}
    items = {r['id']: r['identifier'] for r in rows('items')}
    types, stats = {}, {}
    for r in rows('pokemon_types'):
        dex = int(r['pokemon_id'])
        if FIRST <= dex <= LAST:
            types.setdefault(dex, []).append((int(r['slot']), type_names[r['type_id']]))
    for r in rows('pokemon_stats'):
        dex = int(r['pokemon_id'])
        if FIRST <= dex <= LAST:
            stats.setdefault(dex, {})[stat_names[r['stat_id']]] = int(r['base_stat'])
    # First listed Kanto-to-Kanto evolution rule for each evolved species.
    evolution = {}
    for r in rows('pokemon_evolution'):
        dex = int(r['evolved_species_id'])
        if not FIRST <= dex <= LAST or dex in evolution:
            continue
        parent = species[dex]['evolves_from_species_id']
        if not parent or not FIRST <= int(parent) <= LAST:
            continue
        trigger = r['evolution_trigger_id']
        if trigger == '1' and r['minimum_level']:
            evolution[dex] = {'method': 'level', 'level': int(r['minimum_level'])}
        elif trigger == '3' and r['trigger_item_id']:
            evolution[dex] = {'method': 'stone', 'item': items[r['trigger_item_id']]}
        elif trigger == '2':
            evolution[dex] = {'method': 'trade'}
    ident = lambda dex: SPECIAL_IDS.get(species[dex]['identifier'], species[dex]['identifier'].replace('-', ''))
    SPRITES.mkdir(parents=True, exist_ok=True)
    PORTRAITS.mkdir(parents=True, exist_ok=True)
    ARCHIVE.mkdir(parents=True, exist_ok=True)
    revision = subprocess.run(['git', '-C', str(REPO), 'rev-parse', 'HEAD'], capture_output=True, text=True).stdout.strip() or 'unknown'
    for filename in ('LICENSE.md', 'credit_names.txt'):
        if (REPO / filename).exists():
            shutil.copyfile(REPO / filename, ARCHIVE / filename)
    records, provenance, missing = [], {}, []
    for dex in range(FIRST, LAST + 1):
        sid, folder = ident(dex), f'{dex:04d}'
        walk, portrait = REPO / 'sprite' / folder / 'Walk-Anim.png', REPO / 'portrait' / folder / 'Normal.png'
        anim = REPO / 'sprite' / folder / 'AnimData.xml'
        frame = None
        if walk.exists() and anim.exists():
            tree = ET.parse(anim).getroot()
            node = next(a for a in tree.findall('./Anims/Anim') if a.findtext('Name') == 'Walk')
            frame = {'width': int(node.findtext('FrameWidth')), 'height': int(node.findtext('FrameHeight')), 'frames': len(node.findall('./Durations/Duration'))}
            target = SPRITES / f'{sid}.png'
            if not target.exists() or sha(target) != sha(walk):
                shutil.copyfile(walk, target)
        else:
            missing.append(f'{sid}: walk sheet')
        if portrait.exists():
            target = PORTRAITS / f'{sid}.png'
            if not target.exists() or sha(target) != sha(portrait):
                shutil.copyfile(portrait, target)
        else:
            missing.append(f'{sid}: portrait')
        credit = lambda kind: (REPO / kind / folder / 'credits.txt').read_text(encoding='utf-8').strip().splitlines() if (REPO / kind / folder / 'credits.txt').exists() else []
        provenance[sid] = {'dex': dex, 'walkSha256': sha(walk) if walk.exists() else None, 'portraitSha256': sha(portrait) if portrait.exists() else None,
                           'spriteCredits': credit('sprite'), 'portraitCredits': credit('portrait')}
        row, parent = species[dex], species[dex]['evolves_from_species_id']
        s = stats[dex]
        record = {'dex': dex, 'id': sid, 'name': names[dex]['name'], 'genus': names[dex]['genus'],
                  'types': [t for _, t in sorted(types[dex])],
                  'stats': [s['hp'], s['attack'], s['defense'], s['special-attack'], s['special-defense'], s['speed']],
                  'color': COLOURS[int(row['color_id'])], 'captureRate': int(row['capture_rate']),
                  'legendary': row['is_legendary'] == '1', 'mythical': row['is_mythical'] == '1', 'frame': frame}
        if parent and FIRST <= int(parent) <= LAST:
            record['evolvesFrom'] = ident(int(parent))
            record['evolution'] = evolution.get(dex)
        records.append(record)
    data = json.loads((DATA / 'source.json').read_text(encoding='utf-8'))
    (ARCHIVE / 'source.json').write_text(json.dumps({'repository': 'https://github.com/PMDCollab/SpriteCollab', 'revision': revision,
        'use': 'Walk-Anim.png and portrait Normal.png copied byte-for-byte', 'missing': missing, 'species': provenance}, indent=1) + '\n', encoding='utf-8')
    lines = ['// Generated by tools/import_kanto_species.py. Do not edit by hand.',
             f"// Data: PokeAPI/pokeapi {data['revision']} (assets/data/pokeapi). Sprites: PMDCollab/SpriteCollab {revision} (assets/pmdcollab/kanto).",
             "export type KantoEvolution={method:'level';level:number}|{method:'stone';item:string}|{method:'trade'};",
             'export interface KantoSpecies {dex:number;id:string;name:string;genus:string;types:string[];stats:[number,number,number,number,number,number];color:number;captureRate:number;legendary:boolean;mythical:boolean;frame:{width:number;height:number;frames:number}|null;evolvesFrom?:string;evolution?:KantoEvolution|null;}',
             'export const KANTO_SPECIES:readonly KantoSpecies[]=[']
    lines += [' ' + json.dumps(r, ensure_ascii=False, separators=(',', ':')) + ',' for r in records]
    lines.append('];\n')
    (ROOT / 'src/data/kantoSpecies.ts').write_text('\n'.join(lines), encoding='utf-8')
    print(json.dumps({'species': len(records), 'missing': missing, 'spriteRevision': revision}))


if __name__ == '__main__':
    main()
