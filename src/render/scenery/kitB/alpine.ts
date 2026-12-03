/**
 * Alpine pieces for the snowy mountains: snowy pines (shared, instanced), chalets with warm
 * windows, a chapel, lanterns, fences, rocks and the cable car.
 */
import * as THREE from 'three';
import type { Rng } from '../../../core/math';
import { PALETTES, mix, paintBy, paintLit, place, post, rock, roundedBox, shade, slab, toon } from '../../style';
import type { Kit } from './kit';
import { markShared } from './kit';

const P = PALETTES.mountains;
const tc = new THREE.Color();
const snowWhite = new THREE.Color(0xf4f6ff);

/** A cone in two bands, so the top band can carry snow. */
function tier(r: number, h: number, y: number, seg: number, green: number, snowShare: number): THREE.BufferGeometry {
  const g = new THREE.ConeGeometry(r, h, seg, 2).translate(0, y + h / 2, 0);
  const dark = new THREE.Color(shade(green, -0.25));
  const lite = new THREE.Color(green);
  return paintBy(g, (p, n, out) => {
    const t = (p.y - y) / h;
    if (t > 1 - snowShare - 0.01) out.copy(snowWhite);
    else out.copy(dark).lerp(lite, Math.max(0, n.y) * 0.6 + t * 0.6);
  });
}

let pineNear: THREE.BufferGeometry | null = null;
let pineFar: THREE.BufferGeometry | null = null;

/** A snowy fir, about 9 m tall at scale 1 (three tiers and a trunk, ~110 triangles). */
export function pineGeoNear(): THREE.BufferGeometry {
  if (pineNear) return pineNear;
  const g = P.propA;
  const parts = [
    paintLit(post(0.32, 0.42, 1.8, 6), 0x5a3f4f),
    tier(2.7, 3.6, 1.2, 8, shade(g, -0.05), 0.42),
    tier(2.1, 3.3, 3.3, 8, g, 0.45),
    tier(1.4, 3.1, 5.4, 7, mix(g, 0x4f9a8a, 0.25), 0.5),
  ];
  pineNear = markShared(mergeAll(parts));
  return pineNear;
}

/** A far fir: one snowy cone (~28 triangles). */
export function pineGeoFar(): THREE.BufferGeometry {
  if (pineFar) return pineFar;
  pineFar = markShared(mergeAll([tier(2.4, 8.5, 0, 7, shade(P.propA, -0.1), 0.3)]));
  return pineFar;
}

