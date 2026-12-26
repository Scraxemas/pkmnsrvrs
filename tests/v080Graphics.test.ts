import {describe,expect,it} from 'vitest';
import {BAND_MAX,BAND_MIN,decorationShadow,GROUND_DETAIL_COLOURS,GROUND_DETAIL_SPRITES,TILE_TEXELS,bandPalette,grassCellVariant,groundCellDetails,groundToneField,organicBlob,toneBand} from '../src/groundArt';
import {canopyLighting,dappledSunlight,sunOpeningsForRegion,sunlightOpeningDistance} from '../src/forestCanopy';
import {FEEDBACK_CAPACITY,feedbackBudget,feedbackColour,ringArt} from '../src/combatFeedback';
import {ENEMY_SHOT_ART,enemyShotArt} from '../src/enemyProjectileArt';
import {decorationVisual} from '../src/worldPresentation';

/** v0.8.0 graphics: the pure, seed-driven art-direction functions behind the baked ground, dapple and feedback. */
describe('v0.8.0 baked forest floor',()=>{
 it('paints the same tone for the same world position, on any seed and at negative coordinates',()=>{
  for(const seed of [1,1337,24680,8675309])for(const [x,y] of [[0,0],[-4096.5,300],[77777,-12345],[-1,-1]] as const){
   const tone=groundToneField(seed,x,y);expect(groundToneField(seed,x,y)).toBe(tone);expect(tone).toBeGreaterThanOrEqual(BAND_MIN);expect(tone).toBeLessThanOrEqual(BAND_MAX);
  }
  expect(groundToneField(1,500,500)).not.toBe(groundToneField(2,500,500));
 });
 it('varies smoothly, so page seams and chunk edges cannot show as tone steps',()=>{
  let worst=0;
  for(let i=0;i<4000;i++){const x=-6000+i*3.1,y=i*1.7-2000;worst=Math.max(worst,Math.abs(groundToneField(1337,x+2,y)-groundToneField(1337,x,y)),Math.abs(groundToneField(1337,x,y+2)-groundToneField(1337,x,y)));}
  expect(worst).toBeLessThan(.12);
  // A page boundary (x = 512n) is no different from any other position.
  for(const edge of [-1024,-512,0,512,1024])expect(Math.abs(groundToneField(1337,edge-1,40)-groundToneField(1337,edge+1,40))).toBeLessThan(.12);
 });
 it('uses several tone regions across a forest, not one flat colour',()=>{
  const bands=new Set<number>();for(let x=-5000;x<5000;x+=90)for(let y=-5000;y<5000;y+=90)bands.add(Math.round(groundToneField(24680,x,y)));
  expect(bands.size).toBeGreaterThanOrEqual(4);
 });
 it('quantises to palette bands with a short dither, never skipping a band between neighbours',()=>{
  for(let i=0;i<3000;i++){const tone=BAND_MIN+(i/3000)*(BAND_MAX-BAND_MIN),a=toneBand(tone,i,i*7),b=toneBand(tone,i+1,i*7);
   expect(a).toBeGreaterThanOrEqual(BAND_MIN);expect(a).toBeLessThanOrEqual(BAND_MAX);expect(Math.abs(a-b)).toBeLessThanOrEqual(1);expect(bandPalette(a)).toHaveLength(3);}
  // Away from a step the band is flat: no dither noise inside a region.
  for(let tx=0;tx<16;tx++)for(let ty=0;ty<16;ty++){expect(toneBand(.1,tx,ty)).toBe(0);expect(toneBand(-1.9,tx,ty)).toBe(-2);}
 });
 it('scatters details deterministically, wholly inside their own cell, with regional variety',()=>{
  const kinds=new Set<string>();let total=0,cells=0;
  for(let cy=-40;cy<40;cy++)for(let cx=-40;cx<40;cx++){
   const details=groundCellDetails(1337,cx,cy);expect(groundCellDetails(1337,cx,cy)).toEqual(details);expect(details.length).toBeLessThanOrEqual(2);cells++;total+=details.length;
   for(const d of details){const sprite=GROUND_DETAIL_SPRITES[d.kind];kinds.add(d.kind);
    expect(d.tx).toBeGreaterThanOrEqual(0);expect(d.ty).toBeGreaterThanOrEqual(0);expect(d.tx+sprite[0].length).toBeLessThanOrEqual(TILE_TEXELS);expect(d.ty+sprite.length).toBeLessThanOrEqual(TILE_TEXELS);}
  }
  expect(kinds.size).toBeGreaterThanOrEqual(10);
  // Enough to break up the tile, not so much that the floor turns to confetti.
  expect(total/cells).toBeGreaterThan(.2);expect(total/cells).toBeLessThan(.6);
 });
 it('defines every detail sprite as a rectangle of known colours',()=>{
  for(const [kind,rows] of Object.entries(GROUND_DETAIL_SPRITES)){
   expect(rows.length,kind).toBeGreaterThan(0);
   for(const row of rows){expect(row.length,kind).toBe(rows[0].length);for(const ch of row)expect(ch==='.'||ch==='h'||ch==='d'||!!GROUND_DETAIL_COLOURS[ch],`${kind}:${ch}`).toBe(true);}
  }
 });
 it('breaks the repeating grass tile with mirrored and plain cells',()=>{
  const seen=new Set<string>();for(let i=0;i<400;i++){const v=grassCellVariant(7,i,-i*3);seen.add(`${v.flipX}${v.flipY}${v.tufts}`);}
  expect(seen.size).toBe(8);
 });
 it('gives every forest prop a flat ground contact shadow under its base',()=>{
  for(const id of ['tree','rock','landRock','tent','campLog','supplies','reeds','flowerWhite','flowerPink','flowerYellow','bush','sapling']){
   expect(()=>decorationVisual(id,10,10,1)).not.toThrow();
   const shadow=decorationShadow(id,100,200,30)!;expect(shadow,id).toBeTruthy();expect(shadow.rx,id).toBeGreaterThan(shadow.ry);expect(Math.abs(shadow.x-100)).toBeLessThanOrEqual(1);expect(shadow.y).toBeLessThanOrEqual(200);expect(shadow.y).toBeGreaterThan(190);
  }
  expect(decorationShadow('landRock',0,0,34)!.rx).toBeGreaterThan(decorationShadow('landRock',0,0,24)!.rx);
  expect(decorationShadow('waterRock',0,0,20)).toBeNull();
 });
 it('draws organic, wobbling landmark ground patches that stay near their radius',()=>{
  let inside=0,straight=0;const widths:number[]=[];
  for(let y=-70;y<=70;y+=2){let w=0;for(let x=-130;x<=130;x+=2){const v=organicBlob(1337,0,0,74,x,y);inside+=v;w+=v;if(v)expect(Math.hypot(x,y/.72)).toBeLessThan(74*1.35);}widths.push(w);}
  for(let i=1;i<widths.length;i++)if(widths[i]===widths[i-1])straight++;
  expect(inside).toBeGreaterThan(1500);expect(organicBlob(1337,0,0,74,0,0)).toBe(1);expect(organicBlob(1337,0,0,74,200,0)).toBe(0);
  // A plain ellipse would repeat widths near its middle; the wobble keeps most rows different.
  expect(straight).toBeLessThan(widths.length*.5);
 });
});

