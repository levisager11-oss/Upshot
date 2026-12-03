/**
 * The ground of kit A's regions as one continuous height field. Heights are a pure function of
 * world coordinates (plus the world's own ground and water), so neighbouring chunks meet without
 * a seam, and the three regions of this kit blend into each other across their borders: a meadow
 * slides into the sea, the sea washes up on desert sand.
 *
 * Rules kept here:
 * - |z| < 15: exactly the world's ground height on land, below the water level (0) on water.
 * - Next to a region this kit does not build, the relief fades out so the ground meets it flat.
 */
import type { World } from '../../../core/contracts';
import { smoothstep } from '../../../core/math';
import type { RegionId, RegionSpan } from '../../../core/types';
import { BLEND_HALF } from '../../style';
import { fbm2, hashN, noise1, noise2, sstep } from './noise';

export type MyRegion = 'meadows' | 'coast' | 'desert';
const MINE: ReadonlySet<RegionId> = new Set(['meadows', 'coast', 'desert']);

export interface Comp {
  id: RegionId;
  span: RegionSpan;
  w: number;
  mine: boolean;
  seed: number;
}

export interface Column {
  x: number;
  land: boolean;
  /** Ground height on land, 0 on water. */
  G: number;
  /** Smoothed ground height (for the far relief to sit on). */
  Gs: number;
  /** Distance (m) to the nearest change between land and water along x, up to 60. */
  d: number;
  comps: Comp[];
  /** Relief multiplier: 0 at a border with a foreign region. */
  reliefScale: number;
  /** Wetness of the corridor (0 land, 0.35..1 water). */
  cw: number;
  /** Half-width of the pond, inlet or island that the corridor's surface makes. */
  W: number;
  /** Height under the corridor. */
  core: number;
}

export interface Sample {
  h: number;
  wet: number;
}

/** Islands and headlands of a coast span (pure function of the span). */
export interface Isle {
  x: number;
  z: number;
  r: number;
  height: number;
}

const isleCache = new Map<string, Isle[]>();

let lastSpan: RegionSpan | null = null;
let lastList: Isle[] = [];

export function coastIsles(span: RegionSpan): Isle[] {
  if (span === lastSpan) return lastList;
  const key = `${span.start}:${span.lap}`;
  const hit = isleCache.get(key);
  if (hit) {
    lastSpan = span;
    lastList = hit;
  }
  if (hit) return hit;
  const list: Isle[] = [];
  const seed = 31 + span.lap * 7;
  // Landmark: the lighthouse headland.
  list.push({ x: span.start + 600, z: -175, r: 48, height: 9 });
  const cells = Math.ceil((span.end - span.start) / 240);
  for (let c = 0; c < cells; c++) {
    const n = hashN(c, 1, seed) < 0.55 ? 1 : 2;
    for (let k = 0; k < n; k++) {
      const hx = hashN(c, 10 + k, seed);
      const hz = hashN(c, 20 + k, seed);
      const hr = hashN(c, 30 + k, seed);
      const x = span.start + 350 + c * 240 + hx * 240;
      if (x > span.end - 380) continue;
      const z = -(330 + Math.pow(hz, 0.8) * 1250);
      const r = (40 + hr * 90) * (1 + -z / 1100);
      if (Math.abs(x - (span.start + 600)) < 200 && z > -500) continue;
      list.push({ x, z, r: Math.min(r, -z - 200), height: 6 + hr * 26 + (-z / 1500) * 30 });
    }
  }
  if (isleCache.size > 40) isleCache.clear();
  isleCache.set(key, list);
  lastSpan = span;
  lastList = list;
  return list;
}

/** 0..1 how much (x, z) is on an island of this coast span. */
const ISLE = { v: 0, height: 0 };
function isleValue(span: RegionSpan, x: number, z: number): { v: number; height: number } {
  let best = 0;
  let height = 0;
  for (const i of coastIsles(span)) {
    const dx = (x - i.x) / i.r;
    if (dx > 1.6 || dx < -1.6) continue;
    const dz = (z - i.z) / (i.r * 0.75);
    const wob = 1 + 0.18 * noise2(x / 40, z / 40, 5);
    const v = 1 - (dx * dx + dz * dz) / (wob * wob);
    if (v > best) {
      best = v;
      height = i.height;
    }
  }
  ISLE.v = best;
  ISLE.height = height;
  return ISLE;
}

/** Background wetness of a region: 1 = open water, 0 = land. */
function background(c: Comp, x: number, z: number): number {
  if (c.id !== 'coast') return 0;
  const u = x - c.span.start;
  const ue = c.span.end - x;
  const nb = 25 * noise1(x / 70, c.seed);
  const zb = -45 - 1.3 * Math.max(u, 0) + nb;
  const zbe = -45 - 1.3 * Math.max(ue, 0) + nb;
  const zf = 48 + 4 * Math.max(u, 0);
  const zfe = 48 + 4 * Math.max(ue, 0);
  let land = Math.max(sstep(0, 24, zb - z), sstep(0, 24, zbe - z), sstep(0, 24, z - zf), sstep(0, 24, z - zfe));
  if (land < 1) land = Math.max(land, sstep(0, 0.22, isleValue(c.span, x, z).v));
  return 1 - land;
}

