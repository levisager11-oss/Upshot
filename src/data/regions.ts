/**
 * The numbers behind the world: how the ground of each region rolls, where its water lies,
 * how Beyond mixes the regions, and how pickups thin out. All in metres unless noted.
 * The balance package may tune anything here; src/sim/terrain.ts and src/sim/world.ts only read it.
 */
import type { RegionId } from '../core/types';

/* ───────────── Laps (Beyond) ───────────── */

/** Every lap after the spaceport is as long as the route itself. */
export const LAP_LENGTH = 10000;
/** Mixed into the lap number when Beyond shuffles the regions, so the order is the same for everyone. */
export const LAP_SHUFFLE_SALT = 0x5eed_b10c;

/* ───────────── Ground shape, shared by every region ───────────── */

/** Lowest and highest land (above sea level) away from the water's edge. */
export const LAND_MIN = 1.5;
export const LAND_MAX = 24;
/** Height of the flat pads around the catapult and the dock (every lap). */
export const PAD_HEIGHT = 4;
/** The catapult pad: flat from PAD_BEFORE to PAD_AFTER around each lap start (the catapult is at x = 0). */
export const PAD_BEFORE = 120;
export const PAD_AFTER = 120;
/** Beyond the pad the ground eases into the region's own shape over this distance. */
export const PAD_EASE = 220;
/** Two regions' ground shapes are blended over this many metres on each side of their border. */
export const BORDER_BLEND = 220;
/** The beach: from the waterline up to BEACH_HEIGHT over BEACH_LENGTH, then up to the region's land over SHORE_LENGTH. */
export const BEACH_HEIGHT = 1.6;
export const BEACH_LENGTH = 36;
export const SHORE_LENGTH = 140;

/** One wave of rolling ground: smooth noise with this height (± metres) and wavelength (metres). */
export interface Roll {
  amp: number;
  wavelength: number;
}

/** A stretch of water inside a region, in metres from the region's start. */
export interface WaterSpan {
  from: number;
  to: number;
}

export interface RegionTerrain {
  /** Middle height of the land. */
  base: number;
  /** Rolling waves added on top (their slopes add up: keep sum of 1.6·amp/wavelength under ~0.14). */
  rolls: readonly Roll[];
  /**
   * Dunes and terraces: the noise is shaped to give this region its character.
   * 'round' = plain rolling hills, 'dune' = soft crests with wide hollows, 'terrace' = flat steps with
   * gentle ramps between them.
   */
  shape: 'round' | 'dune' | 'terrace';
  /** Water in this region (metres from its start). Must stay SHORE_LENGTH + BEACH_LENGTH + PAD_AFTER away from lap ends. */
  water: readonly WaterSpan[];
}

/**
 * Coast: a beach, then open sea from 300 m to 1500 m with three small flat islands, then a shore
 * up to the desert. The islands are gaps in the water list.
 */
const COAST_WATER: readonly WaterSpan[] = [
  { from: 300, to: 640 },
  // island 1 (640–690)
  { from: 690, to: 980 },
  // island 2 (980–1020)
  { from: 1020, to: 1250 },
  // island 3 (1250–1300)
  { from: 1300, to: 1500 },
];

export const REGION_TERRAIN: Record<RegionId, RegionTerrain> = {
  // Soft green hills and a pond in a hollow.
  meadows: {
    base: 6,
    rolls: [{ amp: 5.5, wavelength: 230 }, { amp: 1.5, wavelength: 70 }],
    shape: 'round',
    water: [{ from: 640, to: 730 }],
  },
  // Low and flat: dunes behind the beach, then the sea.
  coast: {
    base: 3,
    rolls: [{ amp: 1.2, wavelength: 140 }],
    shape: 'round',
    water: COAST_WATER,
  },
  // Long dunes: higher ground with soft crests.
  desert: {
    base: 10,
    rolls: [{ amp: 5, wavelength: 210 }, { amp: 3, wavelength: 520 }],
    shape: 'dune',
    water: [],
  },
  // The highest ground: big slow swells (the peaks are scenery behind the play plane).
  mountains: {
    base: 15,
    rolls: [{ amp: 8, wavelength: 460 }, { amp: 2.5, wavelength: 130 }],
    shape: 'round',
    water: [],
  },
  // Built-up flat terraces and a river through the middle.
  city: {
    base: 6,
    rolls: [{ amp: 3.5, wavelength: 380 }],
    shape: 'terrace',
    water: [{ from: 960, to: 1040 }],
  },
  // Almost flat concrete.
  spaceport: {
    base: 4,
    rolls: [{ amp: 0.8, wavelength: 500 }],
    shape: 'round',
    water: [],
  },
};

/** Beyond: each lap scales the rolling by a factor in this range and shifts the base by up to ± this. */
export const BEYOND_ROLL_SCALE: readonly [number, number] = [0.7, 1.15];
export const BEYOND_BASE_SHIFT = 2.5;

/* ───────────── Pickup density ───────────── */

/** Density is 1 up to this x … */
export const DENSITY_FULL_UNTIL = 10000;
/** … and falls smoothly to DENSITY_FLOOR at this x, staying there. */
export const DENSITY_FLOOR_AT = 50000;
export const DENSITY_FLOOR = 0.25;
