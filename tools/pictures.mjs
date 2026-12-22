/**
 * Takes the pictures the menus use from the game's own models and places, and puts them into
 * src/ui/pics/ (WebP). Run it again after changing a model or a region:
 *
 *   npm run dev   (in another terminal)
 *   node tools/pictures.mjs [base address] [rockets|pilots|places|<one place> …]
 *
 * Needs Playwright with Chromium and Python with Pillow and NumPy. Rockets are photographed on black
 * and on white; the difference between the two says how see-through each pixel is.
 */
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const [base = 'http://localhost:5173', ...only] = process.argv.slice(2);
const want = (k) => only.length === 0 || only.includes(k);
const OUT = 'src/ui/pics';
mkdirSync(OUT, { recursive: true });
const tmp = mkdtempSync(join(tmpdir(), 'upshot-'));

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const cut = `
import sys, numpy as np
from PIL import Image
b, w, out, size = sys.argv[1], sys.argv[2], sys.argv[3], int(sys.argv[4])
k = np.asarray(Image.open(b).convert('RGB')).astype(float) / 255
l = np.asarray(Image.open(w).convert('RGB')).astype(float) / 255
a = np.clip(1 - (l - k).mean(axis=2), 0, 1)
a = np.clip((a - 0.03) / 0.94, 0, 1)
rgb = np.where(a[..., None] > 0.01, k / np.maximum(a[..., None], 0.01), 0)
im = Image.fromarray((np.dstack([np.clip(rgb, 0, 1), a]) * 255).round().astype('uint8'), 'RGBA')
im = im.crop(im.getbbox())
im.thumbnail((size, size), Image.LANCZOS)
im.save(out, quality=88, method=6)
`;
writeFileSync(join(tmp, 'cut.py'), cut);
writeFileSync(join(tmp, 'crop.py'), `
import sys
from PIL import Image
im = Image.open(sys.argv[1]).convert('RGB')
x, y, w = float(sys.argv[3]) * 2, float(sys.argv[4]) * 2, int(sys.argv[5])
h = round(w * 0.625)
l, t = int(min(max(x - w * 0.42, 0), im.width - w)), int(min(max(y - h * 0.5, 0), im.height - h))
im.crop((l, t, l + w, t + h)).resize((480, 300), Image.LANCZOS).save(sys.argv[2], quality=80, method=6)
`);

async function page(url, w, h, wait) {
  const p = await browser.newPage({ viewport: { width: w, height: h } });
  await p.goto(base + url, { waitUntil: 'commit' });
  await p.waitForSelector('html[data-ready]', { timeout: 120000, state: 'attached' });
  await p.waitForTimeout(wait);
  return p;
}
async function cutout(name, query, w, h, size) {
  const files = [];
  for (const bg of ['000000', 'ffffff']) {
    const p = await page(`/gallery.html?${query}&spin=0&ui=0&t=5.9&bg=${bg}`, w, h, 1500);
    const f = join(tmp, `${name}-${bg}.png`);
    await p.screenshot({ path: f });
    await p.close();
    files.push(f);
  }
  execFileSync('python3', [join(tmp, 'cut.py'), ...files, `${OUT}/${name}.webp`, String(size)]);
  console.log(name);
}

const BODIES = ['tincan', 'kite', 'dart', 'pebble', 'anvil', 'comet', 'shuttle'];
if (want('rockets')) for (const b of BODIES) await cutout(`rocket-${b}`, `model=rocket:${b}&levels=2&angle=16&pitch=12&dist=0.42&thrust=0&speed=0&waiting=1`, 1440, 1080, 560);
if (want('pilots')) for (const b of BODIES) await cutout(`pilot-${b}`, `model=rocket:${b}&levels=0&angle=48&pitch=6&dist=0.14&thrust=0&speed=0&waiting=1&focus=pilot`, 720, 720, 240);

/* The places on the way, as panels of a comic: x, y and how long to fly (s) before the picture. */
const PLACES = {
  meadows: [330, 46, 1.6],
  coast: [1420, 60, 1.6],
  desert: [3900, 90, 1.6],
  mountains: [5330, 100, 1.6],
  city: [7850, 120, 1.6],
  spaceport: [9720, 60, 1.6],
  orbit: [31830, 2895, 1.2],
  beyond: [14500, 2300, 1.2],
};
if (want('places') || only.some((k) => k in PLACES)) {
  for (const [name, [x, y, sec]] of Object.entries(PLACES).filter(([n]) => !only.some((k) => k in PLACES) || only.includes(n))) {
    const space = y > 1600;
    const p = await browser.newPage({ viewport: { width: 880, height: 550 }, deviceScaleFactor: 2 });
    await p.goto(`${base}/?seed=7&slow=0.3&x=${space ? 9470 : x}&y=${space ? 230 : y}`, { waitUntil: 'commit' });
    await p.waitForFunction(() => window.__upshot?.game.phase === 'menu', null, { timeout: 120000 });
    await p.addStyleTag({ content: '#ui, .in-touch { visibility: hidden !important; }' });
    await p.evaluate((space) => {
      const u = window.__upshot;
      u.quality.setSetting('high');
      u.store.update((d) => { if (space) d.docked = true; d.settings.reduceMotion = true; });
      u.game.startFlight();
    }, space);
    await p.waitForFunction(() => {
      const g = window.__upshot.game;
      if (g.phase === 'flight') return true;
      for (const type of ['keydown', 'keyup']) document.dispatchEvent(new KeyboardEvent(type, { code: 'Space', key: ' ', bubbles: true }));
      return false;
    }, null, { timeout: 120000, polling: 200 });
    if (space) {
      // Through the Sky Gate, then to the place; twice, so that everything there is built.
      await p.waitForFunction(() => window.__upshot.game.flight()?.orbit, null, { timeout: 120000, polling: 50 });
      await p.evaluate(([x, y]) => { const f = window.__upshot.game.flight(); f.x = x; f.y = y; f.vx = 60; f.vy = 0; f.angle = 0.1; }, [x, y]);
      await p.waitForTimeout(3000);
      await p.evaluate(([x, y]) => { const f = window.__upshot.game.flight(); f.x = x; f.y = y; f.vx = 60; f.vy = 0; f.angle = 0.1; }, [x, y]);
    }
    await p.waitForTimeout(sec * 1000);
    const f = join(tmp, `${name}.png`);
    // The part round the rocket, so that it is big enough in a small panel.
    const at = await p.evaluate(() => { const g = window.__upshot.game; const f = g.flight(); return g.deps.project(f.x, f.y); });
    await p.screenshot({ path: f, timeout: 120000 });
    await p.close();
    execFileSync('python3', [join(tmp, 'crop.py'), f, `${OUT}/place-${name}.webp`, String(at.x), String(at.y), space ? '1500' : '1056']);
    console.log(name);
  }
}
await browser.close();