/** Land relief of a region above the base height (m). */
function relief(c: Comp, x: number, z: number): number {
  const a = Math.abs(z);
  const s = c.seed;
  if (c.id === 'meadows') {
    if (z > 0) return (1.8 * sstep(20, 110, z) + 7 * sstep(160, 460, z)) * (0.5 + 0.5 * noise2(x / 90, z / 90, s));
    const amp = 2.6 * sstep(20, 140, a) + 18 * sstep(140, 600, a) + 50 * sstep(600, 1400, a) + 45 * sstep(1400, 2400, a);
    const n = 0.5 + 0.5 * fbm2(x / 230, z / 200, s);
    const ridge = 70 * sstep(1500, 2300, a) * (0.5 + 0.5 * noise1(x / 420, s + 3));
    return amp * (0.12 + 0.88 * n) + ridge;
  }
  if (c.id === 'coast') {
    let h = 0;
    const iv = isleValue(c.span, x, z);
    if (iv.v > 0) h = Math.max(h, iv.height * Math.pow(Math.min(iv.v, 1), 1.4) + 1.2 * sstep(0, 0.2, iv.v));
    // Beaches rise into dunes and low green hills away from the water.
    const u = Math.min(Math.max(x - c.span.start, 0), Math.max(c.span.end - x, 0));
    const zb = -45 - 1.3 * u;
    const inland = Math.max(0, zb - z);
    h += (1.2 + 1.2 * noise2(x / 22, z / 22, s)) * sstep(0, 25, inland) + 30 * sstep(150, 900, inland) * (0.5 + 0.5 * fbm2(x / 260, z / 220, s));
    if (z > 0) h += 1.5 * sstep(0, 40, z - (48 + 4 * u)) * (0.5 + 0.5 * noise2(x / 25, z / 25, s));
    return h;
  }
  // desert
  if (z > 0) return (2.2 * sstep(20, 90, z) + 5 * sstep(150, 450, z)) * (0.5 + 0.5 * noise2(x / 50, z / 40, s));
  const dunes = 4.2 * sstep(20, 90, a) * (0.5 + 0.5 * noise2(x / 46, z / 30, s)) * (1 - sstep(300, 700, a));
  const mid = 7 * sstep(120, 400, a) * (0.5 + 0.5 * noise2(x / 140, z / 120, s + 1));
  const far = 42 * sstep(600, 1500, a) * (0.4 + 0.6 * (0.5 + 0.5 * fbm2(x / 300, z / 260, s + 2)));
  const ridge = 80 * sstep(1500, 2300, a) * (0.5 + 0.5 * noise1(x / 380, s + 3));
  return dunes + mid + far + ridge - riverbed(c, x, z) * 2.4;
}

/** 0..1: how much (x, z) lies in a dry riverbed (desert). Riverbeds run from the far back toward the plane. */
export function riverbed(c: Comp, x: number, z: number): number {
  if (c.id !== 'desert' || z > -34) return 0;
  const cell = Math.floor((x - c.span.start) / 560);
  let best = 0;
  for (let k = cell - 1; k <= cell + 1; k++) {
    if (hashN(k, 3, c.seed) < 0.3) continue;
    const bx = c.span.start + k * 560 + 120 + hashN(k, 4, c.seed) * 320;
    const cx = bx + 90 * noise1(-z / 160, c.seed + k) + 0.35 * z * (hashN(k, 5, c.seed) - 0.5);
    const width = 7 + Math.min(-z, 900) / 900 * 16;
    const v = 1 - sstep(width * 0.4, width, Math.abs(x - cx));
    if (v > best) best = v;
  }
  return best * sstep(34, 70, -z);
}

export interface Field {
  world: World;
  col(x: number): Column;
  /** Height and wetness at (x, z) for a column made with col(x). */
  at(c: Column, z: number, out?: Sample): Sample;
  /** Shortcut: height at (x, z). */
  height(x: number, z: number): number;
  /** Height and wetness anywhere (interpolated between ground columns, which are 6 m apart). */
  sample(x: number, z: number, out?: Sample): Sample;
}

function compsAt(world: World, x: number): Comp[] {
  const span = world.regionAt(x);
  const mk = (s: RegionSpan, w: number): Comp => ({ id: s.id, span: s, w, mine: MINE.has(s.id), seed: s.lap * 13 + s.index * 3 });
  if (x - span.start < BLEND_HALF && span.start > 0) {
    const prev = world.regionAt(span.start - 1);
    const t = smoothstep(-BLEND_HALF, BLEND_HALF, x - span.start);
    return [mk(prev, 1 - t), mk(span, t)];
  }
  if (span.end - x < BLEND_HALF) {
    const next = world.regionAt(span.end + 1);
    const t = smoothstep(-BLEND_HALF, BLEND_HALF, x - span.end);
    return [mk(span, 1 - t), mk(next, t)];
  }
  return [mk(span, 1)];
}

