/**
 * Spaceport-zone pieces: hangars, fuel tanks, radar dishes (shared, turning), service trucks,
 * floodlight masts, a control tower, an assembly hall, launch gantries with rockets.
 */
import * as THREE from 'three';
import type { Rng } from '../../../core/math';
import { lathe, mix, paintBy, paintLit, place, shade } from '../../style';
import { Batch } from './batch';
import type { Kit } from './kit';
import { markShared } from './kit';

const c1 = new THREE.Color();
const c2 = new THREE.Color();
const c3 = new THREE.Color();

export interface PortColors {
  wall: number;
  wallTop: number;
  white: number;
  orange: number;
  yellow: number;
  dark: number;
  lamp: number;
  warm: number;
  beacon: number;
  steel: number;
}

export function portColors(kit: Kit, x: number, layer: 'near' | 'mid' | 'far' = 'near'): PortColors {
  const mid = kit.col(x, 'mid');
  const far = kit.col(x, 'far');
  const propB = kit.col(x, 'propB');
  const base = layer === 'far' ? far : layer === 'mid' ? mix(mid, propB, 0.1) : mix(kit.col(x, 'near'), propB, 0.2);
  return {
    wall: base,
    wallTop: mix(base, kit.col(x, 'rim'), 0.25),
    white: layer === 'far' ? mix(propB, far, 0.45) : mix(propB, mid, 0.18),
    orange: layer === 'far' ? mix(kit.col(x, 'propA'), far, 0.4) : kit.col(x, 'propA'),
    yellow: kit.col(x, 'groundAccent'),
    dark: shade(kit.col(x, 'near'), -0.1),
    lamp: kit.col(x, 'lamp'),
    warm: mix(kit.col(x, 'propA'), 0xfff0d0, 0.6),
    beacon: mix(kit.col(x, 'propA'), 0xff2a2a, 0.65),
    steel: mix(mid, propB, 0.4),
  };
}

/** An arched hangar, its open door toward the camera (+z), warm light spilling out. */
export function hangar(kit: Kit, rng: Rng, x: number, y: number, z: number, w: number, d: number, c: PortColors): void {
  const r = w / 2;
  // Half a cylinder: its axis turned from y to z, the upper half kept.
  const roof = new THREE.CylinderGeometry(r, r, d, 14, 1, true, Math.PI / 2, Math.PI);
  roof.rotateX(Math.PI / 2);
  roof.translate(x, y + 2, z);
  const ribs = new THREE.Color(c.wallTop);
  kit.add(paintBy(roof, (p, n, out) => {
    const k = Math.abs(((p.z - z) / d) * 8) % 1;
    out.setHex(c.wall).lerp(ribs, Math.max(0, n.y) * 0.45);
    if (k < 0.08) out.lerp(c1.setHex(c.white), 0.3);
  }));
  kit.solid.box(x, y - 0.5, z, w, 2.6, d, c1.setHex(c.wall), c2.setHex(c.wallTop));
  // Back wall and front frame (half discs).
  const half = (zz: number, sign: number): void => {
    for (let i = 0; i < 12; i++) {
      const a0 = (i / 12) * Math.PI;
      const a1 = ((i + 1) / 12) * Math.PI;
      const col = c1.setHex(shade(c.wall, 0.05));
      if (sign > 0) kit.solid.tri(x, y + 2, zz, x + Math.cos(a0) * r, y + 2 + Math.sin(a0) * r, zz, x + Math.cos(a1) * r, y + 2 + Math.sin(a1) * r, zz, 0, 0, 1, col);
      else kit.solid.tri(x, y + 2, zz, x + Math.cos(a1) * r, y + 2 + Math.sin(a1) * r, zz, x + Math.cos(a0) * r, y + 2 + Math.sin(a0) * r, zz, 0, 0, -1, col);
    }
  };
  half(z + d / 2, 1);
  half(z - d / 2, -1);
  // The door: a glowing opening with sliding panels either side, a stripe of hazard paint.
  const dw = w * 0.62;
  const dh = Math.min(r * 0.95, r + 1);
  kit.lit.rectZ(x, y + dh / 2, z + d / 2 + 0.08, dw, dh, c1.setHex(mix(c.warm, c.wall, 0.25)).multiplyScalar(0.42));
  // Light strips inside the door, like lamps hanging from the roof.
  for (let i = 0; i < 3; i++) kit.lit.rectZ(x, y + dh * (0.55 + i * 0.14), z + d / 2 + 0.12, dw * 0.8, 0.5, c2.setHex(mix(c.warm, 0xffffff, 0.4)).multiplyScalar(0.8));
  kit.solid.box(x - dw / 2 - 1, y, z + d / 2 + 0.6, 2.2, dh + 0.5, 1.2, c2.setHex(c.wallTop));
  kit.solid.box(x + dw / 2 + 1, y, z + d / 2 + 0.6, 2.2, dh + 0.5, 1.2, c2);
  for (let i = 0; i < 6; i++) kit.solid.rectZ(x - dw / 2 + (i + 0.5) * (dw / 6), y + dh + 0.6, z + d / 2 + 0.1, dw / 12, 0.9, i % 2 ? c3.setHex(c.yellow) : c3.setHex(c.dark));
  // Big number on the roof front.
  kit.lit.rectZ(x, y + 2 + r * 0.88, z + d / 2 + 0.1, 3, 1.2, c3.setHex(c.lamp).multiplyScalar(0.8));
  kit.spill.pool(x, y + 0.08, z + d / 2 + 10, dw * 0.6, c3.setHex(c.warm).multiplyScalar(0.22), 1, 0.8);
  kit.light(x, y + dh * 0.5, z + d / 2 + 2, dw * 0.9, c.warm, 0, -1, 0.25);
  // A rocket stage on a cradle inside, catching the light.
  if (rng.chance(0.6)) {
    const len = Math.min(d * 0.7, 26);
    const body = paintLit(place(lathe([[-len / 2, 0], [-len / 2, 1.8], [len / 2 - 3, 1.8], [len / 2, 0.4], [len / 2, 0]], 10), { rot: [0, Math.PI / 2, 0], at: [x, y + 2.6, z] }), c.white);
    kit.add(body);
  }
}

