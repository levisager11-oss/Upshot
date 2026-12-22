/**
 * Ground colours of kit A's regions: a quilt of fields in the meadows, sand and dune grass on
 * the coast, banded sand and dry riverbeds in the desert. Each quad of the ground gets one
 * colour (crisp patchwork), taken from the palette at its x so borders blend.
 */
import * as THREE from 'three';
import type { World } from '../../../core/contracts';
import { SURF } from '../../style';
import type { Column, Comp } from './field';
import { riverbed } from './field';
import { hashN, noise2, sstep } from './noise';
import { pal as colorAt } from './pal';

export interface QuadInfo {
  x: number;
  z: number;
  h: number;
  wet: number;
  /** Row index (for crop stripes). */
  row: number;
  /** 0..1 how steep (1 - normal.y). */
  slope: number;
  col: Column;
}

const A = new THREE.Color();
const B = new THREE.Color();
const C = new THREE.Color();
const OUT = new THREE.Color();

const FIELD_BANDS = [-15, -27, -51, -85, -136, -212, -327, -503, -770, -1170, -1750, -3000];
const FRONT_BANDS = [15, 36, 75, 145, 270, 600];
const WIDTHS = [36, 42, 48, 54, 60, 72, 84];

function band(z: number): number {
  if (z >= 0) {
    for (let i = 0; i < FRONT_BANDS.length; i++) if (z < FRONT_BANDS[i]!) return 100 + i;
    return 110;
  }
  for (let i = 0; i < FIELD_BANDS.length; i++) if (z > FIELD_BANDS[i]!) return i;
  return 20;
}

function meadow(world: World, q: QuadInfo, c: Comp, out: THREE.Color): number {
  const { x, z } = q;
  const a = Math.abs(z);
  colorAt(world, x, 'ground', A);
  colorAt(world, x, 'groundDark', B);
  colorAt(world, x, 'groundAccent', C);
  // The farmyard around the catapult: packed earth.
  if (c.span.lap === 0 && c.span.start === 0 && x > -54 && x < 54 && z > -48 && z < 30) {
    const edge = Math.max(Math.abs(x) / 54, z < 0 ? -z / 48 : z / 30);
    if (edge > 0.86) {
      out.copy(A).lerp(B, 0.15);
      return SURF.grass;
    }
    out.copy(C).lerp(colorAt(world, x, 'propA', OUT), 0.1);
    return SURF.dirt;
  }
  if (a < 15) {
    out.copy(A).lerp(B, hashN(Math.floor(x / 30), 0, c.seed) * 0.2);
    return SURF.grass;
  }
  // A farm track behind the plane.
  if (z < -21 && z >= -27) {
    out.copy(C).lerp(B, 0.12);
    return SURF.dirt;
  }
  const b = band(z);
  const w = WIDTHS[Math.floor(hashN(b, 1, c.seed) * WIDTHS.length)]!;
  const off = Math.floor(hashN(b, 2, c.seed) * 8) * 6;
  const cell = Math.floor((x + off) / w);
  const kind = hashN(cell, b, c.seed + 5);
  const vary = hashN(cell, b, c.seed + 9) * 0.9;
  let code: number;
  if (z > 0) {
    out.copy(A).lerp(B, kind < 0.5 ? 0.05 : 0.25);
    code = SURF.grass;
  } else if (kind < 0.34) {
    out.copy(A).lerp(C, hashN(cell, b, 3) * 0.14); // pasture
    code = SURF.grass;
  } else if (kind < 0.5) {
    out.copy(B).lerp(A, 0.35); // lush meadow
    code = SURF.grass;
  } else if (kind < 0.7) {
    out.setHex(0xffc93c).lerp(C, 0.25); // wheat
    code = SURF.wheat;
  } else if (kind < 0.88) {
    out.copy(B).lerp(A, hashN(cell, b, 4) * 0.6); // vegetables in rows
    code = SURF.crops;
  } else {
    out.setHex(0xa8623a).lerp(C, 0.12); // ploughed earth
    code = SURF.plough;
  }
  // Far fields soften toward the hills' colour.
  if (a > 500) out.lerp(colorAt(world, x, 'mid', OUT), sstep(500, 1800, a) * 0.5);
  if (q.slope > 0.25) out.lerp(B, Math.min(0.4, (q.slope - 0.25) * 1.2));
  return code + vary;
}

