import { VISUAL_TIERS } from '../../../core/constants';
import type { Levels } from '../../../core/types';

/** 0..4: which look a part has at an upgrade level (it changes at levels 1, 4, 7 and 10). */
export function tier(level: number): number {
  let t = 0;
  for (const at of VISUAL_TIERS) if (level >= at) t++;
  return t;
}

export interface Tiers {
  engine: number;
  tank: number;
  wings: number;
  fins: number;
  hull: number;
}

export function tiersOf(levels: Levels): Tiers {
  return { engine: tier(levels.engine), tank: tier(levels.tank), wings: tier(levels.wings), fins: tier(levels.fins), hull: tier(levels.hull) };
}
