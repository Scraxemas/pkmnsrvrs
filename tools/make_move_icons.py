"""Derive 32x32 move icons for the v0.9.0 move library from each move's own effect sheet.

The 52 hand-made v0.4.3/v0.5.0 icons are never touched. Every other registered move gets an icon built
from the effect frame it actually shows in combat: the frame is halved with NEAREST (exact 2:1), tinted
like the effect, and arranged by attack pattern (one body, a fan of shots, an arc, a ring, a column).
Status moves carry a small marker: up for a buff or heal, down for a debuff. Deterministic per move id.
"""
import hashlib
import json
import subprocess
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'public/assets/moves'
VFX = ROOT / 'public/assets/vfx'
S = 32


def frame(asset, index, tint):
    sheet = Image.open(VFX / f'{asset}.png').convert('RGBA')
    width = sheet.width // 4
    cell = sheet.crop((index * width, 0, index * width + width, 64))
    if width != 64:
        cell = cell.crop((width // 2 - 32, 0, width // 2 + 32, 64))
    cell = cell.resize((S, S), Image.NEAREST)
    if tint is not None:
        r, g, b = (tint >> 16) & 255, (tint >> 8) & 255, tint & 255
        px = cell.load()
        for y in range(S):
            for x in range(S):
                pr, pg, pb, pa = px[x, y]
                if pa:
                    px[x, y] = (pr * r // 255, pg * g // 255, pb * b // 255, pa)
    return cell


def small(image):
    return image.resize((S // 2, S // 2), Image.NEAREST)


def marker(icon, up):
    colour, dark = ((120, 232, 130, 255), (24, 84, 40, 255)) if up else ((240, 110, 110, 255), (96, 24, 30, 255))
    rows = ['..x..', '.xxx.', 'xxxxx', '.xxx.', '.xxx.']
    if not up:
        rows = rows[::-1]
    px = icon.load()
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            if ch == 'x':
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    qx, qy = 24 + x + dx, 2 + y + dy
                    if 0 <= qx < S and 0 <= qy < S:
                        px[qx, qy] = dark
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            if ch == 'x':
                px[24 + x, 2 + y] = colour


def build(move, variant=0):
    profile, vfx = move['profile'], move['vfx']
    pattern, tint, asset = profile['pattern'], vfx.get('tint'), vfx['asset']
    seed = int(hashlib.sha256(move['id'].encode()).hexdigest(), 16)
    seed += variant * 7919
    icon = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    body, burst, fade, mote = frame(asset, 1, tint), frame(asset, 2, tint), frame(asset, 3, tint), frame(asset, 0, tint)
    paste = lambda image, x, y: icon.alpha_composite(image, (x, y))
    if pattern == 'multishot':
        for x, y in ((0, 14), (8, 7), (16, 0)):
            paste(small(body), x, y)
    elif pattern == 'chain':
        for x, y in ((0, 2), (9, 13), (16, 4)):
            paste(small(burst if x == 9 else body), x, y)
    elif pattern in ('radial', 'cyclone'):
        paste(fade, 0, 0); paste(small(burst), 8, 8)
    elif pattern == 'columns':
        for x in (1, 9, 17):
            paste(small(burst), x, 14 - (x % 3) * 4)
    elif pattern in ('cone', 'single', 'charge'):
        paste(burst if pattern == 'charge' else body, 0, 0)
        if pattern == 'cone':
            paste(small(mote), 16, 14)
    elif pattern == 'cloud':
        paste(fade, 0, 0); paste(small(body), 2 + seed % 6, 10)
    elif pattern == 'support':
        paste(frame(asset, 1 + seed % 2, tint), 0, 0)
    elif pattern == 'explosion':
        paste(burst, 0, 0); paste(small(body), 0, 16)
    elif pattern == 'drain':
        paste(body, 0, 0); paste(small(mote), 16, 0)
    else:
        paste(body, 0, 0)
    if seed & 1 and pattern not in ('beam', 'line', 'homing', 'multishot'):
        icon = icon.transpose(Image.FLIP_LEFT_RIGHT)
    if move['damageClass'] == 'Status':
        buff = pattern == 'support'
        marker(icon, buff)
    # Every move keeps its own look: a per-move brightness step and a one or two pixel placement shift.
    level, dx, dy = 84 + (seed >> 4) % 9 * 4, (seed >> 9) % 3 - 1, (seed >> 13) % 3 - 1
    shifted = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    shifted.alpha_composite(icon.crop((max(0, -dx), max(0, -dy), S - max(0, dx), S - max(0, dy))), (max(0, dx), max(0, dy)))
    px = shifted.load()
    for y in range(S):
        for x in range(S):
            r, g, b, a = px[x, y]
            if a:
                px[x, y] = (min(255, r * level // 100), min(255, g * level // 100), min(255, b * level // 100), a)
    return finish(shifted)


def finish(icon):
    """Icon art rules shared with the hand-made set: binary alpha, a clear one-pixel border, no colour under
    transparent pixels and at most 32 colours."""
    px = icon.load()
    for y in range(S):
        for x in range(S):
            r, g, b, a = px[x, y]
            edge = x in (0, S - 1) or y in (0, S - 1)
            px[x, y] = (r, g, b, 255) if a >= 128 and not edge else (0, 0, 0, 0)
    colours = {px[x, y][:3] for y in range(S) for x in range(S) if px[x, y][3]}
    if len(colours) > 32:
        alpha = icon.getchannel('A')
        reduced = icon.convert('RGB').quantize(32, method=Image.MEDIANCUT, dither=Image.NONE).convert('RGB')
        icon = Image.merge('RGBA', (*reduced.split(), alpha))
        px = icon.load()
        for y in range(S):
            for x in range(S):
                if not px[x, y][3]:
                    px[x, y] = (0, 0, 0, 0)
    return icon


MANIFEST = ROOT / 'assets/moves/v090-generation-manifest.json'
CODE_VFX = ('bolt', 'ice', 'rock', 'psy', 'ghost', 'gust', 'star')


def main():
    moves = json.loads(subprocess.run('node tools/export_kanto_moves.mjs', cwd=ROOT, capture_output=True, text=True, shell=True, check=True).stdout)
    generated = {entry['id'] for entry in json.loads(MANIFEST.read_text(encoding='utf-8'))['icons']} if MANIFEST.exists() else set()
    seen = {hashlib.sha256(Image.open(path).convert('RGBA').tobytes()).hexdigest() for path in OUT.glob('*.png') if path.stem not in generated}
    icons = []
    for move in moves:
        target = OUT / f"{move['id']}.png"
        if target.exists() and move['id'] not in generated:
            continue  # hand-made v0.4.3 / v0.5.0 icon: never touched
        variant = 0
        while True:
            icon = build(move, variant)
            digest = hashlib.sha256(icon.tobytes()).hexdigest()
            if digest not in seen:
                break
            variant += 1
        seen.add(digest)
        icon.save(target)
        icons.append({'id': move['id'], 'output': f"public/assets/moves/{move['id']}.png", 'outputSha256': hashlib.sha256(target.read_bytes()).hexdigest(),
                      'sourceSheet': f"public/assets/vfx/{move['vfx']['asset']}.png", 'variant': variant})
    vfx = [{'id': name, 'output': f'public/assets/vfx/{name}.png', 'outputSha256': hashlib.sha256((VFX / f'{name}.png').read_bytes()).hexdigest(), 'tool': 'tools/make_kanto_vfx.py'} for name in CODE_VFX]
    MANIFEST.write_text(json.dumps({'tool': 'tools/make_move_icons.py', 'method': 'Derived in code from the effect sheet each move shows in combat; no image generation and no external source.',
                                    'icons': sorted(icons, key=lambda entry: entry['id']), 'vfx': vfx}, indent=1) + chr(10), encoding='utf-8')
    print(json.dumps({'moves': len(moves), 'written': len(icons)}))


if __name__ == '__main__':
    main()