function coastal(world: World, q: QuadInfo, c: Comp, out: THREE.Color): number {
  const { x, z, h } = q;
  colorAt(world, x, 'ground', A); // sand
  colorAt(world, x, 'groundAccent', B); // dune grass
  colorAt(world, x, 'groundDark', C);
  const n = noise2(x / 14, z / 14, c.seed);
  if (h < 0.7 || q.wet > 0.3) {
    out.copy(A).lerp(C, 0.55); // wet sand
    return SURF.sand;
  }
  const grass = sstep(1.8, 3.6, h + n * 1.1) * (Math.abs(z) > 24 ? 1 : 0);
  out.copy(A).lerp(C, 0.06 + 0.12 * Math.max(0, n));
  if (grass > 0) out.lerp(B, grass * 0.95);
  if (h > 14) out.lerp(colorAt(world, x, 'near', OUT), sstep(14, 34, h) * 0.5);
  if (q.slope > 0.35) out.lerp(colorAt(world, x, 'mid', OUT), Math.min(0.6, (q.slope - 0.35) * 1.5));
  if (Math.abs(z) > 700) out.lerp(colorAt(world, x, 'far', OUT), sstep(700, 2000, Math.abs(z)) * 0.4);
  return q.slope > 0.42 ? SURF.rock : grass > 0.5 ? SURF.grass : SURF.sand;
}

function sandy(world: World, q: QuadInfo, c: Comp, out: THREE.Color): number {
  const { x, z, h } = q;
  const a = Math.abs(z);
  colorAt(world, x, 'ground', A);
  colorAt(world, x, 'groundDark', B);
  colorAt(world, x, 'groundAccent', C);
  const rb = riverbed(c, x, z);
  // Soft long bands of lighter and darker sand, light on dune crests.
  const bands = noise2(x / 160, z / 70, c.seed + 4);
  out.copy(A).lerp(C, 0.2 + 0.24 * bands + Math.min(0.3, Math.max(0, h - 1.5) * 0.06));
  if (h > 0 && q.wet > 0.05) {
    // Oasis banks: green.
    out.copy(colorAt(world, x, 'propA', OUT)).lerp(A, 0.1);
    return SURF.grass;
  }
  if (rb > 0.15) out.lerp(B, 0.2 + rb * 0.3);
  if (q.slope > 0.18) out.lerp(B, Math.min(0.5, (q.slope - 0.18) * 1.4));
  if (a > 500) out.lerp(colorAt(world, x, 'far', OUT), sstep(500, 1700, a) * 0.35);
  if (a < 15) out.copy(A).lerp(C, 0.3);
  return rb > 0.4 ? SURF.dirt : q.slope > 0.4 ? SURF.rock : SURF.dune;
}

const MIX = new THREE.Color();

/** Colour of one ground quad; returns what it is made of (style/tiles.ts). */
export function groundColor(world: World, q: QuadInfo, out: THREE.Color): number {
  let first = true;
  let code = 0;
  for (const c of q.col.comps) {
    if (c.w <= 0) continue;
    let k = 0;
    if (c.id === 'meadows') k = meadow(world, q, c, MIX);
    else if (c.id === 'coast') k = coastal(world, q, c, MIX);
    else if (c.id === 'desert') k = sandy(world, q, c, MIX);
    else colorAt(world, q.x, 'ground', MIX);
    if (first) {
      out.copy(MIX);
      code = k;
      first = false;
    } else {
      out.lerp(MIX, c.w);
      if (c.w > 0.5) code = k;
    }
  }
  // Damp shores: sand-coloured rim just above the water.
  if (q.h > -0.2 && q.h < 1.1 && q.wet > 0.12) {
    out.lerp(colorAt(world, q.x, 'groundAccent', MIX), 0.5);
    code = SURF.sand;
  }
  return code;
}

/** Water colour from the depth of the ground under it and the distance from the plane. */
export function waterColor(world: World, x: number, depth: number, out: THREE.Color, z = 0): THREE.Color {
  colorAt(world, x, 'foam', A);
  colorAt(world, x, 'water', B);
  colorAt(world, x, 'waterDeep', C);
  if (depth < 0.4) return out.copy(A);
  if (depth < 1.5) return out.copy(A).lerp(B, 0.25 + 0.75 * sstep(0.4, 1.5, depth));
  // Turquoise near the plane, deeper blue far out and over deep water.
  const deep = Math.min(1, sstep(3, 9, depth) * 0.45 + sstep(120, 1100, Math.abs(z)) * 0.7);
  out.copy(B).lerp(A, 0.12 * (1 - sstep(1.5, 3.5, depth)));
  return out.lerp(C, deep);
}
