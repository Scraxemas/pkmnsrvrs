import {defineConfig,devices} from '@playwright/test';
export default defineConfig({
  // Each worker drives a WebGL game against one shared dev server. Playwright's default (half the
  // CPU cores, 16 here) starved game loops and crashed browsers; four keeps real-time tests honest.
  testDir:'./e2e',timeout:45_000,fullyParallel:false,retries:0,workers:4,
  use:{baseURL:'http://127.0.0.1:5197',trace:'retain-on-failure',screenshot:'only-on-failure',viewport:{width:1440,height:900}},
  webServer:{command:'"C:\\Users\\Scraxis\\.cache\\codex-runtimes\\codex-primary-runtime\\dependencies\\node\\bin\\node.exe" node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5197 --strictPort',url:'http://127.0.0.1:5197',reuseExistingServer:false,timeout:30_000},
  projects:[{name:'chromium',use:{...devices['Desktop Chrome']}}]
});
