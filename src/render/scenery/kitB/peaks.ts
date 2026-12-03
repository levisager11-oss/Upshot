/**
 * Big faceted mountains: a ring-built cone pushed around by seeded noise, cut into flat faces.
 * Each face is painted by where it points: pink sunset light on the faces toward the low sun,
 * blue-violet shade on the others, snow above a ragged snow line. One peak is about 100 triangles.
 */
import * as THREE from 'three';
import type { Rng } from '../../../core/math';
import type { Batch } from './batch';

export interface PeakColors {
  rockLit: THREE.Color;
  rockShade: THREE.Color;
  snowLit: THREE.Color;
  snowShade: THREE.Color;
  /** Colour at the foot (forest, haze). */
  foot: THREE.Color;
}

/** Where the low sunset sun is (from the sky: behind the camera on the -x side, low). */
export const SUN_DIR = new THREE.Vector3(-0.72, 0.38, 0.58).normalize();

const ring: THREE.Vector3[][] = [];
const a = new THREE.Vector3();
const b = new THREE.Vector3();
const c = new THREE.Vector3();
const n = new THREE.Vector3();
const col = new THREE.Color();
const tmp = new THREE.Color();

export interface PeakOptions {
  /** 0..1 where the snow starts (share of the height). */
  snow?: number;
  /** Around-segments (default 9). */
  segments?: number;
  /** Flatten the side toward the camera (z scale). */
  depth?: number;
  /** A shoulder: cut the top off at this share of the height (for a station on top). */
  flatTop?: number;
}

/**
 * Adds a peak standing at (x, y, z) with base radius r and height h to the batch.
 * Returns the y of its summit.
 */
export function peak(batch: Batch, rng: Rng, x: number, y: number, z: number, r: number, h: number, colors: PeakColors, opt: PeakOptions = {}): number {
  const seg = opt.segments ?? 9;
  const depth = opt.depth ?? 0.75;
  const snow = opt.snow ?? 0.55;
  const levels = [0, 0.24, 0.48, 0.7, 0.86];
  const flat = opt.flatTop ?? 0;
  ring.length = 0;
  const lean = rng.range(-0.18, 0.18) * r;
  for (let k = 0; k < levels.length; k++) {
    const t = flat ? Math.min(levels[k]!, flat) : levels[k]!;
    const row: THREE.Vector3[] = [];
    for (let i = 0; i < seg; i++) {
      const ang = (i / seg) * Math.PI * 2 + rng.range(-0.22, 0.22);
      const rr = r * Math.pow(1 - t, 1.05) * rng.range(0.72, 1.22) * (k === 0 ? 1.05 : 1);
      const yy = k === 0 ? -h * 0.06 : h * t * rng.range(0.88, 1.1);
      row.push(new THREE.Vector3(x + Math.cos(ang) * rr + lean * t, y + yy, z + Math.sin(ang) * rr * depth));
    }
    ring.push(row);
  }
  const topY = flat ? y + h * flat : y + h;
  const top = new THREE.Vector3(x + lean + rng.range(-0.06, 0.06) * r, topY, z + rng.range(-0.05, 0.05) * r * depth);
  const snowAt = (yy: number, ang: number): boolean => (yy - y) / h > snow + Math.sin(ang * 3 + x * 0.01) * 0.08 + Math.sin(ang * 7 + z * 0.01) * 0.04;
  const paintFace = (p: THREE.Vector3, q: THREE.Vector3, s: THREE.Vector3): void => {
    n.subVectors(s, q).cross(a.subVectors(p, q)).normalize();
    const cy = (p.y + q.y + s.y) / 3;
    const ang = Math.atan2(n.z, n.x);
    const lit = THREE.MathUtils.smoothstep(n.dot(SUN_DIR), -0.15, 0.45);
    const t = THREE.MathUtils.clamp((cy - y) / h, 0, 1);
    if (snowAt(cy, ang) && n.y > 0.12) {
      col.copy(colors.snowShade).lerp(colors.snowLit, lit);
    } else {
      col.copy(colors.rockShade).lerp(colors.rockLit, lit * 0.85);
      // The foot sinks into forest or haze.
      col.lerp(colors.foot, (1 - THREE.MathUtils.smoothstep(t, 0.0, 0.35)) * 0.7);
    }
    // A touch lighter toward the top, so the silhouette glows against the sky.
    col.lerp(tmp.set(0xffffff), t * t * 0.06);
    batch.tri(p.x, p.y, p.z, q.x, q.y, q.z, s.x, s.y, s.z, n.x, n.y, n.z, col);
  };
  for (let k = 0; k < ring.length - 1; k++) {
    const lo = ring[k]!;
    const hi = ring[k + 1]!;
    for (let i = 0; i < seg; i++) {
      const i1 = (i + 1) % seg;
      paintFace(lo[i]!, hi[i]!, lo[i1]!);
      paintFace(lo[i1]!, hi[i]!, hi[i1]!);
    }
  }
  const last = ring[ring.length - 1]!;
  if (flat) {
    // A flat shoulder to stand a station on.
    const cx = last.reduce((s2, p) => s2 + p.x, 0) / seg;
    const cz = last.reduce((s2, p) => s2 + p.z, 0) / seg;
    const yTop = last.reduce((s2, p) => Math.max(s2, p.y), 0);
    for (const p of last) p.y = yTop;
    b.set(cx, yTop, cz);
    for (let i = 0; i < seg; i++) paintFace(last[i]!, b, last[(i + 1) % seg]!);
    return yTop;
  }
  for (let i = 0; i < seg; i++) paintFace(last[i]!, top, last[(i + 1) % seg]!);
  void c;
  return topY;
}

/** A ridge: several peaks in a row along x, overlapping into one massif. */
export function massif(batch: Batch, rng: Rng, x0: number, x1: number, y: (x: number) => number, z: number, h: number, colors: PeakColors, opt: PeakOptions & { count: number; zJitter?: number }): void {
  for (let i = 0; i < opt.count; i++) {
    const x = x0 + ((x1 - x0) * (i + rng.range(0.15, 0.85))) / opt.count;
    const hh = h * rng.range(0.6, 1.15);
    const zz = z + rng.range(-1, 1) * (opt.zJitter ?? 0);
    peak(batch, rng, x, y(x), zz, hh * rng.range(0.7, 1.05), hh, colors, opt);
  }
}
