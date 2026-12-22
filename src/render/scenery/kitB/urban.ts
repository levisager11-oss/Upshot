/**
 * The evening city's building kit: houses and towers in cheerful colours with cornices, gables,
 * roof gardens, water tanks and neon signs. The windows are not geometry: walls are painted with
 * the surfaces `panes`, `panesBig` and `arches` (style/tiles.ts), which draw frames, sills, lit
 * rooms and curtains in the shader. A house therefore snaps to the grid of its windows.
 */
import * as THREE from 'three';
import type { Rng } from '../../../core/math';
import { PANE, mix, shade } from '../../style';
import { smoke } from '../kitA/life';
import type { Batch } from './batch';
import { markShared, type Kit } from './kit';

const c1 = new THREE.Color();
const c2 = new THREE.Color();
const c3 = new THREE.Color();

/** House colours, picked so that neighbours always differ. */
export const HUES = [0xf0705c, 0x2fb3b0, 0xf7b83c, 0x9a62dc, 0x4f8df0, 0xffdcb0, 0xff8fb4, 0x6fcf9a, 0xd8523f, 0x5a6fe8, 0xfff0dc, 0xc86fd8];

export interface CityColors {
  wall: number;
  wallTop: number;
  warm: number;
  cool: number;
  pink: number;
  coral: number;
  haze: number;
  beacon: number;
  /** How far house colours sink into `wall` (0 near, more behind). */
  sink: number;
}

export function cityColors(kit: Kit, x: number, layer: 'near' | 'mid' | 'far'): CityColors {
  const lamp = kit.col(x, 'lamp');
  const propA = kit.col(x, 'propA');
  const propB = kit.col(x, 'propB');
  const base = layer === 'near' ? mix(kit.col(x, 'near'), kit.col(x, 'mid'), 0.55) : layer === 'mid' ? mix(kit.col(x, 'mid'), kit.col(x, 'far'), 0.35) : kit.col(x, 'far');
  return {
    wall: base,
    wallTop: mix(base, kit.col(x, 'rim'), 0.3),
    warm: lamp,
    cool: mix(propB, 0xffffff, 0.35),
    pink: mix(propA, 0xff5fc8, 0.6),
    coral: propA,
    haze: kit.col(x, 'haze'),
    beacon: mix(propA, 0xff2a2a, 0.6),
    sink: layer === 'near' ? 0.04 : layer === 'mid' ? 0.2 : 0.62,
  };
}

export type HouseStyle = 'town' | 'flats' | 'deco' | 'far';

export interface House {
  x: number;
  z: number;
  w: number;
  d: number;
  /** Ground, roof edge and the very top. */
  y: number;
  roof: number;
  top: number;
  color: number;
}

const snap = (v: number, s: number): number => Math.round(v / s) * s;

/**
 * A house standing about (x, z) on the ground at y, about w × d wide and h tall (all snapped to
 * its windows). Returns where it really stands, so that signs and people can go on it.
 */
