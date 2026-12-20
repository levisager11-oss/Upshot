/**
 * Bolt-on parts (2.0). Each is bought once in the shop, and up to MAX_FITTED are fitted at a time.
 * They are not bigger numbers: each one changes how a flight plays. Every number is a tuning knob.
 */
import type { PartId } from '../core/types';
import type { Need } from './rockets';

export interface PartDef {
  cost: number;
  /** What has to be reached before it can be bought. */
  needs: Need;
}

export const PART_DEFS: Record<PartId, PartDef> = {
  booster: { cost: 300, needs: null },
  chute: { cost: 450, needs: null },
  floats: { cost: 1200, needs: 'coast' },
  sparetank: { cost: 2400, needs: 'desert' },
  afterburner: { cost: 4000, needs: 'mountains' },
  scoop: { cost: 6000, needs: 'city' },
  solar: { cost: 9000, needs: 'docked' },
  shield: { cost: 12000, needs: 'orbit' },
};

/** Booster: fires by itself off the catapult, pushes this hard (m/s²) for this long (s), then drops off. */
export const BOOSTER_TIME = 2.2;
export const BOOSTER_THRUST = 26;
/** Parachute: once per flight a landing that would tumble bounces on instead, keeping this share of the speed, leaving at this angle (rad) above the ground. */
export const CHUTE_KEEP = 0.6;
export const CHUTE_ANGLE = 0.22;
/** Floats: water skips keep at least this share; land skips keep this much less; each water skip hops up (m/s). */
export const FLOATS_WATER_KEEP = 0.95;
export const FLOATS_LAND = 0.85;
export const FLOATS_HOP = 7;
/** Spare tank: this much more fuel (share of the tank), burnt first; when it is empty it drops off and the rocket is lighter. */
export const SPARE_SHARE = 0.6;
export const SPARE_LIGHTER = 0.9;
/** Afterburner: thrust and fuel burn. */
export const AFTERBURNER_THRUST = 1.45;
export const AFTERBURNER_BURN = 1.6;
/** Ram scoop: each ring puts this much fuel (s) back, and fuel cans give this many times as much. */
export const SCOOP_RING_FUEL = 0.45;
export const SCOOP_CAN = 1.5;
/** Solar wings: fuel (s per s) while the engine is off, low down, at the top of the sky and in space. */
export const SOLAR_LOW = 0.02;
export const SOLAR_HIGH = 0.1;
export const SOLAR_SPACE = 0.07;
/** Shield: rocks take only this much speed, and steep landings still skip up to this many times steeper. */
export const SHIELD_ROCK_KEEP = 0.93;
export const SHIELD_SKIP_ANGLE = 1.25;