/** A vertical fuel tank with a dome, bands and a ladder. */
export function tank(kit: Kit, x: number, y: number, z: number, r: number, h: number, c: PortColors, band: number): void {
  const g = new THREE.CylinderGeometry(r, r, h, 14, 1, true).translate(x, y + h / 2, z);
  const b0 = new THREE.Color(c.white);
  const b1 = new THREE.Color(band);
  kit.add(paintBy(g, (p, n, out) => {
    const t = (p.y - y) / h;
    out.copy(b0);
    if (t > 0.5) out.lerp(c1.setHex(0xffffff), 0.05);
    if (n.x > 0.3) out.lerp(c1.setHex(c.dark), 0.15);
  }));
  for (const t of [0.22, 0.72]) {
    const band2 = new THREE.CylinderGeometry(r + 0.12, r + 0.12, h * 0.1, 14, 1, true).translate(x, y + h * t, z);
    kit.add(paintBy(band2, (_p, _n, out) => out.copy(b1)));
  }
  const dome = new THREE.SphereGeometry(r, 14, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.35, 1).translate(x, y + h, z);
  kit.add(paintLit(dome, c.white));
  kit.solid.box(x - r * 0.72, y, z + r * 0.72, 0.4, h + 0.8, 0.4, c1.setHex(c.steel));
  kit.light(x, y + h + r * 0.35 + 0.5, z, 2.4, c.beacon, 2.6);
}

/** A ball tank on legs. */
export function sphereTank(kit: Kit, x: number, y: number, z: number, r: number, c: PortColors): void {
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    kit.solid.box(x + Math.cos(a) * r * 0.75, y, z + Math.sin(a) * r * 0.75, 0.8, r * 1.2, 0.8, c1.setHex(c.steel));
  }
  const cy = y + r * 1.25;
  const g = new THREE.SphereGeometry(r, 14, 8).translate(x, cy, z);
  const white = new THREE.Color(c.white);
  const under = new THREE.Color(c.dark);
  kit.add(paintBy(g, (_p, n, out) => {
    out.copy(white).lerp(under, Math.max(0, -n.y) * 0.75 + Math.max(0, -n.x) * 0.15);
  }));
  // A walkway ring round the middle, in the hazard colour, with a ladder up the front.
  const ring = new THREE.CylinderGeometry(r * 1.04, r * 1.04, r * 0.16, 14, 1, true).translate(x, cy, z);
  kit.add(paintBy(ring, (_p, n, out) => out.setHex(c.orange).lerp(under, Math.max(0, -n.x) * 0.3)));
  kit.solid.box(x + r * 0.35, y, z + r * 0.93, 0.5, r * 1.25, 0.3, c1.setHex(c.steel));
  kit.light(x, cy + r + 0.4, z, 2.2, c.beacon, 2.4, -1, 0.9);
}

