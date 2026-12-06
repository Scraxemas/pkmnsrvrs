import {describe,expect,it} from 'vitest';
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {buildCatalogs} from '../tools/kantoCatalog';

const dir=join(process.cwd(),'docs','v090');
describe('v0.9.0 reference catalogues',()=>{
 const files=buildCatalogs();
 if(process.env.CATALOG){mkdirSync(dir,{recursive:true});for(const [name,text] of Object.entries(files))writeFileSync(join(dir,name),text);}
 it.each(Object.keys(files))('%s matches the game data',name=>{
  expect(existsSync(join(dir,name)),`docs/v090/${name} is missing: run CATALOG=1 npx vitest run tests/v090Catalog.test.ts`).toBe(true);
  expect(readFileSync(join(dir,name),'utf8').replace(/\r\n/g,'\n')).toBe(files[name]);
 });
 it('reports no missing asset and no machine without a source',()=>{
  expect(files['ASSETS.md']).not.toMatch(/\| NO \|/);expect(files['MOVES.md']).not.toContain('MISSING');expect(files['TMS.md']).not.toMatch(/\| NONE \|/);
  expect(files['ASSETS.md'].split('\n').filter(row=>/^\| \d+ \|/.test(row)&&!row.endsWith('| none |'))).toEqual([]);
 });
});