describe('v0.8.0 dappled canopy light',()=>{
 const sample=(seed:number,x:number,y:number)=>{const openings=sunOpeningsForRegion(seed,x-1,y-1,2,2),model=canopyLighting(seed,x,y,'standard',[],openings).sunlight,distance=sunlightOpeningDistance(x,y,openings);return{model,distance,dappled:dappledSunlight(seed,x,y,model,distance)};};
 it('is deterministic, bounded and independent of sampling order',()=>{
  const points:[number,number][]=[];for(let i=0;i<600;i++)points.push([i*37.3-9000,i*-19.7+4000]);
  const first=points.map(([x,y])=>sample(1337,x,y).dappled),second=[...points].reverse().map(([x,y])=>sample(1337,x,y).dappled).reverse();
  expect(second).toEqual(first);for(const v of first){expect(v).toBeGreaterThanOrEqual(0);expect(v).toBeLessThanOrEqual(1);}
 });
 it('keeps the forest mostly shaded: flecks gather at the rim of openings and are rare deep under the canopy',()=>{
  let nearLit=0,near=0,farLit=0,far=0;
  for(const seed of [1337,24680,7])for(let x=-4000;x<4000;x+=11)for(let y=-1500;y<1500;y+=13){
   const s=sample(seed,x,y);if(s.distance<=0)continue;
   if(s.distance<70){near++;if(s.dappled>s.model+.2)nearLit++;}else if(s.distance>200){far++;if(s.dappled>s.model+.2)farLit++;}
  }
  expect(near).toBeGreaterThan(500);expect(far).toBeGreaterThan(5000);
  expect(nearLit/near).toBeGreaterThan(.03);expect(farLit/far).toBeLessThan(.03);expect(nearLit/near).toBeGreaterThan(farLit/far*3);
 });
 it('only darkens inside an opening (leaf shadows) and only brightens outside it (light flecks)',()=>{
  for(let x=-3000;x<3000;x+=17)for(let y=-800;y<800;y+=19){const s=sample(8675309,x,y);
   if(s.distance<-2)expect(s.dappled).toBeLessThanOrEqual(s.model+1e-9);else if(s.distance>20)expect(s.dappled).toBeGreaterThanOrEqual(s.model-1e-9);}
 });
 it('never produces a fully lit fleck in the shade, so enemies stay readable',()=>{
  let peak=0;for(let x=-3000;x<3000;x+=7)for(let y=-600;y<600;y+=9){const s=sample(24680,x,y);if(s.distance>30)peak=Math.max(peak,s.dappled);}
  expect(peak).toBeLessThanOrEqual(.62+1e-9);
 });
});