export function house(kit: Kit, rng: Rng, x: number, y: number, z: number, w: number, d: number, h: number, c: CityColors, style: HouseStyle, hue?: number): House {
  const b = style === 'far' ? kit.far : kit.solid;
  const kind = style === 'far' ? 'panesBig' : style === 'town' && rng.chance(0.5) ? 'arches' : 'panes';
  const [pw, ph] = PANE[kind];
  const nw = Math.max(1, Math.round(w / pw));
  const nd = Math.max(1, Math.round(d / pw));
  const W = nw * pw;
  const D = nd * pw;
  const x0 = snap(x - W / 2, pw);
  const z1 = snap(z + D / 2, pw);
  const cx = x0 + W / 2;
  const cz = z1 - D / 2;
  const color = mix(hue ?? rng.pick(HUES), c.wall, c.sink);
  const trim = mix(color, 0xfff4e6, style === 'far' ? 0.12 : 0.5);
  const seed = rng.range(0, 0.45) + (style === 'town' || (style === 'flats' && rng.chance(0.6)) ? (rng.chance(0.55) ? 0.52 : 0) : 0);
  const wall = new THREE.Color(color);
  const trimC = new THREE.Color(trim);
  const dark = new THREE.Color(shade(color, -0.12));
  // The ground floor reaches up to the first full row of windows.
  const first = Math.ceil((y + (style === 'far' ? 0 : 3.6)) / ph) * ph;
  const floors = Math.max(1, Math.round((h - (first - y)) / ph));
  let roof = first + floors * ph;

  b.as('plain');
  b.box(cx, y - 3, cz, W + 0.3, first - y + 3, D + 0.3, dark, trimC, dark);
  let tw = W;
  let td = D;
  if (style === 'deco' || style === 'far') {
    // Steps back towards the top, every step a whole number of windows narrower.
    let yy = first;
    let left = floors;
    const steps = Math.min(style === 'far' ? rng.int(0, 2) : rng.int(1, 3), Math.floor((Math.min(nw, nd) - 1) / 2), Math.floor(floors / 3));
    for (let t = 0; t <= steps; t++) {
      const n = t === steps ? left : Math.max(1, Math.round(left * rng.range(0.45, 0.65)));
      b.as(kind, seed);
      b.box(cx, yy, cz, tw, n * ph, td, wall, trimC, wall);
      b.as('plain');
      yy += n * ph;
      left -= n;
      b.box(cx, yy - 0.5, cz, tw + 0.9, 1.1, td + 0.9, trimC);
      if (style === 'deco') {
        // Fins running up between the windows.
        const k = tw / pw;
        for (let i = 0; i <= k; i++) b.box(cx - tw / 2 + i * pw, yy - n * ph, cz + td / 2 + 0.2, 0.7, n * ph + (t === steps ? 1.6 : 0.8), 0.6, trimC);
        for (let i = 0; i <= td / pw; i++) b.box(cx - tw / 2 - 0.2, yy - n * ph, cz + td / 2 - i * pw, 0.6, n * ph + 0.8, 0.7, trimC);
      }
      if (t < steps) {
        tw -= pw * 2;
        td -= pw * 2;
      }
    }
    roof = yy;
  } else {
    b.as(kind, seed);
    b.box(cx, first, cz, W, floors * ph, D, wall, trimC, wall);
    b.as('plain');
    b.box(cx, first - 0.25, cz, W + 0.7, 0.55, D + 0.7, trimC);
    b.box(cx, roof - 0.45, cz, W + 1.1, 0.9, D + 1.1, trimC);
    b.box(cx, roof - 0.95, cz, W + 0.6, 0.5, D + 0.6, dark);
    // Corner stones.
    for (const sx of [-1, 1]) b.box(cx + (sx * W) / 2, first, cz + D / 2, 0.75, floors * ph, 0.75, trimC);
  }
  let top = roof;

  if (style === 'town') {
    const kindOf = rng.int(0, 2);
    if (kindOf === 0) {
      // A stepped gable to the street, a steep roof behind it.
      const steps = Math.max(2, Math.round(W / 3));
      for (let i = 0; i < steps; i++) {
        const ww = W * (1 - (i + 0.4) / steps);
        b.box(cx, roof + 0.4 + i * 1.5, cz + D / 2 - 0.5, ww, 1.55, 1, wall, trimC, wall);
        b.box(cx, roof + 1.85 + i * 1.5, cz + D / 2 - 0.5, ww + 0.5, 0.3, 1.4, trimC);
      }
      const rh = steps * 1.5 * 0.92;
      b.as('roof');
      gableRoof(b, cx, roof + 0.4, cz - 0.5, W + 0.6, rh, D - 0.6, new THREE.Color(mix(rng.pick([0xc8452f, 0x3f5fc0, 0x3a8f86]), c.wall, c.sink)));
      b.as('plain');
      const gy = roof + steps * 0.55 + 0.6;
      kit.lit.discZ(cx, gy, cz + D / 2 + 0.03, 0.75, c1.setHex(c.warm), 12);
      top = roof + steps * 1.5 + 0.6;
      b.roundBox(cx, top + 0.6, cz + D / 2 - 0.5, 0.9, 0.9, 0.9, 0.4, trim);
    } else if (kindOf === 1) {
      // A mansard roof of tiles with little dormers.
      const rh = 4.2;
      const rc = new THREE.Color(mix(rng.pick([0x5a6bd0, 0x7a4fb8, 0x2f8f90]), c.wall, c.sink));
      b.as('roof');
      frustum(b, cx, roof + 0.4, cz, W + 0.5, D + 0.5, W - 2.6, D - 2.6, rh, rc);
      b.as('plain');
      for (let i = 0; i < nw; i++) {
        const dx = cx - W / 2 + (i + 0.5) * pw;
        b.box(dx, roof + 0.7, cz + D / 2 - 1.1, 1.9, 2.5, 1.9, trimC, c1.copy(rc));
        kit.lit.rectZ(dx, roof + 1.9, cz + D / 2 - 0.1, 1.2, 1.5, c2.setHex(c.warm).multiplyScalar(rng.chance(0.7) ? 1 : 0.35));
        gableRoof(b, dx, roof + 3.2, cz + D / 2 - 1.1, 2.4, 1.0, 2.2, c1.copy(rc));
      }
      top = roof + rh + 0.4;
      b.box(cx, top - 0.2, cz, W - 2.2, 0.4, D - 2.2, trimC);
    } else flatRoof(kit, rng, b, cx, roof, cz, W, D, trimC, c);
    // Chimneys, one of them smoking.
    for (let i = 0; i < 2; i++) {
      const hx = cx + (i ? 1 : -1) * W * 0.32;
      b.as('brick');
      b.box(hx, roof, cz - D * 0.2, 1.3, top - roof + 2.4, 1.3, c1.setHex(mix(0xb4523e, c.wall, c.sink)));
      b.as('plain');
      b.box(hx, top + 2.2, cz - D * 0.2, 1.7, 0.4, 1.7, trimC);
      if (i === 0 && rng.chance(0.4)) kit.who(smoke(rng.int(0, 1)), hx, top + 2.8, cz - D * 0.2, 0, { scale: 1.1, joy: 0 });
    }
  } else if (style === 'flats') {
    flatRoof(kit, rng, b, cx, roof, cz, W, D, trimC, c);
  } else {
    // The crown of a tower.
    const k = rng.int(0, 3);
    const s = Math.min(tw, td);
    if (k === 0) {
      // A sunburst of fins and a needle.
      for (let i = -2; i <= 2; i++) b.box(cx + i * tw * 0.17, roof, cz, tw * 0.13, s * (0.62 - Math.abs(i) * 0.16), td * 0.5, wall, trimC, trimC);
      spire(b, cx, roof + s * 0.6, cz, s * 0.12, s * 0.9, trim);
      top = roof + s * 1.5;
      kit.light(cx, top, cz, 5 + h * 0.03, c.beacon, rng.range(1.6, 2.6));
    } else if (k === 1) {
      // A copper pyramid.
      b.as('roof');
      frustum(b, cx, roof + 0.5, cz, tw + 0.4, td + 0.4, tw * 0.08, td * 0.08, s * 0.8, c1.setHex(mix(0x3fc0a8, c.wall, c.sink)));
      b.as('plain');
      spire(b, cx, roof + s * 0.8, cz, s * 0.05, s * 0.4, trim);
      top = roof + s * 1.2;
      kit.light(cx, top, cz, 4 + h * 0.03, c.warm, -3, -1, 0.9);
    } else if (k === 2) {
      // A dome.
      dome(b, cx, roof + 0.4, cz, s * 0.46, mix(rng.pick([0xffc23c, 0x3fc0a8, 0xff8fb4]), c.wall, c.sink));
      spire(b, cx, roof + s * 0.4, cz, s * 0.05, s * 0.35, trim);
      top = roof + s * 0.75;
    } else {
      b.box(cx, roof, cz, tw * 0.55, s * 0.24, td * 0.55, wall, trimC);
      b.box(cx + tw * 0.12, roof + s * 0.24, cz, 0.7, h * 0.14, 0.7, trimC);
      top = roof + s * 0.24 + h * 0.14;
      kit.light(cx + tw * 0.12, top, cz, 4 + h * 0.03, c.beacon, rng.range(1.4, 2.4));
    }
    if (style === 'deco' && rng.chance(0.6)) {
      // A glowing band round the top floor.
      const col = c3.setHex(rng.pick([c.cool, c.pink, c.warm]));
      kit.lit.rectZ(cx, roof - ph * 0.02 + 0.3, cz + td / 2 + 0.55, tw, 0.45, col);
      kit.lit.rectX(cx - tw / 2 - 0.55, roof + 0.28, cz, td, 0.45, col, -1);
    }
  }
  b.as('plain');
  return { x: cx, z: cz, w: W, d: D, y, roof, top, color };
}

