// Takes pictures of models in the gallery. Starts the dev server itself.
// Usage: node tools/shots.mjs <out-dir> "<gallery params>" ["<gallery params>" …] [--size 900x700]
//   e.g. node tools/shots.mjs shots/kite "model=rocket:kite&levels=10&angle=30" "model=rocket:kite&levels=0&angle=150"
// Every picture is saved as <out-dir>/<n>.png; &ui=0&spin=0 are added for you.
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const args = process.argv.slice(2);
const sizeAt = args.indexOf('--size');
const [w, h] = (sizeAt >= 0 ? args.splice(sizeAt, 2)[1] : '900x700').split('x').map(Number);
const portAt = args.indexOf('--port');
const port = portAt >= 0 ? Number(args.splice(portAt, 2)[1]) : 5300 + Math.floor(Math.random() * 500);
const [out, ...queries] = args;
if (!out || queries.length === 0) {
  console.error('usage: node tools/shots.mjs <out-dir> "<params>" …');
  process.exit(2);
}
mkdirSync(out, { recursive: true });
const server = spawn('npx', ['vite', '--port', String(port), '--strictPort'], { stdio: 'ignore', detached: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.error('pageerror:', e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.error('console:', m.text()); });
  for (let tries = 0; tries < 40; tries++) {
    try { await page.goto(`http://localhost:${port}/gallery.html`, { timeout: 3000 }); break; } catch { await new Promise((r) => setTimeout(r, 500)); }
  }
  let n = 1;
  for (const q of queries) {
    await page.goto(`http://localhost:${port}/gallery.html?${q}&ui=0&spin=0`);
    await page.waitForSelector('html[data-ready]', { timeout: 20000 });
    await page.waitForTimeout(300);
    const file = `${out}/${n++}.png`;
    await page.screenshot({ path: file });
    console.log(file, '←', q, '·', await page.evaluate(() => document.getElementById('info').textContent));
  }
} finally {
  await browser.close();
  try { process.kill(-server.pid); } catch { /* already gone */ }
}