const STEP = 2;

/** The field for the stretch x0..x1 (columns outside still work, a little slower). */
export function makeField(world: World, x0: number, x1: number): Field {
  const sx0 = Math.floor((x0 - 80) / STEP) * STEP;
  const n = Math.ceil((x1 + 80 - sx0) / STEP) + 1;
  const wetS = new Uint8Array(n);
  for (let i = 0; i < n; i++) wetS[i] = world.surfaceAt(sx0 + i * STEP) === 'water' ? 1 : 0;
  const surf = (x: number): number => {
    const i = Math.round((x - sx0) / STEP);
    if (i >= 0 && i < n) return wetS[i]!;
    return world.surfaceAt(Math.round(x / STEP) * STEP) === 'water' ? 1 : 0;
  };
  const cache = new Map<number, Column>();
  const ground = (x: number): number => (world.surfaceAt(x) === 'water' ? 0 : world.groundHeight(x));

  const col = (x: number): Column => {
    const hit = cache.get(x);
    if (hit) return hit;
    const xs = Math.round(x / STEP) * STEP;
    const kind = surf(xs);
    let d = 60;
    for (let k = 1; k <= 30; k++) {
      if (surf(xs + k * STEP) !== kind || surf(xs - k * STEP) !== kind) {
        d = k * STEP - STEP / 2;
        break;
      }
    }
    const land = world.surfaceAt(x) !== 'water';
    const G = land ? world.groundHeight(x) : 0;
    let gs = 0;
    for (let k = -4; k <= 4; k++) gs += ground(x + k * 16);
    const comps = compsAt(world, x);
    let wF = 0;
    let bg0 = 0;
    for (const c of comps) {
      if (!c.mine) wF += c.w;
      else bg0 += c.w * background(c, x, 0);
    }
    const cw = land ? 0 : 0.35 + 0.65 * sstep(0, 10, d);
    const W = (30 + 1.5 * Math.min(d, 60)) * (1 + 0.22 * noise1(x / 50, 11));
    const depth = 3.5 + 3 * bg0;
    const core = land ? G : -(0.25 + depth * sstep(0, 25, d));
    const c: Column = { x, land, G, Gs: gs / 9, d, comps, reliefScale: Math.max(0, 1 - wF * 2), cw, W, core };
    if (cache.size > 4000) cache.clear();
    cache.set(x, c);
    return c;
  };

  const tmp: Sample = { h: 0, wet: 0 };
  const at = (c: Column, z: number, out: Sample = { h: 0, wet: 0 }): Sample => {
    const a = Math.abs(z);
    if (a <= 15) {
      out.h = c.core;
      out.wet = c.cw;
      return out;
    }
    const base = c.G + (c.Gs - c.G) * sstep(15, 200, a);
    let rel = 0;
    let bg = 0;
    for (const comp of c.comps) {
      if (!comp.mine || comp.w <= 0) continue;
      rel += comp.w * relief(comp, c.x, z);
      bg += comp.w * background(comp, c.x, z);
    }
    rel *= c.reliefScale * sstep(15, 60, a);
    const f = a <= c.W - 14 ? 1 : 1 - sstep(c.W - 14, c.W, a);
    const wet = bg + (c.cw - bg) * f;
    const L = Math.max(base + rel, 0.35);
    const S = -(0.5 + (2.5 + 5 * (0.5 + 0.5 * noise2(c.x / 160, z / 140, 9))) * sstep(0.45, 1, wet));
    let h = L + (S - L) * wet;
    let w = wet;
    if (a < 30) {
      const k = sstep(15, 30, a);
      h = c.core + (h - c.core) * k;
      w = c.cw + (wet - c.cw) * k;
    }
    out.h = h;
    out.wet = w;
    return out;
  };

  const tmpB: Sample = { h: 0, wet: 0 };
  /** Height and wetness at any (x, z), from the two nearest cached grid columns. */
  const sample = (x: number, z: number, out: Sample = { h: 0, wet: 0 }): Sample => {
    const g = Math.floor(x / 6) * 6;
    const t = (x - g) / 6;
    at(col(g), z, out);
    if (t < 1e-6) return out;
    at(col(g + 6), z, tmpB);
    out.h += (tmpB.h - out.h) * t;
    out.wet += (tmpB.wet - out.wet) * t;
    return out;
  };
  return {
    world,
    col,
    at,
    height: (x, z) => sample(x, z, tmp).h,
    sample,
  };
}

/** Relief and riverbed lookups for colouring. */
export { relief as reliefOf, background as backgroundOf };