/** Shop windows on the ground floor: light, a striped awning, a door. */
export function shopFront(kit: Kit, rng: Rng, h: House, c: CityColors): void {
  const z = h.z + h.d / 2 + 0.16;
  const b = kit.solid;
  const a = rng.pick([0xf0343c, 0x2f9fe0, 0x2aa86a, 0xffa21f, 0xe85aa8]);
  const n = Math.max(1, Math.round(h.w / 7));
  for (let i = 0; i < n; i++) {
    const x = h.x + ((i + 0.5) / n - 0.5) * h.w;
    const w = h.w / n - 1.2;
    b.as('plain').box(x, h.y - 0.2, z - 0.05, w, 3.3, 0.35, c1.setHex(shade(a, -0.25)));
    kit.lit.rectZ(x - w * 0.12, h.y + 1.6, z + 0.15, w * 0.66, 2.0, c2.setHex(mix(c.warm, 0xfff4dc, 0.35)));
    kit.lit.rectZ(x + w * 0.36, h.y + 1.35, z + 0.15, w * 0.16, 2.4, c2.setHex(mix(c.warm, 0xffa860, 0.4)));
    // Goods in the window.
    for (let k = 0; k < 4; k++) b.box(x - w * 0.36 + k * w * 0.16, h.y + 0.62, z + 0.2, w * 0.1, rng.range(0.4, 1.0), 0.1, c1.setHex(rng.pick([0xf0343c, 0x2f8fe8, 0x7a3fb0, 0x2aa86a])));
    b.as('cloth');
    const s = Math.max(3, Math.round(w / 0.9));
    for (let k = 0; k < s; k++) {
      const col = c1.setHex(k % 2 ? 0xffffff : a);
      const x0 = x - w / 2 - 0.2 + (k / s) * (w + 0.4);
      const x1 = x - w / 2 - 0.2 + ((k + 1) / s) * (w + 0.4);
      const y0 = h.y + 3.7;
      const y1 = h.y + 2.9;
      b.tri(x0, y1, z + 1.7, x1, y1, z + 1.7, x1, y0, z, 0, 0.8, 0.6, col);
      b.tri(x0, y1, z + 1.7, x1, y0, z, x0, y0, z, 0, 0.8, 0.6, col);
      b.tri(x0, y1 - 0.45, z + 1.7, x1, y1 - 0.45, z + 1.7, x1, y1, z + 1.7, 0, 0, 1, col);
      b.tri(x0, y1 - 0.45, z + 1.7, x1, y1, z + 1.7, x0, y1, z + 1.7, 0, 0, 1, col);
    }
    b.as('plain');
  }
  kit.spill.pool(h.x, h.y + 0.08, z + 4, h.w * 0.5, c3.setHex(c.warm).multiplyScalar(0.12), 1, 0.5);
}

