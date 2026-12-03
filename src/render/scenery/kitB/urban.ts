/**
 * City pieces for the night city: towers with lit windows, neon signs, street lamps, the
 * elevated railway, the suspension bridge, the Ferris wheel and the radio mast.
 * Windows are written straight into the glow batch as runs of lit panes (a run of neighbouring
 * lit windows is one quad), which keeps thousands of windows cheap.
 */
import * as THREE from 'three';
import type { Rng } from '../../../core/math';
import { mix, shade } from '../../style';
import type { Kit } from './kit';

const c1 = new THREE.Color();
const c2 = new THREE.Color();
const c3 = new THREE.Color();
const wc = new THREE.Color();

export interface CityColors {
  wall: number;
  wallTop: number;
  warm: number;
  cool: number;
  pink: number;
  coral: number;
  haze: number;
  beacon: number;
}

export function cityColors(kit: Kit, x: number, layer: 'near' | 'mid' | 'far'): CityColors {
  const lamp = kit.col(x, 'lamp');
  const propA = kit.col(x, 'propA');
  const propB = kit.col(x, 'propB');
  const base = layer === 'near' ? mix(kit.col(x, 'near'), kit.col(x, 'mid'), 0.55) : layer === 'mid' ? mix(kit.col(x, 'mid'), kit.col(x, 'far'), 0.35) : kit.col(x, 'far');
  return {
    wall: base,
    wallTop: mix(base, kit.col(x, 'rim'), 0.22),
    warm: lamp,
    cool: mix(propB, 0xffffff, 0.35),
    pink: mix(propA, 0xff5fc8, 0.6),
    coral: propA,
    haze: kit.col(x, 'haze'),
    beacon: mix(propA, 0xff2a2a, 0.6),
  };
}

export interface TowerOptions {
  /** 0..1 share of windows that are lit. */
  lit?: number;
  /** 0..1: how much the windows sink into the haze (far towers). */
  dim?: number;
  /** Window pitch (m) across and floor height. */
  pitch?: number;
  floor?: number;
  /** Narrower tiers on top. */
  setbacks?: number;
  /** Crown: a lit band, a spire or an antenna on top. */
  crown?: 'none' | 'band' | 'spire' | 'antenna';
  /** Which faces get windows (+z front and -x side are the ones the camera sees). */
  sides?: boolean;
}

/** Window colour: mostly warm, some cool, a few pink. */
function windowColor(rng: Rng, c: CityColors, dim: number, out: THREE.Color): THREE.Color {
  const r = rng.next();
  out.setHex(r < 0.62 ? c.warm : r < 0.9 ? c.cool : c.pink);
  out.multiplyScalar(rng.range(0.7, 1));
  if (dim > 0) out.lerp(c3.setHex(c.haze), dim * 0.55).multiplyScalar(1 - dim * 0.35);
  return out;
}

/** Lit window runs on a face: plane given by origin, u axis (along the face) and normal sign. */
function windowsFront(kit: Kit, rng: Rng, x: number, y0: number, z: number, w: number, h: number, c: CityColors, lit: number, dim: number, pitch: number, floor: number): void {
  const cols = Math.max(1, Math.floor((w - 1.5) / pitch));
  const rows = Math.max(1, Math.floor((h - 2.5) / floor));
  const left = x - ((cols - 1) * pitch) / 2;
  const pane = pitch * 0.58;
  const tall = floor * 0.52;
  for (let r = 0; r < rows; r++) {
    const wy = y0 + 2 + r * floor + floor * 0.5;
    let i = 0;
    while (i < cols) {
      if (rng.next() > lit) { i++; continue; }
      const run = Math.min(cols - i, 1 + Math.floor(rng.next() * rng.next() * 5));
      const cx = left + (i + (run - 1) / 2) * pitch;
      kit.lit.rectZ(cx, wy, z, pane + (run - 1) * pitch, tall, windowColor(rng, c, dim, wc));
      i += run + 1;
    }
  }
}

function windowsSide(kit: Kit, rng: Rng, x: number, y0: number, z: number, d: number, h: number, c: CityColors, lit: number, dim: number, pitch: number, floor: number): void {
  const cols = Math.max(1, Math.floor((d - 1.5) / pitch));
  const rows = Math.max(1, Math.floor((h - 2.5) / floor));
  const front = z + ((cols - 1) * pitch) / 2;
  const pane = pitch * 0.58;
  const tall = floor * 0.52;
  for (let r = 0; r < rows; r++) {
    const wy = y0 + 2 + r * floor + floor * 0.5;
    let i = 0;
    while (i < cols) {
      if (rng.next() > lit) { i++; continue; }
      const run = Math.min(cols - i, 1 + Math.floor(rng.next() * rng.next() * 4));
      const cz = front - (i + (run - 1) / 2) * pitch;
      kit.lit.rectX(x, wy, cz, pane + (run - 1) * pitch, tall, windowColor(rng, c, dim, wc), -1);
      i += run + 1;
    }
  }
}

