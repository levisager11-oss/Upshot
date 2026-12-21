import { describe, expect, it } from 'vitest';
import { SIM_DT } from '../src/core/constants';
import { CALM_FPS, createPacer, frameCap, PLAY_TOUCH_FPS, SAVER_FPS } from '../src/render/pacing';
import { createQuality, guessLevel } from '../src/render/quality';

/** Frames drawn per second when the screen refreshes at `hz` and the cap is `cap` (with a little jitter). */
function drawnFps(hz: number, cap: number, seconds = 10, jitter = 0): number {
  const pacer = createPacer();
  let drawn = 0;
  const frames = Math.round(hz * seconds);
  for (let i = 0; i <= frames; i++) {
    const wobble = jitter ? Math.sin(i * 1.7) * jitter : 0;
    if (pacer.due((i * 1000) / hz + wobble, cap)) drawn++;
  }
  return drawn / seconds;
}

describe('frame pacing', () => {
  it('draws every frame without a cap', () => {
    for (const hz of [60, 90, 120, 144]) expect(drawnFps(hz, 0)).toBeCloseTo(hz, 0);
  });

  it('holds 90, 120 and 144 Hz screens to the cap and leaves slower ones alone', () => {
    for (const hz of [90, 120, 144]) expect(Math.abs(drawnFps(hz, 60) - 60)).toBeLessThan(1.5);
    for (const hz of [60, 90, 120, 144]) expect(Math.abs(drawnFps(hz, 30) - 30)).toBeLessThan(1.5);
    expect(drawnFps(60, 60)).toBeCloseTo(60, 0);
    expect(drawnFps(50, 60)).toBeCloseTo(50, 0);
  });

  it('copes with jittery time stamps', () => {
    expect(Math.abs(drawnFps(60, 60, 10, 1.5) - 60)).toBeLessThan(1.5);
    expect(Math.abs(drawnFps(120, 60, 10, 1.5) - 60)).toBeLessThan(2);
    expect(Math.abs(drawnFps(60, 30, 10, 2) - 30)).toBeLessThan(1.5);
  });

  it('caps play only on phones, calm screens and the battery saver everywhere', () => {
    expect(frameCap({ phase: 'flight', saver: false, touch: false })).toBe(0);
    expect(frameCap({ phase: 'launch', saver: false, touch: false })).toBe(0);
    expect(frameCap({ phase: 'ending', saver: false, touch: false })).toBe(0);
    expect(frameCap({ phase: 'flight', saver: false, touch: true })).toBe(PLAY_TOUCH_FPS);
    for (const phase of ['boot', 'menu', 'shop', 'results'] as const) {
      expect(frameCap({ phase, saver: false, touch: false })).toBe(CALM_FPS);
      expect(frameCap({ phase, saver: false, touch: true })).toBe(CALM_FPS);
    }
    for (const phase of ['menu', 'launch', 'flight', 'results', 'ending'] as const) {
      for (const touch of [false, true]) expect(frameCap({ phase, saver: true, touch })).toBe(SAVER_FPS);
    }
    expect(SAVER_FPS).toBeLessThanOrEqual(30);
  });

  it('runs the same number of fixed logic steps at any drawing rate', () => {
    // The loop in main.ts: the time between drawn frames is cut into SIM_DT steps.
    const steps = (hz: number, cap: number): number => {
      const pacer = createPacer();
      let acc = 0;
      let last = 0;
      let n = 0;
      for (let i = 0; i <= hz * 10; i++) {
        const now = (i * 1000) / hz;
        if (!pacer.due(now, cap)) continue;
        acc += Math.min(0.1, (now - last) / 1000);
        last = now;
        while (acc >= SIM_DT - 1e-9) {
          acc -= SIM_DT;
          n++;
        }
      }
      return n;
    };
    const full = steps(60, 0);
    expect(full).toBeGreaterThan(590);
    for (const [hz, cap] of [[120, 60], [60, 30], [144, 30], [90, 60], [144, 0]] as const) expect(Math.abs(steps(hz, cap) - full)).toBeLessThanOrEqual(1);
  });
});

describe('battery saver and graphics quality', () => {
  it('uses the lowest level while on and brings the own choice back when off', () => {
    const q = createQuality('high', true);
    expect(q.saver).toBe(true);
    expect(q.params.level).toBe('low');
    expect(q.params.pixelRatio).toBeLessThanOrEqual(1.5);
    expect(q.params.shadows).toBe(false);
    expect(q.params.bloom).toBe(false);
    q.setSaver(false);
    expect(q.params.level).toBe('high');
    q.setSaver(true);
    expect(q.params.level).toBe('low');
  });

  it('keeps a setting changed meanwhile for later', () => {
    const q = createQuality('auto', true);
    q.setSetting('medium');
    expect(q.params.level).toBe('low');
    q.setSaver(false);
    expect(q.params.level).toBe('medium');
  });

  it('never lets auto raise the level while the saver is on', () => {
    const q = createQuality('auto', true);
    for (let i = 0; i < 600; i++) q.sample(1 / 120);
    expect(q.params.level).toBe('low');
    q.setSaver(false);
    expect(q.params.level).toBe(guessLevel());
  });

  it('tells the renderer about every change of level', () => {
    const q = createQuality('high');
    const seen: string[] = [];
    q.onChange((p) => seen.push(p.level));
    q.setSaver(true);
    q.setSaver(true);
    q.setSaver(false);
    expect(seen).toEqual(['low', 'high']);
  });
});