/** Parapet, roof hut, and something that lives up there. */
function flatRoof(kit: Kit, rng: Rng, b: Batch, x: number, y: number, z: number, w: number, d: number, trim: THREE.Color, c: CityColors): void {
  const p = 0.9;
  b.box(x, y, z + d / 2, w + 0.8, p, 0.5, trim);
  b.box(x - w / 2, y, z, 0.5, p, d, trim);
  b.box(x + w / 2, y, z, 0.5, p, d, trim);
  const hut = new THREE.Color(mix(0xffe2c0, c.wall, c.sink));
  b.box(x - w * 0.24, y, z - d * 0.22, 3.2, 3, 3, hut, trim);
  if (rng.chance(0.6)) waterTank(kit, x + w * 0.24, y, z - d * 0.2, c);
  else {
    // A roof garden: tubs of green and a parasol.
    b.as('leaf');
    for (let i = 0; i < 4; i++) b.roundBox(x - w * 0.36 + i * w * 0.24, y + 1.0, z + d * 0.36, 1.8, 1.5, 1.2, 0.55, mix(0x3fae5c, c.wall, c.sink));
    b.as('plain');
  }
}

/** A gable roof whose ridge runs along z; its base is at y. */
function gableRoof(b: Batch, x: number, y: number, z: number, w: number, h: number, d: number, col: THREE.Color): void {
  const l = Math.hypot(w / 2, h);
  const [nx, ny] = [h / l, w / 2 / l];
  const [x0, x1, z0, z1] = [x - w / 2, x + w / 2, z - d / 2, z + d / 2];
  b.tri(x0, y, z0, x0, y, z1, x, y + h, z1, -nx, ny, 0, col);
  b.tri(x0, y, z0, x, y + h, z1, x, y + h, z0, -nx, ny, 0, col);
  b.tri(x1, y, z1, x1, y, z0, x, y + h, z0, nx, ny, 0, col);
  b.tri(x1, y, z1, x, y + h, z0, x, y + h, z1, nx, ny, 0, col);
  b.tri(x0, y, z1, x1, y, z1, x, y + h, z1, 0, 0, 1, col);
}

