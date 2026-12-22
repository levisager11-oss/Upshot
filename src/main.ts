import { SIM_DT } from './core/constants';
import { createBus } from './core/events';
import { createAudio } from './audio';
import { createGame } from './game/session';
import { createInput } from './input';
import { startAchievements } from './platform/achievements';
import { createPlatform } from './platform/toki';
import { createAlbum } from './render/album';
import { createPacer, frameCap, PAUSED_FPS } from './render/pacing';
import { createQuality } from './render/quality';
import { createRenderCore } from './render/renderer';
import { createView } from './render/view';
import { createSaveStore } from './save/save';
import { createEconomy, createShop } from './sim/economy';
import { createWorld } from './sim/world';
import { createUi } from './ui';
import type { FlightInput } from './core/types';
import { LANG } from './strings/lang';

function start(): void {
  document.documentElement.lang = LANG;
  const canvas = document.getElementById('game') as HTMLCanvasElement;
  const uiRoot = document.getElementById('ui') as HTMLElement;
  const params = new URLSearchParams(location.search);
  // Recording mode for promo videos (?record=1, see record.ts): an autopilot flies, nothing changes for players.
  const record = params.get('record') === '1';
  const pilot: { read: (() => FlightInput) | null; taps: Array<() => void> } = { read: null, taps: [] };

  const bus = createBus();
  const store = createSaveStore(bus);
  const platform = createPlatform();
  const economy = createEconomy();
  const shop = createShop(store, economy, bus);
  const world = createWorld();
  const input = createInput(document.body);
  if (record) {
    const read = input.read.bind(input), onTap = input.onTap.bind(input);
    input.read = () => (pilot.read ? pilot.read() : read());
    input.onTap = (fn) => { pilot.taps.push(fn); return onTap(fn); };
  }
  const seedParam = params.get('seed');
  // Testing aids in the address: ?seed=7 fixes the pickup layout, ?x=5200&y=300 starts flights there.
  const debugStart = params.has('x') ? { x: Number(params.get('x')), y: Number(params.get('y') ?? 200) } : undefined;
  const game = createGame({ bus, store, economy, world, platform, input, seed: seedParam ? Number(seedParam) : undefined, debugStart });

  // Recording mode films at the quality it sets itself, never with the battery saver.
  const quality = createQuality(store.get().settings.quality, !record && store.get().settings.saver);
  const core = createRenderCore(canvas, quality);
  const view = createView(core, { world, bus, store, game });
  game.deps.project = (x, y) => view.camera.project(x, y);
  game.deps.setInsets = (insets) => view.camera.setInsets(insets);
  input.setAimOrigin(() => {
    const s = game.flight();
    return s ? view.camera.project(s.x, s.y) : null;
  });

  const audio = createAudio({ bus, store });
  startAchievements({ bus, store, platform });
  const album = createAlbum(canvas, bus, game, (x, y) => view.camera.project(x, y));
  const ui = createUi({ root: uiRoot, bus, store, economy, shop, game, input, shots: album.shots });

  let quality0 = store.get().settings.quality;
  let saver0 = quality.saver;
  const applySettings = (): void => {
    const s = store.get().settings;
    if (!record && s.saver !== saver0) quality.setSaver((saver0 = s.saver));
    if (s.quality !== quality0) quality.setSetting((quality0 = s.quality));
    document.documentElement.toggleAttribute('data-reduce-motion', s.reduceMotion);
  };
  bus.on('save', applySettings);
  applySettings();

  // Test and debugging handle (used by tools/play.mjs).
  (window as unknown as { __upshot: unknown }).__upshot = { bus, store, game, economy, shop, world, quality, core };

  game.openMenu();
  if (record) {
    void import('./record').then((m) => {
      m.seedRandom();
      m.startRecording({ game, bus, store, canvas, pilot, setQuality: (level) => quality.setSetting(level) });
    });
  }

  // Testing aid: ?slow=0.2 runs everything at a fifth of the speed.
  const slow = Math.min(4, Math.max(0.02, Number(params.get('slow') ?? 1) || 1));
  const audioFrame: Parameters<typeof audio.update>[0] = { dt: 0, phase: game.phase, paused: false, flight: null, region: world.regionAt(0) };
  // How often a picture is drawn (render/pacing.ts). The logic below always runs in fixed SIM_DT
  // steps, whatever the drawing rate. Recording mode draws every frame (the recorder drives time).
  const pacer = createPacer();
  const coarse = typeof matchMedia === 'function' ? matchMedia('(pointer: coarse)') : null;
  const pace = { phase: game.phase, saver: false, touch: false };
  // While paused nothing is drawn, except for a moment after something changed (a setting, the size).
  let wakeUntil = 0;
  const wake = (): void => { wakeUntil = performance.now() + 1500; };
  bus.on('save', wake);
  bus.on('phase', wake);
  quality.onChange(wake);
  // The splash in index.html stays until the menu's first picture is drawn.
  let splash = document.getElementById('splash');
  const hideSplash = (): void => {
    const el = splash;
    splash = null;
    if (!el) return;
    if (record) el.remove();
    else {
      el.classList.add('sp-out');
      window.setTimeout(() => el.remove(), 400);
    }
  };
  let last = performance.now();
  let acc = 0;
  const frame = (now: number): void => {
    requestAnimationFrame(frame);
    const still = game.paused && !record && now > wakeUntil && !core.dirty;
    pace.phase = game.phase;
    pace.saver = quality.saver;
    pace.touch = !!coarse?.matches;
    if (!pacer.due(now, record ? 0 : still ? PAUSED_FPS : frameCap(pace))) return;
    const real = Math.min(0.1, (now - last) / 1000) * slow;
    // A crash runs in slow motion for a moment (render/feel.ts).
    const dt = game.paused ? real : real * view.pace(real);
    last = now;
    acc += dt;
    let steps = 0;
    while (acc >= SIM_DT && steps < 6) {
      game.step(SIM_DT);
      acc -= SIM_DT;
      steps++;
    }
    if (steps === 6) acc = 0;
    const s = game.flight();
    const inFlight = !!s && (game.phase === 'flight' || game.phase === 'results' || game.phase === 'ending');
    audioFrame.dt = dt;
    audioFrame.phase = game.phase;
    audioFrame.paused = game.paused;
    audioFrame.flight = inFlight ? s : null;
    audioFrame.region = world.regionAt(inFlight && s ? s.x : 0);
    audio.update(audioFrame);
    ui.update(real);
    // Paused, the picture behind the pause menu stands still: nothing to draw.
    if (still) return;
    view.camera.setControls(input.touchInsets().bottom);
    view.frame(dt, acc / SIM_DT);
    album.afterDraw(dt);
    if (splash) hideSplash();
  };
  requestAnimationFrame(frame);
}

start();
