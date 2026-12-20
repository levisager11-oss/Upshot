/**
 * The eight upgrade tracks: what each level does to the starter rocket and what it costs.
 * Every number here is a tuning knob; the balance package may change any of them.
 *
 * A track moves its stats from `from` (level 0) to `to` (MAX_LEVEL) along an easing curve, so
 * the first levels give the most and later ones a little less (see TRACK_GAIN_RATIO).
 * Bodies multiply the result (src/data/rockets.ts).
 */
import type { TrackId } from '../core/types';

/**
 * Each level's gain is this share of the previous level's gain. 1 would be a straight line;
 * 0.9 makes level 1 worth about 2.6× as much as level 10.
 */
export const TRACK_GAIN_RATIO: number = 0.94;

/** Stats a track can move. These are the RocketStats fields before the body is applied. */
export type TrackStat =
  | 'launchSpeed'
  | 'thrust'
  | 'fuelCapacity'
  | 'lift'
  | 'turnRate'
  | 'stability'
  | 'skipKeep'
  | 'waterKeep'
  | 'skipAngle'
  | 'magnet'
  | 'coinValue';

export interface TrackDef {
  /** Coins for level 0 → 1. Each next level costs PRICE_GROWTH times more. */
  basePrice: number;
  /** The stats this track moves: value at level 0 and at the top level (starter body). */
  stats: Partial<Record<TrackStat, { from: number; to: number }>>;
}

/** Price of each level compared with the one before. */
export const PRICE_GROWTH = 1.6;

export const TRACK_DEFS: Record<TrackId, TrackDef> = {
  /** Speed off the catapult (m/s). */
  catapult: { basePrice: 40, stats: { launchSpeed: { from: 45, to: 135 } } },
  /** Acceleration while boosting (m/s²). */
  engine: { basePrice: 46, stats: { thrust: { from: 14, to: 40 } } },
  /** Seconds of boost in a full tank. */
  tank: { basePrice: 40, stats: { fuelCapacity: { from: 2, to: 10 } } },
  /** Lift multiplier (1 = starter). */
  wings: { basePrice: 46, stats: { lift: { from: 1, to: 3 } } },
  /** Nose turn rate (rad/s) and how firmly the nose settles into the flight direction (0..1). */
  fins: { basePrice: 34, stats: { turnRate: { from: 1.6, to: 3.1 }, stability: { from: 0.4, to: 0.7 } } },
  /** Speed kept on skips off land and water, and the steepest touchdown that still skips (rad). */
  hull: {
    basePrice: 37,
    stats: { skipKeep: { from: 0.55, to: 0.75 }, waterKeep: { from: 0.7, to: 0.9 }, skipAngle: { from: 0.3, to: 0.5 } },
  },
  /** Pickup reach (m). */
  magnet: { basePrice: 28, stats: { magnet: { from: 2, to: 16 } } },
  /** Multiplier on all coin income. */
  value: { basePrice: 59, stats: { coinValue: { from: 1, to: 2.5 } } },
};

/**
 * Stats no track moves, for the starter body. Drag and weight change only with the body.
 */
export const BASE_DRAG = 1;
export const BASE_GRAVITY = 1;

/**
 * Hard limits every rocket stays inside, whatever the body and levels. They keep a body
 * multiplier from producing something the flight physics cannot handle (a skip that keeps
 * more speed than it had, a nose that never turns).
 */
export const STAT_LIMITS: Record<TrackStat | 'drag' | 'gravity', { min: number; max: number }> = {
  launchSpeed: { min: 20, max: 200 },
  thrust: { min: 5, max: 70 },
  fuelCapacity: { min: 1, max: 25 },
  lift: { min: 0.3, max: 4.5 },
  drag: { min: 0.5, max: 1.6 },
  gravity: { min: 0.6, max: 1.6 },
  turnRate: { min: 1, max: 4 },
  stability: { min: 0.1, max: 0.95 },
  skipKeep: { min: 0.3, max: 0.92 },
  waterKeep: { min: 0.4, max: 0.95 },
  skipAngle: { min: 0.15, max: 0.75 },
  magnet: { min: 1, max: 25 },
  coinValue: { min: 1, max: 5 },
};

/* ───────────── Flight payout (all of it is multiplied by the rocket's coin value) ───────────── */

/** Coins per metre flown: 1 per 10 m, so even a bad flight buys something. */
export const DISTANCE_COINS_PER_METRE = 0.035;
/** Coins per perfect tap at launch (two taps per launch). */
export const PERFECT_TAP_COINS = 5;
/** A new personal best pays this once, plus BEST_COINS_PER_METRE for every metre beyond the old best. */
export const BEST_BONUS_COINS = 100;
export const BEST_COINS_PER_METRE = 0.05;
/** One-time bonus for reaching a route region for the first time (later regions pay more). */
export const REGION_BONUS_COINS = {
  meadows: 0,
  coast: 80,
  desert: 150,
  mountains: 250,
  city: 400,
  spaceport: 600,
} as const;

/** 2.0: one-time bonus for the first docking at the Orbit Station. */
export const STATION_BONUS_COINS = 3000;