/** A box that narrows upward: base w × d at y, top tw × td at y + h. */
function frustum(b: Batch, x: number, y: number, z: number, w: number, d: number, tw: number, td: number, h: number, col: THREE.Color): void {
  const [a, e, f, g] = [w / 2, d / 2, tw / 2, td / 2];
  const nz = h / Math.hypot(h, e - g);
  const nzy = (e - g) / Math.hypot(h, e - g);
  const nx = h / Math.hypot(h, a - f);
  const nxy = (a - f) / Math.hypot(h, a - f);
  b.tri(x - a, y, z + e, x + a, y, z + e, x + f, y + h, z + g, 0, nzy, nz, col);
  b.tri(x - a, y, z + e, x + f, y + h, z + g, x - f, y + h, z + g, 0, nzy, nz, col);
  b.tri(x - a, y, z - e, x - a, y, z + e, x - f, y + h, z + g, -nx, nxy, 0, col);
  b.tri(x - a, y, z - e, x - f, y + h, z + g, x - f, y + h, z - g, -nx, nxy, 0, col);
  b.tri(x + a, y, z + e, x + a, y, z - e, x + f, y + h, z - g, nx, nxy, 0, col);
  b.tri(x + a, y, z + e, x + f, y + h, z - g, x + f, y + h, z + g, nx, nxy, 0, col);
}

let domeGeo: THREE.BufferGeometry | null = null;
export function dome(b: Batch, x: number, y: number, z: number, r: number, color: number): void {
  domeGeo ??= markShared(new THREE.SphereGeometry(1, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2).toNonIndexed());
  b.xform(domeGeo, x, y, z, r, r * 1.05, r, 0, (_n, out) => out.setHex(color));
}

let ballGeo: THREE.BufferGeometry | null = null;
let beadGeo: THREE.BufferGeometry | null = null;
/** A ball in any batch (lamps go into kit.lit). */
export function globe(b: Batch, x: number, y: number, z: number, r: number, color: THREE.Color): void {
  ballGeo ??= markShared(new THREE.SphereGeometry(1, 8, 5).toNonIndexed());
  beadGeo ??= markShared(new THREE.IcosahedronGeometry(1.1, 0));
  b.xform(r < 0.3 ? beadGeo : ballGeo, x, y, z, r, r, r, 0, (_n, out) => out.copy(color));
}

function spire(b: Batch, x: number, y: number, z: number, r: number, h: number, color: number): void {
  const col = c2.setHex(color);
  const n = 6;
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2;
    const a1 = ((i + 1) / n) * Math.PI * 2;
    const m = (a0 + a1) / 2;
    b.tri(x + Math.cos(a1) * r, y, z + Math.sin(a1) * r, x + Math.cos(a0) * r, y, z + Math.sin(a0) * r, x, y + h, z, Math.cos(m), 0.1, Math.sin(m), col);
  }
}

