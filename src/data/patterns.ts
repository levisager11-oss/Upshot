/**
 * Pickup patterns and the mix each region uses. The pickup field (src/sim/pickups.ts) lays the
 * world out stretch by stretch: per height layer it walks along x, picks a pattern from the
 * region's mix, places it, leaves a gap and picks the next. All numbers are named here so the
 * balance package can tune them.
 */
import type { LayerId, PickupKind, RegionId } from '../core/types';

/* ───────────── What pickups give ───────────── */

/** Seconds of fuel one can gives. */
export const FUEL_PER_CAN = 0.6;
/** Past the spaceport the cans are the big ones: each fills this many times as much, which is what keeps a flight in Beyond going. */
export const BEYOND_FUEL = 4;
/** Speed push of the first ring in a chain, added per further ring, and the most a ring can give (m/s). */
export const RING_PUSH = 8;
export const RING_PUSH_PER_CHAIN = 1.5;
export const RING_PUSH_MAX = 16;
/**
 * Above this speed (m/s) a ring's push shrinks as 1/speed, so each ring adds the same energy
 * however fast the rocket goes (see ringPush in src/sim/pickups.ts).
 */
export const RING_PUSH_SPEED = 50;
/** Coins a ring pays per place in its chain (the third ring in a row pays 3 × this). */
export const RING_COINS = 8;
/** Ring opening radius range (m); the rocket is drawn about 9 m long. */
export const RING_RADIUS: readonly [number, number] = [9, 10];
/** Worth of a big coin (only in the high layer). */
export const BIG_COIN_VALUE = 30;

/* ───────────── Collecting ───────────── */

/** The rocket picks up coins and fuel within this distance of its path (m). */
export const TOUCH_REACH = 5;
/** Pulled pickups fly at rocketSpeed · PULL_SPEED_FACTOR + PULL_SPEED_EXTRA (m/s), so they always catch up. */
export const PULL_SPEED_FACTOR = 1.4;
export const PULL_SPEED_EXTRA = 40;

/* ───────────── Layout ───────────── */

/** The world is laid out in stretches of this length; each gets its own seeded generator. */
export const STRETCH = 400;
/** Nothing before this x (the catapult and the first moments of flight). */
export const START_CLEAR = 80;
/** Nothing closer to the ground than this (m). */
export const GROUND_CLEARANCE = 12;
/** Patterns stay this far from the end of their stretch, so stretches never overlap. */
export const STRETCH_END_MARGIN = 10;
/** Stretches are made this far ahead of the rocket and dropped this far behind it (m). */
export const MAKE_AHEAD = 900;
export const KEEP_BEHIND = 500;
/** Low patterns stay under this height (sea level) unless they are made to climb into the middle layer. */
export const LOW_TOP = 145;
/** Fairness, per stretch at density 1 (scaled by pickupDensity, at least one fuel can always). */
export const MIN_FUEL_PER_STRETCH = 1;
export const MIN_COINS_PER_STRETCH = 18;
/** Height band (sea level) for the fuel can added when a stretch has none. */
export const FAIR_FUEL_HEIGHT: readonly [number, number] = [190, 320];

/* ───────────── Patterns ───────────── */

/**
 * How the items of a pattern rise above its baseline, for t from 0 (first) to 1 (last):
 * line = flat; arc = up `rise` and back down; wave = two gentle swells of `rise`;
 * stairs = four flat steps up to `rise`; climb = straight up by `rise`; dive = from `rise` down to 0;
 * curve = a gentle S along a quarter of a sine (ring chains).
 */
export type PatternShape = 'line' | 'arc' | 'wave' | 'stairs' | 'climb' | 'dive' | 'curve';

export interface PatternDef {
  kind: PickupKind;
  layer: LayerId;
  /** How many items (inclusive range). */
  count: readonly [number, number];
  /** Metres between items along x. */
  spacing: readonly [number, number];
  /**
   * Baseline height. Low layer: metres above the highest ground under the pattern.
   * Middle and high layers: metres above sea level.
   */
  height: readonly [number, number];
  shape: PatternShape;
  /** The shape's height span (m). */
  rise: readonly [number, number];
  /** Coins: what each is worth. */
  value: number;
  /** Climbing patterns may leave the low layer (they lead up into the middle). */
  leavesLayer?: boolean;
}

