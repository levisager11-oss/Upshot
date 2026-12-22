// Recording mode for promo videos (?record=1&scene=<n>&seed=<number>).
// Only loaded with ?record=1 (see main.ts): normal players never run this. It flies the rocket
// with an autopilot (the same one tools/play.mjs uses), with no interface on screen, and tells the
// recorder in toki-clips (github.com/levisager11-oss/toki-clips, RECORDING.md) what happens.
// The recorder drives time itself and reads `window.__record`.
import type { Bus } from './core/events';
import type { SaveStore } from './core/contracts';
import type { FlightInput, TrackId } from './core/types';
import type { Game } from './game/session';

interface SceneInfo { id: number; name: string; about: string }
interface Scene extends SceneInfo {
  /** Where the flight starts: the catapult (null) or in the air over a region. */
  from: { x: number; y: number } | null;
  /** Height the autopilot keeps when it boosts. */
  ceiling: number;
}
interface Moment { t: number; kind: string; text: string }

const SCENES: Scene[] = [
  { id: 0, name: 'catapult', from: null, ceiling: 240, about: 'A home-made rocket is flung off a farmyard catapult in front of the whole village, fires its engine and climbs over the morning meadows, grabbing coins and fuel.' },
  { id: 1, name: 'sea', from: { x: 1500, y: 140 }, ceiling: 150, about: 'The rocket flies low over the turquoise sea at midday, skips off the water like a stone and chains through boost rings.' },
  { id: 2, name: 'desert', from: { x: 3300, y: 220 }, ceiling: 260, about: 'A blue sky over the red desert canyons: the rocket boosts past mesas and camel caravans, collecting coins and rings.' },
  { id: 3, name: 'mountains', from: { x: 5200, y: 260 }, ceiling: 360, about: 'A clear afternoon over snowy peaks: the rocket climbs into thin air and glides down past ski slopes and a frozen pond.' },
  { id: 4, name: 'city', from: { x: 7200, y: 240 }, ceiling: 280, about: 'A city in the blue hour: the rocket races past thousands of lit windows, a Ferris wheel and fireworks over a red bridge toward the spaceport.' },
];

/** A small seeded random number generator, so a seed always gives the same video. */
function mulberry32(a: number) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Seeds Math.random; main.ts calls this before anything else draws from it. */
export function seedRandom(): void {
  const seed = Math.floor(Number(new URLSearchParams(location.search).get('seed') ?? 1)) || 1;
  Math.random = mulberry32(seed * 7919 + 13);
}

export interface RecordHooks {
  game: Game;
  bus: Bus;
  store: SaveStore;
  canvas: HTMLCanvasElement;
  /** What the autopilot does in flight (main.ts reads it instead of the player's input). */
  pilot: { read: (() => FlightInput) | null; taps: Array<() => void> };
  setQuality(level: 'low' | 'medium' | 'high'): void;
}