let tankGeo: THREE.BufferGeometry | null = null;
let hatGeo: THREE.BufferGeometry | null = null;
/** A rooftop water tank: a wooden barrel on legs with a pointed hat. */
export function waterTank(kit: Kit, x: number, y: number, z: number, c: CityColors, s = 1): void {
  tankGeo ??= markShared(new THREE.CylinderGeometry(1, 1.06, 1, 11, 1, true).translate(0, 0.5, 0).toNonIndexed());
  hatGeo ??= markShared(new THREE.ConeGeometry(1, 1, 11, 1, true).translate(0, 0.5, 0).toNonIndexed());
  const b = kit.solid;
  const wood = new THREE.Color(mix(0xc98a4e, c.wall, c.sink));
  const hat = new THREE.Color(mix(0xf0705c, c.wall, c.sink));
  b.as('plain');
  for (const dx of [-1.2, 1.2]) for (const dz of [-1.2, 1.2]) b.box(x + dx * s, y, z + dz * s, 0.35 * s, 2.8 * s, 0.35 * s, c1.setHex(0x5a4a6a));
  b.as('planks');
  b.xform(tankGeo, x, y + 2.8 * s, z, 2.1 * s, 3.6 * s, 2.1 * s, 0, (_n, out) => out.copy(wood));
  b.as('roof');
  b.xform(hatGeo, x, y + 6.3 * s, z, 2.5 * s, 1.8 * s, 2.5 * s, 0, (_n, out) => out.copy(hat));
  b.as('plain');
}

/** A billboard on a roof: a poster of the rocket itself (the city is a fan). */
export function billboard(kit: Kit, rng: Rng, x: number, y: number, z: number, w: number, c: CityColors): void {
  const b = kit.solid;
  const h = w * 0.5;
  const y0 = y + 2;
  const frame = c1.setHex(0x3a3f78).clone();
  b.as('plain');
  for (const s of [-0.35, 0.35]) b.box(x + s * w, y, z - 0.4, 0.5, 2.4, 0.5, frame);
  b.box(x, y0, z - 0.3, w + 0.8, h + 0.8, 0.5, frame);
  const bg = rng.pick([0x3fc8e8, 0xffc533, 0xff7fb0, 0x6f7ff0]);
  const L = kit.lit;
  L.rectZ(x, y0 + 0.4 + h / 2, z, w, h, c2.setHex(bg).multiplyScalar(0.92));
  // Sun rays behind it.
  const cx = x - w * 0.12;
  const cy = y0 + 0.4 + h * 0.45;
  for (let i = 0; i < 7; i++) {
    const a = -0.35 + i * 0.32;
    const r = h * 0.5;
    L.tri(cx, cy, z + 0.03, cx + Math.cos(a) * r, cy + Math.sin(a) * r, z + 0.03, cx + Math.cos(a + 0.15) * r, cy + Math.sin(a + 0.15) * r, z + 0.03, 0, 0, 1, c2.setHex(mix(bg, 0xffffff, 0.45)).multiplyScalar(0.95));
  }
  // The rocket: body, nose, fins, flame, drawn slanting up.
  const S = h * 0.42;
  const A = 0.6;
  const put = (pts: readonly (readonly [number, number])[], col: number, dz: number): void => {
    const t = pts.map(([u, v]) => [cx + (u * Math.cos(A) - v * Math.sin(A)) * S, cy + (u * Math.sin(A) + v * Math.cos(A)) * S] as const);
    for (let i = 1; i < t.length - 1; i++) L.tri(t[0]![0], t[0]![1], z + dz, t[i]![0], t[i]![1], z + dz, t[i + 1]![0], t[i + 1]![1], z + dz, 0, 0, 1, c2.setHex(col).multiplyScalar(0.92));
  };
  put([[-1.5, 0], [-0.7, -0.22], [-0.7, 0.22]], 0xffa21f, 0.05);
  put([[-0.9, -0.55], [-0.2, -0.3], [-0.2, 0.3], [-0.9, 0.55], [-0.65, 0]], 0xfff3dc, 0.06);
  put([[-0.75, -0.28], [0.5, -0.3], [0.5, 0.3], [-0.75, 0.28]], 0xf0343c, 0.07);
  put([[0.5, -0.3], [1.0, -0.14], [1.2, 0], [1.0, 0.14], [0.5, 0.3]], 0xfff3dc, 0.07);
  put([[0.05, -0.13], [0.3, -0.13], [0.3, 0.13], [0.05, 0.13]], 0x9fe9ff, 0.09);
  // Three stars as the rating.
  for (let i = 0; i < 3; i++) star(L, x + w * (0.24 + i * 0.1), y0 + 0.4 + h * 0.22, z + 0.06, h * 0.1, c2.setHex(0xffffff));
  kit.light(x, y0 + h / 2, z + 2, w * 1.5, bg, -5, -1, 0.22);
  void c;
}