export const PATTERNS = {
  /* Low layer: coins to follow, close to the ground. */
  coinLine: { kind: 'coin', layer: 'low', count: [8, 12], spacing: [9, 11], height: [18, 60], shape: 'line', rise: [0, 0], value: 1 },
  /** Long and very low: skimming over the water on the coast. */
  seaLine: { kind: 'coin', layer: 'low', count: [16, 24], spacing: [9, 11], height: [15, 24], shape: 'line', rise: [0, 0], value: 1 },
  coinArc: { kind: 'coin', layer: 'low', count: [9, 13], spacing: [9, 12], height: [16, 50], shape: 'arc', rise: [20, 40], value: 1 },
  coinWave: { kind: 'coin', layer: 'low', count: [14, 18], spacing: [8, 10], height: [18, 45], shape: 'wave', rise: [10, 22], value: 1 },
  coinStairs: { kind: 'coin', layer: 'low', count: [12, 12], spacing: [9, 10], height: [16, 30], shape: 'stairs', rise: [30, 60], value: 1 },
  coinDive: { kind: 'coin', layer: 'low', count: [10, 12], spacing: [10, 12], height: [16, 26], shape: 'dive', rise: [50, 90], value: 1 },
  /** Leads up out of the low layer into the middle one. */
  coinClimb: { kind: 'coin', layer: 'low', count: [12, 16], spacing: [10, 12], height: [40, 70], shape: 'climb', rise: [120, 170], value: 1, leavesLayer: true },
  /** A can now and then down low. */
  lowFuel: { kind: 'fuel', layer: 'low', count: [1, 1], spacing: [0, 0], height: [30, 90], shape: 'line', rise: [0, 0], value: 0 },

  /* Middle layer: fuel and boost rings. */
  fuel: { kind: 'fuel', layer: 'mid', count: [1, 1], spacing: [0, 0], height: [170, 420], shape: 'line', rise: [0, 0], value: 0 },
  fuelPair: { kind: 'fuel', layer: 'mid', count: [2, 2], spacing: [40, 60], height: [180, 400], shape: 'arc', rise: [0, 15], value: 0 },
  /** 3 to 6 rings along a gentle curve; spacing keeps each within reach of RING_CHAIN_WINDOW at 60 m/s. */
  ringChain: { kind: 'ring', layer: 'mid', count: [3, 6], spacing: [60, 95], height: [190, 400], shape: 'curve', rise: [-35, 35], value: 0 },
  midCoins: { kind: 'coin', layer: 'mid', count: [8, 12], spacing: [10, 12], height: [180, 400], shape: 'arc', rise: [15, 30], value: 1 },

  /* High layer: few, but worth it. */
  bigCoin: { kind: 'coin', layer: 'high', count: [1, 1], spacing: [0, 0], height: [480, 900], shape: 'line', rise: [0, 0], value: BIG_COIN_VALUE },
  bigCoinTrio: { kind: 'coin', layer: 'high', count: [3, 3], spacing: [30, 40], height: [480, 880], shape: 'arc', rise: [10, 25], value: BIG_COIN_VALUE },
  highFuel: { kind: 'fuel', layer: 'high', count: [1, 1], spacing: [0, 0], height: [480, 850], shape: 'line', rise: [0, 0], value: 0 },
  highRing: { kind: 'ring', layer: 'high', count: [1, 2], spacing: [70, 90], height: [480, 850], shape: 'curve', rise: [-15, 15], value: 0 },
} as const satisfies Record<string, PatternDef>;

export type PatternId = keyof typeof PATTERNS;

/** Ring chains curve no steeper than this (rise over run), so following them takes only modest steering. */
export const RING_CURVE_SLOPE = 0.22;

/** Longest a pattern may be (m); ring chains squeeze their spacing to fit. */
export const MAX_PATTERN_LENGTH = 300;

/* ───────────── Region mixes ───────────── */

export interface LayerMix {
  /** Patterns and their weights. */
  patterns: readonly (readonly [PatternId, number])[];
  /** Gap between two patterns along x (m). */
  gap: readonly [number, number];
}

export type RegionMix = Record<LayerId, LayerMix>;

