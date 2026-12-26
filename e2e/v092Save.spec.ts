import {test,expect,type Page} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {choosePartner,singlePlayer} from './helpers/menu';

const key='pokemon-survivors-save';
const old={version:2,unlockedPokemon:['bulbasaur'],unlockedStages:['viridian'],completedStages:['viridian','pewterGym'],research:{enemiesDefeated:2345}};
const settings=async(page:Page)=>{
 await page.getByRole('button',{name:'Settings',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Settings',exact:true})).toBeVisible();
};
const disk=(page:Page)=>page.evaluate(k=>[k,k+'-backup'].map(id=>localStorage.getItem(id)),key);
async function exported(page:Page){
 const event=page.waitForEvent('download');
 await page.getByRole('button',{name:'Export save'}).click();
 return JSON.parse(await readFile(await (await event).path(),'utf8')).save;
}
async function upload(page:Page,data:object){
 page.once('dialog',d=>d.accept());
 await page.locator('input[type=file]').setInputFiles({name:'test-save.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
 await expect(page.locator('.settings-status')).toHaveText('Save restored.');
}

for(const primary of [null,'{"version":2}']){
 test('keeps both clears through repeated edits, reload and recovery with primary '+primary,async({page})=>{
  await page.goto('/');
  await page.evaluate(({key,old,primary})=>{
   localStorage.setItem(key+'-backup',JSON.stringify(old));
   if(primary!==null)localStorage.setItem(key,primary);
  },{key,old,primary});
  await page.reload();
  await expect(page.getByRole('alert')).toContainText('Using a backup');
  await settings(page);
  for(const name of ['Reduced motion','Damage numbers','Sound effects'])await page.getByRole('switch',{name}).click();
  expect(await disk(page)).toEqual([primary,JSON.stringify(old)]);
  const snapshot=await exported(page);
  expect(snapshot.completedStages).toEqual(old.completedStages);
  expect(snapshot.settings.reducedMotion).toBe(true);
  await page.reload();await settings(page);
  page.once('dialog',d=>d.accept());
  await page.getByRole('button',{name:'Restore previous'}).click();
  await expect(page.locator('.settings-status')).toHaveText('Save restored.');
  await page.reload();
  await expect(page.locator('.title-build')).toContainText('v0.9.2');
  await expect(page.getByRole('alert')).toBeHidden();
  expect(JSON.parse((await disk(page))[0]!)).toMatchObject({completedStages:old.completedStages,research:old.research});
 });
}

test('retry writes the most recent session after a transient failure',async({page})=>{
 await page.goto('/');await settings(page);
 const toggle=(name:string)=>page.getByRole('switch',{name}).click();
 await toggle('Reduced motion');
 const before=await disk(page);
 await page.evaluate(k=>{
  const set=Storage.prototype.setItem;
  Storage.prototype.setItem=function(id,v){
   if(id===k){Storage.prototype.setItem=set;throw new DOMException('quota','QuotaExceededError');}
   set.call(this,id,v);
  };
 },key);
 await toggle('Damage numbers');await toggle('Sound effects');
 await expect(page.getByRole('alert')).toContainText('stays in this tab');
 expect(await disk(page)).toEqual(before);
 await page.getByRole('button',{name:'Retry saving this session'}).click();
 await expect(page.getByRole('alert')).toBeHidden();
 const after=await disk(page);
 expect(after[1]).toBe(before[0]);
 await page.reload();await settings(page);
 await expect(page.getByRole('switch',{name:'Reduced motion'})).toBeChecked();
 for(const name of ['Damage numbers','Sound effects'])await expect(page.getByRole('switch',{name})).not.toBeChecked();
});

test('a v1 import immediately grants earned research TMs, once each',async({page})=>{
 await page.goto('/');await settings(page);
 await upload(page,{...old,version:1,research:{caterpie:40,weedle:60}});
 const first=await exported(page);
 await upload(page,first);
 const next=await exported(page);
 for(const id of ['sv:056','sv:013']){
  expect(first.discoveredTms).toContain(id);
  expect(next.tmDiscoveries.filter((v:{id:string})=>v.id===id)).toEqual([{id,source:'research'}]);
 }
});

test('an old run cannot checkpoint or award a badge into a replacement profile',async({page,context})=>{
 test.setTimeout(90000);
 await page.goto('/?seed=1337');
 await page.evaluate(({key,old})=>localStorage.setItem(key,JSON.stringify({...old,completedStages:['viridian']})),{key,old});
 await page.reload();await singlePlayer(page);await choosePartner(page);
 await expect(page.locator('#campaign-location-title')).toHaveText('Pewter Gym');
 await page.locator('.stage-enter').click();
 await page.waitForFunction(()=>(window as any).__POKEMON_SURVIVORS__.scene.getScene('game')?.state?.time>.1);
 await page.keyboard.press('p');
 await expect(page.getByRole('dialog')).toBeVisible();
 const other=await context.newPage();await other.goto('/');await settings(other);
 await upload(other,{...old,completedStages:[],research:{enemiesDefeated:0}});
 const replacement=await disk(other);
 await page.bringToFront();
 await expect(page.locator('.run-status')).toContainText('changed in another tab');
 // Force only the gameplay events. Checkpoint, victory and export use production code.
 await page.evaluate(()=>{
  const scene=(window as any).__POKEMON_SURVIVORS__.scene.getScene('game');
  scene.state.defeated++;scene.sessionDefeats.sandshrew=1;scene.checkpoint();
 });
 expect(await disk(other)).toEqual(replacement);
 await page.evaluate(()=>(window as any).__POKEMON_SURVIVORS__.scene.getScene('game').finish('victory'));
 await page.waitForFunction(()=>(window as any).__POKEMON_SURVIVORS__.scene.isActive('results'));
 await page.keyboard.press('Enter');await settings(page);
 const data=await exported(page);
 expect(data.completedStages).toContain('pewterGym');expect(data.research.enemiesDefeated).toBe(2346);
 expect(await disk(other)).toEqual(replacement);
 await expect(page.getByRole('button',{name:'Restore previous'})).toBeDisabled();
 page.once('dialog',d=>d.accept());
 await page.getByRole('button',{name:'Reload saved profile'}).click();
 await expect(page.locator('.title-build')).toBeVisible();
 await expect(page.getByRole('alert')).toBeHidden();
 expect(await disk(page)).toEqual(replacement);
});