function star(b: Batch, x: number, y: number, z: number, r: number, col: THREE.Color): void {
  for (let i = 0; i < 10; i++) {
    const a0 = Math.PI / 2 + (i * Math.PI) / 5;
    const a1 = a0 + Math.PI / 5;
    const r0 = i % 2 ? r * 0.45 : r;
    const r1 = i % 2 ? r : r * 0.45;
    b.tri(x, y, z, x + Math.cos(a0) * r0, y + Math.sin(a0) * r0, z, x + Math.cos(a1) * r1, y + Math.sin(a1) * r1, z, 0, 0, 1, col);
  }
}

/** Neon sign shapes, drawn as glowing bars on a dark backing plate facing +z. */
export type NeonShape = 'frame' | 'star' | 'heart' | 'arrow' | 'rocket' | 'moon' | 'bars' | 'cup';

export function neon(kit: Kit, x: number, y: number, z: number, size: number, color: number, shape: NeonShape, plate = true): void {
  const s = size;
  const g = new THREE.Color(color);
  const t = Math.max(0.3, s * 0.08);
  const bar = (cx: number, cy: number, w: number, h: number): void => kit.lit.rectZ(x + cx * s, y + cy * s, z + 0.12, w * s, h * s, g);
  const seg = (ax: number, ay: number, bx: number, by: number): void => {
    // A slanted bar: two triangles from a to b with thickness t.
    const dx = (bx - ax) * s;
    const dy = (by - ay) * s;
    const l = Math.hypot(dx, dy) || 1;
    const nx = (-dy / l) * t * 0.5;
    const ny = (dx / l) * t * 0.5;
    const x0 = x + ax * s;
    const y0 = y + ay * s;
    const zz = z + 0.12;
    kit.lit.tri(x0 - nx, y0 - ny, zz, x0 + dx - nx, y0 + dy - ny, zz, x0 + dx + nx, y0 + dy + ny, zz, 0, 0, 1, g);
    kit.lit.tri(x0 - nx, y0 - ny, zz, x0 + dx + nx, y0 + dy + ny, zz, x0 + nx, y0 + ny, zz, 0, 0, 1, g);
  };
  const poly = (pts: [number, number][]): void => {
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i]!;
      const b = pts[(i + 1) % pts.length]!;
      seg(a[0], a[1], b[0], b[1]);
    }
  };
  if (plate) {
    kit.solid.as('plain').roundBox(x, y, z - 0.2, s * 1.5, s * 1.34, 0.5, s * 0.12, 0x2a2468, 0x5a50b8);
    for (const dx of [-0.4, 0.4]) kit.solid.box(x + dx * s, y - s * 1.1, z - 0.3, 0.35, s * 0.6, 0.35, c1.setHex(0x3a3f78));
  }
  const tr = t / s;
  switch (shape) {
    case 'frame':
      bar(0, 0.5, 1.3, tr);
      bar(0, -0.5, 1.3, tr);
      bar(-0.65, 0, tr, 1);
      bar(0.65, 0, tr, 1);
      bar(-0.3, 0.12, 0.35, tr);
      bar(0.15, 0.12, 0.3, tr);
      bar(-0.2, -0.15, 0.7, tr);
      break;
    case 'star': {
      const pts: [number, number][] = [];
      for (let i = 0; i < 10; i++) {
        const a = Math.PI / 2 + (i * Math.PI) / 5;
        const r = i % 2 === 0 ? 0.55 : 0.24;
        pts.push([Math.cos(a) * r, Math.sin(a) * r]);
      }
      poly(pts);
      break;
    }
    case 'heart':
      poly([[0, -0.5], [-0.5, 0.05], [-0.45, 0.35], [-0.22, 0.45], [0, 0.25], [0.22, 0.45], [0.45, 0.35], [0.5, 0.05]]);
      break;
    case 'arrow':
      poly([[-0.6, -0.12], [0.15, -0.12], [0.15, -0.35], [0.6, 0], [0.15, 0.35], [0.15, 0.12], [-0.6, 0.12]]);
      break;
    case 'rocket':
      poly([[0, 0.6], [0.18, 0.3], [0.18, -0.2], [0.35, -0.45], [0.12, -0.35], [-0.12, -0.35], [-0.35, -0.45], [-0.18, -0.2], [-0.18, 0.3]]);
      bar(0, 0.05, 0.12, 0.12);
      break;
    case 'moon':
      poly([[0.1, 0.55], [-0.3, 0.4], [-0.5, 0], [-0.3, -0.4], [0.1, -0.55], [-0.05, -0.25], [-0.1, 0], [-0.05, 0.25]]);
      break;
    case 'cup':
      poly([[-0.4, 0.3], [0.3, 0.3], [0.22, -0.4], [-0.32, -0.4]]);
      poly([[0.3, 0.15], [0.5, 0.12], [0.48, -0.12], [0.26, -0.15]]);
      bar(-0.05, 0.5, tr, 0.25);
      break;
    case 'bars':
      for (let i = 0; i < 4; i++) bar(-0.5 + i * 0.33, -0.05, 0.2, 0.3 + ((i * 37) % 5) * 0.15);
      break;
  }
  kit.light(x, y, z + 1.5, s * 2.2, color, -3 - (x % 2), -1, 0.32);
}

