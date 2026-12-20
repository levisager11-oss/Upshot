/**
 * Upshot's colours. One palette per region, taken from its sky and time of day, plus the warm
 * accent colours that are reserved for the things the player has to see: rocket and pickups.
 * See docs/STYLE.md.
 */
import * as THREE from 'three';
import type { World } from '../../core/contracts';
import { clamp01, smoothstep } from '../../core/math';
import type { BodyId, RegionId } from '../../core/types';

export interface RegionPalette {
  /** Sky gradient from straight up, through the middle, down to the horizon. */
  skyTop: number;
  skyMid: number;
  skyHorizon: number;
  /** Sun or moon: disc colour, height above the horizon (degrees) and size (1 = normal). */
  sun: number;
  sunHeight: number;
  sunSize: number;
  /** The directional light. */
  light: number;
  lightStrength: number;
  /** Fill light from the sky and from the ground. */
  fillSky: number;
  fillGround: number;
  fillStrength: number;
  /** Distance haze: scenery fades into this. */
  haze: number;
  /** The glowing rim on models' sky-facing edges. */
  rim: number;
  /** Ground under the play plane: main, darker variation, and an accent (paths, sand bars, roofs). */
  ground: number;
  groundDark: number;
  groundAccent: number;
  /** Water: surface, depth and foam/highlight. */
  water: number;
  waterDeep: number;
  foam: number;
  /** Scenery: far silhouettes (fade into haze), mid-distance masses, near props, and two prop colours. */
  far: number;
  mid: number;
  near: number;
  propA: number;
  propB: number;
  /** Lights that glow (windows, lamps, beacons). */
  lamp: number;
  cloud: number;
  cloudShade: number;
  /** 0..1 how visible stars are near the ground. */
  stars: number;
}