describe('v0.8.0 combat feedback budgets and art data',()=>{
 it('emits in full when quiet, thins out when dense and stops at the cap',()=>{
  expect(feedbackBudget(5,0)).toBe(5);expect(feedbackBudget(5,60)).toBe(5);
  const dense=feedbackBudget(5,170);expect(dense).toBeGreaterThanOrEqual(1);expect(dense).toBeLessThan(5);
  expect(feedbackBudget(5,FEEDBACK_CAPACITY)).toBe(0);expect(feedbackBudget(5,FEEDBACK_CAPACITY-1)).toBe(1);expect(feedbackBudget(9,FEEDBACK_CAPACITY+50)).toBe(0);
  let previous=Infinity;for(let active=0;active<=FEEDBACK_CAPACITY;active+=10){const n=feedbackBudget(8,active);expect(n).toBeLessThanOrEqual(previous);expect(n).toBeGreaterThanOrEqual(0);previous=n;}
 });
 it('colours feedback by move type, with a neutral fallback',()=>{
  const colours=['Fire','Water','Grass','Poison','Bug','Psychic','Normal','Dragon'].map(feedbackColour);
  expect(new Set(colours).size).toBe(colours.length);expect(feedbackColour('Unknown')).toBe(feedbackColour('Normal'));
 });
 it('builds a symmetric one-texel pixel ring',()=>{
  const rows=ringArt(15);expect(rows).toHaveLength(31);
  for(let y=0;y<31;y++){expect(rows[y]).toHaveLength(31);expect(rows[y]).toBe([...rows[y]].reverse().join(''));expect(rows[y]).toBe(rows[30-y]);}
  expect(rows[15][15]).toBe('.');expect(rows[15][0]).toBe('#');
 });
 it('gives each enemy shot source its own rectangular pixel silhouette',()=>{
  const arts=[enemyShotArt('pidgey'),enemyShotArt('butterfree'),enemyShotArt('weedle')];
  expect(new Set(arts.map(a=>a.rows.join('|'))).size).toBe(3);expect(enemyShotArt('beedrill')).toBe(enemyShotArt('weedle'));expect(ENEMY_SHOT_ART.pidgeotto).toBe(ENEMY_SHOT_ART.pidgey);
  for(const art of arts){for(const row of art.rows){expect(row.length).toBe(art.rows[0].length);for(const ch of row)expect(ch==='.'||!!art.palette[ch]).toBe(true);}expect(art.key.startsWith('fx:')).toBe(true);}
  expect(enemyShotArt('butterfree').turns).toBe(false);expect(enemyShotArt('pidgey').turns).toBe(true);
 });
});
