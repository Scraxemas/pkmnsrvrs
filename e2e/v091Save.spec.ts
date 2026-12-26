import {expect,test,type Page} from '@playwright/test';
import {readFile} from 'node:fs/promises';

const key='pokemon-survivors-save';
async function settings(page:Page,query=''){
  await page.goto('/'+query);
  await page.getByRole('button',{name:'Settings',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Settings',exact:true})).toBeVisible();
}
const reduced=(page:Page)=>page.getByRole('switch',{name:'Reduced motion'});
const read=(page:Page)=>page.evaluate(k=>localStorage.getItem(k),key);
test('export, reject invalid input, confirm restore and recover a damaged save',async({page})=>{
  await settings(page);
  await reduced(page).click();
  const original=await read(page);
  const download=page.waitForEvent('download');
  await page.getByRole('button',{name:'Export save'}).click();
  const backup=await readFile(await (await download).path());
  expect(JSON.parse(backup.toString()).save.settings.reducedMotion).toBe(true);
  const file=page.locator('input[type=file]');
  const upload=async(buffer:Buffer)=>file.setInputFiles({name:'save.json',mimeType:'application/json',buffer});
  await upload(Buffer.from('{"version":2}'));
  await expect(page.locator('.settings-status')).toContainText('Incomplete save');
  expect(await read(page)).toBe(original);
  await reduced(page).click();
  await expect(reduced(page)).not.toBeChecked();
  page.once('dialog',dialog=>dialog.accept());
  await upload(backup);
  await expect(reduced(page)).toBeChecked();
  await expect(page.locator('.settings-status')).toHaveText('Save restored.');
  await page.evaluate(k=>localStorage.setItem(k,'{damaged'),key);
  await settings(page);
  await expect(page.getByRole('alert')).toContainText('Using a backup');
  expect(await read(page)).toBe('{damaged');
  page.once('dialog',dialog=>dialog.accept());
  await page.getByRole('button',{name:'Restore previous'}).click();
  await expect(page.getByRole('alert')).toBeHidden();
  await expect(reduced(page)).not.toBeChecked();
  expect(await page.evaluate(k=>localStorage.getItem(k+'-damaged'),key)).toBe('{damaged');
});
test('writes blocked by browser settings leave an exportable in-memory save with a visible warning',async({page})=>{
  await page.addInitScript(()=>{Storage.prototype.setItem=()=>{throw new DOMException('Blocked','QuotaExceededError');};});
  await settings(page);
  await reduced(page).click();
  await expect(page.getByRole('alert')).toContainText('Progress stays in this tab');
  await page.keyboard.press('Escape');
  await expect(page.locator('.frontend--menu .save-warning')).toBeVisible();
  await page.getByRole('button',{name:'Settings',exact:true}).click();
  await expect(reduced(page)).toBeChecked();
  expect(await read(page)).toBeNull();
});
test('development menus use a separate, clearly marked profile only for fast=1',async({page})=>{
  await settings(page,'?fast=0');
  await reduced(page).click();
  const original=await read(page);
  await settings(page,'?fast=1');
  await expect(page.locator('.build-label')).toContainText('TEST MODE');
  await expect(reduced(page)).not.toBeChecked();
  await reduced(page).click();
  expect(await read(page)).toBe(original);
  expect(await page.evaluate(k=>localStorage.getItem(k+'-fast'),key)).toBeTruthy();
});
