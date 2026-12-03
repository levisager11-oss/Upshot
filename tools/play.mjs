// Plays the built game in a real browser at the four test sizes and reports console errors.
// Usage: npm run build && node tools/play.mjs [--shots] [--url http://localhost:4173/]
// It starts `vite preview` itself unless --url is given.
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const args = process.argv.slice(2);
const shots = args.includes('--shots');
const urlArg = args.includes('--url') ? args[args.indexOf('--url') + 1] : null;
const only = args.includes('--size') ? args[args.indexOf('--size') + 1] : null;
const SIZES = [
  { name: 'phone-small', w: 360, h: 640, touch: true },
  { name: 'phone', w: 390, h: 780, touch: true },
  { name: 'phone-sideways', w: 780, h: 390, touch: true },
  { name: 'desktop', w: 1920, h: 1080, touch: false },
].filter((s) => !only || s.name === only);

let server = null;
let url = urlArg;
if (!url) {
  // A random port, so several copies of the repository can run this at the same time.
  const port = 4200 + Math.floor(Math.random() * 700);
  server = spawn('npx', ['vite', 'preview', '--port', String(port), '--strictPort'], { stdio: 'ignore', detached: true });
  url = `http://localhost:${port}/`;
  await new Promise((r) => setTimeout(r, 1800));
}
if (shots) mkdirSync('shots', { recursive: true });

let failed = false;
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  for (const size of SIZES) {
    const context = await browser.newContext({ viewport: { width: size.w, height: size.h }, hasTouch: size.touch, isMobile: size.touch, deviceScaleFactor: 1 });
    const page = await context.newPage();
    const problems = [];
    page.on('console', (m) => { if ((m.type() === 'error' || m.type() === 'warning') && !/GPU stall due to ReadPixels/.test(m.text())) problems.push(`${m.type()}: ${m.text()}`); });
    page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
    await page.goto(`${url}?seed=7`);
    await page.waitForFunction(() => window.__upshot?.game.phase === 'menu', null, { timeout: 15000 });
    await page.waitForTimeout(600);
    if (shots) await page.screenshot({ path: `shots/${size.name}-1-menu.png` });

    await page.evaluate(() => window.__upshot.game.startFlight());
    await page.waitForTimeout(700);
    if (shots) await page.screenshot({ path: `shots/${size.name}-2-launch.png` });
    const tap = async () => (size.touch ? page.touchscreen.tap(size.w / 2, size.h * 0.45) : page.keyboard.press('Space'));
    await tap();
    await page.waitForTimeout(500);
    await tap();
    await page.waitForFunction(() => window.__upshot.game.phase === 'flight', null, { timeout: 5000 });
    // Boost and pull up for a moment, then let it glide down.
    if (size.touch) {
      await page.evaluate(() => { window.__hold = true; });
    }
    await page.keyboard.down('Space');
    await page.keyboard.down('ArrowUp');
    await page.waitForTimeout(1500);
    if (shots) await page.screenshot({ path: `shots/${size.name}-3-flight.png` });
    await page.keyboard.up('ArrowUp');
    await page.keyboard.up('Space');
    await page.waitForFunction(() => window.__upshot.game.phase === 'results', null, { timeout: 90000 });
    await page.waitForTimeout(500);
    if (shots) await page.screenshot({ path: `shots/${size.name}-4-results.png` });
    const result = await page.evaluate(() => window.__upshot.game.lastResult());
    await page.evaluate(() => window.__upshot.game.openShop());
    await page.waitForTimeout(500);
    if (shots) await page.screenshot({ path: `shots/${size.name}-5-shop.png` });
    const ok = problems.length === 0 && result && result.summary.distance > 0;
    if (!ok) failed = true;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${size.name} ${size.w}x${size.h}: flew ${result?.summary.distance ?? '?'} m, +${result?.payout.total ?? '?'} coins${problems.length ? '\n  ' + problems.join('\n  ') : ''}`);
    await context.close();
  }
} finally {
  await browser.close();
  if (server) { try { process.kill(-server.pid); } catch { /* already gone */ } }
}
process.exit(failed ? 1 : 0);
