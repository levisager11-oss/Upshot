/**
 * Coordinate noise for kit A's scenery. Everything that must line up across chunk seams (ground
 * height, field patterns, shorelines) is a pure function of world coordinates, never of the
 * chunk's random numbers.
 */

/** A number 0..1 from integer coordinates and a seed. */
export function hashN(a: number, b: number, seed = 0): number {
  let h = Math.imul((a | 0) ^ 0x27d4eb2d, 0x9e3779b1) ^ Math.imul((b | 0) + seed * 0x632be5ab, 0x85ebca6b);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  h = Math.imul(h, 0x297a2d39);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

const fade = (t: number): number => t * t * (3 - 2 * t);

/** Smooth value noise in 1D, -1..1. */
export function noise1(x: number, seed = 0): number {
  const i = Math.floor(x);
  const f = fade(x - i);
  const a = hashN(i, 0, seed);
  const b = hashN(i + 1, 0, seed);
  return (a + (b - a) * f) * 2 - 1;
}

/** Smooth value noise in 2D, -1..1. */
export function noise2(x: number, y: number, seed = 0): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = fade(x - ix);
  const fy = fade(y - iy);
  const a = hashN(ix, iy, seed);
  const b = hashN(ix + 1, iy, seed);
  const c = hashN(ix, iy + 1, seed);
  const d = hashN(ix + 1, iy + 1, seed);
  const top = a + (b - a) * fx;
  const bottom = c + (d - c) * fx;
  return (top + (bottom - top) * fy) * 2 - 1;
}

/** Three octaves of 2D noise, about -1..1. */
export function fbm2(x: number, y: number, seed = 0): number {
  return noise2(x, y, seed) * 0.6 + noise2(x * 2.03 + 17.1, y * 2.03 - 5.3, seed + 1) * 0.28 + noise2(x * 4.1 - 3.7, y * 4.1 + 9.2, seed + 2) * 0.12;
}

export function sstep(a: number, b: number, v: number): number {
  const t = v <= a ? 0 : v >= b ? 1 : (v - a) / (b - a);
  return t * t * (3 - 2 * t);
}
