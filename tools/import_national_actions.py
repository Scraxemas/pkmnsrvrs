"""Copy supplied National action sheets unchanged and measure per-frame foot anchors.

Run after import_national_art.py, using the same local SpriteCollab repository.
The source pixels stay untouched. Phaser reads one metadata file per selected partner.
"""
import argparse
from collections import Counter
import hashlib
import json
import subprocess
import xml.etree.ElementTree as ET
from pathlib import Path

from PIL import Image

from import_national_art import ARCHIVE, ART, ROOT, output

DEST = ART / 'actions'
PRIORITY = {
    'physical': ('Attack', 'Strike', 'Swing'),
    'special': ('Shoot', 'Charge', 'DeepBreath', 'Attack'),
    'hurt': ('Hurt', 'Pain', 'Cringe'),
}


def foot_positions(shadow, w, h, n):
    """White pixels in the auxiliary Shadow sheet specify the origin for each cell."""
    with Image.open(shadow) as image:
        if image.size != (w*n, h*8):
            return None
        data = image.convert('RGBA').tobytes()
    anchors = [-1] * (n*8*2)
    cursor = 0
    while (hit := data.find(b'\xff\xff\xff\xff', cursor)) >= 0:
        # The byte pattern can also straddle two adjacent pixels.
        cursor = hit + 1
        if hit % 4:
            continue
        cursor = hit + 4
        y, x = divmod(hit // 4, w*n)
        i = 2*((y//h)*n+x//w)
        if anchors[i] != -1:
            return None
        anchors[i], anchors[i+1] = x % w, y % h
    return None if -1 in anchors else anchors


def resolve(nodes, name):
    seen = set()
    while name in nodes and name not in seen:
        seen.add(name)
        ref = nodes[name].findtext('CopyOf')
        if not ref:
            return name
        name = ref


def select(folder, nodes, choices, check):
    for name in choices:
        source = resolve(nodes, name)
        if not source or source in ('Walk', 'Idle'):
            continue
        sheet = folder / (source + '-Anim.png')
        shadow = folder / (source + '-Shadow.png')
        if not sheet.is_file() or not shadow.is_file():
            continue
        node = nodes[source]
        w, h = int(node.findtext('FrameWidth')), int(node.findtext('FrameHeight'))
        durations = [int(item.text) for item in node.findall('./Durations/Duration')]
        n = len(durations)
        with Image.open(sheet) as image:
            if not n or min(durations) < 1 or image.size != (w*n, h*8):
                continue
            image.verify()
        anchors = foot_positions(shadow, w, h, n)
        if anchors is None:
            continue
        target = f'{int(folder.name)}-{source}.png'
        raw = sheet.read_bytes()
        output(DEST / target, raw, check)
        return ({'action': name, 'sourceAction': source, 'frameWidth': w, 'frameHeight': h,
                 'durations': durations, 'anchors': anchors},
                {'source': f'sprite/{folder.name}/{sheet.name}', 'file': target,
                 'sha256': hashlib.sha256(raw).hexdigest()})


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--repo', type=Path, default=ROOT / 'assets/external/SpriteCollabRepo')
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    revision = subprocess.check_output(['git', '-C', str(args.repo), 'rev-parse', 'HEAD'], text=True).strip()
    source = json.loads((ARCHIVE / 'source.json').read_text('utf-8'))
    if source['revision'] != revision:
        raise ValueError('Import the portraits, walk sheets and credit records for this revision first.')
    manifest = {
        'repository': source['repository'], 'revision': revision, 'license': source['license'],
        'creditNames': source['creditNames'], 'credits': 'source.json → species[dex].sprite.credits',
        'use': 'Unmodified raw action sheets with per-frame origin data from matching Shadow sheets.',
        'species': {}, 'missing': {},
    }
    counts = Counter()
    files = set()
    for key, record in source['species'].items():
        if 'sprite' not in record:
            continue
        folder = args.repo / 'sprite' / f'{int(key):04d}'
        if record['sprite']['credits'] != (folder / 'credits.txt').read_text('utf-8').strip().splitlines():
            raise ValueError(f'Credit mismatch at {folder}')
        nodes = {node.findtext('Name'): node for node in ET.parse(folder / 'AnimData.xml').findall('./Anims/Anim')}
        actions, provenance = {}, {}
        for kind, choices in PRIORITY.items():
            selected = select(folder, nodes, choices, args.check)
            if selected:
                actions[kind], provenance[kind] = selected
                counts[kind] += 1
                files.add(provenance[kind]['file'])
            else:
                manifest['missing'].setdefault(key, []).append(kind)
        manifest['species'][key] = provenance
        # A walk-only species intentionally has an empty action table.
        meta = key + '.json'
        files.add(meta)
        output(DEST / meta, (json.dumps(actions, separators=(',', ':'))+'\n').encode(), args.check)
    output(ARCHIVE / 'actions.json', (json.dumps(manifest, indent=1)+'\n').encode(), args.check)
    extras = {file.name for file in DEST.iterdir()} - files
    if extras:
        raise ValueError('Unexpected action files: ' + str(sorted(extras)))
    print('Checked' if args.check else 'Imported', dict(counts), 'across', len(files), 'files.')
    print('Missing actions:', manifest['missing'])


if __name__ == '__main__':
    main()
