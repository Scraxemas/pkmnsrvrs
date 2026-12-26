import type {Page} from '@playwright/test';

export async function installController(page:Page){
 await page.addInitScript(()=>{
  const pad=(window as any).pad={index:0,id:'Test pad',connected:true,axes:[0,0],buttons:Array.from({length:16},()=>({pressed:false}))};
  Object.defineProperty(navigator,'getGamepads',{value:()=>[pad.connected?pad:null]});
 });
}

// Wait for controller polling, including release, even if a busy renderer drops frames.
export async function buttons(page:Page,pressed:number[]=[],connected=true){
 await page.evaluate(async({pressed,connected})=>{
  const pad=(window as any).pad;
  pad.connected=connected;
  pad.buttons.forEach((b:{pressed:boolean},i:number)=>b.pressed=pressed.includes(i));
  for(let n=0;n<2;n++)await new Promise<void>(done=>requestAnimationFrame(()=>done()));
 },{pressed,connected});
}
export async function press(page:Page,i:number){await buttons(page,[i]);await buttons(page);}
