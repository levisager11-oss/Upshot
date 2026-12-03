import { describe, expect, it } from 'vitest';
import { ANGLE_MAX, ANGLE_MIN, PERFECT_SPEED_BONUS, PERFECT_ZONE, SIM_DT } from '../src/core/constants';
import type { LaunchSim } from '../src/core/contracts';
import type { RocketStats } from '../src/core/types';
import { ANGLE_SWING_PERIOD, POWER_MIN_SHARE, POWER_SWING_PERIOD } from '../src/data/tuning';
import { createLaunch, powerShare } from '../src/sim/launch';

const stats = { launchSpeed: 60 } as RocketStats;
const inZone = (v: number, z: { center: number; width: number }): boolean => Math.abs(v - z.center) <= z.width / 2;

/** Steps the swinging bar until `ok` says yes (at most two full swings). */
function stepUntil(l: LaunchSim, ok: (v: number) => boolean): void {
  for (let i = 0; i < 2 * 60 * 2; i++) {
    const v = l.state.stage === 'power' ? l.state.power : l.state.angle;
    if (ok(v)) return;
    l.step(SIM_DT / 4);
  }
  throw new Error('bar never got there');
}

describe('launch bars', () => {
  it('swing in a catchable but skilful time', () => {
    for (const p of [POWER_SWING_PERIOD, ANGLE_SWING_PERIOD]) {
      expect(p).toBeGreaterThanOrEqual(1.4);
      expect(p).toBeLessThanOrEqual(1.8);
    }
    const l = createLaunch(stats, 1);
    l.step(POWER_SWING_PERIOD / 2);
    expect(l.state.power).toBeCloseTo(1, 6);
    l.step(POWER_SWING_PERIOD / 2);
    expect(l.state.power).toBeCloseTo(0, 6);
  });

  it('place the perfect zones sensibly and vary them by seed', () => {
    const centres = new Set<string>();
    for (let seed = 0; seed < 200; seed++) {
      const s = createLaunch(stats, seed).state;
      expect(s.powerZone.width).toBe(PERFECT_ZONE);
      expect(s.angleZone.width).toBe(PERFECT_ZONE);
      // Power near the top but never at the very end.
      expect(s.powerZone.center).toBeGreaterThan(0.75);
      expect(s.powerZone.center + PERFECT_ZONE / 2).toBeLessThan(0.98);
      // Angle around a good launch angle (35° to 45°).
      const deg = ((ANGLE_MIN + (ANGLE_MAX - ANGLE_MIN) * s.angleZone.center) * 180) / Math.PI;
      expect(deg).toBeGreaterThan(34);
      expect(deg).toBeLessThan(46);
      centres.add(`${s.powerZone.center.toFixed(3)}:${s.angleZone.center.toFixed(3)}`);
    }
    expect(centres.size).toBeGreaterThan(150);
  });

  it('gives the same zones for the same seed', () => {
    const a = createLaunch(stats, 4242).state;
    const b = createLaunch(stats, 4242).state;
    expect(a.powerZone).toEqual(b.powerZone);
    expect(a.angleZone).toEqual(b.angleZone);
  });

  it('rewards two perfect taps with the speed bonus each', () => {
    const l = createLaunch(stats, 9);
    stepUntil(l, (v) => inZone(v, l.state.powerZone));
    const first = l.tap()!;
    expect(first).toEqual({ bar: 'power', value: l.state.power, perfect: true });
    expect(l.state.stage).toBe('angle');
    stepUntil(l, (v) => inZone(v, l.state.angleZone));
    const second = l.tap()!;
    expect(second.bar).toBe('angle');
    expect(second.perfect).toBe(true);
    const r = l.result()!;
    expect(r.perfectPower && r.perfectAngle).toBe(true);
    expect(r.speed).toBeCloseTo(60 * powerShare(r.power) * (1 + 2 * PERFECT_SPEED_BONUS), 9);
    expect(r.angle).toBeCloseTo(ANGLE_MIN + (ANGLE_MAX - ANGLE_MIN) * l.state.angle, 9);
    // A perfect power tap beats a sloppy tap at the very top.
    expect(r.speed).toBeGreaterThan(60 * powerShare(1));
    expect(l.tap()).toBeNull();
  });

  it('maps power and angle: a tap at 0 still throws, the angle covers its range', () => {
    const l = createLaunch(stats, 3);
    const p = l.tap()!;
    expect(p.value).toBe(0);
    expect(p.perfect).toBe(false);
    expect(l.result()).toBeNull();
    l.step(ANGLE_SWING_PERIOD / 2);
    const a = l.tap()!;
    expect(a.perfect).toBe(false);
    const r = l.result()!;
    expect(r.speed).toBeCloseTo(60 * POWER_MIN_SHARE, 9);
    expect(r.angle).toBeCloseTo(ANGLE_MAX, 6);

    const low = createLaunch(stats, 3);
    low.step(POWER_SWING_PERIOD / 2);
    low.tap();
    low.tap();
    expect(low.result()!.angle).toBeCloseTo(ANGLE_MIN, 9);
    expect(low.result()!.speed).toBeCloseTo(60, 9);
  });

  it('power grows steadily from the minimum to full', () => {
    let last = 0;
    for (let p = 0; p <= 1.0001; p += 0.05) {
      const s = powerShare(p);
      expect(s).toBeGreaterThan(last);
      last = s;
    }
    expect(powerShare(0)).toBeCloseTo(POWER_MIN_SHARE, 9);
    expect(powerShare(1)).toBe(1);
  });
});
