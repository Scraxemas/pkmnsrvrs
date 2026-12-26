"""Code-authored pixel-art props for the v0.9.0 stages.

No FireRed/LeafGreen indoor, cave or city tileset is available in this repository (only the outdoor sheet used
by Viridian Forest), so every prop here is original artwork drawn by this script at 1 px = 1 art pixel and
shown in game at 2x, like the rest of the art. Each prop: flat tones, a darker shade side, a highlight and a
one-pixel outline. Output: public/assets/stages/props.png and src/stages/propAtlas.ts.
"""
import json
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'public/assets/stages/props.png'
MANIFEST = ROOT / 'src/stages/propAtlas.ts'
CELL_W, CELL_H, COLS = 32, 36, 8
OUTLINE = (24, 22, 30, 255)


def rgb(h):
    return ((h >> 16) & 255, (h >> 8) & 255, h & 255, 255)


def tones(h):
    r, g, b, _ = rgb(h)
    return (r, g, b, 255), (min(255, r + 42), min(255, g + 42), min(255, b + 42), 255), (int(r * .64), int(g * .64), int(b * .7), 255)


def outline(image):
    src, out = image.load(), image.copy()
    px = out.load()
    w, h = image.size
    for y in range(h):
        for x in range(w):
            if src[x, y][3]:
                continue
            if any(0 <= x + dx < w and 0 <= y + dy < h and src[x + dx, y + dy][3] for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                px[x, y] = OUTLINE
    return out


PROPS = []


def prop(name, w, h, solid=True, radius=None):
    def wrap(fn):
        PROPS.append((name, w, h, solid, radius if radius is not None else max(6, w // 2 - 1), fn))
        return fn
    return wrap


def blob(d, box, colour):
    base, light, dark = tones(colour)
    x0, y0, x1, y1 = box
    d.ellipse(box, fill=base)
    d.pieslice(box, 300, 120, fill=dark)
    d.ellipse((x0 + (x1 - x0) // 4, y0 + 1, x0 + (x1 - x0) // 2 + 1, y0 + (y1 - y0) // 3), fill=light)


def block(d, box, colour, top=3):
    base, light, dark = tones(colour)
    x0, y0, x1, y1 = box
    d.rectangle(box, fill=base)
    d.rectangle((x0, y0, x1, y0 + top), fill=light)
    d.rectangle((x1 - 2, y0 + top + 1, x1, y1), fill=dark)


@prop('stalagmite', 16, 26)
def _(d, w, h):
    base, light, dark = tones(0x7c7284)
    d.polygon([(8, 1), (13, 14), (15, 25), (1, 25), (4, 13)], fill=base)
    d.polygon([(8, 1), (10, 12), (9, 25), (13, 25), (13, 14)], fill=dark)
    d.line((7, 4, 5, 14), fill=light); d.line((5, 15, 4, 22), fill=light)


@prop('boulder', 22, 18, radius=11)
def _(d, w, h):
    blob(d, (1, 2, 20, 17), 0x8a8078)
    d.line((6, 9, 10, 12), fill=tones(0x8a8078)[2]); d.line((10, 12, 9, 15), fill=tones(0x8a8078)[2])


@prop('crystal', 16, 24)
def _(d, w, h):
    base, light, dark = tones(0x7ad0e8)
    d.polygon([(8, 1), (13, 9), (11, 23), (5, 23), (3, 9)], fill=base)
    d.polygon([(8, 1), (13, 9), (11, 23), (8, 23)], fill=dark)
    d.polygon([(4, 12), (1, 16), (3, 23), (6, 23)], fill=base); d.line((6, 5, 5, 16), fill=light)
    d.point((7, 3), fill=(255, 255, 255, 255))


@prop('rubble', 18, 10, solid=False)
def _(d, w, h):
    for box, c in (((1, 4, 7, 9), 0x8a8078), ((7, 2, 13, 8), 0x9a9088), ((12, 5, 17, 9), 0x7a7068)):
        blob(d, box, c)


@prop('moonstone', 18, 20)
def _(d, w, h):
    blob(d, (1, 5, 16, 19), 0x5c6488)
    base, light, dark = tones(0xb8c8f0)
    d.polygon([(9, 1), (13, 8), (9, 13), (5, 8)], fill=base); d.polygon([(9, 1), (13, 8), (9, 13)], fill=dark); d.point((8, 4), fill=(255, 255, 255, 255))


@prop('fossil', 20, 12, solid=False)
def _(d, w, h):
    bone = (232, 224, 200, 255)
    d.arc((2, 1, 14, 13), 180, 20, fill=bone, width=2)
    for x in (5, 8, 11):
        d.line((x, 5, x - 1, 10), fill=bone)
    d.ellipse((14, 5, 19, 10), fill=bone); d.point((17, 7), fill=OUTLINE)


@prop('pillar', 16, 30)
def _(d, w, h):
    block(d, (3, 4, 12, 26), 0xb8b4a8, top=0)
    block(d, (1, 1, 14, 4), 0xd0ccc0, top=1); block(d, (1, 26, 14, 29), 0x9c988c, top=1)
    d.line((6, 5, 6, 25), fill=tones(0xb8b4a8)[1]); d.line((9, 5, 9, 25), fill=tones(0xb8b4a8)[2])


@prop('statue', 18, 28)
def _(d, w, h):
    block(d, (2, 20, 15, 27), 0x8c8c98)
    base, light, dark = tones(0xa8a8b4)
    d.ellipse((5, 2, 12, 9), fill=base); d.polygon([(4, 9), (13, 9), (14, 20), (3, 20)], fill=base)
    d.polygon([(9, 9), (13, 9), (14, 20), (10, 20)], fill=dark); d.polygon([(4, 2), (6, 0), (7, 3)], fill=base); d.polygon([(13, 2), (11, 0), (10, 3)], fill=base)
    d.point((7, 5), fill=OUTLINE); d.point((10, 5), fill=OUTLINE); d.line((6, 11, 6, 17), fill=light)


@prop('crate', 18, 18)
def _(d, w, h):
    block(d, (1, 2, 16, 17), 0xb07c44, top=4)
    dark = tones(0xb07c44)[2]
    d.line((1, 7, 16, 7), fill=dark); d.line((5, 8, 5, 17), fill=dark); d.line((12, 8, 12, 17), fill=dark); d.line((2, 3, 15, 3), fill=tones(0xb07c44)[1])


@prop('barrel', 14, 18)
def _(d, w, h):
    base, light, dark = tones(0x9c6434)
    d.rounded_rectangle((1, 2, 12, 17), 3, fill=base); d.rectangle((9, 4, 12, 15), fill=dark); d.ellipse((1, 1, 12, 5), fill=light)
    for y in (7, 13):
        d.line((1, y, 12, y), fill=(92, 92, 100, 255))


@prop('table', 26, 18, radius=12)
def _(d, w, h):
    block(d, (1, 3, 24, 11), 0xa86c3c, top=3)
    dark = tones(0xa86c3c)[2]
    for x in (3, 21):
        d.rectangle((x, 12, x + 2, 17), fill=dark)
    d.rectangle((9, 4, 15, 5), fill=(240, 236, 220, 255))


@prop('plant', 16, 24)
def _(d, w, h):
    block(d, (4, 16, 11, 23), 0xb05c3c, top=1)
    for box, c in (((1, 6, 9, 16), 0x3c9c58), ((6, 2, 14, 13), 0x4cb468), ((4, 8, 12, 17), 0x2c8448)):
        blob(d, box, c)


@prop('bookshelf', 26, 28, radius=12)
def _(d, w, h):
    block(d, (1, 1, 24, 27), 0x7c4c2c, top=1)
    for row, y in enumerate((4, 12, 20)):
        d.rectangle((3, y, 22, y + 6), fill=(48, 32, 24, 255))
        for i in range(6):
            c = (0xc04848, 0x4878c0, 0x48a868, 0xd0a840, 0x9058b0, 0xd87838)[(i + row * 2) % 6]
            d.rectangle((3 + i * 3 + (i > 3), y + 1 + (i % 2), 5 + i * 3 + (i > 3), y + 6), fill=rgb(c))


@prop('machine', 24, 28, radius=11)
def _(d, w, h):
    block(d, (1, 3, 22, 27), 0x6c7888, top=3)
    d.rectangle((4, 9, 13, 16), fill=(40, 60, 56, 255)); d.line((5, 14, 8, 11), fill=(120, 240, 160, 255)); d.line((8, 11, 12, 13), fill=(120, 240, 160, 255))
    for i, c in enumerate((0xe85848, 0xf0c848, 0x58d078)):
        d.rectangle((16, 9 + i * 3, 18, 10 + i * 3), fill=rgb(c))
    d.rectangle((4, 20, 19, 24), fill=tones(0x6c7888)[2])
    for x in range(5, 19, 2):
        d.point((x, 22), fill=(180, 190, 200, 255))


@prop('console', 20, 18)
def _(d, w, h):
    block(d, (1, 6, 18, 17), 0x586478, top=2)
    d.polygon([(2, 6), (17, 6), (15, 1), (4, 1)], fill=(52, 84, 108, 255)); d.line((6, 3, 13, 3), fill=(140, 220, 248, 255)); d.line((6, 5, 10, 5), fill=(140, 220, 248, 255))
    for x in (4, 8, 12):
        d.rectangle((x, 11, x + 2, 12), fill=(232, 200, 88, 255))


@prop('tube', 16, 30)
def _(d, w, h):
    block(d, (2, 25, 13, 29), 0x6c7888, top=1); block(d, (2, 1, 13, 4), 0x6c7888, top=1)
    d.rectangle((3, 5, 12, 24), fill=(112, 208, 176, 255)); d.rectangle((10, 5, 12, 24), fill=(72, 160, 140, 255)); d.line((5, 6, 5, 22), fill=(208, 248, 232, 255))
    d.ellipse((6, 13, 10, 19), fill=(64, 120, 110, 255))
    for x, y in ((7, 9), (9, 11), (6, 21)):
        d.point((x, y), fill=(232, 255, 248, 255))


@prop('lamp', 10, 26, radius=5)
def _(d, w, h):
    d.rectangle((4, 8, 5, 22), fill=(72, 72, 84, 255)); d.rectangle((2, 22, 7, 25), fill=(92, 92, 104, 255))
    d.rectangle((2, 2, 7, 8), fill=(248, 224, 136, 255)); d.rectangle((3, 3, 4, 5), fill=(255, 250, 220, 255)); d.rectangle((1, 1, 8, 1), fill=(72, 72, 84, 255))


@prop('gravestone', 16, 20)
def _(d, w, h):
    base, light, dark = tones(0x8c8ca0)
    d.rounded_rectangle((2, 1, 13, 19), 5, fill=base); d.rectangle((2, 12, 13, 19), fill=base); d.rectangle((11, 5, 13, 19), fill=dark)
    d.line((5, 6, 10, 6), fill=dark); d.line((5, 9, 9, 9), fill=dark); d.line((4, 4, 4, 15), fill=light)
    d.rectangle((0, 17, 15, 19), fill=(84, 72, 96, 255))


@prop('candle', 8, 14, solid=False)
def _(d, w, h):
    d.rectangle((2, 6, 5, 13), fill=(236, 228, 208, 255)); d.rectangle((5, 7, 5, 13), fill=(188, 180, 160, 255))
    d.polygon([(3, 1), (5, 4), (4, 6), (2, 4)], fill=(248, 168, 64, 255)); d.point((3, 4), fill=(255, 240, 160, 255))


@prop('bush', 20, 16)
def _(d, w, h):
    for box, c in (((1, 5, 10, 15), 0x3c9454), ((8, 3, 18, 15), 0x4cac60), ((5, 1, 13, 10), 0x58b868)):
        blob(d, box, c)
    for x, y in ((6, 8), (13, 7), (10, 12)):
        d.point((x, y), fill=(232, 96, 112, 255))


@prop('palm', 28, 34, radius=6)
def _(d, w, h):
    trunk, tl, td = tones(0x9c7444)
    d.polygon([(12, 14), (16, 14), (17, 33), (11, 33)], fill=trunk); d.line((16, 15, 16, 32), fill=td)
    for y in range(17, 32, 4):
        d.line((12, y, 15, y), fill=td)
    leaf, ll, ld = tones(0x44a85c)
    for pts in ([(14, 12), (2, 6), (0, 12), (6, 11)], [(14, 12), (26, 6), (27, 12), (22, 11)], [(14, 12), (6, 0), (11, 3)], [(14, 12), (22, 0), (17, 3)], [(14, 12), (3, 16), (8, 16)], [(14, 12), (25, 16), (20, 16)]):
        d.polygon(pts, fill=leaf)
    d.line((14, 12, 4, 8), fill=ll); d.line((14, 12, 24, 8), fill=ld); d.ellipse((12, 11, 16, 15), fill=(132, 92, 52, 255))


@prop('reeds', 16, 14, solid=False)
def _(d, w, h):
    for x, top, c in ((2, 4, 0x4c9c58), (5, 1, 0x5cb468), (8, 3, 0x4c9c58), (11, 0, 0x5cb468), (13, 5, 0x3c8448)):
        d.line((x, 13, x + 1, top), fill=rgb(c))
    d.rectangle((5, 1, 6, 3), fill=(124, 84, 52, 255)); d.rectangle((11, 0, 12, 2), fill=(124, 84, 52, 255))


@prop('lavaRock', 20, 18, radius=10)
def _(d, w, h):
    blob(d, (1, 2, 18, 17), 0x4c3c3c)
    glow = (248, 132, 48, 255)
    d.line((5, 8, 9, 11), fill=glow); d.line((9, 11, 8, 15), fill=glow); d.line((9, 11, 14, 9), fill=(255, 208, 96, 255))


@prop('vent', 18, 10, solid=False)
def _(d, w, h):
    d.ellipse((1, 2, 16, 9), fill=(60, 44, 44, 255)); d.ellipse((4, 4, 13, 8), fill=(232, 96, 40, 255)); d.ellipse((7, 5, 11, 7), fill=(255, 216, 104, 255))


@prop('ashTree', 20, 30, radius=5)
def _(d, w, h):
    base, light, dark = tones(0x5c5058)
    d.polygon([(8, 29), (12, 29), (11, 12), (9, 12)], fill=base)
    for a, b in (((10, 14), (3, 6)), ((10, 12), (16, 4)), ((10, 17), (17, 13)), ((10, 9), (9, 1)), ((5, 9), (1, 8)), ((14, 7), (18, 8))):
        d.line((*a, *b), fill=base, width=2)
    d.line((11, 14, 11, 28), fill=dark)


@prop('iceSpike', 16, 24)
def _(d, w, h):
    base, light, dark = tones(0xa8e0f0)
    d.polygon([(8, 0), (13, 16), (14, 23), (2, 23), (4, 14)], fill=base); d.polygon([(8, 0), (13, 16), (14, 23), (9, 23)], fill=dark)
    d.line((7, 3, 5, 15), fill=(255, 255, 255, 255)); d.polygon([(2, 23), (1, 17), (5, 20)], fill=light)


@prop('snowRock', 20, 16, radius=10)
def _(d, w, h):
    blob(d, (1, 4, 18, 15), 0x7888a0)
    d.pieslice((1, 2, 18, 13), 180, 360, fill=(240, 248, 255, 255)); d.rectangle((3, 7, 16, 8), fill=(240, 248, 255, 255)); d.line((5, 9, 8, 9), fill=(200, 220, 240, 255))


@prop('generator', 26, 28, radius=12)
def _(d, w, h):
    block(d, (1, 6, 24, 27), 0x787060, top=3)
    d.ellipse((4, 10, 14, 20), fill=(52, 52, 60, 255)); d.ellipse((6, 12, 12, 18), fill=(248, 216, 72, 255)); d.line((9, 13, 8, 15), fill=(255, 255, 220, 255)); d.line((8, 15, 10, 17), fill=(255, 255, 220, 255))
    for y in (11, 15, 19):
        d.line((17, y, 22, y), fill=tones(0x787060)[2])
    d.rectangle((5, 1, 7, 6), fill=(92, 92, 104, 255)); d.rectangle((18, 2, 20, 6), fill=(92, 92, 104, 255)); d.point((6, 0), fill=(255, 240, 120, 255)); d.point((19, 1), fill=(255, 240, 120, 255))


@prop('coil', 14, 28, radius=6)
def _(d, w, h):
    d.rectangle((6, 6, 7, 24), fill=(92, 92, 104, 255)); block(d, (2, 24, 11, 27), 0x787060, top=1)
    for y in range(8, 23, 3):
        d.ellipse((2, y, 11, y + 3), outline=(200, 132, 64, 255))
    d.ellipse((3, 0, 10, 7), fill=(248, 224, 104, 255)); d.ellipse((5, 1, 7, 3), fill=(255, 255, 230, 255))


@prop('bollard', 12, 14)
def _(d, w, h):
    base, light, dark = tones(0x505868)
    d.rectangle((3, 4, 8, 13), fill=base); d.rectangle((7, 5, 8, 13), fill=dark); d.ellipse((1, 0, 10, 6), fill=base); d.ellipse((3, 1, 6, 3), fill=light)
    d.line((1, 9, 10, 9), fill=(200, 176, 120, 255))


@prop('lifebuoy', 16, 12, solid=False)
def _(d, w, h):
    d.ellipse((1, 1, 14, 11), fill=(240, 240, 232, 255)); d.ellipse((5, 4, 10, 8), fill=(0, 0, 0, 0))
    d.pieslice((1, 1, 14, 11), 320, 40, fill=(216, 64, 56, 255)); d.pieslice((1, 1, 14, 11), 140, 220, fill=(216, 64, 56, 255)); d.ellipse((5, 4, 10, 8), fill=(0, 0, 0, 0))


@prop('slotMachine', 18, 28)
def _(d, w, h):
    block(d, (1, 2, 16, 27), 0xc04858, top=3)
    d.rectangle((3, 8, 14, 14), fill=(244, 240, 224, 255))
    for i, c in enumerate((0xe85848, 0x4878d0, 0x58b868)):
        d.rectangle((4 + i * 4, 9, 6 + i * 4, 13), fill=rgb(c))
    d.rectangle((4, 18, 13, 20), fill=(248, 208, 72, 255)); d.rectangle((6, 23, 11, 25), fill=(40, 32, 44, 255)); d.rectangle((5, 3, 12, 4), fill=(255, 232, 120, 255))


@prop('dummy', 14, 26, radius=6)
def _(d, w, h):
    d.rectangle((6, 10, 7, 22), fill=(124, 84, 52, 255)); d.rectangle((2, 22, 11, 25), fill=(100, 68, 44, 255))
    blob(d, (2, 1, 11, 10), 0xd8b888); d.rectangle((1, 12, 12, 14), fill=(124, 84, 52, 255)); d.rectangle((3, 10, 10, 18), fill=(200, 64, 56, 255)); d.rectangle((9, 11, 10, 18), fill=(148, 44, 44, 255))


@prop('flowerBed', 22, 12, solid=False)
def _(d, w, h):
    d.rounded_rectangle((0, 3, 21, 11), 3, fill=(92, 148, 84, 255))
    for i, c in enumerate((0xf06890, 0xf8d858, 0xf8f8f0, 0xf06890, 0x90a8f8, 0xf8d858)):
        x, y = 2 + i * 3 + (i % 2), 4 + (i * 3) % 5
        d.rectangle((x, y, x + 1, y + 1), fill=rgb(c)); d.point((x + 2, y + 2), fill=(52, 116, 64, 255))


@prop('hedge', 24, 18, radius=11)
def _(d, w, h):
    base, light, dark = tones(0x3c8c50)
    d.rounded_rectangle((1, 2, 22, 17), 4, fill=base); d.rectangle((1, 12, 22, 17), fill=dark); d.rounded_rectangle((3, 3, 20, 7), 2, fill=light)
    for x, y in ((6, 9), (12, 8), (17, 10), (9, 12)):
        d.point((x, y), fill=dark)


@prop('fountain', 30, 26, radius=14)
def _(d, w, h):
    base, light, dark = tones(0xa8a8b4)
    d.ellipse((1, 10, 28, 25), fill=base); d.ellipse((3, 11, 26, 22), fill=(104, 184, 232, 255)); d.pieslice((1, 10, 28, 25), 20, 160, fill=dark)
    d.rectangle((13, 6, 16, 17), fill=base); d.ellipse((10, 3, 19, 8), fill=light)
    for a, b in (((14, 3), (9, 9)), ((15, 3), (20, 9)), ((14, 2), (14, 0))):
        d.line((*a, *b), fill=(208, 240, 255, 255))


@prop('warpPad', 22, 12, solid=False)
def _(d, w, h):
    d.ellipse((0, 1, 21, 11), fill=(88, 56, 120, 255)); d.ellipse((3, 3, 18, 9), fill=(200, 112, 216, 255)); d.ellipse((7, 4, 14, 8), fill=(248, 216, 252, 255))


@prop('orbPillar', 14, 28, radius=6)
def _(d, w, h):
    block(d, (3, 12, 10, 27), 0x7868a0, top=1)
    blob(d, (1, 0, 12, 11), 0xe070c8); d.point((5, 3), fill=(255, 255, 255, 255))


@prop('torch', 12, 28, radius=5)
def _(d, w, h):
    d.rectangle((5, 10, 6, 24), fill=(120, 100, 72, 255)); block(d, (2, 24, 9, 27), 0x8c8478, top=1); d.polygon([(2, 10), (9, 10), (8, 7), (3, 7)], fill=(92, 80, 64, 255))
    d.polygon([(6, 0), (9, 5), (7, 8), (4, 8), (2, 5)], fill=(248, 144, 48, 255)); d.polygon([(6, 3), (7, 6), (5, 7), (4, 5)], fill=(255, 232, 120, 255))


@prop('banner', 14, 30, radius=5)
def _(d, w, h):
    d.rectangle((1, 1, 2, 29), fill=(168, 148, 92, 255)); d.rectangle((0, 0, 3, 1), fill=(232, 208, 120, 255))
    d.polygon([(3, 3), (13, 3), (13, 20), (8, 16), (3, 20)], fill=(184, 48, 64, 255)); d.polygon([(10, 3), (13, 3), (13, 20), (10, 18)], fill=(132, 32, 52, 255))
    d.ellipse((5, 7, 10, 12), outline=(248, 224, 136, 255))


@prop('anchor', 18, 20, solid=False)
def _(d, w, h):
    c = (72, 80, 96, 255)
    d.line((8, 3, 8, 17), fill=c, width=2); d.arc((2, 8, 15, 19), 20, 160, fill=c, width=2); d.line((4, 7, 13, 7), fill=c, width=2); d.ellipse((6, 0, 11, 4), outline=c)


@prop('deckChair', 18, 16, radius=8)
def _(d, w, h):
    d.polygon([(2, 12), (10, 12), (16, 3), (8, 3)], fill=(240, 232, 208, 255))
    for i in range(3):
        d.polygon([(3 + i * 3, 11), (5 + i * 3, 11), (11 + i * 3, 4), (9 + i * 3, 4)], fill=(72, 132, 208, 255) if i % 2 == 0 else (240, 232, 208, 255))
    d.line((2, 12, 2, 15), fill=(124, 84, 52, 255)); d.line((10, 12, 10, 15), fill=(124, 84, 52, 255))


@prop('fence', 18, 16, radius=8)
def _(d, w, h):
    post, pl, pd = tones(0xc8b890)
    for x in (2, 13):
        d.rectangle((x, 2, x + 2, 15), fill=post); d.rectangle((x + 2, 3, x + 2, 15), fill=pd)
    for y in (5, 10):
        d.rectangle((0, y, 17, y + 1), fill=pl)


def main():
    rows = (len(PROPS) + COLS - 1) // COLS
    atlas = Image.new('RGBA', (COLS * CELL_W, rows * CELL_H), (0, 0, 0, 0))
    entries = {}
    for index, (name, w, h, solid, radius, draw) in enumerate(PROPS):
        assert w + 2 <= CELL_W and h + 2 <= CELL_H, name
        image = Image.new('RGBA', (w, h), (0, 0, 0, 0))
        draw(ImageDraw.Draw(image), w, h)
        framed = Image.new('RGBA', (w + 2, h + 2), (0, 0, 0, 0))
        framed.paste(image, (1, 1))
        framed = outline(framed)
        x, y = (index % COLS) * CELL_W, (index // COLS) * CELL_H
        atlas.paste(framed, (x, y))
        entries[name] = {'x': x, 'y': y, 'w': w + 2, 'h': h + 2, 'solid': solid, 'radius': radius}
    atlas.save(OUT)
    lines = ['// Generated by tools/make_stage_art.py. Do not edit by hand.',
             'export interface StageProp {x:number;y:number;w:number;h:number;solid:boolean;radius:number;}',
             "export const STAGE_PROP_ATLAS='assets/stages/props.png';",
             'export const STAGE_PROPS={']
    lines += [f' {name}:{json.dumps(entry, separators=(",", ":"))},' for name, entry in entries.items()]
    lines += ['} as const satisfies Record<string,StageProp>;', 'export type StagePropId=keyof typeof STAGE_PROPS;', '']
    MANIFEST.write_text('\n'.join(lines), encoding='utf-8')
    print(f'{len(PROPS)} props, atlas {atlas.size}')


if __name__ == '__main__':
    main()