let dishG: THREE.BufferGeometry | null = null;
/** A radar dish (turns about y): bowl on a yoke, about 10 m across at scale 1. */
export function dishGeometry(): THREE.BufferGeometry {
  if (dishG) return dishG;
  const b = new Batch();
  const bowl = lathe([[0, 0], [0.4, 1.6], [0.9, 3.2], [1.5, 4.5], [1.7, 5]], 16);
  // Lathe is along x: the bowl opens toward +x. Tilt it up 30°.
  bowl.rotateZ(0.5);
  bowl.translate(0.3, 6.5, 0);
  paintBy(bowl, (_p, n, out) => out.setHex(0xe9f0ff).lerp(c1.setHex(0x8f9fd0), Math.max(0, -n.x) * 0.5));
  const back = lathe([[-0.6, 0], [-0.6, 1.2], [0, 1.4]], 10);
  back.rotateZ(0.5);
  back.translate(0.3, 6.5, 0);
  paintLit(back, 0x9fa9d6);
  b.geo(bowl);
  b.geo(back);
  // The feed horn on three short struts.
  b.roundBox(2.6, 8.3, 0, 0.6, 0.6, 0.6, 0.2, 0xffb07a);
  b.roundBox(1.5, 7.4, 0, 2.6, 0.3, 0.3, 0.1, 0xc9d3f0, undefined, 0, 0.5);
  b.roundBox(0, 4.2, 0, 1.6, 2.4, 1.6, 0.4, 0x7f8ac0);
  dishG = markShared(b.build());
  return dishG;
}

/** A service truck (tanker, box van or stairs truck), nose toward +x, headlights lit. */
export function truck(kit: Kit, rng: Rng, x: number, y: number, z: number, c: PortColors, rotY = 0): void {
  const kind = rng.int(0, 2);
  const paint = kind === 0 ? c.white : kind === 1 ? c.orange : c.yellow;
  const cs = Math.cos(rotY);
  const sn = Math.sin(rotY);
  const at = (lx: number, lz: number): [number, number] => [x + lx * cs + lz * sn, z - lx * sn + lz * cs];
  let p = at(3.2, 0);
  kit.solid.roundBox(p[0], y + 1.8, p[1], 2.6, 2.6, 2.6, 0.5, paint, undefined, rotY);
  kit.lit.rectZ(p[0] + 0.3, y + 2.3, p[1] + 1.32, 1.4, 0.8, c1.setHex(c.lamp).multiplyScalar(0.5));
  p = at(-1.4, 0);
  if (kind === 0) {
    const g = new THREE.CapsuleGeometry(1.25, 4.4, 3, 10).rotateZ(Math.PI / 2).rotateY(rotY).translate(p[0], y + 2.0, p[1]);
    kit.add(paintLit(g, c.white));
    p = at(-1.4, 0);
    kit.solid.roundBox(p[0], y + 2.0, p[1], 1.2, 2.7, 2.65, 0.3, c.orange, undefined, rotY);
  } else if (kind === 1) {
    kit.solid.roundBox(p[0], y + 2.1, p[1], 6, 3.2, 2.6, 0.4, mix(paint, 0xffffff, 0.2), undefined, rotY);
  } else {
    kit.solid.roundBox(p[0], y + 1.0, p[1], 6, 0.8, 2.6, 0.3, c.steel, undefined, rotY);
    for (let i = 0; i < 4; i++) {
      const q = at(-3.6 + i * 1.2, 0);
      kit.solid.box(q[0], y + 1.4, q[1], 1.3, 0.6 + i * 0.9, 2.2, c2.setHex(paint), c3.setHex(c.white));
    }
  }
  p = at(0, 0);
  kit.solid.roundBox(p[0], y + 0.6, p[1], 9.6, 0.9, 2.8, 0.3, c.dark, undefined, rotY);
  const hl = at(4.55, 0.8);
  kit.light(hl[0], y + 1.3, hl[1], 1.6, c.warm, 0, -1, 0.9);
  const hr = at(4.55, -0.8);
  kit.light(hr[0], y + 1.3, hr[1], 1.6, c.warm, 0, -1, 0.9);
  const bk = at(0.2, 0);
  kit.light(bk[0], y + 3.4, bk[1], 1.8, kind === 2 ? c.beacon : 0xffb030, 0.9);
}