/** An old-fashioned street lamp: a fluted post with two globes (or one on an arm toward ±z). */
export function streetLamp(kit: Kit, x: number, y: number, z: number, h: number, dir: number, c: CityColors, post: number): void {
  const b = kit.solid.as('plain');
  const p = new THREE.Color(post);
  const glass = c2.setHex(mix(c.warm, 0xffffff, 0.35)).clone();
  b.box(x, y - 0.2, z, 0.9, 1.0, 0.9, p);
  b.box(x, y + 0.8, z, 0.36, h - 0.9, 0.36, p);
  if (dir === 0) {
    b.box(x, y + h - 0.9, z, 2.6, 0.22, 0.22, p);
    for (const s of [-1, 1]) {
      globe(kit.lit, x + s * 1.25, y + h - 0.35, z, 0.5, glass);
      kit.light(x + s * 1.25, y + h - 0.35, z, 4, c.warm, 0, -1, 0.7);
    }
    globe(kit.lit, x, y + h + 0.2, z, 0.55, glass);
    kit.light(x, y + h + 0.2, z, 4.5, c.warm, 0, -1, 0.7);
    return;
  }
  b.box(x, y + h - 0.35, z + dir * 0.75, 0.24, 0.24, 1.9, p);
  b.box(x, y + h - 0.8, z + dir * 1.55, 0.95, 0.32, 0.95, p);
  globe(kit.lit, x, y + h - 1.15, z + dir * 1.55, 0.52, glass);
  kit.light(x, y + h - 1.15, z + dir * 1.55, 5.5, c.warm, 0, -1, 0.8);
}

/** A cylinder between two points, painted flat. Radius at least 0.15 (0.3 m thick). */
export function strut(kit: Kit, a: THREE.Vector3, b: THREE.Vector3, r: number, color: number, seg = 4): void {
  const len = a.distanceTo(b);
  const g = new THREE.CylinderGeometry(r, r, len, seg, 1, true);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, tmpV.subVectors(b, a).normalize()));
  g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  const col = g.getAttribute('position').count;
  const cols = new Float32Array(col * 3);
  c1.setHex(color);
  for (let i = 0; i < col; i++) cols.set([c1.r, c1.g, c1.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  kit.solid.geo(g);
}
const UP = new THREE.Vector3(0, 1, 0);
const tmpV = new THREE.Vector3();
