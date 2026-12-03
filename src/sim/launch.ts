/**
 * The catapult's two timing bars. Keeps the contract createLaunch(stats, seed): LaunchSim.
 *
 * The power bar swings up and down until the first tap, then the angle needle swings until the
 * second. Each bar has a perfect zone PERFECT_ZONE wide whose centre moves a little per launch
 * (from the seed), so it is never rote. Power maps to launch speed (a tap at 0 still throws at
 * POWER_MIN_SHARE of the full speed), the needle to ANGLE_MIN..ANGLE_MAX, and every perfect tap
 * adds PERFECT_SPEED_BONUS. Every number is in src/data/tuning.ts or src/core/constants.ts.
 */
import { ANGLE_MAX, ANGLE_MIN, PERFECT_SPEED_BONUS, PERFECT_ZONE } from '../core/constants';
import type { LaunchSim } from '../core/contracts';
import { createRng } from '../core/math';
import type { LaunchResult, LaunchState, RocketStats } from '../core/types';
import {
  ANGLE_SWING_PERIOD,
  ANGLE_ZONE_ANGLE,
  ANGLE_ZONE_JITTER,
  POWER_EASE,
  POWER_MIN_SHARE,
  POWER_SWING_PERIOD,
  POWER_ZONE_CENTER,
  POWER_ZONE_JITTER,
  ZONE_EDGE_MARGIN,
} from '../data/tuning';

/** Where a bar is after t seconds: 0 → 1 → 0 … with the given period for there and back. */
function swing(t: number, period: number): number {
  const p = t / period - Math.floor(t / period);
  return p < 0.5 ? p * 2 : 2 - p * 2;
}

/** Share of the full launch speed for a power tap (before the perfect bonus). */
export function powerShare(power: number): number {
  const p = power < 0 ? 0 : power > 1 ? 1 : power;
  let rest = 1;
  for (let i = 0; i < POWER_EASE; i++) rest *= 1 - p;
  return POWER_MIN_SHARE + (1 - POWER_MIN_SHARE) * (1 - rest);
}

/** Launch angle (rad) for a needle position 0..1. */
export function angleFor(needle: number): number {
  const n = needle < 0 ? 0 : needle > 1 ? 1 : needle;
  return ANGLE_MIN + (ANGLE_MAX - ANGLE_MIN) * n;
}

/** Launch speed (m/s) for a power tap and the number of perfect taps. */
export function launchSpeedFor(stats: RocketStats, power: number, perfects: number): number {
  return stats.launchSpeed * powerShare(power) * (1 + PERFECT_SPEED_BONUS * perfects);
}

function inZone(v: number, zone: { center: number; width: number }): boolean {
  return Math.abs(v - zone.center) <= zone.width / 2;
}

function keepOnBar(center: number): number {
  const lo = PERFECT_ZONE / 2 + ZONE_EDGE_MARGIN;
  const hi = 1 - lo;
  return center < lo ? lo : center > hi ? hi : center;
}

export function createLaunch(stats: RocketStats, seed: number): LaunchSim {
  const rng = createRng(seed).fork(0x1a0c4);
  const angleBase = (ANGLE_ZONE_ANGLE - ANGLE_MIN) / (ANGLE_MAX - ANGLE_MIN);
  const state: LaunchState = {
    stage: 'power',
    power: 0,
    angle: 0,
    powerZone: { center: keepOnBar(POWER_ZONE_CENTER + rng.range(-POWER_ZONE_JITTER, POWER_ZONE_JITTER)), width: PERFECT_ZONE },
    angleZone: { center: keepOnBar(angleBase + rng.range(-ANGLE_ZONE_JITTER, ANGLE_ZONE_JITTER)), width: PERFECT_ZONE },
    perfectPower: null,
    perfectAngle: null,
  };
  let t = 0;
  let result: LaunchResult | null = null;

  return {
    state,
    step(dt) {
      if (state.stage === 'done' || !(dt > 0)) return;
      t += dt;
      if (state.stage === 'power') state.power = swing(t, POWER_SWING_PERIOD);
      else state.angle = swing(t, ANGLE_SWING_PERIOD);
    },
    tap() {
      if (state.stage === 'power') {
        state.perfectPower = inZone(state.power, state.powerZone);
        state.stage = 'angle';
        t = 0;
        return { bar: 'power', value: state.power, perfect: state.perfectPower };
      }
      if (state.stage === 'angle') {
        state.perfectAngle = inZone(state.angle, state.angleZone);
        state.stage = 'done';
        const perfects = (state.perfectPower ? 1 : 0) + (state.perfectAngle ? 1 : 0);
        result = {
          power: state.power,
          angle: angleFor(state.angle),
          speed: launchSpeedFor(stats, state.power, perfects),
          perfectPower: !!state.perfectPower,
          perfectAngle: state.perfectAngle,
        };
        return { bar: 'angle', value: state.angle, perfect: state.perfectAngle };
      }
      return null;
    },
    result: () => result,
  };
}
