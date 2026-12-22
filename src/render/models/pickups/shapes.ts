/**
 * The pickups' shapes, each built once and shared by every instance. All are centred on the
 * pickup's position and face the camera along +z.
 */
import * as THREE from 'three';
import { ACCENT, ball, donut, lathe, merge, mix, paint, paintBy, paintLit, place, shade, slab, softSlab, surf } from '../../style';
import { plate, rod } from '../catapult/kit';
import { starShape } from '../rockets/parts';

const ZAXIS = new THREE.Vector3(0, 0, 1);

export const COIN_R = 1.6;
export const BIG_SCALE = 1.55;
export const FUEL_H = 3.2;

/** A five-pointed star outline. */
export function star(r: number, inner: number, points = 5): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < points * 2; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / points;
    const rr = i % 2 ? inner : r;
    out.push([Math.cos(a) * rr, Math.sin(a) * rr]);
  }
  return out;
}

/** The milled edge every coin has: a ring of little teeth round the rim. */
function milled(r: number, n: number, depth: number): THREE.BufferGeometry[] {
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return paintLit(place(new THREE.BoxGeometry(0.12, ((r * Math.PI) / n) * 0.95, depth), { rot: [0, 0, a], at: [Math.cos(a) * r, Math.sin(a) * r, 0] }), ACCENT.coinDark, 0.1);
  });
}

/** A ring of beads on both faces. */
function beads(r: number, n: number, size: number, z: number, color: number): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];
  for (const side of [1, -1])
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      out.push(paintLit(place(new THREE.IcosahedronGeometry(size, 0), { at: [Math.cos(a) * r, Math.sin(a) * r, side * z] }), color, 0.2));
    }
  return out;
}

const metal = (g: THREE.BufferGeometry): THREE.BufferGeometry => surf(g, 'paint', 0.2);

/** Gold coin: thick, with a milled edge, a rolled rim and a fat star on both faces. Axis along z. */
export function coinGeometry(): THREE.BufferGeometry {
  const r = COIN_R;
  const parts = [paintLit(lathe([[-0.13, 0], [-0.13, r * 0.74], [-0.24, r * 0.8], [-0.24, r * 0.93], [-0.17, r * 0.985], [0.17, r * 0.985], [0.24, r * 0.93], [0.24, r * 0.8], [0.13, r * 0.74], [0.13, 0]], 22).rotateY(-Math.PI / 2), ACCENT.coin, 0.24)];
  // The sunk field a little deeper in colour, so that rim and star stand out.
  const c = new THREE.Color();
  const pos = parts[0]!.getAttribute('position');
  const col = parts[0]!.getAttribute('color');
  for (let i = 0; i < pos.count; i++) {
    const rr = Math.hypot(pos.getX(i), pos.getY(i));
    if (rr > r * 0.76) { if (Math.abs(pos.getZ(i)) > 0.2) c.setHex(0xffd84e); else continue; } else c.setHex(0xf8a81c);
    col.setXYZ(i, c.r, c.g, c.b);
  }
  for (const side of [1, -1]) {
    const s = slab(starShape(r * 0.52, 0.52), 0.26, 0.09);
    parts.push(place(paintLit(s, 0xffe468, 0.14), { rot: [0, side > 0 ? 0 : Math.PI, 0], at: [0, -0.03, side * 0.15] }));
  }
  parts.push(...milled(r * 0.985, 22, 0.3));
  return metal(merge(parts));
}

