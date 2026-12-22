/**
 * Models for the snowy mountains, built like kit A's props (kitA/batch.ts): firs with drooping
 * branches under thick snow, Swiss chalets with hearts in their balconies, a chapel, an igloo,
 * ski gates, a hot chocolate stand, lanterns, a cable car. Base at y = 0, front toward +z.
 */
import * as THREE from 'three';
import { ball, cone, donut, post, rock, roundedBox } from '../../style';
import { Proto, protoGeometry, type Paint, type PartSpec } from '../kitA/batch';
import { at, block, foliage, plate, vlathe } from '../kitA/shapes';
import type { World } from '../../../core/contracts';
import { markShared } from './kit';

const cache = new Map<string, Proto>();
function once(key: string, make: () => PartSpec[]): Proto {
  let p = cache.get(key);
  if (!p) {
    p = new Proto(make());
    cache.set(key, p);
  }
  return p;
}

export const SNOW: Paint = 0xffffff;
const LOG: Paint = 0xb4683a;
const DARK_LOG: Paint = 0x8a4a2c;

/** One tier of a fir: a skirt of branches whose tips droop. Few triangles, there are a lot of firs. */
function skirt(r: number, h: number, y: number, tips: number, droop: number, depth: number, turn = 0): THREE.BufferGeometry {
  const n = tips * 2;
  const pos: number[] = [0, y + h, 0];
  const nor: number[] = [0, 1, 0];
  const idx: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + turn;
    const tip = i % 2 === 0;
    const k = tip ? 1 : 1 - depth;
    pos.push(Math.cos(a) * r * k, y - (tip ? droop : 0), Math.sin(a) * r * k);
    // Round as a cone for the light, a little darker in the gaps.
    const up = tip ? 0.62 : 0.3;
    const l = Math.hypot(1, up);
    nor.push(Math.cos(a) / l, up / l, Math.sin(a) / l);
    idx.push(0, 1 + ((i + 1) % n), 1 + i);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

/** A fir, ~9.5 m, its branches bent under snow. */
export function fir(v: number): Proto {
  return once(`fir${v}`, () => {
    const parts: PartSpec[] = [{ geo: vlathe([[0, 0.55], [2.2, 0.32]], 5), paint: DARK_LOG, surf: 'bark' }];
    const tiers: [number, number, number, number][] = [[2.75, 3.1, 1.3, 8], [2.2, 2.9, 3.2, 7], [1.6, 2.6, 5.1, 7], [1.0, 2.4, 6.9, 6]];
    tiers.forEach(([r, h, y, tips], i) => {
      const turn = i * 0.9 + v * 1.7;
      const rr = r * (1 + ((v * 3 + i) % 3) * 0.05);
      parts.push({ geo: skirt(rr, h, y, tips, 0.45, 0.3, turn), paint: '$leaf', shade: i * 0.025 - 0.04, lit: 0.12, surf: 'needles' });
      parts.push({ geo: skirt(rr * 0.84, h * 0.86, y + h * 0.33, tips, 0.4, 0.42, turn), paint: SNOW, lit: 0.04 });
    });
    return parts;
  });
}

/** A fir far away: two tiers and their snow. */
export function farFir(): Proto {
  return once('farfir', () => [
    { geo: skirt(2.5, 5.0, 0.5, 5, 0.4, 0.3), paint: '$leaf', surf: 'needles' },
    { geo: skirt(1.8, 4.6, 4.0, 5, 0.3, 0.3, 0.6), paint: '$leaf', shade: 0.05, surf: 'needles' },
    { geo: skirt(2.05, 4.0, 2.4, 5, 0.4, 0.45), paint: SNOW, lit: 0.04 },
    { geo: skirt(1.5, 3.9, 5.5, 5, 0.3, 0.45, 0.6), paint: SNOW, lit: 0.04 },
  ]);
}

const firGeos = new Map<string, THREE.BufferGeometry>();
const GREENS = [0x1f9a6a, 0x2aa86a, 0x178a72];
export function firGeometry(world: World, v: number, far = false): THREE.BufferGeometry {
  const key = far ? 'far' : `near${v}`;
  let g = firGeos.get(key);
  if (!g) firGeos.set(key, (g = markShared(protoGeometry(far ? farFir() : fir(v), world, 6000, { leaf: GREENS[v % 3]! }))));
  return g;
}

/** Roof snow (or the roof itself): a gable outline of some thickness with a rounded, sagging edge. */
function gable(half: number, rise: number, thick: number, over: number, depth: number, bevel: number): THREE.BufferGeometry {
  const slope = rise / half;
  const ex = half + over;
  const ey = -over * slope;
  const top: [number, number][] = [];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    const x = ex - t * ex * 2;
    const y = rise - Math.abs(x) * slope;
    top.push([x, y + thick * (0.72 + 0.28 * Math.cos((x / ex) * 2.6)) + (Math.abs(x) < 0.01 ? -0.05 : 0)]);
  }
  return plate([[-ex, ey], [0, rise], [ex, ey], ...top], depth, bevel);
}