/** A tall mast with a bank of floodlights and a pool of light on the apron. */
export function floodMast(kit: Kit, x: number, y: number, z: number, h: number, c: PortColors, aimZ: number): void {
  kit.solid.box(x, y, z, 0.9, h, 0.9, c1.setHex(c.steel));
  kit.solid.box(x, y + h, z, 5, 2, 1, c1, c2.setHex(c.wallTop));
  kit.lit.rectZ(x, y + h + 1, z + 0.55, 4.4, 1.4, c3.setHex(mix(c.lamp, 0xffffff, 0.6)));
  kit.light(x, y + h + 1, z + 1.2, 10, mix(c.lamp, 0xffffff, 0.5), 0, -1, 0.7);
  kit.spill.pool(x, y + 0.08, aimZ, 22, c3.setHex(mix(c.lamp, 0xffffff, 0.4)).multiplyScalar(0.12), 1.3, 0.9, 14);
  kit.light(x, y + h + 3, z, 1.6, c.beacon, 2.1);
}

/** An antenna mast with beacons up its length. */
export function antennaMast(kit: Kit, x: number, y: number, z: number, h: number, c: PortColors): void {
  kit.solid.box(x, y, z, 1.4, h * 0.5, 1.4, c1.setHex(c.white), c2.setHex(c.white));
  kit.solid.box(x, y + h * 0.5, z, 0.9, h * 0.5, 0.9, c1.setHex(c.orange), c2);
  for (const k of [0.33, 0.66, 1]) kit.light(x, y + h * k, z, 2.4 + k * 2, c.beacon, 1.9, k * 0.3);
  for (const k of [0.25, 0.6]) kit.solid.box(x, y + h * k, z, 3.2, 0.4, 0.4, c1.setHex(c.steel));
}

/** The control tower: a round shaft and a glass cab glowing teal. */
export function controlTower(kit: Kit, x: number, y: number, z: number, c: PortColors): void {
  const h = 46;
  const shaft = new THREE.CylinderGeometry(3.6, 4.6, h, 12).translate(x, y + h / 2, z);
  kit.add(paintLit(shaft, c.white));
  for (let i = 1; i < 6; i++) kit.lit.rectZ(x, y + i * 7.5, z + 4.3 - i * 0.15, 1.2, 2.2, c1.setHex(c.warm).multiplyScalar(0.7));
  const cab = new THREE.CylinderGeometry(8.5, 6.5, 2.4, 10).translate(x, y + h + 1.2, z);
  kit.add(paintLit(cab, c.wallTop));
  // Glass band: a ring of lit panes.
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    if (Math.sin(a) < -0.6) continue;
    const r = 8.1;
    const px = x + Math.cos(a) * r;
    const pz = z + Math.sin(a) * r;
    const g = new THREE.PlaneGeometry(4.6, 3.4).rotateY(Math.PI / 2 - a).translate(px, y + h + 4.2, pz);
    g.deleteAttribute('uv');
    paintBy(g, (_p, _n, out) => out.setHex(mix(c.lamp, 0xffffff, 0.25)));
    kit.glowPart(g);
  }
  const roof = new THREE.CylinderGeometry(9.2, 8.6, 1.4, 10).translate(x, y + h + 6.6, z);
  kit.add(paintLit(roof, c.white));
  kit.solid.box(x + 3, y + h + 7.2, z, 0.5, 9, 0.5, c1.setHex(c.steel));
  kit.light(x + 3, y + h + 16.5, z, 4, c.beacon, 1.5);
  kit.light(x, y + h + 4.2, z + 10, 22, c.lamp, -5, -1, 0.3);
}

