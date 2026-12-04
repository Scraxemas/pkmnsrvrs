"""Reproduce ENEMY_BODY_RADII in src/hitboxes.ts from the shipped PMD walk sheets.

For every frame: widest opaque row (alpha > 64) in the lower half of the body. Median over all frames,
times the species render scale (src/renderProfiles.ts), halved, times BODY_RADIUS_BASIS (0.8),
rounded to the nearest 0.5. Usage: python tools/measure_hitboxes.py
"""
from statistics import median
from PIL import Image

FRAMES={'beedrill':(32,48),'blastoise':(32,40),'bulbasaur':(40,40),'butterfree':(32,56),'caterpie':(32,32),'charizard':(40,48),'charmander':(32,32),'charmeleon':(24,32),'ivysaur':(32,32),'kakuna':(24,40),'metapod':(32,48),'pidgeotto':(32,40),'pidgey':(32,32),'pikachu':(32,40),'squirtle':(32,32),'venusaur':(32,32),'wartortle':(32,40),'weedle':(32,40)}
SCALE={'bulbasaur':2.15,'ivysaur':2.25,'venusaur':2.55,'charmander':2.15,'charmeleon':2.3,'charizard':2.45,'squirtle':2.15,'wartortle':2.25,'blastoise':2.5,'caterpie':1.95,'metapod':2.05,'butterfree':2.1,'weedle':1.95,'kakuna':2.05,'beedrill':2.25,'pidgey':2.05,'pidgeotto':2.25,'pikachu':2.1}
BASIS=.8

for species,(w,h) in FRAMES.items():
    sheet=Image.open(f'public/assets/pmdcollab/sprites/{species}.png').convert('RGBA')
    cores=[]
    for y in range(0,sheet.height-h+1,h):
        for x in range(0,sheet.width-w+1,w):
            alpha=sheet.crop((x,y,x+w,y+h)).getchannel('A').point(lambda v:255 if v>64 else 0)
            box=alpha.getbbox()
            if not box: continue
            px=alpha.load();rows=[]
            for row in range((box[1]+box[3])//2,box[3]):
                xs=[col for col in range(w) if px[col,row]]
                if xs: rows.append(max(xs)-min(xs)+1)
            if rows: cores.append(max(rows))
    radius=round(median(cores)*SCALE[species]/2*BASIS*2)/2
    print(f'{species}:{radius}')
