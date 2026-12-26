"""Import PMDCollab attack, special and hurt frames for every Kanto species not covered by the v0.5.0 import.

Same processing as tools/import_native_actions.py (frame pixels are only translated onto common cells aligned by
the upstream per-frame shadow marker; never redrawn or resized), but read from the local SpriteCollab checkout
(assets/external/SpriteCollabRepo) so the import is offline and pinned to that checkout's revision.

Outputs
  public/assets/pmdcollab/actions/<id>-<physical|special|hurt>.png
  src/data/kantoNativeActions.ts
  assets/pmdcollab/kanto/actions.json   (revision, source action names and hashes; anything skipped is listed)
"""
import hashlib
import json
import math
import subprocess
import xml.etree.ElementTree as ET
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
REPO = ROOT / 'assets/external/SpriteCollabRepo'
OUT = ROOT / 'public/assets/pmdcollab/actions'
ARCHIVE = ROOT / 'assets/pmdcollab/kanto'
ORIGINAL = {'bulbasaur', 'ivysaur', 'venusaur', 'charmander', 'charmeleon', 'charizard', 'squirtle', 'wartortle', 'blastoise'}
CATEGORIES = [('physical', ['Attack', 'Strike', 'Swing']), ('special', ['Shoot', 'Charge', 'DeepBreath', 'Attack']), ('hurt', ['Hurt', 'Pain', 'Cringe'])]


def species_list():
    out = []
    for line in (ROOT / 'src/data/kantoSpecies.ts').read_text(encoding='utf-8').splitlines():
        line = line.strip().rstrip(',')
        if line.startswith('{"dex"'):
            record = json.loads(line)
            out.append((record['dex'], record['id']))
    return out


def build(dex, name, skipped):
    folder = REPO / 'sprite' / f'{dex:04d}'
    tree = ET.parse(folder / 'AnimData.xml').getroot()
    available = {a.findtext('Name'): a for a in tree.findall('./Anims/Anim')}
    result, audit = {}, {}
    for category, candidates in CATEGORIES:
        selected = next((n for n in candidates if n in available), None)
        if selected is None:
            skipped.append(f'{name}/{category}: no source action')
            continue
        action, actual, seen = available[selected], selected, set()
        while action.findtext('CopyOf'):
            if actual in seen:
                raise ValueError('cyclic action alias')
            seen.add(actual); actual = action.findtext('CopyOf'); action = available[actual]
        anim, shadow_path = folder / f'{actual}-Anim.png', folder / f'{actual}-Shadow.png'
        if not anim.exists() or not shadow_path.exists():
            skipped.append(f'{name}/{category}: {actual} sheet missing')
            continue
        width, height = int(action.findtext('FrameWidth')), int(action.findtext('FrameHeight'))
        durations = [int(v.text) for v in action.findall('./Durations/Duration')]
        image, shadow = Image.open(anim).convert('RGBA'), Image.open(shadow_path).convert('RGBA')
        count, rows = image.width // width, image.height // height
        if rows != 8 or count != len(durations):
            skipped.append(f'{name}/{category}: unexpected layout {count}x{rows}')
            continue
        frames, up, down, left, right, ok = [], 0, 0, 0, 0, True
        shadow_px = shadow.load()
        for row in range(8):
            for frame in range(count):
                cell = (frame * width, row * height, (frame + 1) * width, (row + 1) * height)
                im = image.crop(cell)
                points = [(x, y) for y in range(height) for x in range(width) if shadow_px[cell[0] + x, cell[1] + y] == (255, 255, 255, 255)]
                if len(points) != 1:
                    ok = False
                    break
                ax, ay = points[0]
                bounds = im.getbbox()
                if bounds:
                    left, right = max(left, ax - bounds[0]), max(right, bounds[2] - ax)
                    up, down = max(up, ay - bounds[1]), max(down, bounds[3] - ay)
                frames.append((im, ax, ay))
            if not ok:
                break
        if not ok:
            skipped.append(f'{name}/{category}: {actual} has no single shadow marker per frame')
            continue
        cell_w = math.ceil((max(left, right) + 4) * 2 / 8) * 8
        anchor_x = cell_w // 2
        anchor_y = math.ceil((up + 4) / 8) * 8
        cell_h = math.ceil((anchor_y + down + 4) / 8) * 8
        sheet = Image.new('RGBA', (count * cell_w, 8 * cell_h))
        for i, (im, ax, ay) in enumerate(frames):
            bounds = im.getbbox()
            if bounds:
                sheet.paste(im.crop(bounds), ((i % count) * cell_w + anchor_x - ax + bounds[0], (i // count) * cell_h + anchor_y - ay + bounds[1]))
        target = OUT / f'{name}-{category}.png'
        sheet.save(target, optimize=True)
        meta = {'path': f'assets/pmdcollab/actions/{name}-{category}.png', 'action': selected, 'sourceAction': actual, 'frameWidth': cell_w, 'frameHeight': cell_h,
                'frames': count, 'directions': 8, 'durations': durations, 'durationSeconds': sum(durations) / 60,
                'hitFrame': int(action.findtext('HitFrame') or 0), 'rushFrame': int(action.findtext('RushFrame') or 0), 'returnFrame': int(action.findtext('ReturnFrame') or count - 1),
                'anchorX': anchor_x, 'anchorY': anchor_y, 'native': True, 'repeat': 0,
                'sourceSha256': hashlib.sha256(anim.read_bytes()).hexdigest(), 'sha256': hashlib.sha256(target.read_bytes()).hexdigest()}
        result[category] = meta
        audit[category] = {'source': f'sprite/{dex:04d}/{actual}-Anim.png', 'sourceSha256': meta['sourceSha256'], 'sha256': meta['sha256']}
    return result, audit


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    revision = subprocess.run(['git', '-C', str(REPO), 'rev-parse', 'HEAD'], capture_output=True, text=True).stdout.strip()
    data, audits, skipped = {}, {}, []
    for dex, name in species_list():
        if name in ORIGINAL:
            continue
        result, audit = build(dex, name, skipped)
        if result:
            data[name], audits[name] = result, audit
    (ARCHIVE / 'actions.json').write_text(json.dumps({'repository': 'https://github.com/PMDCollab/SpriteCollab', 'revision': revision,
        'processing': 'Native frame pixels translated without resampling onto common cells aligned by the upstream per-frame shadow marker; source durations kept at 60 Hz.',
        'skipped': skipped, 'species': audits}, indent=1) + '\n', encoding='utf-8')
    lines = ['// Generated by tools/import_kanto_actions.py. Do not edit by hand.',
             f'// Source: PMDCollab/SpriteCollab {revision}; credits in assets/pmdcollab/kanto/source.json, audit in assets/pmdcollab/kanto/actions.json.',
             "import type {NativeAction} from './nativeActions';",
             "export const KANTO_NATIVE_ACTIONS:Readonly<Record<string,Partial<Record<'physical'|'special'|'hurt',NativeAction>>>>={"]
    lines += [f' {name}:{json.dumps(actions, separators=(",", ":"))},' for name, actions in data.items()]
    lines.append('};\n')
    (ROOT / 'src/data/kantoNativeActions.ts').write_text('\n'.join(lines), encoding='utf-8')
    print(json.dumps({'species': len(data), 'actions': sum(len(a) for a in data.values()), 'skipped': skipped}))


if __name__ == '__main__':
    main()