export interface ChaletSize {
  w: number;
  d: number;
  /** Wall height above the stone base. */
  h: number;
}
export const CHALETS: ChaletSize[] = [{ w: 9, d: 8, h: 4.6 }, { w: 11, d: 9, h: 6.2 }, { w: 7, d: 7, h: 3.6 }];
const SHUTTER = [0xe23a3a, 0x2f9a6a, 0x2f7fd0];

/** Where the windows of a chalet are: [x, y] of each on the front, and on the left side [z, y]. */
export function chaletWindows(v: number): { front: [number, number][]; side: [number, number][]; gable: [number, number]; door: [number, number] } {
  const { w, d, h } = CHALETS[v % 3]!;
  const rows = h > 5 ? [2.6, 5.5] : h > 4 ? [2.5] : [2.3];
  const n = Math.max(2, Math.round(w / 3.4));
  const front: [number, number][] = [];
  rows.forEach((y, r) => {
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * (w / n);
      if (r === 0 && i === 0) continue; // the door
      front.push([x, y]);
    }
  });
  const m = Math.max(2, Math.round(d / 3.6));
  const side: [number, number][] = [];
  for (const y of rows) for (let i = 0; i < m; i++) side.push([(i - (m - 1) / 2) * (d / m), y]);
  return { front, side, gable: [0, 1.2 + h + (w / 2) * 0.62 * 0.36], door: [-((n - 1) / 2) * (w / n), 2.0] };
}