export function startRecording(h: RecordHooks): void {
  const q = new URLSearchParams(location.search);
  const sceneId = Math.max(0, Math.min(SCENES.length - 1, Number(q.get('scene') ?? 0) || 0));
  const seed = Math.floor(Number(q.get('seed') ?? 1)) || 1;
  const scene = SCENES[sceneId];
  const moments: Moment[] = [];
  const rec = {
    ready: false,
    canvas: h.canvas as HTMLCanvasElement | null,
    scene: { id: scene.id, name: scene.name, about: scene.about },
    scenes: SCENES.map(({ id, name, about }) => ({ id, name, about })),
    seed,
    moments,
    stats: {} as Record<string, number>,
  };
  (window as unknown as { __record: typeof rec }).__record = rec;

  // Nothing but the game picture: no menus, HUD, hints or touch controls.
  const style = document.createElement('style');
  style.textContent = '#ui,.in-touch{display:none!important}';
  document.head.append(style);
  const level = q.get('q');
  h.setQuality(level === 'low' || level === 'high' ? level : 'medium');

  // A rocket that has been upgraded for a while, so a flight goes somewhere worth filming.
  h.store.update((d) => {
    const tracks: TrackId[] = ['catapult', 'engine', 'tank', 'wings', 'fins', 'hull', 'magnet', 'value'];
    for (const t of tracks) d.levels[t] = Math.max(d.levels[t] ?? 0, 6);
    d.hints = [...new Set([...(d.hints ?? []), 'launch', 'tilt', 'boost', 'skip', 'layers', 'fuel', 'rings'])];
  });
  if (scene.from) h.game.deps.debugStart = scene.from;

  let t0: number | null = null;
  const now = () => (t0 == null ? 0 : (performance.now() - t0) / 1000);
  const say = (kind: string, text: string) => { if (t0 != null) moments.push({ t: +now().toFixed(2), kind, text }); };
  let chainSaid = 0;
  h.bus.on('launch:fire', (e) => say('launch', `the catapult fires the rocket${e.perfects === 2 ? ', perfect launch' : ''}`));
  h.bus.on('pickup', (e) => {
    if (e.kind === 'ring' && e.chain >= 3 && e.chain > chainSaid) { chainSaid = e.chain; say('rings', `boost ring chain x${e.chain}`); }
    else if (e.kind === 'fuel') say('fuel', 'grabs a fuel can');
  });
  h.bus.on('chain:end', () => { chainSaid = 0; });
  h.bus.on('skip', () => say('skip', 'skips off the surface like a stone'));
  h.bus.on('tumble', () => say('tumble', 'tumbles to a stop'));
  h.bus.on('region', (e) => say('region', `flies into a new region: ${e.span.id}`));
  h.bus.on('layer', (e) => { if (e.to === 'high') say('high', 'climbs into the thin air of the high layer'); });

  // The autopilot from tools/play.mjs: climb on the engine, then glide with the nose a little
  // above the flight path; never let it fall flat into the ground.
  h.pilot.read = () => {
    const s = h.game.flight();
    if (!s) return { tilt: 0, boost: false, aim: null };
    const ground = h.game.world.groundHeight(s.x);
    const path = Math.atan2(s.vy, s.vx);
    const low = s.y - ground < 30;
    const wantBoost = s.fuel > 0 && s.y < scene.ceiling && !s.grounded;
    // Well above the scene's height the nose goes down, so the rocket stays big in the picture.
    const high = s.y > scene.ceiling + 50;
    const target = wantBoost ? 0.5 : low ? Math.max(path + 0.2, -0.05) : high ? Math.max(-0.35, path - 0.12) : Math.max(-0.3, Math.min(0.5, path + 0.09));
    return { tilt: Math.max(-1, Math.min(1, (target - s.angle) * 5)), boost: wantBoost, aim: null };
  };

  let flights = 0;
  const watch = () => {
    const g = h.game;
    if (g.phase === 'menu' || g.phase === 'results' || g.phase === 'shop') {
      // Start a flight (and another when one ends, so long recordings keep flying).
      if (flights === 0 || t0 != null) { flights++; g.startFlight(); }
    } else if (g.phase === 'launch') {
      // Stop both launch bars in their perfect zones.
      const s = g.launch()?.state;
      if (s && g.fireIn <= 0) {
        const bar = s.stage === 'power' ? 'power' : s.stage === 'angle' ? 'angle' : null;
        if (bar) {
          const zone = bar === 'power' ? s.powerZone : s.angleZone;
          if (Math.abs(s[bar] - zone.center) < zone.width * 0.25) for (const tap of h.pilot.taps) tap();
        }
      }
      // From the catapult, the video starts just before it lets go.
      if (!scene.from && g.fireIn > 0 && t0 == null) { t0 = performance.now(); rec.ready = true; }
    } else if (g.phase === 'flight') {
      const s = g.flight();
      if (s && t0 == null && (scene.from ? s.t > 0.4 : true)) { t0 = performance.now(); rec.ready = true; }
      if (s) rec.stats = { metres: Math.floor(s.x), height: Math.round(s.y), speed: Math.round(Math.hypot(s.vx, s.vy) * 3.6) };
    }
    requestAnimationFrame(watch);
  };
  requestAnimationFrame(watch);
}
