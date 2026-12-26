import {expect,type Page} from '@playwright/test';
import {TERRAIN} from '../../src/terrain';

// Viridian Forest is open terrain. Mt. Moon has both solid cliffs and water,
// so exercise their real generated boundaries there, without injecting tiles.
export async function startCavern(page:Page){
  await page.evaluate(()=>(window as any).__POKEMON_SURVIVORS__.scene.start('game',{pokemon:'bulbasaur',seed:1337,stage:'mtMoon'}));
  await page.waitForFunction(()=>{
    const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');
    return s.state?.world.stageId==='mtMoon'&&s.player?.active&&s.state.time>0;
  });
  await page.evaluate(()=>{
    const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');
    s.state.enemies=[];s.nextSpawn=Infinity;s.state.moveSlots=[];
  });
}

export async function approachBoundary(page:Page,kind:'water'|'cliff'){
  const point=await page.evaluate(({solid,floor})=>{
    const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game'),map=s.state.world;
    const {cells,cols,rows,tileSize}=map.terrain;
    for(let row=4;row<rows-4;row++)for(let col=5;col<cols-4;col++){
      const i=row*cols+col;
      if(cells[i]!==solid||cells[i-1]!==floor||cells[i-2]!==floor)continue;
      const boundary=col*tileSize,x=boundary-tileSize*1.5,y=(row+.5)*tileSize;
      if(map.decorations.some((d:any)=>d.solid&&Math.hypot(d.x-x,d.y-y)<110))continue;
      Object.assign(s.state.player,{x,y,vx:0,vy:0});s.previousPlayer={x,y};
      s.cameraTarget.setPosition(x,y);s.cameras.main.centerOn(x,y);s.syncWorldChunks(true);
      return {x,y,boundary};
    }
    throw new Error('No unobstructed approach to terrain '+solid);
  },{solid:TERRAIN[kind],floor:TERRAIN.grass});
  await expect.poll(()=>page.evaluate(()=>{
    const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');
    return s.player.active&&s.groundLayer.list.some((o:any)=>o.getData('groundPage'));
  })).toBe(true);
  return point;
}