/** A Swiss chalet: stone base, plaster below, dark wood above, a balcony full of hearts and flowers, a metre of snow. */
export function chalet(v: number): Proto {
  return once(`chalet${v}`, () => {
    const { w, d, h } = CHALETS[v % 3]!;
    const top = 1.2 + h;
    const rise = (w / 2) * 0.62;
    const shutter = SHUTTER[v % 3]!;
    const tall = h > 5;
    const parts: PartSpec[] = [
      { geo: at(roundedBox(w + 0.7, 1.7, d + 0.7, 0.25, 1), 0, 0.45, 0), paint: 0xa9a7c2, surf: 'stone' },
      { geo: at(roundedBox(w, h + 0.2, d, 0.18, 1), 0, 1.2 + h / 2, 0), paint: tall ? 0xfff0d6 : LOG, surf: tall ? 'plain' : 'planks' },
      { geo: plate([[-w / 2, top - 0.1], [w / 2, top - 0.1], [0, top + rise]], d - 0.1, 0.05), paint: LOG, shade: -0.03, surf: 'planks' },
      { geo: at(gable(w / 2, rise, 0.34, 1.5, d + 2.8, 0.06), 0, top + 0.02, 0), paint: DARK_LOG, surf: 'planks' },
      { geo: at(gable(w / 2, rise, 0.95, 1.65, d + 3.0, 0.24), 0, top + 0.34, 0), paint: SNOW, lit: 0.02, surf: 'snow' },
    ];
    if (tall) parts.push({ geo: at(roundedBox(w + 0.12, h - 2.7, d + 0.12, 0.1, 1), 0, 3.9 + (h - 2.7) / 2 + 0.05, 0), paint: LOG, surf: 'planks' });
    // Corner posts with crossed log ends.
    for (const sx of [1, -1]) for (const sz of [1, -1]) parts.push({ geo: at(post(0.3, 0.3, h, 6), sx * (w / 2 - 0.02), 1.2, sz * (d / 2 - 0.02)), paint: DARK_LOG, surf: 'bark' });
    // Icicles along the front gable and the left eave.
    for (let i = 0; i < 9; i++) {
      const x = -w / 2 - 1.1 + (i / 8) * (w + 2.2);
      const len = 0.4 + ((i * 37 + v * 11) % 5) * 0.16;
      parts.push({ geo: at(cone(0.12, len, 5), x, top + rise - Math.abs(x) * 0.62 - len / 2 + 0.06, d / 2 + 1.35, Math.PI), paint: 0xd6efff, lit: 0.3 });
    }
    // The balcony: hearts cut into its boards, boxes of red flowers on the rail.
    const by = tall ? 4.15 : 1.2 + h - 0.6;
    parts.push({ geo: at(roundedBox(w + 0.6, 0.28, 1.5, 0.08, 1), 0, by, d / 2 + 0.75), paint: DARK_LOG, surf: 'planks' });
    parts.push({ geo: at(roundedBox(w + 0.6, 1.0, 0.22, 0.05, 1), 0, by + 0.6, d / 2 + 1.42), paint: LOG, shade: 0.08, surf: 'planks' });
    parts.push({ geo: at(roundedBox(w + 0.8, 0.2, 0.4, 0.06, 1), 0, by + 1.16, d / 2 + 1.42), paint: DARK_LOG });
    const hearts = Math.round(w / 1.8);
    for (let i = 0; i < hearts; i++) parts.push({ geo: at(plate([[0, -0.32], [0.3, 0.02], [0.27, 0.22], [0.12, 0.26], [0, 0.14], [-0.12, 0.26], [-0.27, 0.22], [-0.3, 0.02]], 0.06, 0), (i - (hearts - 1) / 2) * (w / hearts), by + 0.6, d / 2 + 1.56), paint: 0x5a2f22 });
    for (let i = 0; i < Math.round(w / 1.3); i++) parts.push({ geo: at(ball(0.3, 7, 5), -w / 2 + 0.6 + i * 1.3, by + 1.4, d / 2 + 1.5, 0, i, 0, [1.4, 0.8, 1]), paint: i % 3 === 1 ? 0xff7ab0 : 0xf0343c, lit: 0.18, surf: 'leaf' });
    const win = chaletWindows(v);
    for (const [x, y] of win.front) {
      parts.push({ geo: at(roundedBox(1.55, 1.55, 0.22, 0.06, 1), x, y, d / 2 + 0.08), paint: 0xffffff });
      for (const s of [1, -1]) parts.push({ geo: at(roundedBox(0.62, 1.6, 0.16, 0.05, 1), x + s * 1.06, y, d / 2 + 0.12), paint: shutter, surf: 'planks' });
    }
    for (const [z, y] of win.side) {
      parts.push({ geo: at(roundedBox(0.22, 1.55, 1.55, 0.06, 1), -w / 2 - 0.08, y, z), paint: 0xffffff });
      for (const s of [1, -1]) parts.push({ geo: at(roundedBox(0.16, 1.6, 0.62, 0.05, 1), -w / 2 - 0.12, y, z + s * 1.06), paint: shutter, surf: 'planks' });
    }
    parts.push({ geo: at(roundedBox(1.5, 2.4, 0.2, 0.08, 1), win.door[0], 2.15, d / 2 + 0.08), paint: shutter, shade: -0.05, surf: 'planks' });
    parts.push({ geo: at(donut(0.34, 0.11, 12, 6), win.door[0], 2.75, d / 2 + 0.24), paint: 0x2aa86a, surf: 'leaf' });
    parts.push({ geo: at(roundedBox(1.3, 1.3, 0.2, 0.06, 1), 0, win.gable[1], d / 2 + 0.06), paint: 0xffffff });
    // Chimney, a wood pile under the eave, a pair of skis by the door.
    parts.push({ geo: block(1.0, rise + 1.7, 1.0, [w * 0.24, top, -d * 0.18]), paint: 0xa9a7c2, surf: 'stone' });
    parts.push({ geo: at(foliage(0.75, 3, 8, 5, 0.1), w * 0.24, top + rise + 1.8, -d * 0.18, 0, 0, 0, [1, 0.6, 1]), paint: SNOW });
    for (let r = 0; r < 3; r++) for (let i = 0; i < 4 - r; i++) parts.push({ geo: at(new THREE.CylinderGeometry(0.24, 0.24, 1.3, 7), -w / 2 - 0.9, 0.3 + r * 0.42, 0.6 + i * 0.5 + r * 0.25, 0, 0, Math.PI / 2), paint: 0xd9a066, surf: 'bark' });
    for (const s of [0, 0.35]) parts.push({ geo: at(roundedBox(0.2, 2.6, 0.08, 0.03, 1), win.door[0] + 1.2 + s, 2.3, d / 2 + 0.5, -0.12), paint: s ? 0xffc533 : 0x2f8fe8 });
    return parts;
  });
}

