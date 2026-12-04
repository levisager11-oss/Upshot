import type { BodyId, LayerId, RegionId, TrackId } from './types';

/** The game logic always advances in steps of this length. */
export const SIM_DT = 1 / 60;

export const MAX_LEVEL = 10;
export const TRACKS: readonly TrackId[] = ['catapult', 'engine', 'tank', 'wings', 'fins', 'hull', 'magnet', 'value'];
export const BODIES: readonly BodyId[] = ['tincan', 'kite', 'dart', 'pebble', 'anvil'];
/** Upgrade levels at which a rocket part visibly changes. */
export const VISUAL_TIERS: readonly number[] = [1, 4, 7, 10];

/** Height layers (metres above sea level). */
export const LAYER_MID = 150;
export const LAYER_HIGH = 450;
/** The engine gives nothing at and above this height. */
export const CEILING = 1000;
export const LAYERS: readonly { id: LayerId; from: number; to: number }[] = [
  { id: 'low', from: 0, to: LAYER_MID },
  { id: 'mid', from: LAYER_MID, to: LAYER_HIGH },
  { id: 'high', from: LAYER_HIGH, to: CEILING },
];

export function layerAt(y: number): LayerId {
  return y < LAYER_MID ? 'low' : y < LAYER_HIGH ? 'mid' : 'high';
}

/** The route to the spaceport. */
export const ROUTE: readonly { id: RegionId; start: number; end: number }[] = [
  { id: 'meadows', start: 0, end: 1200 },
  { id: 'coast', start: 1200, end: 3000 },
  { id: 'desert', start: 3000, end: 5000 },
  { id: 'mountains', start: 5000, end: 7000 },
  { id: 'city', start: 7000, end: 9000 },
  { id: 'spaceport', start: 9000, end: 10000 },
];
export const REGION_ORDER: readonly RegionId[] = ROUTE.map((r) => r.id);
/** Where the spaceport's arm catches the rocket. */
export const DOCK_X = 10000;
/** The catapult stands a little before the start line so its arm releases at x = 0. */
export const START_X = 0;
/** How high above the ground the catapult lets go. */
export const START_HEIGHT = 10;
/** The rocket and the catapult are drawn this much larger than life so they read on a phone. */
export const HERO_SCALE = 3;

/** Launch: the angle needle swings between these (radians). */
export const ANGLE_MIN = (20 * Math.PI) / 180;
export const ANGLE_MAX = (70 * Math.PI) / 180;
/** Width of each perfect zone as a share of the bar, and what both perfect taps are worth. */
export const PERFECT_ZONE = 0.08;
export const PERFECT_SPEED_BONUS = 0.05; // per perfect tap, so 10% for both

/** Boost rings chain when the next one is passed within this many seconds. */
export const RING_CHAIN_WINDOW = 3;

/** Key of the save in localStorage. */
export const SAVE_KEY = 'upshot.save.v1';

/** Screen sizes every screen is checked at (CSS pixels). */
export const TEST_SIZES = [
  { name: 'phone-small', w: 360, h: 640 },
  { name: 'phone', w: 390, h: 780 },
  { name: 'phone-sideways', w: 780, h: 390 },
  { name: 'desktop', w: 1920, h: 1080 },
] as const;
