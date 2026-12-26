import {expect, test, type Locator, type Page} from '@playwright/test';

test.use({hasTouch:true, isMobile:true, reducedMotion:'reduce'});

// Locator.tap() can scroll a clipped parent, even one the player cannot scroll.
// Test the viewport hit target first, then send a tap at those exact coordinates.
async function touchPoint(target:Locator) {
  await expect(target).toBeVisible();
  const position=()=>target.evaluate(element=>{
    const r=element.getBoundingClientRect();
    const x=r.left+r.width/2, y=r.top+r.height/2;
    if(r.left<0 || r.top<0 || r.right>innerWidth || r.bottom>innerHeight) return null;
    return element.contains(document.elementFromPoint(x,y))?{x,y}:null;
  });
  await expect.poll(position,{message:`Reachable touch target: ${target}`}).not.toBeNull();
  return (await position())!;
}

async function tap(page:Page,target:Locator) {
  const {x,y}=await touchPoint(target);
  await page.touchscreen.tap(x,y);
}

for(const [width,height] of [[360,740],[390,844],[667,375],[844,390],[915,412],[768,1024]]) {
  test(`touch-only partner selection, atlas rotation and launch at ${width}×${height}`,async({page})=>{
    await page.setViewportSize({width,height});
    await page.goto('/?seed=1337');
    const button=(name:string)=>page.getByRole('button',{name,exact:true});
    const enter=button('Enter Forest');
    await tap(page,button('Play'));
    await tap(page,button('Single Player'));
    await tap(page,page.getByRole('option',{name:/^Charmander ·/}));
    await tap(page,button('Select Charmander'));
    await touchPoint(enter);

    await page.setViewportSize({width:height,height:width});
    await tap(page,button('Viridian Forest'));
    await touchPoint(enter);
    await tap(page,button('Back'));
    await touchPoint(button('Select Charmander'));

    await page.setViewportSize({width,height});
    await tap(page,button('Select Charmander'));
    await tap(page,button('Viridian Forest'));
    await tap(page,enter);
    await expect(page.locator('.pause-button')).toBeVisible({timeout:20000});
  });
}
