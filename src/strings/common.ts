/** Names used on several screens. Screens keep their own texts in their own file in this folder. */
import type { BodyId, LayerId, RegionId, TrackId } from '../core/types';

export const GAME_TITLE = 'Upshot';

export const REGION_NAMES: Record<RegionId, string> = {
  meadows: 'Meadows',
  coast: 'Coast',
  desert: 'Desert Canyons',
  mountains: 'Snowy Mountains',
  city: 'Night City',
  spaceport: 'Spaceport',
};

export const LAYER_NAMES: Record<LayerId, string> = { low: 'Low', mid: 'Middle', high: 'High' };

export const TRACK_NAMES: Record<TrackId, string> = {
  catapult: 'Catapult',
  engine: 'Engine',
  tank: 'Tank',
  wings: 'Wings',
  fins: 'Fins',
  hull: 'Hull',
  magnet: 'Magnet',
  value: 'Coin value',
};

export const TRACK_BLURBS: Record<TrackId, string> = {
  catapult: 'Leave the catapult faster.',
  engine: 'Stronger boost.',
  tank: 'More fuel to burn.',
  wings: 'Glide farther.',
  fins: 'Turn the nose quicker.',
  hull: 'Keep more speed when you skip.',
  magnet: 'Pull pickups from farther away.',
  value: 'Every coin is worth more.',
};

export const BODY_NAMES: Record<BodyId, string> = { tincan: 'Tin Can', kite: 'Kite', dart: 'Dart', pebble: 'Pebble', anvil: 'Anvil' };

export const BODY_BLURBS: Record<BodyId, string> = {
  tincan: 'Does a bit of everything.',
  kite: 'Big wings. Floats far, weak engine.',
  dart: 'Strong engine and a big tank. Falls like a stone.',
  pebble: 'Skips like nothing else, and every skip puts fuel back in the tank.',
  anvil: 'Huge tank and heavy. Needs a strong catapult.',
};