/** The village chapel: white walls, a pointed spire, a golden cockerel. */
export function chapel(): Proto {
  return once('chapel', () => {
    const w = 7.4;
    const d = 11;
    const rise = (w / 2) * 0.9;
    const parts: PartSpec[] = [
      { geo: at(roundedBox(w + 0.6, 1.4, d + 0.6, 0.25, 1), 0, 0.3, 0), paint: 0xa9a7c2, surf: 'stone' },
      { geo: at(roundedBox(w, 6.4, d, 0.2, 1), 0, 3.6, 0), paint: 0xfff4e0, surf: 'plain' },
      { geo: plate([[-w / 2, 6.6], [w / 2, 6.6], [0, 6.6 + rise]], d - 0.1, 0.05), paint: 0xfff4e0 },
      { geo: at(gable(w / 2, rise, 0.35, 0.8, d + 1.4, 0.06), 0, 6.7, 0), paint: 0xc24a3a, surf: 'roof' },
      { geo: at(gable(w / 2, rise, 0.75, 0.9, d + 1.6, 0.22), 0, 7.0, 0), paint: SNOW, surf: 'snow' },
      // The tower.
      { geo: at(roundedBox(3.8, 15, 3.8, 0.2, 1), 0, 7.5, d / 2 - 1), paint: 0xfff4e0 },
      { geo: at(roundedBox(4.3, 0.5, 4.3, 0.12, 1), 0, 14.9, d / 2 - 1), paint: 0xa9a7c2 },
      { geo: vlathe([[15, 3.3], [16.4, 2.2], [22, 0.55], [25.2, 0.06]], 4, Math.PI / 4).translate(0, 0, d / 2 - 1), paint: 0xc24a3a, surf: 'roof' },
      { geo: vlathe([[16.5, 2.4], [17.0, 2.35], [20.6, 0.95], [21.4, 0.4]], 4, Math.PI / 4).translate(0, 0, d / 2 - 1), paint: SNOW },
      { geo: at(ball(0.36, 8, 6), 0, 25.3, d / 2 - 1), paint: 0xffc533, surf: 'metal' },
      { geo: at(plate([[-0.7, 0.2], [0.2, 0], [0.5, 0.5], [0.9, 0.7], [0.6, 1.0], [0.2, 0.7], [-0.3, 0.6], [-0.8, 1.1]], 0.12, 0.02), 0, 25.7, d / 2 - 1), paint: 0xffc533, surf: 'metal' },
      { geo: at(roundedBox(2.0, 3.0, 0.25, 0.1, 1), 0, 2.2, d / 2 + 0.95), paint: 0x8a4a2c, surf: 'planks' },
      { geo: at(new THREE.CylinderGeometry(1.35, 1.35, 0.25, 18), 0, 12.4, d / 2 + 0.95, Math.PI / 2), paint: 0xffc533 },
      { geo: at(new THREE.CylinderGeometry(1.15, 1.15, 0.3, 18), 0, 12.4, d / 2 + 0.98, Math.PI / 2), paint: 0xffffff },
      { geo: at(roundedBox(0.14, 0.9, 0.1, 0.03, 1), 0, 12.75, d / 2 + 1.16), paint: 0x2a2440 },
      { geo: at(roundedBox(0.7, 0.14, 0.1, 0.03, 1), 0.28, 12.4, d / 2 + 1.16), paint: 0x2a2440 },
    ];
    for (let i = 0; i < 3; i++) parts.push({ geo: at(roundedBox(0.2, 2.7, 1.4, 0.08, 1), -w / 2 - 0.05, 3.8, -d / 2 + 2.2 + i * 3), paint: 0xffffff });
    return parts;
  });
}

