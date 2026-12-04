/**
 * Ground colours of kit A's regions: a quilt of fields in the meadows, sand and dune grass on
 * the coast, banded sand and dry riverbeds in the desert. Each quad of the ground gets one
 * colour (crisp patchwork), taken from the palette at its x so borders blend.
 */
import * as THREE from 'three';
import type { World } from '../../../core/contracts';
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

function meadow(world: World, q: QuadInfo, c: Comp, out: THREE.Color): void {
  const { x, z } = q;
  const a = Math.abs(z);
  colorAt(world, x, 'ground', A);
  colorAt(world, x, 'groundDark', B);
  colorAt(world, x, 'groundAccent', C);
  // The farmyard around the catapult: packed earth.
  if (c.span.lap === 0 && c.span.start === 0 && x > -54 && x < 54 && z > -48 && z < 30) {
    const edge = Math.max(Math.abs(x) / 54, z < 0 ? -z / 48 : z / 30);
    out.copy(C).lerp(colorAt(world, x, 'propA', OUT), 0.18).offsetHSL(0, -0.05, -0.06);
    if (edge > 0.82) out.lerp(A, 0.55);
    return;
  }
  if (a < 15) {
    out.copy(A).lerp(B, hashN(Math.floor(x / 30), 0, c.seed) * 0.25);
    return;
  }
  // A farm track behind the plane.
  if (z < -21 && z >= -27) {
    out.copy(C).lerp(B, 0.25);
    return;
  }
  const b = band(z);
  const w = WIDTHS[Math.floor(hashN(b, 1, c.seed) * WIDTHS.length)]!;
  const off = Math.floor(hashN(b, 2, c.seed) * 8) * 6;
  const cell = Math.floor((x + off) / w);
  const kind = hashN(cell, b, c.seed + 5);
  const front = z > 0;
  const stripe = q.row % 2 === 0;
  if (front) {
    out.copy(A).lerp(B, kind < 0.5 ? 0.1 : 0.35);
    if (kind > 0.85) out.lerp(C, 0.35);
  } else if (kind < 0.26) out.copy(A); // pasture
  else if (kind < 0.44) out.copy(B).lerp(A, 0.2); // dark meadow
  else if (kind < 0.62) out.copy(C).lerp(A, stripe ? 0.05 : 0.22); // wheat, in rows
  else if (kind < 0.76) out.copy(A).lerp(C, stripe ? 0.55 : 0.2); // young crop stripes
  else if (kind < 0.86) out.copy(C).lerp(colorAt(world, x, 'propA', OUT), 0.28).offsetHSL(0, -0.12, stripe ? -0.1 : -0.15); // ploughed earth
  else out.copy(A).lerp(B, stripe ? 0.55 : 0.3);
  // Far fields soften toward the hills' colour.
  if (a > 500) out.lerp(colorAt(world, x, 'mid', OUT), sstep(500, 1600, a) * 0.55);
  if (q.slope > 0.25) out.lerp(B, Math.min(0.4, (q.slope - 0.25) * 1.2));
}

function coastal(world: World, q: QuadInfo, c: Comp, out: THREE.Color): void {
  const { x, z, h } = q;
  colorAt(world, x, 'ground', A); // sand
  colorAt(world, x, 'groundAccent', B); // dune grass
  colorAt(world, x, 'groundDark', C);
  const n = noise2(x / 14, z / 14, c.seed);
  if (h < 0.9 || q.wet > 0.25) {
    out.copy(A).lerp(C, 0.35); // wet sand
    return;
  }
  const grass = sstep(1.6, 4.5, h + n * 1.2) * (Math.abs(z) > 30 ? 1 : 0);
  out.copy(A).lerp(C, 0.12 + 0.1 * n);
  if (grass > 0) out.lerp(B, grass * 0.85);
  if (h > 12) out.lerp(colorAt(world, x, 'near', OUT), sstep(12, 30, h) * 0.6);
  if (q.slope > 0.35) out.lerp(colorAt(world, x, 'mid', OUT), Math.min(0.6, (q.slope - 0.35) * 1.5));
  if (Math.abs(z) > 600) out.lerp(colorAt(world, x, 'far', OUT), sstep(600, 1800, Math.abs(z)) * 0.5);
}

function sandy(world: World, q: QuadInfo, c: Comp, out: THREE.Color): void {
  const { x, z, h } = q;
  const a = Math.abs(z);
  colorAt(world, x, 'ground', A);
  colorAt(world, x, 'groundDark', B);
  colorAt(world, x, 'groundAccent', C);
  const rb = riverbed(c, x, z);
  // Soft long bands of lighter and darker sand, light on dune crests.
  const bands = noise2(x / 160, z / 70, c.seed + 4);
  out.copy(A).lerp(C, 0.12 + 0.16 * bands + Math.min(0.25, Math.max(0, h - 1.5) * 0.06));
  if (h > 0 && q.wet > 0.05) {
    // Oasis banks: green.
    out.copy(colorAt(world, x, 'propA', OUT)).lerp(A, 0.25);
    return;
  }
  if (rb > 0.15) out.lerp(B, 0.1 + rb * 0.16);
  if (q.slope > 0.18) out.lerp(B, Math.min(0.5, (q.slope - 0.18) * 1.4));
  if (a > 500) out.lerp(colorAt(world, x, 'far', OUT), sstep(500, 1700, a) * 0.4);
  if (a < 15) out.copy(A).lerp(C, 0.15);
}

const MIX = new THREE.Color();

/** Colour of one ground quad. */
export function groundColor(world: World, q: QuadInfo, out: THREE.Color): THREE.Color {
  let first = true;
  for (const c of q.col.comps) {
    if (c.w <= 0) continue;
    if (c.id === 'meadows') meadow(world, q, c, MIX);
    else if (c.id === 'coast') coastal(world, q, c, MIX);
    else if (c.id === 'desert') sandy(world, q, c, MIX);
    else colorAt(world, q.x, 'ground', MIX);
    if (first) {
      out.copy(MIX);
      first = false;
    } else out.lerp(MIX, c.w);
  }
  // Damp shores: sand-coloured rim just above the water.
  if (q.h > -0.2 && q.h < 1.1 && q.wet > 0.12) out.lerp(colorAt(world, q.x, 'groundAccent', MIX), 0.5);
  return out;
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
