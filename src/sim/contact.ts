/**
 * Ground contact for the flight physics, and the small bit of maths flight.ts and this file share.
 *
 * Determinism: Math.sin, Math.cos, Math.atan2, Math.exp, Math.hypot and Math.pow are only
 * approximated by the JavaScript spec, so two browsers may give different last bits and two
 * devices could fly the same inputs to different distances. The simulation therefore uses the
 * polynomial versions below, built only from + − × ÷, Math.sqrt, Math.round and Math.abs, which
 * IEEE 754 makes exact on every device.
 */
import type { Terrain } from '../core/contracts';
import type { RocketStats, SurfaceKind } from '../core/types';
import {
  SKIP_BOUNCE_MIN,
  SKIP_BOUNCE_SHARE,
  SKIP_FADE,
  SKIP_MIN_SPEED,
  SLIDE_KEEP,
  SLOPE_PROBE,
  TUMBLE_KEEP,
  TUMBLE_MIN_SPEED,
} from '../data/tuning';

/* ───────────── Deterministic maths ───────────── */

const PI = 3.141592653589793;
const HALF_PI = PI / 2;
const TWO_PI = PI * 2;
const SQRT3 = 1.7320508075688772;
const TAN_PI_12 = 0.2679491924311227;

/** sin(x), accurate to about 1e-9, identical on every device. */
export function dsin(x: number): number {
  let r = x - TWO_PI * Math.round(x / TWO_PI);
  if (r > HALF_PI) r = PI - r;
  else if (r < -HALF_PI) r = -PI - r;
  const r2 = r * r;
  return r * (1 + r2 * (-1 / 6 + r2 * (1 / 120 + r2 * (-1 / 5040 + r2 * (1 / 362880 + r2 * (-1 / 39916800 + r2 / 6227020800))))));
}

export function dcos(x: number): number {
  return dsin(x + HALF_PI);
}

/** atan(x), accurate to about 1e-10, identical on every device. */
export function datan(x: number): number {
  if (x !== x) return x;
  const neg = x < 0;
  let a = neg ? -x : x;
  let base = 0;
  let invert = false;
  if (a > 1) {
    a = 1 / a;
    invert = true;
  }
  if (a > TAN_PI_12) {
    a = (a * SQRT3 - 1) / (SQRT3 + a);
    base = PI / 6;
  }
  const a2 = a * a;
  let r = base + a * (1 + a2 * (-1 / 3 + a2 * (1 / 5 + a2 * (-1 / 7 + a2 * (1 / 9 + a2 * (-1 / 11 + a2 * (1 / 13 - a2 / 15)))))));
  if (invert) r = HALF_PI - r;
  return neg ? -r : r;
}

/** atan2(y, x) in (−π, π], identical on every device. */
export function datan2(y: number, x: number): number {
  if (x > 0) return datan(y / x);
  if (x < 0) return y >= 0 ? datan(y / x) + PI : datan(y / x) - PI;
  return y > 0 ? HALF_PI : y < 0 ? -HALF_PI : 0;
}

/**
 * base^e for base > 0 and e ≥ 0, identical on every device: whole powers by multiplying, the
 * rest by repeated square roots over the exponent's first 12 binary digits (error below 0.05 %
 * for bases between 0.05 and 20).
 */
export function dpow(base: number, e: number): number {
  if (!(base > 0)) return 0;
  let result = 1;
  let whole = Math.floor(e);
  let frac = e - whole;
  for (; whole > 0; whole--) result *= base;
  let root = base;
  for (let i = 0; i < 12 && frac > 0; i++) {
    root = Math.sqrt(root);
    frac *= 2;
    if (frac >= 1) {
      result *= root;
      frac -= 1;
    }
  }
  return result;
}

/** Shortest signed difference between two angles, in (−π, π]. */
export function dangleDiff(from: number, to: number): number {
  let d = to - from;
  d -= TWO_PI * Math.round(d / TWO_PI);
  return d <= -PI ? d + TWO_PI : d;
}

/* ───────────── Ground ───────────── */

/** Angle of the ground at x (rad, positive = rising ahead). */
export function groundSlope(terrain: Terrain, x: number): number {
  const dh = terrain.groundHeight(x + SLOPE_PROBE) - terrain.groundHeight(x - SLOPE_PROBE);
  return datan(dh / (2 * SLOPE_PROBE));
}

export type TouchdownKind = 'skip' | 'tumble' | 'slide';

/** What a touchdown did. The velocity is written back into the given object. */
export interface Touchdown {
  kind: TouchdownKind;
  /** Angle between the flight path and the ground at impact (rad, 0 = grazing). */
  impact: number;
  /** Speed at impact (m/s). */
  speed: number;
  surface: SurfaceKind;
}

export interface Velocity {
  vx: number;
  vy: number;
}

/**
 * Decides what a touchdown at x does and changes `v` to match:
 * - flat and fast: a skip off the ground, keeping skipKeep (land) or waterKeep (water) of the
 *   speed, each skip a little weaker than the one before (`skipsSoFar`);
 * - steep and fast: a tumble along the ground with what is left of the speed;
 * - anything slower: a slide along the ground.
 */
export function touchdown(v: Velocity, x: number, terrain: Terrain, stats: RocketStats, skipsSoFar: number): Touchdown {
  const slope = groundSlope(terrain, x);
  const tx = dcos(slope);
  const ty = dsin(slope);
  // Normal pointing out of the ground.
  const nx = -ty;
  const ny = tx;
  const vt = v.vx * tx + v.vy * ty;
  const vn = v.vx * nx + v.vy * ny;
  const speed = Math.sqrt(v.vx * v.vx + v.vy * v.vy);
  // Into the ground is vn < 0; moving away (a graze from below) counts as flat.
  const impact = datan2(vn < 0 ? -vn : 0, vt < 0 ? -vt : vt);
  const surface = terrain.surfaceAt(x);
  const dir = vt < 0 ? -1 : 1;

  if (speed >= SKIP_MIN_SPEED && impact <= stats.skipAngle) {
    const fade = fadeAfter(skipsSoFar);
    const keep = (surface === 'water' ? stats.waterKeep : stats.skipKeep) * fade;
    const out = speed * keep;
    let bounce = impact * SKIP_BOUNCE_SHARE;
    const least = SKIP_BOUNCE_MIN * fade;
    if (bounce < least) bounce = least;
    const along = out * dcos(bounce) * dir;
    const up = out * dsin(bounce);
    v.vx = along * tx + up * nx;
    v.vy = along * ty + up * ny;
    return { kind: 'skip', impact, speed, surface };
  }
  const tumble = speed >= TUMBLE_MIN_SPEED;
  const keep = tumble ? TUMBLE_KEEP : SLIDE_KEEP;
  v.vx = vt * keep * tx;
  v.vy = vt * keep * ty;
  return { kind: tumble ? 'tumble' : 'slide', impact, speed, surface };
}

/** SKIP_FADE to the power of the skips so far (each skip a little weaker). */
export function fadeAfter(skips: number): number {
  let f = 1;
  for (let i = 0; i < skips && f > 1e-6; i++) f *= SKIP_FADE;
  return f;
}
