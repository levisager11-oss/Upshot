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
  // Morning: strong clear blue over a peach horizon, everything green and fresh.
  meadows: {
    skyTop: 0x1673e8, skyMid: 0x5fc0fb, skyHorizon: 0xfff0c9,
    sun: 0xfff3c9, sunHeight: 26, sunSize: 1.25,
    light: 0xfff1d0, lightStrength: 2.75, fillSky: 0xb4e0ff, fillGround: 0xa8dc78, fillStrength: 1.35,
    haze: 0xc4e9fb, rim: 0xfff2cf,
    ground: 0x7fd43c, groundDark: 0x38a83f, groundAccent: 0xf3d385,
    water: 0x2fb9ee, waterDeep: 0x1878d6, foam: 0xf4fdff,
    far: 0x86c6ea, mid: 0x57b85a, near: 0x2c9048, propA: 0xe8492f, propB: 0xfff0cf,
    lamp: 0xffe08a, cloud: 0xffffff, cloudShade: 0xb4d5f2, stars: 0,
  },
  // Midday: turquoise and white.
  coast: {
    skyTop: 0x0b6fe6, skyMid: 0x43b8fa, skyHorizon: 0xdcfaff,
    sun: 0xffffff, sunHeight: 58, sunSize: 1,
    light: 0xffffff, lightStrength: 2.8, fillSky: 0xa9e2ff, fillGround: 0x7fdde0, fillStrength: 1.4,
    haze: 0xc2f0fb, rim: 0xffffff,
    ground: 0xffe7a3, groundDark: 0xe9bf6a, groundAccent: 0x79d153,
    water: 0x16c5dc, waterDeep: 0x0d78cc, foam: 0xffffff,
    far: 0x86cdee, mid: 0x4fae8f, near: 0x1f9a72, propA: 0xf4532f, propB: 0xffffff,
    lamp: 0xfff1a8, cloud: 0xffffff, cloudShade: 0xb2d9f5, stars: 0,
  },
  // Golden afternoon: amber light, long warm shadows.
  desert: {
    skyTop: 0x1767d8, skyMid: 0x49b0f2, skyHorizon: 0xfff0cc,
    sun: 0xffeab0, sunHeight: 34, sunSize: 1.5,
    light: 0xffe0a6, lightStrength: 2.75, fillSky: 0xc9dcff, fillGround: 0xf0a060, fillStrength: 1.3,
    haze: 0xf7e0c0, rim: 0xffe6b0,
    ground: 0xf7a94a, groundDark: 0xd9692c, groundAccent: 0xffd684,
    water: 0x22c1c9, waterDeep: 0x138aa8, foam: 0xfff3d6,
    far: 0xeba878, mid: 0xe0713a, near: 0xb8472a, propA: 0x4fa84a, propB: 0xffe6b4,
    lamp: 0xffd27a, cloud: 0xfffaf0, cloudShade: 0xe9c0a4, stars: 0,
  },
  // Late afternoon in the snow: deep clear blue above, a pink glow along the peaks.
  mountains: {
    skyTop: 0x2360e2, skyMid: 0x72b4fb, skyHorizon: 0xffd3dc,
    sun: 0xfff2d0, sunHeight: 24, sunSize: 1.5,
    light: 0xffe9d2, lightStrength: 2.55, fillSky: 0xaecbff, fillGround: 0xd8d4ff, fillStrength: 1.35,
    haze: 0xd3d6fb, rim: 0xffe6da,
    ground: 0xfbfdff, groundDark: 0xa4c6fb, groundAccent: 0x8a8cc8,
    water: 0x7fd0fa, waterDeep: 0x3f8fe0, foam: 0xffffff,
    far: 0x9a9fdc, mid: 0x7f83cc, near: 0x7272bc, propA: 0x2a9a86, propB: 0xfff2de,
    lamp: 0xffd27a, cloud: 0xffffff, cloudShade: 0xbac4f4, stars: 0,
  },
  // The blue hour: a glowing evening sky, warm windows, neon, a big moon.
  city: {
    skyTop: 0x141f7c, skyMid: 0x3550d2, skyHorizon: 0xff9db4,
    sun: 0xf2f5ff, sunHeight: 42, sunSize: 1.1,
    light: 0xdccfff, lightStrength: 1.95, fillSky: 0x8a90ff, fillGround: 0xc080d0, fillStrength: 1.5,
    haze: 0x6d66cc, rim: 0xa9dcff,
    ground: 0x5262b2, groundDark: 0x4a4a92, groundAccent: 0xa79ee2,
    water: 0x2f6fe0, waterDeep: 0x1b3ca4, foam: 0xbfe0ff,
    far: 0x5a63c4, mid: 0x434ea8, near: 0x2e3882, propA: 0xff7f6a, propB: 0x86e8ff,
    lamp: 0xffdc8a, cloud: 0x9092ea, cloudShade: 0x575cbe, stars: 0.65,
  },
  // Sunrise: rose and gold over the launch pads, the last stars and a green aurora above.
  spaceport: {
    skyTop: 0x2f62d8, skyMid: 0x8fa8f8, skyHorizon: 0xffd29c,
    sun: 0xfff2d8, sunHeight: 26, sunSize: 1.3,
    light: 0xffecd2, lightStrength: 2.5, fillSky: 0x9ab4ff, fillGround: 0xe8a0a8, fillStrength: 1.5,
    haze: 0xc8b4ee, rim: 0xffe6c4,
    ground: 0xb4acdc, groundDark: 0x6a6cae, groundAccent: 0xffcf4a,
    water: 0x46a0f0, waterDeep: 0x2a62c8, foam: 0xe4f2ff,
    far: 0x9aa0e4, mid: 0x7580cc, near: 0x4f5aa4, propA: 0xff7a4a, propB: 0xfdf8f4,
    lamp: 0x7fffd9, cloud: 0xffe6dc, cloudShade: 0xb4a4e8, stars: 0.12,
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