/** Big coin: a medal with a scalloped edge, a beaded ring and a cut ruby on both faces. */
export function bigCoinGeometry(): THREE.BufferGeometry {
  const r = COIN_R;
  const parts: THREE.BufferGeometry[] = [];
  const n = 12;
  const edge = Array.from({ length: n * 6 }, (_, i): [number, number] => {
    const a = (i / (n * 6)) * Math.PI * 2;
    const k = r * (0.92 + 0.1 * Math.sqrt(Math.abs(Math.cos((a * n) / 2))));
    return [Math.cos(a) * k, Math.sin(a) * k];
  });
  parts.push(paintLit(slab(edge, 0.46, 0.1), 0xffbf2c, 0.26));
  for (const side of [1, -1]) {
    parts.push(paintLit(place(donut(r * 0.76, 0.1, 28, 6), { at: [0, 0, side * 0.24] }), 0xffe26a, 0.2));
    parts.push(paintLit(place(donut(r * 0.5, 0.11, 8, 6), { rot: [0, 0, Math.PI / 8], at: [0, 0, side * 0.27] }), 0xffe26a, 0.2));
    // The ruby: table, crown and girdle, each face cut flat.
    const gem = new THREE.CylinderGeometry(r * 0.27, r * 0.47, 0.34, 8, 1).rotateX(Math.PI / 2).rotateZ(Math.PI / 8).toNonIndexed();
    gem.computeVertexNormals();
    const g = place(gem, { rot: [0, side > 0 ? 0 : Math.PI, 0], at: [0, 0, side * 0.36] });
    const p = g.getAttribute('position');
    const color = new Float32Array(p.count * 3);
    const c = new THREE.Color();
    for (let i = 0; i < p.count; i += 3) {
      // One tone per facet, light at the upper left: the way a gem is drawn in a comic.
      const mx = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3;
      const my = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3;
      const top = Math.abs(g.getAttribute('normal').getZ(i)) > 0.9;
      c.setHex(top ? 0xf5325c : mix(0x9a0d38, 0xff7a96, Math.min(1, Math.max(0, 0.5 + (my - mx) * 0.7))));
      for (let k = 0; k < 3; k++) color.set([c.r, c.g, c.b], (i + k) * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(color, 3));
    parts.push(g);
  }
  parts.push(...beads(r * 0.88, 12, 0.095, 0.25, ACCENT.white));
  return metal(merge(parts));
}

/** A drop of fuel, tip up. */
const DROP: [number, number][] = [[0, 0.62], [0.2, 0.3], [0.4, -0.02], [0.44, -0.28], [0.3, -0.52], [0, -0.62], [-0.3, -0.52], [-0.44, -0.28], [-0.4, -0.02], [-0.2, 0.3]];

/** Fuel can: a dented red jerrycan with a big drop on both sides, hanging from two balloons. */
export function fuelGeometry(): THREE.BufferGeometry {
  const w = 2.3;
  const h = 2.7;
  const d = 1.2;
  const y = -0.25;
  const top = y + h / 2;
  const parts: THREE.BufferGeometry[] = [];
  // The body: two pressed halves with a seam between them, one shoulder cut for the spout.
  const outline: [number, number][] = [[-w / 2 + 0.3, -h / 2], [w / 2 - 0.3, -h / 2], [w / 2, -h / 2 + 0.3], [w / 2, h / 2 - 0.75], [w / 2 - 0.62, h / 2], [-w / 2 + 0.3, h / 2], [-w / 2, h / 2 - 0.3], [-w / 2, -h / 2 + 0.3]];
  parts.push(paintLit(place(slab(outline, d, 0.24), { scale: [0.86, 0.88, 1], at: [0, y, 0] }), ACCENT.fuel, 0.24));
  parts.push(paintLit(place(slab(outline, 0.16, 0.05), { scale: [1.0, 1.0, 1], at: [0, y, 0] }), 0xc92c26, 0.16));
  for (const side of [1, -1]) {
    const rot: [number, number, number] = [0, side > 0 ? 0 : Math.PI, 0];
    // A pressed frame round the sign, the drop on it, a glint on the drop.
    parts.push(paintLit(place(new THREE.CylinderGeometry(0.8, 0.86, 0.12, 22).rotateX(Math.PI / 2), { at: [0, y - 0.1, side * (d / 2 + 0.02)], rot }), ACCENT.fuelBand, 0.08));
    parts.push(paintLit(place(softSlab(DROP, 0.12, 0.04, 3), { at: [0, y - 0.12, side * (d / 2 + 0.1)], rot }), 0xff9417, 0.1));
    parts.push(paintLit(place(softSlab([[-0.2, 0.06], [-0.12, -0.08], [-0.16, -0.3], [-0.28, -0.16]], 0.05, 0.015, 2), { at: [0, y - 0.12, side * (d / 2 + 0.18)], rot }), 0xfff6d8));
    // Rivets in the corners.
    for (const [bx, by] of [[-0.82, 0.95], [0.4, 0.98], [-0.82, -1.02], [0.82, -1.02]] as const)
      parts.push(paintLit(place(new THREE.CylinderGeometry(0.09, 0.11, 0.12, 6).rotateX(Math.PI / 2), { at: [bx * 0.98, y + by, side * (d / 2 + 0.02)] }), ACCENT.metal, 0.2));
  }
  // The handle: a bow of pipe on two feet.
  parts.push(paintLit(place(new THREE.TorusGeometry(0.44, 0.12, 6, 12, Math.PI), { scale: [1.15, 0.85, 1], at: [-0.38, top - 0.06, 0] }), 0xc92c26, 0.2));
  // The spout with its brass cap, on the cut shoulder.
  const slant = -Math.atan2(0.75, 0.62) + 0.1;
  parts.push(paintLit(place(new THREE.CylinderGeometry(0.27, 0.32, 0.34, 12), { rot: [0, 0, slant], at: [w / 2 - 0.22, top - 0.28, 0] }), ACCENT.metal, 0.24));
  parts.push(paintLit(place(new THREE.CylinderGeometry(0.33, 0.33, 0.24, 8), { rot: [0, 0, slant], at: [w / 2 + 0.02, top - 0.08, 0] }), ACCENT.coin, 0.24));
  // Two balloons on strings: that is how it stays up.
  const knot: [number, number, number] = [-0.38, top + 0.36, 0];
  for (const [bx, by, bz, size, color, light] of [[-1.0, top + 2.0, 0.12, 0.72, 0xffd23a, 0xfff6c0], [0.32, top + 2.3, -0.2, 0.8, 0x3fb8ff, 0xd8f4ff]] as const) {
    parts.push(paintLit(place(ball(size, 14, 10), { scale: [1, 1.18, 1], at: [bx, by, bz] }), color, 0.26));
    parts.push(paintLit(place(ball(size * 0.24, 7, 5), { scale: [0.7, 1.25, 0.4], rot: [0, 0, -0.5], at: [bx - size * 0.4, by + size * 0.5, bz + size * 0.78] }), light, 0));
    parts.push(paintLit(place(new THREE.ConeGeometry(size * 0.19, size * 0.24, 7), { at: [bx, by - size * 1.24, bz] }), shade(color, -0.14)));
    parts.push(paint(rod([bx, by - size * 1.28, bz], knot, 0.028, 4), ACCENT.white));
  }
  return metal(merge(parts));
}

/** Boost ring of radius 1, opening facing along x: a fat candy-striped hoop with bulbs, and arrows pointing the way. */
export function ringGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const n = 16;
  for (let i = 0; i < n; i++) {
    // Slanted stripes: every arc's ends are turned a little round the tube.
    const g = new THREE.TorusGeometry(1, 0.088, 8, 3, (Math.PI * 2) / n);
    const pos = g.getAttribute('position');
    const v = new THREE.Vector3();
    for (let k = 0; k < pos.count; k++) {
      v.fromBufferAttribute(pos, k).applyAxisAngle(ZAXIS, pos.getZ(k) * 1.1 + (i / n) * Math.PI * 2);
      pos.setXYZ(k, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
    paintBy(g.rotateY(Math.PI / 2), (p, _nrm, out) => out.setHex(i % 2 ? 0xffe98a : 0xff7a1e).multiplyScalar(0.82 + 0.3 * Math.max(0, Math.min(1, (p.x + 0.09) / 0.18))));
    parts.push(g);
  }
  // The hot inner edge.
  parts.push(paint(new THREE.TorusGeometry(0.915, 0.026, 5, 40).rotateY(Math.PI / 2), 0xfffbe0));
  // Arrows on the outside, pointing where it throws you.
  const arrow: [number, number][] = [[-0.2, 0.16], [0.02, 0.16], [0.21, 0], [0.02, -0.16], [-0.2, -0.16], [-0.03, 0]];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const g = slab(arrow, 0.07, 0.018).rotateX(Math.PI / 2 + a).translate(0.02, Math.cos(a) * 1.16, Math.sin(a) * 1.16);
    parts.push(paint(g, i % 2 ? 0xfff2ae : 0xffd23a));
  }
  return merge(parts);
}

/** The rush of air inside a boost ring: streaks along x that taper off, for a see-through material. */
export function rushGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4;
    const r = 0.25 + 0.6 * ((i * 0.37) % 1);
    const len = 0.5 + 0.5 * ((i * 0.61) % 1);
    const g = slab([[-len, 0], [0, 0.03], [len * 0.7, 0], [0, -0.03]], 0.02, 0);
    parts.push(paint(g.translate(0.35 * ((i * 0.83) % 1) - 0.1, Math.cos(a) * r, Math.sin(a) * r), 0xfff3c0));
  }
  return merge(parts);
}

/** A camera-facing quad (the halos and sparkles turn it toward the camera). */
export function quad(size = 1): THREE.BufferGeometry {
  return new THREE.PlaneGeometry(size, size);
}

/** A four-pointed glint for the big coins. */
export function glintGeometry(): THREE.BufferGeometry {
  const g = plate(star(1, 0.16, 4), 0.02, 0);
  return g;
}
