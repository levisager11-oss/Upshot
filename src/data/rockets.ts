/**
 * The rocket bodies (five in 1.0, the Comet and the Shuttle since 2.0). Upgrade levels are shared; a body multiplies the stats the tracks
 * produce (src/data/upgrades.ts), so each one flies differently with the same upgrades.
 * Every number here is a tuning knob; the balance package may change any of them.
 */
import type { BodyId, RegionId } from '../core/types';
import type { TrackStat } from './upgrades';

export type BodyStat = TrackStat | 'drag' | 'gravity';

/**
 * What has to happen before something can be bought: a route region reached, the first docking
 * ('docked'), the first flight through the Sky Gate ('orbit'), or nothing (null).
 */
export type Need = RegionId | 'docked' | 'orbit' | null;

export interface RocketDef {
  /** Coins to unlock (0 = owned from the start). */
  cost: number;
  /** The route region that has to be reached before it can be bought (null = none). */
  needsRegion: RegionId | null;
  /** 2.0: what else has to happen first (the first docking, or the first flight through the Sky Gate). */
  needs?: 'docked' | 'orbit';
  /** Multipliers on the stats; a stat that is not listed stays ×1. */
  mul: Partial<Record<BodyStat, number>>;
  /** Seconds of fuel each skip puts back in the tank (the Pebble's trick). */
  skipFuel?: number;
  /** Share of engine power kept at the top of the sky (the Comet's trick; 0 = fades to nothing). */
  thinAir?: number;
  /** Fuel burn in space (the Shuttle's trick; 1 = normal). */
  spaceBurn?: number;
}

export const ROCKETS: Record<BodyId, RocketDef> = {
  /** Balanced starter: everything ×1. */
  tincan: { cost: 0, needsRegion: null, mul: {} },

  /** Big wings, light, floats far; the engine and tank are weak. */
  kite: {
    cost: 1800,
    needsRegion: 'coast',
    mul: {
      lift: 2.0, // much more lift
      gravity: 0.75, // lighter
      drag: 1.05, // the big wings catch air
      thrust: 0.75, // weak engine
      fuelCapacity: 0.95,
      turnRate: 1.1,
    },
  },

  /** Strong engine and a big tank, little lift and heavy: falls like a stone without boost. */
  dart: {
    cost: 4000,
    needsRegion: 'desert',
    mul: {
      thrust: 1.3, // strong engine
      fuelCapacity: 1.3, // big tank
      lift: 0.6, // little lift
      gravity: 1.3, // heavy
      drag: 0.9, // slim and slippery
      turnRate: 0.9,
      stability: 1.15,
    },
  },

  /** Round and hard: skips off land and water far better; average otherwise. */
  pebble: {
    cost: 6500,
    needsRegion: 'mountains',
    mul: {
      skipKeep: 1.45, // keeps much more speed per skip off land
      waterKeep: 1.06, // and off water (already high, capped near 0.95)
      skipAngle: 1.8, // still skips at steeper touchdowns
    },
    skipFuel: 1.5, // and every skip puts this many seconds of fuel back (a little less each time)
  },

  /** Huge tank, strong engine, very heavy: slow off the catapult, needs a strong one. */
  anvil: {
    cost: 10000,
    needsRegion: 'city',
    mul: {
      fuelCapacity: 1.75, // huge tank
      thrust: 1.25, // strong engine
      gravity: 1.55, // very heavy
      launchSpeed: 0.75, // slow off the catapult
      lift: 0.9,
      drag: 0.95,
      turnRate: 0.85,
      stability: 1.2,
    },
  },

  /** 2.0. Slim and slippery, made for thin air: its engine keeps most of its power at the top of the sky. */
  comet: {
    cost: 14000,
    needsRegion: 'spaceport',
    needs: 'docked',
    mul: {
      drag: 0.78, // very slippery
      lift: 0.8, // small wings
      gravity: 0.92,
      thrust: 1.15,
      fuelCapacity: 1.15,
      turnRate: 1.15,
      launchSpeed: 1.05,
    },
    thinAir: 0.65, // keeps 65% of its power at 1,000 m
  },

  /** 2.0. A space plane: glides almost like the Kite, and in space its engine burns half as much. */
  shuttle: {
    cost: 22000,
    needsRegion: 'spaceport',
    needs: 'orbit',
    mul: {
      lift: 1.6,
      gravity: 0.85,
      drag: 0.92,
      thrust: 1.1,
      fuelCapacity: 1.3,
      skipKeep: 1.1,
      turnRate: 1.05,
    },
    spaceBurn: 0.5,
  },
};
