/**
 * Big cartoon mountains: sharp ridges running down from the summit with round gullies between
 * them, painted rock below and a thick cap of snow above whose edge hangs down in tongues. The
 * sun does the rest (coloured toon light), so a peak has a pink side and a blue one.
 */
import * as THREE from 'three';
import type { Rng } from '../../../core/math';
import type { Batch } from './batch';

export interface PeakColors {
  rock: THREE.Color;
  snow: THREE.Color;
  /** Colour at the foot (forest, haze). */
  foot: THREE.Color;
}

export interface PeakOptions {
  /** 0..1 where the snow starts (share of the height); 1 or more: none. */
  snow?: number;
  /** Around-segments (default 34). */
  segments?: number;
  /** Flatten the side toward the camera (z scale). */
  depth?: number;
  /** A shoulder: cut the top off at this share of the height (for a station on top). */
  flatTop?: number;
}

const TAU = Math.PI * 2;
const col = new THREE.Color();

/** A ring mesh with smooth normals; ring k holds seg points. */
function rings(rows: THREE.Vector3[][], paint: (row: number, p: THREE.Vector3, out: THREE.Color) => void, surf: number): THREE.BufferGeometry {
  const seg = rows[0]!.length;
  const pos: number[] = [];
  const c: number[] = [];
  const idx: number[] = [];
  rows.forEach((r, k) => {
    for (const p of r) {
      pos.push(p.x, p.y, p.z);
      paint(k, p, col);
      c.push(col.r, col.g, col.b);
    }
    if (k > 0) for (let i = 0; i < seg; i++) {
      const a = (k - 1) * seg + i;
      const b = (k - 1) * seg + ((i + 1) % seg);
      idx.push(a, a + seg, b, b, a + seg, b + seg);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  g.setAttribute('surf', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3).fill(surf), 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/**
 * Adds a peak standing at (x, y, z) with base radius r and height h to the batch.
 * Returns the y of its summit.
 */
export function peak(batch: Batch, rng: Rng, x: number, y: number, z: number, r: number, h: number, colors: PeakColors, opt: PeakOptions = {}): number {
  const seg = opt.segments ?? 34;
  const depth = opt.depth ?? 0.75;
  const snow = opt.snow ?? 0.55;
  const flat = opt.flatTop ?? 1;
  const n1 = rng.int(4, 6);
  const f1 = rng.range(0, TAU);
  const f2 = rng.range(0, TAU);
  const f3 = rng.range(0, TAU);
  const twist = rng.range(-0.35, 0.35);
  const leanX = rng.range(-0.16, 0.16) * r;
  const wide = rng.range(0, TAU);
  // 1 on a ridge's crest, 0 in the gully.
  const crest = (a: number): number => {
    const k = 1 - Math.abs(Math.sin(a * n1 * 0.5 + f1 + 0.35 * Math.sin(a * 2 + f2)));
    return k * k * 0.7 + k * 0.3;
  };
  const small = (a: number): number => 1 - Math.abs(Math.sin(a * (n1 + 1.5) + f3 + Math.sin(a * 3 + f1) * 0.5));
  const at = (a: number, t: number, lift: number): THREE.Vector3 => {
    const b = a + twist * t;
    const steps = 0.03 * Math.sin(t * 21 + f2 + Math.sin(a * 3) * 1.6) * (1 - t);
    let rr = Math.pow(Math.max(0, 1 - t), 1.18) * (0.72 + 0.5 * crest(b) + 0.16 * (1 - t) * small(b) + 0.14 * Math.sin(a + wide)) + steps;
    rr = rr * r + lift;
    return new THREE.Vector3(x + Math.cos(a) * rr + leanX * t, y + h * t, z + Math.sin(a) * rr * depth);
  };
  const angles = Array.from({ length: seg }, (_, i) => (i / seg) * TAU);
  const row = (t: number | ((a: number, i: number) => number), lift = 0): THREE.Vector3[] => angles.map((a, i) => at(a, typeof t === 'number' ? t : t(a, i), lift));

  // The rock, from under the ground to the top.
  const levels = [-0.06, 0.05, 0.16, 0.28, 0.4, 0.52, 0.64, 0.76, 0.88, 0.97, 1];
  const rows = levels.filter((t) => t < flat).map((t) => row(t));
  rows.push(row(Math.min(1, flat)));
  const topY = y + h * Math.min(1, flat);
  if (flat < 1) rows.push(row(flat).map((p) => new THREE.Vector3(x + leanX * flat, topY, z).lerp(p, 0.001)));
  batch.raw(flatten(rings(rows, (_k, p, out) => {
    const t = THREE.MathUtils.clamp((p.y - y) / h, 0, 1);
    out.copy(colors.rock).lerp(colors.foot, (1 - THREE.MathUtils.smoothstep(t, 0.02, 0.3)) * 0.8);
  }, 9.3)));

  // The snow: its edge runs in tongues down the gullies and leaves the crests bare.
  if (snow < 1) {
    const edge = (a: number, i: number): number => {
      const b = a + twist * snow;
      const e = snow + 0.2 * (crest(b) - 0.35) + (i % 2 ? 0.035 : -0.035) + 0.04 * Math.sin(a * 5 + f3);
      return THREE.MathUtils.clamp(e, 0.08, Math.min(0.94, flat - 0.03));
    };
    const thick = r * 0.022;
    const caps: THREE.Vector3[][] = [row(edge, -thick * 0.3), row((a, i) => edge(a, i) + 0.004, thick)];
    for (const k of [0.12, 0.3, 0.52, 0.76]) caps.push(row((a, i) => { const e = edge(a, i); return e + (Math.min(flat, 0.985) - e) * k; }, thick));
    caps.push(row(Math.min(flat, 0.985), thick * 0.9));
    if (flat < 1) {
      caps.push(row(flat, thick * 0.8).map((p) => p.setY(topY + thick * 0.7)));
      caps.push(row(flat).map((p) => new THREE.Vector3(x + leanX * flat, topY + thick * 0.8, z).lerp(p, 0.001)));
    } else caps.push(row(1).map((p) => p.setY(y + h + thick)));
    batch.raw(flatten(rings(caps, (_k, _p, out) => out.copy(colors.snow), 8.4)));
  }
  return topY;
}

/** Without an index, as the batches want it. */
function flatten(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const f = g.toNonIndexed();
  g.dispose();
  return f;
}
