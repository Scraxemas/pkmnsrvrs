// Local-only: run the suite against installed Google Chrome when Playwright's bundled browsers are absent.
import base from './playwright.config';
import {defineConfig} from '@playwright/test';
export default defineConfig({...base,projects:[{name:'chrome',use:{...base.projects![0].use,channel:'chrome'}}]});
