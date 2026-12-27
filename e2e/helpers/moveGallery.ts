import type {Page} from '@playwright/test';

/** Request the full catalogue only for tests that draw every card in one scene. */
export async function loadMoveGallery(page:Page){
 await page.evaluate(async()=>{
  const path='/src/moveAssets.ts',assets=await import(path);
  const s=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');
  assets.preloadMoveArt(s);
  await new Promise<void>(resolve=>{
   s.load.once('complete',resolve);
   s.load.start();
  });
 });
}
