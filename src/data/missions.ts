/**
 * Missions (2.0): a list per area. An area's list opens when the area is first reached (the
 * Meadows from the start, Orbit with the first docking); every mission of an open list counts on
 * every flight, in any order. Each pays coins once; a finished list pays its area bonus once.
 * The texts are in src/strings/missions.ts. Ids are stored in saves: never change one.
 */
import type { AreaId, RegionId } from '../core/types';

export type MissionKind =
  /** Fly `goal` metres. */
  | 'dist'
  /** Grab `goal` coins (as picked up, before the coin value). */
  | 'coins'
  | 'skips'
  | 'waterSkips'
  /** A ring chain of `goal`. */
  | 'chain'
  | 'fuel'
  /** Both launch bars in the gold zone. */
  | 'perfect'
  | 'height'
  | 'speed'
  /** Seconds in the air. */
  | 'time'
  /** End the flight in `region`. */
  | 'land'
  /** End the flight on the water. */
  | 'landWater'
  /** Fly `goal` metres without using the engine at all. */
  | 'glide'
  | 'docked'
  | 'gate'
  /** Fly `goal` metres in space. */
  | 'space'
  | 'sats'
  | 'station';

export interface MissionDef {
  id: string;
  area: AreaId;
  kind: MissionKind;
  goal: number;
  region?: RegionId;
  coins: number;
}

export const MISSIONS: readonly MissionDef[] = [
  { id: 'meadows-dist', area: 'meadows', kind: 'dist', goal: 300, coins: 50 },
  { id: 'meadows-coins', area: 'meadows', kind: 'coins', goal: 25, coins: 50 },
  { id: 'meadows-perfect', area: 'meadows', kind: 'perfect', goal: 1, coins: 60 },
  { id: 'meadows-height', area: 'meadows', kind: 'height', goal: 150, coins: 60 },

  { id: 'coast-skips', area: 'coast', kind: 'skips', goal: 3, coins: 100 },
  { id: 'coast-water', area: 'coast', kind: 'waterSkips', goal: 5, coins: 140 },
  { id: 'coast-land', area: 'coast', kind: 'landWater', goal: 1, coins: 120 },
  { id: 'coast-fuel', area: 'coast', kind: 'fuel', goal: 3, coins: 140 },

  { id: 'desert-chain', area: 'desert', kind: 'chain', goal: 3, coins: 200 },
  { id: 'desert-land', area: 'desert', kind: 'land', goal: 1, region: 'desert', coins: 220 },
  { id: 'desert-glide', area: 'desert', kind: 'glide', goal: 1500, coins: 260 },
  { id: 'desert-height', area: 'desert', kind: 'height', goal: 450, coins: 220 },

  { id: 'mountains-height', area: 'mountains', kind: 'height', goal: 700, coins: 320 },
  { id: 'mountains-chain', area: 'mountains', kind: 'chain', goal: 5, coins: 360 },
  { id: 'mountains-coins', area: 'mountains', kind: 'coins', goal: 150, coins: 380 },
  { id: 'mountains-land', area: 'mountains', kind: 'land', goal: 1, region: 'mountains', coins: 360 },

  { id: 'city-speed', area: 'city', kind: 'speed', goal: 200, coins: 500 },
  { id: 'city-skips', area: 'city', kind: 'skips', goal: 8, coins: 550 },
  { id: 'city-time', area: 'city', kind: 'time', goal: 90, coins: 500 },
  { id: 'city-land', area: 'city', kind: 'land', goal: 1, region: 'city', coins: 550 },

  { id: 'spaceport-dist', area: 'spaceport', kind: 'dist', goal: 9000, coins: 700 },
  { id: 'spaceport-fuel', area: 'spaceport', kind: 'fuel', goal: 6, coins: 750 },
  { id: 'spaceport-chain', area: 'spaceport', kind: 'chain', goal: 8, coins: 900 },
  { id: 'spaceport-dock', area: 'spaceport', kind: 'docked', goal: 1, coins: 1000 },

  { id: 'orbit-gate', area: 'orbit', kind: 'gate', goal: 1, coins: 1200 },
  { id: 'orbit-space', area: 'orbit', kind: 'space', goal: 2000, coins: 1500 },
  { id: 'orbit-sats', area: 'orbit', kind: 'sats', goal: 3, coins: 1800 },
  { id: 'orbit-station', area: 'orbit', kind: 'station', goal: 1, coins: 2500 },
];

/** Paid once when every mission of an area is done. */
export const AREA_BONUS: Record<AreaId, number> = {
  meadows: 150,
  coast: 300,
  desert: 500,
  mountains: 800,
  city: 1200,
  spaceport: 2000,
  orbit: 5000,
};

/** How many missions the menu and the launch show at once. */
export const SHOWN_MISSIONS = 3;