/** An igloo of snow blocks with an entrance. */
export function igloo(): Proto {
  return once('igloo', () => {
    const parts: PartSpec[] = [
      { geo: at(ball(3.4, 18, 12), 0, 0.2, 0, 0, 0, 0, [1, 0.92, 1]), paint: 0xf4fbff, surf: 'brick' },
      { geo: at(new THREE.CylinderGeometry(1.45, 1.45, 2.4, 14, 1), 0, 0.5, 3.4, Math.PI / 2), paint: 0xf4fbff, surf: 'brick' },
      { geo: at(new THREE.CylinderGeometry(1.0, 1.0, 2.5, 14, 1), 0, 0.45, 3.4, Math.PI / 2), paint: 0x35507a },
    ];
    return parts;
  });
}

/** A slalom gate: a red or blue flag between two poles. */
export function gate(): Proto {
  return once('gate', () => [
    ...[-1, 1].map((s) => ({ geo: at(post(0.09, 0.09, 2.6, 6), s * 0.9, 0, 0), paint: '$c' }) as PartSpec),
    { geo: at(roundedBox(1.9, 1.0, 0.1, 0.04, 1), 0, 1.75, 0), paint: '$c', surf: 'cloth' },
    { geo: at(roundedBox(0.4, 1.02, 0.12, 0.04, 1), 0, 1.75, 0), paint: 0xffffff, surf: 'cloth' },
  ]);
}

/** A stand selling hot chocolate: a giant steaming mug on its roof. */
export function chocolateStand(): Proto {
  return once('choco', () => {
    const parts: PartSpec[] = [
      { geo: at(roundedBox(4.6, 1.4, 2.4, 0.12, 1), 0, 0.7, 0), paint: LOG, surf: 'planks' },
      { geo: at(roundedBox(5, 0.18, 2.9, 0.06, 1), 0, 1.5, 0), paint: DARK_LOG, surf: 'planks' },
      ...[[-2.1, 1], [2.1, 1], [-2.1, -1], [2.1, -1]].map(([x, z]) => ({ geo: at(post(0.12, 0.14, 2, 6), x!, 1.4, z!), paint: DARK_LOG }) as PartSpec),
      ...[0, 1, 2, 3, 4, 5].map((i) => ({ geo: at(roundedBox(0.92, 0.16, 3.4, 0.05, 1), -2.3 + i * 0.92, 3.5, 0.1, 0.12), paint: i % 2 ? 0xffffff : 0xf0343c, surf: 'cloth' }) as PartSpec),
      { geo: at(roundedBox(5.2, 0.5, 2.6, 0.22, 1), 0, 3.85, -0.3), paint: SNOW },
      // The mug.
      { geo: vlathe([[0, 0.05], [0, 0.95], [0.2, 1.05], [1.8, 1.05], [1.8, 0.88], [1.5, 0.86], [1.5, 0]], 14).translate(0, 4.05, 0), paint: 0xf0343c, surf: 'paint' },
      { geo: at(donut(0.55, 0.17, 12, 6), 1.2, 4.95, 0), paint: 0xf0343c, surf: 'paint' },
      { geo: at(foliage(0.9, 5, 9, 5, 0.2), 0, 5.72, 0, 0, 0, 0, [1, 0.5, 1]), paint: 0xfff6ea },
    ];
    for (let i = 0; i < 4; i++) parts.push({ geo: at(post(0.16, 0.13, 0.32, 8), -1.6 + i * 0.7, 1.6, 0.9), paint: [0xffffff, 0x4fc3f0, 0xffc533, 0xffffff][i]! });
    return parts;
  });
}

