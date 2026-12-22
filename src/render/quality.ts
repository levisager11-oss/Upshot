/**
 * Graphics quality: three fixed levels, or 'auto', which starts from a guess for the device and
 * then measures real frame times while the player launches and flies.
 *
 * Auto, step by step:
 *  1. Guess: phones and small tablets start on Medium (Low when the device reports few cores or
 *     little memory), computers on High.
 *  2. Settle: the first ~2.5 s of play are measured (the first 0.4 s are skipped: shaders compile,
 *     chunks build). Under 45 fps steps down (two steps under 24 fps); a guess that runs at a
 *     solid 58+ fps tries one level up for 1.5 s more and keeps it only if it holds 45 fps. Then the
 *     level is settled.
 *  3. Watch: after settling, a level whose frame rate stays under ~45 fps for 4 s of play steps
 *     down (on Low the picture gets a little coarser instead), and a level that was left for being
 *     slow is never chosen again, so the level can only
 *     go down from here: it never flip-flops.
 * A fixed setting stays fixed. onChange fires on every change of level.
 *
 * Battery saver (a setting of its own): the lowest level, whatever the setting says, and auto
 * never raises it. Turning it off brings the player's own setting back (auto starts again from
 * its guess). The setting can still be stored meanwhile; it takes effect when the saver is off.
 */
import type { QualityLevel, QualitySetting } from '../core/types';
import type { Quality, QualityParams } from './contracts';

export const QUALITY_LEVELS: Record<QualityLevel, QualityParams> = {
  low: { level: 'low', pixelRatio: 1, bloom: false, shadows: false, particles: 0.4, drawDistance: 900, density: 0.5 },
  medium: { level: 'medium', pixelRatio: 1.5, bloom: true, shadows: false, particles: 0.7, drawDistance: 1400, density: 0.8 },
  high: { level: 'high', pixelRatio: 2, bloom: true, shadows: true, particles: 1, drawDistance: 2000, density: 1 },
};

/** The lowest level on a device that is still too slow for it: the picture itself a little coarser (the display and the menus stay sharp). */
const LEAN: QualityParams = { ...QUALITY_LEVELS.low, pixelRatio: 0.8 };

const ORDER: readonly QualityLevel[] = ['low', 'medium', 'high'];

/** Frame times are measured in seconds of play; these are the windows. */
const WARMUP = 0.4;
const SETTLE = 2.5;
const WATCH = 4;
/** A frame longer than this, and much longer than the frames before it, is a hitch (chunk build, GC) and is not counted. */
const HITCH = 0.09;
const SLOW_FPS = 45;
const VERY_SLOW_FPS = 24;
const FAST_FPS = 58;

/** What the device itself says about its power. */
export function guessLevel(): QualityLevel {
  if (typeof navigator === 'undefined') return 'medium';
  const nav = navigator as Navigator & { deviceMemory?: number };
  const cores = nav.hardwareConcurrency || 4;
  const memory = nav.deviceMemory ?? 4;
  const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  const small = typeof screen !== 'undefined' && Math.min(screen.width, screen.height) < 820;
  if (cores <= 2 || memory <= 2) return 'low';
  if (coarse || small) return cores <= 4 || memory <= 3 ? 'low' : 'medium';
  return cores <= 4 ? 'medium' : 'high';
}

export interface QualityStats {
  setting: QualitySetting;
  /** True once auto mode has decided (always true for a fixed setting). */
  settled: boolean;
  /** Average frames per second over the last measured window (0 before any). */
  fps: number;
  /** The highest level auto may still use. */
  ceiling: QualityLevel;
}

export function createQuality(initial: QualitySetting, saver = false): Quality & { stats(): QualityStats } {
  const listeners = new Set<(p: QualityParams) => void>();
  let setting: QualitySetting = initial;
  let saving = saver;
  let params = QUALITY_LEVELS[saving ? 'low' : initial === 'auto' ? guessLevel() : initial];
  let ceiling = 2;
  let settled = initial !== 'auto';
  let steppedUp = false;
  // Measurement window.
  let played = 0;
  let sum = 0;
  let frames = 0;
  let lastFps = 0;
  let typical = 1 / 60;

  const resetWindow = (): void => {
    sum = 0;
    frames = 0;
  };
  const apply = (level: QualityLevel): void => {
    const next = QUALITY_LEVELS[level];
    if (next === params) return;
    params = next;
    listeners.forEach((f) => f(params));
  };
  const index = (): number => ORDER.indexOf(params.level);
  const stepDown = (steps: number): void => {
    const from = index();
    const to = Math.max(0, from - steps);
    ceiling = Math.min(ceiling, to);
    apply(ORDER[to]!);
  };

  const quality: Quality & { stats(): QualityStats } = {
    get params() {
      return params;
    },
    get saver() {
      return saving;
    },
    setSetting(next) {
      setting = next;
      played = 0;
      resetWindow();
      if (saving) {
        // Kept for when the saver is turned off; the level stays the lowest meanwhile.
        settled = true;
        apply('low');
      } else if (next === 'auto') {
        settled = false;
        steppedUp = false;
        ceiling = 2;
        apply(guessLevel());
      } else {
        settled = true;
        apply(next);
      }
    },
    setSaver(on) {
      if (on === saving) return;
      saving = on;
      quality.setSetting(setting);
    },
    sample(dt) {
      if (saving || setting !== 'auto' || !(dt > 0)) return;
      played += dt;
      // A single long frame is a hitch; long frames one after another are the real frame rate.
      const hitch = dt > HITCH && dt > typical * 2.5;
      typical += (Math.min(dt, 0.25) - typical) * 0.1;
      if (hitch) return;
      if (!settled && played < WARMUP) return;
      sum += dt;
      frames++;
      if (!settled) {
        if (played < WARMUP + SETTLE) return;
        const fps = frames / sum;
        lastFps = fps;
        resetWindow();
        if (fps < VERY_SLOW_FPS) stepDown(2);
        else if (fps < SLOW_FPS) stepDown(1);
        else if (fps >= FAST_FPS && !steppedUp && index() < ceiling) {
          // One chance to prove it: measure the next level up for another window before settling.
          steppedUp = true;
          apply(ORDER[index() + 1]!);
          played = WARMUP + SETTLE - 1.5;
          return;
        }
        settled = true;
        return;
      }
      if (sum < WATCH) return;
      const fps = frames / sum;
      lastFps = fps;
      resetWindow();
      if (fps >= SLOW_FPS) return;
      if (index() > 0) stepDown(1);
      else if (params !== LEAN) {
        params = LEAN;
        listeners.forEach((f) => f(params));
      }
    },
    onChange(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    stats() {
      return { setting, settled, fps: lastFps, ceiling: ORDER[ceiling]! };
    },
  };
  return quality;
}