function mergeAll(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  for (const p of parts) {
    const g = p.index ? p.toNonIndexed() : p;
    const a = g.getAttribute('position');
    const n = g.getAttribute('normal');
    const c = g.getAttribute('color');
    for (let i = 0; i < a.count; i++) {
      pos.push(a.getX(i), a.getY(i), a.getZ(i));
      nor.push(n.getX(i), n.getY(i), n.getZ(i));
      col.push(c.getX(i), c.getY(i), c.getZ(i));
    }
    if (g !== p) g.dispose();
    p.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  out.computeBoundingSphere();
  return out;
}

export function pineMaterial(): THREE.Material {
  return toon({ rim: 0.8 });
}

/** Colours of buildings at x (from the palette, so they blend at borders). */
export interface AlpineColors {
  wall: number;
  timber: number;
  stone: number;
  snow: number;
  lamp: number;
  roofEdge: number;
}

export function alpineColors(kit: Kit, x: number): AlpineColors {
  const lamp = kit.col(x, 'lamp');
  return {
    wall: mix(kit.col(x, 'propB'), lamp, 0.42),
    timber: shade(mix(kit.col(x, 'near'), 0x8a5a46, 0.55), -0.1),
    stone: kit.col(x, 'groundAccent'),
    snow: kit.col(x, 'ground'),
    lamp,
    roofEdge: shade(kit.col(x, 'near'), -0.15),
  };
}

/**
 * A chalet standing on the ground at (x, y, z), gable toward the camera.
 * w = width (x), d = depth (z), h = wall height. Windows glow warm.
 */
export function chalet(kit: Kit, rng: Rng, x: number, y: number, z: number, w: number, d: number, h: number, c: AlpineColors, lights = true): void {
  // Stone base, timber walls.
  kit.solid.roundBox(x, y + 0.5, z, w + 0.6, 1.4, d + 0.6, 0.3, c.stone, c.snow);
  kit.solid.roundBox(x, y + 1.2 + h / 2, z, w, h, d, 0.3, c.wall);
  const top = y + 1.2 + h;
  const pitch = 0.62;
  const rise = (w / 2) * Math.tan(pitch);
  // Gable triangle (fills the wall under the roof).
  kit.add(paintLit(place(slab([[-w / 2, 0], [w / 2, 0], [0, rise]], d - 0.2, 0.1), { at: [x, top - 0.05, z] }), c.wall));
  // Timber beams: a band and corner posts.
  kit.solid.box(x, top - 0.45, z + d / 2 + 0.02, w + 0.3, 0.45, 0.4, tc.setHex(c.timber));
  // Roof: two snowy panels, overhanging.
  const len = w / 2 / Math.cos(pitch) + 1.3;
  for (const side of [-1, 1]) {
    const cx = x + side * (Math.cos(pitch) * len * 0.5 - 0.65);
    const cy = top + rise - Math.sin(pitch) * len * 0.5 + 0.55;
    kit.solid.roundBox(cx, cy, z, len, 0.55, d + 2.2, 0.22, c.roofEdge, c.snow, 0, -side * pitch);
  }
  // Balcony across the front.
  const by = y + 1.2 + h * 0.45;
  kit.solid.box(x, by, z + d / 2 + 0.7, w + 0.6, 0.35, 1.4, tc.setHex(shade(c.timber, -0.05)), tc.clone().setHex(c.snow));
  kit.solid.box(x, by + 0.35, z + d / 2 + 1.3, w + 0.6, 0.9, 0.35, tc.setHex(c.timber));
  // Chimney.
  if (rng.chance(0.7)) {
    const sx = x + rng.range(-0.2, 0.2) * w;
    kit.solid.box(sx, top + rise * 0.4, z - d * 0.15, 0.9, rise * 0.7 + 1.2, 0.9, tc.setHex(c.stone), tc.clone().setHex(c.snow));
  }
  // Windows: warm light, wooden frames.
  const warm = new THREE.Color(c.lamp);
  const dim = new THREE.Color(shade(c.lamp, -0.35));
  const frame = new THREE.Color(c.timber);
  const rows = h > 5 ? 2 : 1;
  for (let r = 0; r < rows; r++) {
    const wy = y + 1.2 + (h * (r + 0.6)) / (rows + 0.2);
    const n = Math.max(1, Math.round(w / 3.2));
    for (let i = 0; i < n; i++) {
      const wx = x + (i - (n - 1) / 2) * (w / n);
      kit.solid.rectZ(wx, wy, z + d / 2 + 0.05, 1.5, 1.6, frame);
      kit.lit.rectZ(wx, wy, z + d / 2 + 0.09, 1.0, 1.1, rng.chance(0.75) ? warm : dim);
    }
    const m = Math.max(1, Math.round(d / 3.5));
    for (let i = 0; i < m; i++) {
      const wz = z + (i - (m - 1) / 2) * (d / m);
      kit.solid.rectX(x - w / 2 - 0.05, wy, wz, 1.5, 1.6, frame, -1);
      kit.lit.rectX(x - w / 2 - 0.09, wy, wz, 1.0, 1.1, rng.chance(0.7) ? warm : dim, -1);
    }
  }
  // Gable window.
  kit.lit.rectZ(x, top + rise * 0.35, z + d / 2 - 0.05, 0.9, 0.9, warm);
  if (lights) kit.light(x, y + 1.2 + h * 0.5, z + d / 2 + 2.2, w * 0.9, c.lamp, -6, -1, 0.35);
}

/** A small chapel with a steeple and a lit bell window. Returns the steeple top. */
export function chapel(kit: Kit, rng: Rng, x: number, y: number, z: number, c: AlpineColors): void {
  const w = 7;
  const d = 11;
  const h = 6;
  const wall = mix(c.snow, c.wall, 0.35);
  kit.solid.roundBox(x, y + h / 2, z, w, h, d, 0.3, wall);
  const pitch = 0.7;
  const rise = (w / 2) * Math.tan(pitch);
  kit.add(paintLit(place(slab([[-w / 2, 0], [w / 2, 0], [0, rise]], d - 0.2, 0.1), { at: [x, y + h - 0.05, z] }), wall));
  const len = w / 2 / Math.cos(pitch) + 1;
  for (const side of [-1, 1]) {
    const cx = x + side * (Math.cos(pitch) * len * 0.5 - 0.5);
    const cy = y + h + rise - Math.sin(pitch) * len * 0.5 + 0.45;
    kit.solid.roundBox(cx, cy, z, len, 0.5, d + 1.4, 0.2, c.roofEdge, c.snow, 0, -side * pitch);
  }
  // Steeple on the front.
  const tz = z + d / 2 - 1.6;
  kit.solid.roundBox(x, y + 7, tz, 3.4, 14, 3.4, 0.25, wall);
  kit.add(paintLit(place(new THREE.ConeGeometry(2.7, 7, 4).rotateY(Math.PI / 4), { at: [x, y + 14 + 3.5, tz] }), c.roofEdge));
  kit.add(paintLit(place(new THREE.ConeGeometry(2.75, 1.2, 4).rotateY(Math.PI / 4), { at: [x, y + 14.2 + 0.6 + 4.6, tz] }), c.snow));
  kit.solid.box(x, y + 21, tz, 0.35, 2.2, 0.35, tc.setHex(c.lamp));
  kit.solid.box(x, y + 21.9, tz, 1.3, 0.35, 0.35, tc.setHex(c.lamp));
  const warm = new THREE.Color(c.lamp);
  kit.lit.rectZ(x, y + 11.5, tz + 1.75, 1.3, 2.0, warm);
  kit.lit.rectX(x - 1.75, y + 11.5, tz, 1.3, 2.0, warm, -1);
  for (let i = 0; i < 3; i++) kit.lit.rectX(x - w / 2 - 0.06, y + 3.4, z - d / 2 + 2.2 + i * 3, 1.0, 2.2, warm, -1);
  kit.lit.rectZ(x, y + 2, tz + 1.76, 1.6, 2.6, new THREE.Color(shade(c.lamp, -0.2)));
  kit.light(x, y + 11.5, tz + 2, 6, c.lamp, -5, -1, 0.5);
  void rng;
}

/** A lantern on a post (about 4.5 m), with a halo. */
export function lantern(kit: Kit, x: number, y: number, z: number, c: AlpineColors, height = 4.5): void {
  kit.solid.box(x, y, z, 0.35, height, 0.35, tc.setHex(c.timber));
  kit.solid.box(x, y + height, z, 0.9, 0.25, 0.9, tc.setHex(c.snow));
  kit.lit.rectZ(x, y + height - 0.45, z + 0.31, 0.6, 0.7, tc.setHex(c.lamp));
  kit.lit.rectX(x - 0.31, y + height - 0.45, z, 0.6, 0.7, tc, -1);
  kit.light(x, y + height - 0.45, z, 4.5, c.lamp, -4, -1, 0.7);
}

/** A rail fence along x from xa to xb at z, following the ground. */
export function fence(kit: Kit, xa: number, xb: number, z: number, ground: (x: number) => number, c: AlpineColors): void {
  const n = Math.max(1, Math.round((xb - xa) / 3.2));
  const wood = new THREE.Color(c.timber);
  const top = new THREE.Color(c.snow);
  for (let i = 0; i <= n; i++) {
    const x = xa + ((xb - xa) * i) / n;
    kit.solid.box(x, ground(x) - 0.3, z, 0.35, 1.7, 0.35, wood, top);
    if (i < n) {
      const xm = x + (xb - xa) / n / 2;
      const ym = (ground(x) + ground(x + (xb - xa) / n)) / 2;
      kit.solid.box(xm, ym + 0.9, z, (xb - xa) / n, 0.3, 0.3, wood, top);
    }
  }
}

/** A snowy boulder. */
const rocks: THREE.BufferGeometry[] = [];
/** A few shared lumpy rocks of radius 1 (faceted). */
export function rockShape(i: number): THREE.BufferGeometry {
  while (rocks.length < 6) rocks.push(markShared(rock(1, rocks.length * 37 + 5, 0)));
  return rocks[i % rocks.length]!;
}

const stoneC = new THREE.Color();
const snowC = new THREE.Color();
export function boulder(kit: Kit, rng: Rng, x: number, y: number, z: number, r: number, c: AlpineColors, rockCol: number): void {
  stoneC.setHex(rockCol);
  snowC.setHex(c.snow);
  kit.solid.xform(rockShape(rng.int(0, 5)), x, y + r * 0.3, z, r * 1.3, r * 0.8, r, rng.range(0, 6), (ny, out) => {
    if (ny > 0.55) out.copy(snowC);
    else out.copy(stoneC).lerp(snowC, Math.max(0, ny) * 0.3);
  });
}

/** A cylinder between two points (cables, struts). Never thinner than 0.3 m. */
export function beam(kit: Kit, ax: number, ay: number, az: number, bx: number, by: number, bz: number, radius: number, color: number, seg = 5): void {
  const a = new THREE.Vector3(ax, ay, az);
  const b = new THREE.Vector3(bx, by, bz);
  const len = a.distanceTo(b);
  const g = new THREE.CylinderGeometry(radius, radius, len, seg, 1, true);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  g.applyQuaternion(q);
  g.translate((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
  kit.add(paintLit(g, color));
}

let cabinGeo: THREE.BufferGeometry | null = null;

/** A cable car cabin hanging under its origin (the cable), ~5 m tall. */
export function cabinGeometry(): THREE.BufferGeometry {
  if (cabinGeo) return cabinGeo;
  const body = mix(P.lamp, 0xff7a5a, 0.55);
  const parts = [
    paintLit(place(roundedBox(4.2, 2.8, 3.2, 0.5, 2), { at: [0, -4.4, 0] }), body),
    paintLit(place(roundedBox(4.4, 0.5, 3.4, 0.22, 1), { at: [0, -2.85, 0] }), 0xf4f6ff),
    paintLit(place(roundedBox(3.8, 1.1, 3.3, 0.3, 1), { at: [0, -4.0, 0] }), mix(P.lamp, 0xfff3d0, 0.6), 0.1),
    paintLit(place(roundedBox(0.35, 2.4, 0.35, 0.12, 1), { at: [0, -1.5, 0] }), 0x4a4f7a),
    paintLit(place(roundedBox(1.6, 0.6, 0.7, 0.2, 1), { at: [0, -0.2, 0] }), 0x4a4f7a),
  ];
  cabinGeo = markShared(mergeAll(parts));
  return cabinGeo;
}