export const PALETTES: Record<RegionId, RegionPalette> = {
  // Morning: fresh blue over a peach horizon.
  meadows: {
    skyTop: 0x3f8fe0, skyMid: 0x8fc9f2, skyHorizon: 0xffe3b8,
    sun: 0xfff3c9, sunHeight: 22, sunSize: 1,
    light: 0xfff0d2, lightStrength: 2.4, fillSky: 0xbfe3ff, fillGround: 0x8fb86a, fillStrength: 1.25,
    haze: 0xd9ecf5, rim: 0xfff6d6,
    ground: 0x8ecf5a, groundDark: 0x5fae4e, groundAccent: 0xe9d38a,
    water: 0x5cc6e8, waterDeep: 0x2f8fc9, foam: 0xf4fdff,
    far: 0xa9d3e6, mid: 0x6fb96a, near: 0x3f9a55, propA: 0xd9573f, propB: 0xf6e7c4,
    lamp: 0xffe08a, cloud: 0xffffff, cloudShade: 0xdcecf7, stars: 0,
  },
  // Midday: clear turquoise and white.
  coast: {
    skyTop: 0x1f7fe0, skyMid: 0x66c4f5, skyHorizon: 0xd6f6ff,
    sun: 0xffffff, sunHeight: 58, sunSize: 0.85,
    light: 0xffffff, lightStrength: 2.7, fillSky: 0xa9e2ff, fillGround: 0x6fd0d8, fillStrength: 1.3,
    haze: 0xcdeffa, rim: 0xffffff,
    ground: 0xf4dfa2, groundDark: 0xe2c27a, groundAccent: 0x7fcf7a,
    water: 0x2fc3d6, waterDeep: 0x1379b8, foam: 0xffffff,
    far: 0x9fd8ee, mid: 0x62b6c8, near: 0x2f9a8a, propA: 0xf2684a, propB: 0xffffff,
    lamp: 0xfff1a8, cloud: 0xffffff, cloudShade: 0xd3ecfa, stars: 0,
  },
  // Golden afternoon: amber light, long warm shadows.
  desert: {
    skyTop: 0x3b78c9, skyMid: 0xf2b872, skyHorizon: 0xffd58a,
    sun: 0xffe2a1, sunHeight: 30, sunSize: 1.2,
    light: 0xffd08a, lightStrength: 2.6, fillSky: 0xffd9a8, fillGround: 0xd98a4e, fillStrength: 1.15,
    haze: 0xf6cf9a, rim: 0xffe6b0,
    ground: 0xe8a85a, groundDark: 0xc97a3e, groundAccent: 0xf6d08a,
    water: 0x4fb7c4, waterDeep: 0x2a7f9a, foam: 0xfff3d6,
    far: 0xe9b98a, mid: 0xcf7f4a, near: 0xa9532f, propA: 0x5f9a5a, propB: 0xf6e0b0,
    lamp: 0xffd27a, cloud: 0xffe9c9, cloudShade: 0xf2bd8a, stars: 0,
  },
  // Sunset: pink and violet over cold snow.
  mountains: {
    skyTop: 0x4a3f9a, skyMid: 0xe07fa6, skyHorizon: 0xffc09a,
    sun: 0xffb38a, sunHeight: 9, sunSize: 1.5,
    light: 0xffb49a, lightStrength: 2.2, fillSky: 0xb7a6f2, fillGround: 0x8f9fd6, fillStrength: 1.2,
    haze: 0xe6a9bf, rim: 0xffd0c0,
    ground: 0xeef2ff, groundDark: 0xb9c6ee, groundAccent: 0x7f8fbf,
    water: 0x7fa9e6, waterDeep: 0x3f5fae, foam: 0xffffff,
    far: 0xc99ac6, mid: 0x8f86c9, near: 0x5a5f9f, propA: 0x2f6f6a, propB: 0xffe9d6,
    lamp: 0xffcf8a, cloud: 0xffd3d9, cloudShade: 0xc98ab6, stars: 0.25,
  },
  // Night: deep blue, warm windows, a big moon.
  city: {
    skyTop: 0x0b1036, skyMid: 0x1d2a6e, skyHorizon: 0x5a3f8f,
    sun: 0xe9f0ff, sunHeight: 42, sunSize: 1.1,
    light: 0x9fb4ff, lightStrength: 1.5, fillSky: 0x4f63c9, fillGround: 0x6a4a9a, fillStrength: 1.35,
    haze: 0x2c2f7a, rim: 0x9fd0ff,
    ground: 0x2f3a6e, groundDark: 0x1f2752, groundAccent: 0x4a5fae,
    water: 0x23408f, waterDeep: 0x121f5a, foam: 0x9fc3ff,
    far: 0x33408f, mid: 0x252f6e, near: 0x1a214f, propA: 0xff7f6a, propB: 0x7fe0ff,
    lamp: 0xffd98a, cloud: 0x4a57a9, cloudShade: 0x2a3276, stars: 0.8,
  },
  // Before dawn: starry indigo with a green-teal aurora and a first glow on the horizon.
  spaceport: {
    skyTop: 0x060a2a, skyMid: 0x172a6a, skyHorizon: 0xf29a7a,
    sun: 0xfff0e0, sunHeight: 30, sunSize: 0.9,
    light: 0xb9c9ff, lightStrength: 1.7, fillSky: 0x5a7fe0, fillGround: 0x9a6a8a, fillStrength: 1.35,
    haze: 0x3a3f8a, rim: 0x9fffe0,
    ground: 0x3a4a7a, groundDark: 0x2a355e, groundAccent: 0xf2c14a,
    water: 0x2a4f9a, waterDeep: 0x14275e, foam: 0xa9e0ff,
    far: 0x3f4f9a, mid: 0x2f3a7a, near: 0x20295a, propA: 0xff8a4a, propB: 0xe9f0ff,
    lamp: 0x7fffd9, cloud: 0x53609f, cloudShade: 0x2f3a7a, stars: 1,
  },
};