export const REGION_MIX: Record<RegionId, RegionMix> = {
  // Friendly start: arcs and lines to learn on, a fair share of fuel.
  meadows: {
    low: { patterns: [['coinLine', 3], ['coinArc', 4], ['coinWave', 2], ['coinStairs', 2], ['coinClimb', 1], ['lowFuel', 1]], gap: [30, 70] },
    mid: { patterns: [['fuel', 4], ['fuelPair', 1], ['ringChain', 3], ['midCoins', 4]], gap: [60, 140] },
    high: { patterns: [['bigCoin', 3], ['bigCoinTrio', 1], ['highFuel', 1], ['highRing', 1]], gap: [160, 320] },
  },
  // Long low lines just above the sea, made for skipping.
  coast: {
    low: { patterns: [['seaLine', 6], ['coinWave', 2], ['coinArc', 1], ['coinDive', 1], ['lowFuel', 1]], gap: [25, 60] },
    mid: { patterns: [['fuel', 3], ['fuelPair', 1], ['ringChain', 3], ['midCoins', 4]], gap: [70, 150] },
    high: { patterns: [['bigCoin', 3], ['bigCoinTrio', 1], ['highFuel', 1], ['highRing', 1]], gap: [180, 340] },
  },
  // Dune waves and dives; fuel is a bit scarcer, rings a bit more common.
  desert: {
    low: { patterns: [['coinWave', 4], ['coinDive', 2], ['coinLine', 2], ['coinArc', 2], ['coinClimb', 1], ['lowFuel', 1]], gap: [30, 70] },
    mid: { patterns: [['fuel', 3], ['fuelPair', 1], ['ringChain', 4], ['midCoins', 4]], gap: [70, 150] },
    high: { patterns: [['bigCoin', 3], ['bigCoinTrio', 1], ['highFuel', 1], ['highRing', 1]], gap: [170, 330] },
  },
  // Climbing country: stairs and climbs up into the middle, more up high.
  mountains: {
    low: { patterns: [['coinStairs', 3], ['coinClimb', 3], ['coinArc', 2], ['coinLine', 1], ['lowFuel', 1]], gap: [30, 70] },
    mid: { patterns: [['fuel', 3], ['fuelPair', 1], ['ringChain', 3], ['midCoins', 5]], gap: [60, 140] },
    high: { patterns: [['bigCoin', 3], ['bigCoinTrio', 2], ['highFuel', 1], ['highRing', 1]], gap: [130, 260] },
  },
  // Straight lines and stairs like rooftops; lots of ring chains between the towers.
  city: {
    low: { patterns: [['coinLine', 4], ['coinStairs', 3], ['coinDive', 1], ['coinWave', 1], ['coinClimb', 1], ['lowFuel', 1]], gap: [30, 70] },
    mid: { patterns: [['fuel', 3], ['fuelPair', 1], ['ringChain', 5], ['midCoins', 4]], gap: [60, 130] },
    high: { patterns: [['bigCoin', 3], ['bigCoinTrio', 1], ['highFuel', 1], ['highRing', 1]], gap: [170, 330] },
  },
  // The final run: climbs and ring chains that pull you up, the richest sky.
  spaceport: {
    low: { patterns: [['coinClimb', 3], ['coinArc', 2], ['coinLine', 2], ['lowFuel', 1]], gap: [30, 70] },
    mid: { patterns: [['fuel', 3], ['fuelPair', 1], ['ringChain', 5], ['midCoins', 4]], gap: [60, 130] },
    high: { patterns: [['bigCoin', 3], ['bigCoinTrio', 2], ['highFuel', 1], ['highRing', 2]], gap: [120, 240] },
  },
};

/* ───────────── Space (2.0) ───────────── */

/** Star coins up in space are worth this much each. */
export const STAR_COIN_VALUE = 3;
/** Seconds of fuel one fuel cell gives in space. */
export const FUEL_PER_CELL = 1.6;
/** Nothing in space before this far past the Sky Gate (m). */
export const SPACE_CLEAR = 900;
/** Space is laid out in stretches of this length (m). */
export const SPACE_STRETCH = 400;
/** Chances per stretch (at density 1): a coin pattern, a fuel cell, a satellite. */
export const SPACE_COIN_CHANCE = 0.75;
export const SPACE_FUEL_CHANCE = 0.55;
export const SPACE_SAT_CHANCE = 0.45;
/** Rocks per stretch before the station and far past it (it gets rockier). */
export const SPACE_ROCKS: readonly [number, number] = [1.6, 3.2];
/** Rock radius range (m). */
export const ROCK_RADIUS: readonly [number, number] = [6, 15];
/** No rocks this close to the Orbit Station (m along x). */
export const STATION_CLEAR = 700;
/** A satellite is tagged by flying within this distance (m) plus the magnet's reach. */
export const SAT_REACH = 14;
/** What tagging a satellite gives: coins (before the coin value) and fuel (s). */
export const SAT_COINS = 25;
export const SAT_FUEL = 0.5;
/** Past the station coins and fuel thin out to this share by SPACE_THIN_AT (m). */
export const SPACE_THIN = 0.35;
export const SPACE_THIN_AT = 45000;
