// STAND-IN (package 1 replaces this file). Keeps the contract: createLaunch(stats, seed): LaunchSim.
import { ANGLE_MAX, ANGLE_MIN, PERFECT_SPEED_BONUS, PERFECT_ZONE } from '../core/constants';
import type { LaunchSim } from '../core/contracts';
import { lerp, pingPong } from '../core/math';
import type { LaunchResult, LaunchState, RocketStats } from '../core/types';

export function createLaunch(stats: RocketStats, _seed: number): LaunchSim {
  const state: LaunchState = {
    stage: 'power',
    power: 0,
    angle: 0,
    powerZone: { center: 0.9, width: PERFECT_ZONE },
    angleZone: { center: 0.5, width: PERFECT_ZONE },
    perfectPower: null,
    perfectAngle: null,
  };
  let t = 0;
  let result: LaunchResult | null = null;
  const inZone = (v: number, z: { center: number; width: number }): boolean => Math.abs(v - z.center) <= z.width / 2;
  return {
    state,
    step(dt) {
      t += dt;
      if (state.stage === 'power') state.power = pingPong(t, 1.6);
      else if (state.stage === 'angle') state.angle = pingPong(t, 1.8);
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
          angle: lerp(ANGLE_MIN, ANGLE_MAX, state.angle),
          speed: stats.launchSpeed * lerp(0.45, 1, state.power) * (1 + PERFECT_SPEED_BONUS * perfects),
          perfectPower: !!state.perfectPower,
          perfectAngle: !!state.perfectAngle,
        };
        return { bar: 'angle', value: state.angle, perfect: state.perfectAngle };
      }
      return null;
    },
    result: () => result,
  };
}