/**
 * A tower standing at (x, y, z) (centre of its footprint). Returns the height of its roof.
 * Its walls are plain boxes (cheap) in the region's colours, lighter at the top edge.
 */
export function tower(kit: Kit, rng: Rng, x: number, y: number, z: number, w: number, d: number, h: number, c: CityColors, opt: TowerOptions = {}): number {
  const lit = opt.lit ?? 0.42;
  const dim = opt.dim ?? 0;
  const pitch = opt.pitch ?? 3.2;
  const floor = opt.floor ?? 3.6;
  const tiers = 1 + (opt.setbacks ?? 0);
  let yy = y - 2;
  let ww = w;
  let dd = d;
  let left = h + 2;
  const wall = c1.setHex(c.wall);
  const top = c2.setHex(c.wallTop);
  const front = new THREE.Color(shade(c.wall, 0.06));
  for (let t = 0; t < tiers; t++) {
    const th = t === tiers - 1 ? left : left * rng.range(0.55, 0.72);
    kit.solid.box(x, yy, z, ww, th, dd, wall, top, front);
    // A lighter cornice where the tier ends.
    kit.solid.box(x, yy + th - 0.6, z, ww + 0.8, 0.9, dd + 0.8, top, top, top);
    windowsFront(kit, rng, x, yy, z + dd / 2 + 0.06, ww, th, c, lit, dim, pitch, floor);
    if (opt.sides !== false) windowsSide(kit, rng, x - ww / 2 - 0.06, yy, z, dd, th, c, lit * 0.8, dim, pitch, floor);
    yy += th;
    left -= th;
    ww *= rng.range(0.62, 0.8);
    dd *= rng.range(0.62, 0.8);
  }
  const crown = opt.crown ?? 'none';
  if (crown === 'band') {
    kit.lit.rectZ(x, yy - 3, z + dd / (tiers > 1 ? 0.75 : 1) / 2 + 0.5, ww * 0.95, 1.4, c3.setHex(rng.chance(0.5) ? c.cool : c.pink));
  } else if (crown === 'spire') {
    const sh = h * 0.18;
    kit.solid.box(x, yy, z, ww * 0.35, sh * 0.4, dd * 0.35, top, top, top);
    kit.solid.box(x, yy + sh * 0.4, z, 0.9, sh * 0.6, 0.9, top, top, top);
    kit.light(x, yy + sh, z, 5 + h * 0.02, c.beacon, rng.range(1.6, 2.6));
  } else if (crown === 'antenna') {
    kit.solid.box(x + ww * 0.2, yy, z, 0.6, h * 0.12, 0.6, top, top, top);
    kit.light(x + ww * 0.2, yy + h * 0.12, z, 4 + h * 0.015, c.beacon, rng.range(1.4, 2.4));
  }
  return yy;
}

/** A rooftop water tank on legs. */
export function waterTank(kit: Kit, x: number, y: number, z: number, c: CityColors): void {
  const wood = c1.setHex(shade(c.wallTop, 0.1));
  for (const dx of [-1.2, 1.2]) for (const dz of [-1.2, 1.2]) kit.solid.box(x + dx, y, z + dz, 0.35, 3, 0.35, wood);
  kit.solid.box(x, y + 3, z, 3.4, 3.2, 3.4, wood, c2.setHex(c.wallTop));
  kit.solid.box(x, y + 6.2, z, 2.4, 0.9, 2.4, c2, c2);
}

/** Neon sign shapes, drawn as glowing bars on a dark backing plate facing +z. */
export type NeonShape = 'frame' | 'star' | 'heart' | 'arrow' | 'rocket' | 'moon' | 'bars' | 'cup';

export function neon(kit: Kit, x: number, y: number, z: number, size: number, color: number, shape: NeonShape, plate = true): void {
  const s = size;
  const g = c1.setHex(color);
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
  if (plate) kit.solid.box(x, y - s * 0.62, z - 0.2, s * 1.5, s * 1.24, 0.5, c2.setHex(0x161a40));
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

/** A street lamp: post, arm reaching toward +z (or -z) and a warm lamp with a halo. */
export function streetLamp(kit: Kit, x: number, y: number, z: number, h: number, dir: number, c: CityColors, post: number): void {
  const p = c1.setHex(post);
  kit.solid.box(x, y, z, 0.4, h, 0.4, p);
  if (dir !== 0) kit.solid.box(x, y + h - 0.3, z + dir * 0.9, 0.35, 0.35, 2.0, p);
  kit.lit.box(x, y + h - 0.75, z + dir * 1.7, 0.8, 0.45, 0.8, c2.setHex(c.warm));
  kit.light(x, y + h - 0.9, z + dir * 1.7, 5.5, c.warm, 0, -1, 0.85);
}

/** A cylinder between two points, painted flat. Radius at least 0.15 (0.3 m thick). */
export function strut(kit: Kit, a: THREE.Vector3, b: THREE.Vector3, r: number, color: number, seg = 4): void {
  const dir = c3; // reuse not needed: geometry below
  void dir;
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