/** Colours reserved for what the player must always be able to see. */
export const ACCENT = {
  coin: 0xffc533,
  coinLight: 0xfff0a0,
  coinDark: 0xe08a12,
  fuel: 0xff5a4a,
  fuelLight: 0xffa08a,
  fuelBand: 0xfff3dd,
  ring: 0xfff2b0,
  ringGlow: 0xff9a3c,
  flame: 0xffb23c,
  flameCore: 0xfff6d0,
  metal: 0xc9d3e6,
  metalDark: 0x7f8aa6,
  dark: 0x2b3050,
  glass: 0x8fe6ff,
  white: 0xfff8ec,
  wood: 0xc98a4e,
  woodDark: 0x8a5a36,
  rope: 0xe9d3a0,
} as const;

/** Each rocket body has its own warm paint: main, second colour and trim. */
export const BODY_PAINT: Record<BodyId, { main: number; second: number; trim: number }> = {
  tincan: { main: 0xf2583e, second: 0xfff3dd, trim: 0xffc533 },
  kite: { main: 0xffb52e, second: 0xfff8ec, trim: 0xf2583e },
  dart: { main: 0xf23e6a, second: 0x2b3050, trim: 0xffd166 },
  pebble: { main: 0xff8a3c, second: 0xfff3dd, trim: 0x7a4a2e },
  anvil: { main: 0xd9483a, second: 0xc9d3e6, trim: 0xffc533 },
  comet: { main: 0x4fb2ff, second: 0xfff8ec, trim: 0xff7a4d },
  shuttle: { main: 0xfff3dd, second: 0x2b3050, trim: 0xff5a4a },
};

const KEYS = Object.keys(PALETTES.meadows) as (keyof RegionPalette)[];
const NUMERIC: ReadonlySet<keyof RegionPalette> = new Set(['sunHeight', 'sunSize', 'lightStrength', 'fillStrength', 'stars']);
const ca = new THREE.Color();
const cb = new THREE.Color();

/** A palette between two regions (t = 0: a, t = 1: b). */
export function mixPalettes(a: RegionPalette, b: RegionPalette, t: number, out: RegionPalette = { ...a }): RegionPalette {
  for (const k of KEYS) {
    if (NUMERIC.has(k)) out[k] = a[k] + (b[k] - a[k]) * t;
    else out[k] = ca.setHex(a[k]).lerp(cb.setHex(b[k]), t).getHex();
  }
  return out;
}

/** Regions fade into each other over this many metres on each side of a border. */
export const BLEND_HALF = 120;

/** Which two regions meet near x and how far across the fade x is. */
export function regionBlend(world: World, x: number): { a: RegionId; b: RegionId; t: number } {
  const span = world.regionAt(x);
  if (x - span.start < BLEND_HALF && span.start > 0) {
    const prev = world.regionAt(span.start - 1).id;
    return { a: prev, b: span.id, t: smoothstep(-BLEND_HALF, BLEND_HALF, x - span.start) };
  }
  if (span.end - x < BLEND_HALF) {
    const next = world.regionAt(span.end + 1).id;
    return { a: span.id, b: next, t: smoothstep(-BLEND_HALF, BLEND_HALF, x - span.end) };
  }
  return { a: span.id, b: span.id, t: 0 };
}

/** The palette at x, faded across region borders. Reuses `out` when given. */
export function paletteAt(world: World, x: number, out?: RegionPalette): RegionPalette {
  const { a, b, t } = regionBlend(world, x);
  if (a === b || t <= 0) return out ? Object.assign(out, PALETTES[a]) : PALETTES[a];
  return mixPalettes(PALETTES[a], PALETTES[b], clamp01(t), out);
}

/** A colour of the palette at x as a THREE.Color (for baking into scenery vertices). */
export function colorAt(world: World, x: number, key: Exclude<keyof RegionPalette, 'sunHeight' | 'sunSize' | 'lightStrength' | 'fillStrength' | 'stars'>, out = new THREE.Color()): THREE.Color {
  const { a, b, t } = regionBlend(world, x);
  out.setHex(PALETTES[a][key]);
  if (a !== b && t > 0) out.lerp(cb.setHex(PALETTES[b][key]), t);
  return out;
}