/** The assembly hall: a huge block with tall lit doors and a painted stripe. */
export function assemblyHall(kit: Kit, rng: Rng, x: number, y: number, z: number, c: PortColors): void {
  const w = 70;
  const d = 60;
  const h = 95;
  kit.solid.box(x, y - 1, z, w, h + 1, d, c1.setHex(c.wall), c2.setHex(c.wallTop), c3.setHex(shade(c.wall, 0.08)));
  kit.solid.box(x - w * 0.62, y - 1, z, w * 0.3, h * 0.45, d * 0.8, c1, c2, c3);
  // Two tall door slots glowing.
  for (const dx of [-14, 14]) {
    kit.lit.rectZ(x + dx, y + h * 0.42, z + d / 2 + 0.08, 12, h * 0.78, c1.setHex(mix(c.warm, c.lamp, 0.3)).multiplyScalar(0.5));
    for (let k = 1; k < 8; k++) kit.solid.rectZ(x + dx, y + (h * 0.8 * k) / 8, z + d / 2 + 0.15, 12, 0.6, c2.setHex(c.wall));
  }
  // A big flag-like stripe and a star.
  kit.solid.rectZ(x + 30, y + h * 0.7, z + d / 2 + 0.1, 6, h * 0.5, c2.setHex(c.orange));
  kit.solid.rectZ(x + 30, y + h * 0.7, z + d / 2 + 0.12, 2, h * 0.5, c3.setHex(c.white));
  kit.solid.rectX(x - w / 2 - 0.1, y + h * 0.75, z, d * 0.7, 8, c2.setHex(c.orange), -1);
  for (let i = 0; i < 4; i++) kit.light(x - w / 2 + 5 + i * 20, y + h + 1, z + d / 2 - 2, 3, c.beacon, rng.range(1.6, 2.4));
}

/** A launch gantry (lattice tower with arms) and a rocket on its pad. Far landmark. */
export function launchPad(kit: Kit, rng: Rng, x: number, y: number, z: number, scale: number, c: PortColors): void {
  const h = 110 * scale;
  const tw = 12 * scale;
  const steel = c1.setHex(mix(c.steel, c.wall, 0.4)).clone();
  const steelTop = c2.setHex(c.wallTop).clone();
  kit.solid.box(x + 8 * scale, y - 2, z, 70 * scale, 6 * scale, 50 * scale, steel, steelTop);
  // Lattice: four legs and many floors.
  for (const dx of [-tw / 2, tw / 2]) for (const dz of [-tw / 2, tw / 2]) kit.solid.box(x + dx, y, z + dz, 1.2 * scale, h, 1.2 * scale, steel, steelTop);
  const floors = 11;
  for (let i = 1; i <= floors; i++) {
    const yy = y + (h * i) / floors;
    kit.solid.box(x, yy, z, tw + 1, 1 * scale, tw + 1, steel, steelTop);
    if (i % 3 === 0) kit.lit.rectZ(x, yy + 1.4 * scale, z + tw / 2 + 0.6, tw * 0.7, 0.9 * scale, c3.setHex(c.warm).multiplyScalar(0.7));
  }
  // Arms to the rocket.
  const rx = x + 22 * scale;
  for (const k of [0.5, 0.78]) kit.solid.box(x + 11 * scale, y + h * k, z, 20 * scale, 2.2 * scale, 3 * scale, steel, steelTop);
  // The rocket: white body, orange stage band, nose.
  const rh = h * 0.92;
  const R = 4.2 * scale;
  const rocket = lathe([[0, R * 1.2], [rh * 0.05, R], [rh * 0.55, R], [rh * 0.58, R * 0.8], [rh * 0.8, R * 0.8], [rh * 0.92, R * 0.45], [rh, 0]], 12);
  rocket.rotateZ(Math.PI / 2);
  rocket.translate(rx, y + 3 * scale, z);
  const white = new THREE.Color(c.white);
  const orange = new THREE.Color(c.orange);
  kit.add(paintBy(rocket, (p, n, out) => {
    const t = (p.y - y) / rh;
    out.copy(t > 0.3 && t < 0.42 ? orange : white);
    if (n.x > 0.3) out.lerp(c3.setHex(c.wall), 0.25);
  }));
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.6;
    kit.solid.box(rx + Math.cos(a) * R * 1.2, y + 3 * scale, z + Math.sin(a) * R * 1.2, 2 * scale, rh * 0.12, 2 * scale, orange, orange);
  }
  // Beacons and floodlights bathing the rocket.
  kit.light(x, y + h + 2, z, 5 * scale + 2, c.beacon, rng.range(1.5, 2.3));
  kit.light(x, y + h * 0.5, z + tw / 2 + 1, 4 * scale + 2, c.beacon, rng.range(1.5, 2.3));
  kit.light(rx, y + rh * 0.45, z + R + 6, rh * 0.5, mix(c.lamp, 0xffffff, 0.5), -6, -1, 0.22);
}