/** A lantern on a crooked post, snow on its hat. ~4.6 m, the light at y 3.9. */
export function lantern(): Proto {
  return once('lantern', () => [
    { geo: at(post(0.14, 0.2, 4.4, 6), 0, 0, 0), paint: DARK_LOG, surf: 'bark' },
    { geo: at(roundedBox(1.3, 0.16, 0.16, 0.05, 1), 0.45, 4.35, 0), paint: DARK_LOG },
    { geo: at(roundedBox(0.62, 0.8, 0.62, 0.08, 1), 0.95, 3.75, 0), paint: 0xffe08a, lit: 0 },
    ...[1, -1].flatMap((a) => [1, -1].map((c) => ({ geo: at(roundedBox(0.09, 0.86, 0.09, 0.02, 1), 0.95 + a * 0.31, 3.75, c * 0.31), paint: 0x3a3548 }) as PartSpec)),
    { geo: at(cone(0.62, 0.45, 4), 0.95, 4.35, 0, 0, Math.PI / 4), paint: 0x3a3548 },
    { geo: at(ball(0.5, 9, 6), 0.95, 4.45, 0, 0, 0, 0, [1, 0.5, 1]), paint: SNOW },
  ]);
}

/** A rail fence piece along x, 6.4 m, with snow on the rails. */
export function snowFence(): Proto {
  return once('snowfence', () => {
    const parts: PartSpec[] = [];
    for (const x of [-3.1, 0]) {
      parts.push({ geo: at(post(0.16, 0.2, 1.7, 6), x, -0.2, 0), paint: LOG, surf: 'bark' });
      parts.push({ geo: at(ball(0.26, 7, 5), x, 1.55, 0, 0, 0, 0, [1, 0.6, 1]), paint: SNOW });
    }
    for (const [y, r] of [[0.55, 0.03], [1.1, -0.02]] as const) {
      parts.push({ geo: at(roundedBox(6.5, 0.18, 0.14, 0.05, 1), 0, y, 0.12, 0, 0, r), paint: LOG, shade: 0.06, surf: 'planks' });
      parts.push({ geo: at(roundedBox(6.0, 0.12, 0.2, 0.05, 1), 0, y + 0.13, 0.12, 0, 0, r), paint: SNOW });
    }
    return parts;
  });
}

/** A finish arch over the piste, 14 m wide: chequered band, two inflatable legs. */
export function finishArch(): Proto {
  return once('finish', () => {
    const parts: PartSpec[] = [];
    for (const s of [1, -1]) for (let i = 0; i < 5; i++) parts.push({ geo: at(donut(0.75, 0.55, 12, 6), s * 7, 0.6 + i * 1.05, 0, Math.PI / 2), paint: i % 2 ? 0xffffff : 0xf0343c, surf: 'paint' });
    parts.push({ geo: at(roundedBox(15.6, 2.0, 0.9, 0.3, 1), 0, 6.4, 0), paint: 0xf0343c, surf: 'paint' });
    for (let i = 0; i < 12; i++) for (let j = 0; j < 2; j++) parts.push({ geo: at(roundedBox(1.05, 0.62, 0.12, 0.02, 1), -5.8 + i * 1.05, 6.1 + j * 0.62, 0.46), paint: (i + j) % 2 ? 0x2a2440 : 0xffffff });
    return parts;
  });
}

