// Plays the built game in a real browser at the four test sizes and reports console errors.
// Usage: npm run build && node tools/play.mjs [--shots] [--size phone] [--seconds 60] [--query "x=5200&y=300"] [--url http://localhost:4173/]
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
// --seconds N: give up a flight after N seconds (default 60). --query "x=5200&y=300": extra address parameters.
const maxSeconds = args.includes('--seconds') ? Number(args[args.indexOf('--seconds') + 1]) : 60;
const query = args.includes('--query') ? args[args.indexOf('--query') + 1] : '';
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
    await page.goto(`${url}?seed=7${query ? '&' + query : ''}`);
    await page.waitForFunction(() => window.__upshot?.game.phase === 'menu', null, { timeout: 15000 });
    await page.waitForTimeout(600);
    if (shots) await page.screenshot({ path: `shots/${size.name}-1-menu.png` });

    await page.evaluate(() => window.__upshot.game.startFlight());
    await page.waitForTimeout(700);
    if (shots) await page.screenshot({ path: `shots/${size.name}-2-launch.png` });
    // Launch: wait until each marker is inside its perfect zone, then tap.
    const tap = async () => (size.touch ? page.touchscreen.tap(size.w / 2, size.h * 0.45) : page.keyboard.press('Space'));
    for (const bar of ['power', 'angle']) {
      await page.waitForFunction((b) => {
        const s = window.__upshot.game.launch()?.state;
        if (!s || s.stage !== b) return false;
        const zone = b === 'power' ? s.powerZone : s.angleZone;
        return Math.abs(s[b] - zone.center) < zone.width * 0.3;
      }, bar, { polling: 'raf', timeout: 8000 }).catch(() => {});
      await tap();
      await page.waitForTimeout(120);
    }
    await page.waitForFunction(() => window.__upshot.game.phase === 'flight', null, { timeout: 5000 });

    // Fly: climb on the engine, then glide with the nose a little above the flight path.
    // Phones use two thumbs (tilt pad left, boost right); the desktop uses the keyboard.
    const cdp = size.touch ? await context.newCDPSession(page) : null;
    const left = { x: size.w * 0.2, y: size.h * 0.72 };
    const right = { x: size.w * 0.82, y: size.h * 0.8 };
    let boosting = false;
    let keys = { up: false, down: false };
    const touches = (tilt) => [{ x: left.x, y: left.y - tilt * 62, id: 1 }, ...(boosting ? [{ x: right.x, y: right.y, id: 2 }] : [])];
    if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: touches(0) });
    const started = Date.now();
    let shot = false;
    for (;;) {
      const f = await page.evaluate(() => {
        const g = window.__upshot.game;
        const s = g.flight();
        return g.phase !== 'flight' || !s || s.ended ? null : { vx: s.vx, vy: s.vy, angle: s.angle, fuel: s.fuel, y: s.y, grounded: s.grounded, ground: g.world.groundHeight(s.x) };
      });
      if (!f || Date.now() - started > maxSeconds * 1000) break;
      const path = Math.atan2(f.vy, f.vx);
      const low = f.y - f.ground < 30;
      const wantBoost = f.fuel > 0 && f.y < 420 && !f.grounded;
      const target = wantBoost ? 0.55 : low ? Math.max(path + 0.2, -0.05) : Math.max(-0.3, Math.min(0.5, path + 0.09));
      const tilt = Math.max(-1, Math.min(1, (target - f.angle) * 5));
      if (cdp) {
        if (wantBoost !== boosting) {
          boosting = wantBoost;
          await cdp.send('Input.dispatchTouchEvent', { type: boosting ? 'touchStart' : 'touchEnd', touchPoints: touches(tilt) });
        }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: touches(tilt) });
      } else {
        if (wantBoost !== boosting) { boosting = wantBoost; await page.keyboard[boosting ? 'down' : 'up']('Space'); }
        const up = tilt > 0.25, down = tilt < -0.25;
        if (up !== keys.up) { keys.up = up; await page.keyboard[up ? 'down' : 'up']('ArrowUp'); }
        if (down !== keys.down) { keys.down = down; await page.keyboard[down ? 'down' : 'up']('ArrowDown'); }
      }
      if (shots && !shot && Date.now() - started > 1600) { shot = true; await page.screenshot({ path: `shots/${size.name}-3-flight.png` }); }
      await page.waitForTimeout(40);
    }
    if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }).catch(() => {});
    else for (const k of ['Space', 'ArrowUp', 'ArrowDown']) await page.keyboard.up(k);
    if (Date.now() - started > maxSeconds * 1000) await page.evaluate(() => window.__upshot.game.endFlight());
    await page.waitForFunction(() => window.__upshot.game.phase === 'results', null, { timeout: 90000 });
    await page.waitForTimeout(500);
    if (shots) {
      await page.screenshot({ path: `shots/${size.name}-4-results-reveal.png` });
      // The results count up in stages: wait until the buttons are there.
      await page.waitForFunction(() => !!document.querySelector('.rs .rs-buttons') && !document.querySelector('.rs .rs-buttons.rs-wait'), null, { timeout: 20000 }).catch(() => {});
      await page.waitForTimeout(700);
      await page.screenshot({ path: `shots/${size.name}-4-results.png` });
    }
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