/** A cable car cabin hanging under its origin (the cable), ~6 m tall, painted like a ladybird. */
export function cabin(): Proto {
  return once('cabin', () => [
    { geo: at(roundedBox(4.8, 3.2, 3.6, 0.7, 1), 0, -4.8, 0), paint: 0xf0343c, surf: 'paint' },
    { geo: at(roundedBox(4.95, 0.5, 3.75, 0.2, 1), 0, -5.7, 0), paint: 0xffffff, surf: 'paint' },
    { geo: at(roundedBox(4.4, 0.6, 3.3, 0.28, 1), 0, -3.1, 0), paint: SNOW },
    ...[-1.45, 0, 1.45].map((x) => ({ geo: at(roundedBox(1.2, 1.2, 3.68, 0.15, 1), x, -4.45, 0), paint: 0xbfeaff }) as PartSpec),
    { geo: at(roundedBox(4.86, 1.2, 1.9, 0.15, 1), 0, -4.45, 0), paint: 0xbfeaff },
    ...[-0.8, 0.75].map((x, i) => ({ geo: at(ball(0.3, 8, 6), x, -4.35, 0.9 - i * 0.5), paint: i ? 0xffd2ac : 0xc98454 }) as PartSpec),
    { geo: at(roundedBox(0.3, 2.9, 0.3, 0.1, 1), 0, -1.6, 0), paint: 0x4a4f7a, surf: 'metal' },
    { geo: at(roundedBox(2.0, 0.6, 0.6, 0.2, 1), 0, -0.15, 0), paint: 0x4a4f7a, surf: 'metal' },
    ...[-0.6, 0.6].map((x) => ({ geo: at(new THREE.CylinderGeometry(0.34, 0.34, 0.3, 10), x, 0.1, 0, Math.PI / 2), paint: 0xffc533 }) as PartSpec),
  ]);
}

/** A boulder with a pillow of snow. Radius ~1. */
export function snowRock(v: number): Proto {
  return once(`snowrock${v}`, () => [
    { geo: at(rock(1, v * 37 + 5, 1), 0, 0.35, 0, 0, v, 0, [1.25, 0.85, 1]), paint: 0x8d8cc0, surf: 'rock' },
    { geo: at(foliage(0.86, v + 3, 9, 6, 0.12), 0, 0.92, 0, 0, v, 0, [1.25, 0.42, 1]), paint: SNOW, lit: 0.02, surf: 'snow' },
  ]);
}

/** A soft drift of snow, 2 m across at scale 1. */
export function drift(v: number): Proto {
  return once(`drift${v}`, () => [{ geo: at(foliage(1, v * 5 + 2, 14, 8, 0.1), 0, -0.25, 0, 0, 0, 0, [2.2, 0.62, 1]), paint: SNOW, lit: 0, surf: 'snow' }]);
}

/** A frozen waterfall that spills over a rock step, ~16 m high. */
export function iceFall(): Proto {
  return once('icefall', () => {
    const parts: PartSpec[] = [];
    for (let i = 0; i < 7; i++) {
      const x = -4.5 + i * 1.5;
      const h = 13 + Math.sin(i * 1.7) * 2.5;
      parts.push({ geo: at(vlathe([[0, 1.5], [h * 0.2, 1.0], [h * 0.75, 0.9], [h, 0.7]], 7), x, 0, Math.sin(i * 2.3) * 0.6), paint: i % 2 ? 0xbfe8ff : 0xdcf4ff, lit: 0.2 });
    }
    return parts;
  });
}
