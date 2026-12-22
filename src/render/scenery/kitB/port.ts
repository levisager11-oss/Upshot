/**
 * What stands about at the spaceport, built like kit A's props (kitA/batch.ts): rockets of all
 * shapes, hangars you can look into, tanks, trucks, a control tower, the assembly hall, a crawler
 * with a rocket on its back, launch pads. Base at y = 0, fronts toward +z, trucks head for +x.
 */
import * as THREE from 'three';
import { ball, cone, donut, lathe, mix, paintBy, paintLit, post, roundedBox } from '../../style';
import { Proto, type Paint, type PartSpec } from '../kitA/batch';
import { at, block, plate, vlathe } from '../kitA/shapes';
import { Batch } from './batch';
import type { Kit } from './kit';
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

const WHITE: Paint = 0xfffaf2;
const RED: Paint = 0xf0483c;
const CORAL: Paint = 0xff7a4a;
const TEAL: Paint = 0x2fb8b4;
const YELLOW: Paint = 0xffc533;
const BLUE: Paint = 0x3f86ee;
const NAVY: Paint = 0x3a437e;
const STEEL: Paint = 0xc4cdf0;
const TYRE: Paint = 0x34345c;
const WARM: Paint = 0xffe08a;
const CYAN: Paint = 0x9df2ff;

/** A round rod between two points. */
export function rod(a: readonly [number, number, number], b: readonly [number, number, number], r: number, seg = 6, r2 = r): THREE.BufferGeometry {
  const va = new THREE.Vector3(...a);
  const d = new THREE.Vector3(...b).sub(va);
  const g = new THREE.CylinderGeometry(r2, r, d.length(), seg, 1, true).translate(0, d.length() / 2, 0);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  return g.translate(...a);
}

/** A band of squares round a body between two heights, every second one in `paint`. */
export function checks(r: number, y0: number, y1: number, n: number, rows: number, paint: Paint, surf: 'paint' | 'metal' = 'paint'): PartSpec[] {
  const out: PartSpec[] = [];
  const h = (y1 - y0) / rows;
  for (let j = 0; j < rows; j++) for (let i = 0; i < n; i += 2) {
    out.push({ geo: at(new THREE.CylinderGeometry(r, r, h, 2, 1, true, ((i + (j % 2)) / n) * Math.PI * 2, (Math.PI * 2) / n), 0, y0 + h * (j + 0.5), 0), paint, surf });
  }
  return out;
}

function star(r: number, thick: number): THREE.BufferGeometry {
  const o: [number, number][] = [];
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i / 10) * Math.PI * 2;
    const k = i % 2 ? r * 0.45 : r;
    o.push([Math.cos(a) * k, Math.sin(a) * k]);
  }
  return plate(o, thick, thick * 0.3);
}

/** Fins round the foot of a rocket: outline [out from the body, up]. */
function fins(n: number, r: number, outline: readonly (readonly [number, number])[], paint: Paint, turn = 0.4): PartSpec[] {
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2 + turn;
    const g = plate(outline, 0.55, 0.16).translate(r, 0, 0).rotateY(-a);
    return { geo: g, paint, surf: 'paint' } as PartSpec;
  });
}

/** A porthole with a bright rim. */
function porthole(y: number, r: number, size: number, rim: Paint): PartSpec[] {
  return [
    { geo: at(donut(size, size * 0.28, 14, 5), 0, y, r), paint: rim, surf: 'metal' },
    { geo: at(new THREE.CircleGeometry(size, 14), 0, y, r + 0.12), paint: CYAN, surf: 'lamp' },
  ];
}

/** Five toy rockets, 24 to 34 m tall, standing upright. */
export function rocketModel(kind: number): Proto {
  const k = kind % 5;
  return once(`rocket${k}`, () => {
    if (k === 0) {
      // The classic: a fat red and white one.
      return [
        { geo: vlathe([[1.4, 1.5], [2.4, 2.2], [6, 3.3], [11, 3.7], [16, 3.5]], 16), paint: WHITE, surf: 'paint' },
        { geo: vlathe([[16, 3.5], [16.2, 3.56], [18, 3.3], [22, 2.2], [25, 1.0], [26.4, 0.2]], 16), paint: RED, surf: 'paint' },
        { geo: vlathe([[25.6, 0.6], [26.6, 0.5], [28.6, 0.12]], 8), paint: YELLOW, surf: 'metal' },
        ...checks(3.62, 6.6, 9.6, 12, 2, RED),
        ...fins(3, 2.4, [[0, 7], [3.4, 2.2], [3.8, -0.6], [2.2, 0], [0, 2]], RED),
        { geo: vlathe([[0.2, 1.9], [1.5, 1.3], [2, 1.2]], 12), paint: NAVY, surf: 'metal' },
        ...porthole(13.4, 3.58, 1.15, YELLOW),
      ];
    }
    if (k === 1) {
      // Tall and slim, three stages.
      return [
        { geo: vlathe([[1.5, 2.5], [2, 2.6], [14, 2.6], [14.6, 2.7]], 16), paint: WHITE, surf: 'metal' },
        { geo: vlathe([[14.6, 2.7], [16, 2.1], [23, 2.1], [23.6, 2.2]], 16), paint: YELLOW, surf: 'metal' },
        { geo: vlathe([[23.6, 2.2], [24.8, 1.8], [28, 1.8], [30.6, 1.1], [32.6, 0.15]], 14), paint: WHITE, surf: 'metal' },
        ...checks(2.66, 3.4, 6.4, 8, 1, NAVY, 'metal'),
        ...checks(2.66, 9.6, 12.6, 8, 1, NAVY, 'metal'),
        { geo: vlathe([[32.2, 0.22], [35.5, 0.12]], 6), paint: RED },
        ...fins(4, 2.4, [[0, 5], [2.2, 1.8], [2.2, 0.2], [0, 0.6]], YELLOW),
        ...[0, 1, 2, 3].map((i) => ({ geo: at(vlathe([[0, 1.0], [1.7, 0.6]], 9), Math.cos(i * 1.57 + 0.8) * 1.3, 0.1, Math.sin(i * 1.57 + 0.8) * 1.3), paint: NAVY, surf: 'metal' }) as PartSpec),
        ...porthole(26.4, 1.84, 0.7, RED),
      ];
    }
    if (k === 2) {
      // A blue dart on three long legs.
      return [
        { geo: vlathe([[3, 0.9], [4.4, 1.9], [9, 2.7], [14, 2.5], [20, 1.5], [25, 0.5], [27, 0.1]], 14), paint: BLUE, surf: 'paint' },
        { geo: vlathe([[12.4, 2.66], [12.5, 2.72], [13.9, 2.62], [14, 2.5]], 14), paint: WHITE, surf: 'paint' },
        { geo: vlathe([[7, 2.62], [7.1, 2.68], [8.1, 2.72], [8.2, 2.66]], 14), paint: WHITE, surf: 'paint' },
        { geo: at(cone(0.62, 3.2, 8), 0, 24.6, 0), paint: YELLOW, surf: 'metal' },
        ...fins(3, 1.7, [[0, 9.4], [2.6, 7.4], [4.8, 0], [4.2, 0], [2.6, 4.2], [0, 4.6]], CORAL),
        { geo: vlathe([[1.6, 1.4], [3.2, 0.8]], 10), paint: NAVY, surf: 'metal' },
        ...porthole(10.6, 2.64, 0.95, YELLOW),
      ];
    }
    if (k === 3) {
      // A teal one with two boosters.
      const parts: PartSpec[] = [
        { geo: vlathe([[1.4, 2.6], [2, 2.8], [18, 2.8], [21, 2.2], [24, 1.1], [25.6, 0.15]], 16), paint: WHITE, surf: 'metal' },
        { geo: vlathe([[17.4, 2.86], [18.2, 2.84], [21.05, 2.26], [24.1, 1.14], [25.9, 0.15]], 16), paint: TEAL, surf: 'metal' },
        { geo: vlathe([[5, 2.86], [7, 2.86]], 16), paint: TEAL, surf: 'metal' },
        { geo: at(star(1.7, 0.3), 0, 12, 2.86), paint: YELLOW },
        { geo: vlathe([[0, 1.7], [1.6, 1.1]], 12), paint: NAVY, surf: 'metal' },
      ];
      for (const s of [-1, 1]) {
        parts.push({ geo: at(vlathe([[1.2, 1.3], [1.8, 1.5], [12, 1.5], [14, 0.9], [15.2, 0.1]], 12), s * 4.2, 0, 0), paint: CORAL, surf: 'metal' });
        parts.push({ geo: at(vlathe([[0.1, 1.1], [1.3, 0.7]], 10), s * 4.2, 0, 0), paint: NAVY, surf: 'metal' });
        parts.push({ geo: at(vlathe([[8.6, 1.54], [9.8, 1.54]], 12), s * 4.2, 0, 0), paint: WHITE, surf: 'metal' });
      }
      return parts;
    }
    // A stubby pink one with rings, like a spinning top.
    return [
      { geo: vlathe([[2, 1.6], [4, 3.6], [9, 4.6], [14, 4.0], [18, 2.4], [21, 0.9], [22, 0.3]], 18), paint: 0xff8fb4, surf: 'paint' },
      { geo: at(donut(4.75, 0.5, 24, 6), 0, 8.6, 0, Math.PI / 2), paint: YELLOW, surf: 'metal' },
      { geo: at(donut(3.15, 0.36, 22, 6), 0, 16.4, 0, Math.PI / 2), paint: YELLOW, surf: 'metal' },
      { geo: vlathe([[21.6, 0.35], [24, 0.2]], 7), paint: STEEL, surf: 'metal' },
      { geo: at(ball(0.7, 10, 7), 0, 24.4, 0), paint: RED },
      ...[0, 1, 2, 3].map((i) => {
        const a = i * 1.57 + 0.6;
        return { geo: rod([Math.cos(a) * 3.0, 4.6, Math.sin(a) * 3.0], [Math.cos(a) * 5.4, 0.2, Math.sin(a) * 5.4], 0.34), paint: WHITE, surf: 'metal' } as PartSpec;
      }),
      { geo: vlathe([[0.6, 1.7], [2.2, 1.1]], 12), paint: NAVY, surf: 'metal' },
      ...porthole(12.2, 4.28, 1.25, WHITE),
    ];
  });
}
export const ROCKETS = 5;

function wheelRow(xs: readonly number[], z: number, r: number): PartSpec[] {
  return xs.flatMap((x) => [1, -1].flatMap((s) => [
    { geo: at(new THREE.CylinderGeometry(r, r, 0.5, 10), x, r, s * z, Math.PI / 2), paint: TYRE } as PartSpec,
    { geo: at(new THREE.CylinderGeometry(r * 0.5, r * 0.5, 0.58, 6), x, r, s * z, Math.PI / 2), paint: YELLOW } as PartSpec,
  ]));
}

function cab(x: number, paint: Paint): PartSpec[] {
  return [
    { geo: at(roundedBox(2.7, 2.5, 2.6, 0.5, 1), x, 2.0, 0), paint, surf: 'paint' },
    { geo: at(roundedBox(1.9, 0.95, 2.66, 0.2, 1), x + 0.2, 2.55, 0), paint: 0x7fc8f4 },
    { geo: at(roundedBox(0.3, 0.95, 2.2, 0.1, 1), x + 1.3, 2.55, 0), paint: 0x7fc8f4 },
    { geo: at(ball(0.36, 8, 6), x + 0.3, 2.5, 0.75), paint: 0xffd2ac },
    { geo: at(ball(0.4, 8, 5), x + 0.3, 2.72, 0.72, 0, 0, 0, [1, 0.6, 1]), paint: YELLOW },
    ...[1, -1].map((s) => ({ geo: at(ball(0.26, 7, 5), x + 1.36, 1.35, s * 0.85, 0, 0, 0, [0.5, 1, 1]), paint: 0xfff3c4, surf: 'lamp' }) as PartSpec),
    { geo: at(new THREE.CylinderGeometry(0.24, 0.28, 0.36, 8), x - 0.3, 3.4, 0), paint: 0xff9a2a, surf: 'lamp' },
  ];
}

/** Service trucks, 9.5 m: 0 tanker, 1 van with a star, 2 stairs, 3 a rocket on a trailer, 4 baggage train. */
export function truck(kind: number): Proto {
  const k = kind % 5;
  return once(`truck${k}`, () => {
    const chassis: PartSpec = { geo: at(roundedBox(9.6, 0.5, 2.3, 0.15, 1), 0, 0.95, 0), paint: NAVY, surf: 'metal' };
    if (k === 0) {
      return [chassis, ...wheelRow([-3.4, -2, 3.3], 1.1, 0.62), ...cab(3.4, CORAL),
        { geo: at(new THREE.CapsuleGeometry(1.35, 4.2, 4, 14), -1.5, 2.5, 0, 0, 0, Math.PI / 2), paint: WHITE, surf: 'metal' },
        ...[-3.2, -1.5, 0.2].map((x) => ({ geo: at(new THREE.CylinderGeometry(1.42, 1.42, 0.4, 14, 1, true), x, 2.5, 0, 0, 0, Math.PI / 2), paint: CORAL }) as PartSpec),
      ];
    }
    if (k === 1) {
      return [chassis, ...wheelRow([-3, 3.3], 1.1, 0.68), ...cab(3.4, TEAL),
        { geo: at(roundedBox(6.4, 3.1, 2.8, 0.35, 1), -1.5, 2.7, 0), paint: WHITE, surf: 'metal' },
        { geo: at(roundedBox(6.5, 0.6, 2.86, 0.1, 1), -1.5, 1.7, 0), paint: TEAL },
        ...[1, -1].map((s) => ({ geo: at(star(0.95, 0.12), -1.5, 3.1, s * 1.45), paint: YELLOW }) as PartSpec),
      ];
    }
    if (k === 2) {
      const parts: PartSpec[] = [chassis, ...wheelRow([-3, 3.3], 1.1, 0.68), ...cab(3.4, YELLOW)];
      for (let i = 0; i < 8; i++) parts.push({ geo: at(roundedBox(0.85, 0.28, 1.9, 0.06, 1), 0.9 - i * 0.72, 1.5 + i * 0.62, 0), paint: i % 2 ? WHITE : STEEL, surf: 'metal' });
      for (const z of [1, -1]) {
        parts.push({ geo: rod([1.3, 1.3, z], [-4.6, 6.4, z], 0.12, 5), paint: RED });
        parts.push({ geo: rod([1.3, 2.4, z], [-4.6, 7.5, z], 0.1, 5), paint: WHITE });
        parts.push({ geo: rod([-4.2, 1, z], [-4.4, 6.2, z], 0.14, 5), paint: STEEL });
      }
      parts.push({ geo: at(roundedBox(1.7, 0.25, 2.2, 0.06, 1), -5, 6.4, 0), paint: YELLOW });
      return parts;
    }
    if (k === 3) {
      const nose = lathe([[-5, 0], [-5, 1.1], [-4.6, 1.35], [2.4, 1.45], [4.4, 0.9], [5.6, 0.1]], 14).translate(-2.6, 3, 0);
      const parts: PartSpec[] = [
        { geo: at(roundedBox(14, 0.5, 2.3, 0.15, 1), -2.2, 0.95, 0), paint: NAVY, surf: 'metal' },
        ...wheelRow([-8, -6.4, -4.8, 3.3], 1.1, 0.6), ...cab(3.4, BLUE),
        { geo: nose, paint: WHITE, surf: 'metal' },
        { geo: lathe([[2.2, 1.48], [2.4, 1.5], [4.45, 0.95], [5.7, 0.1]], 14).translate(-2.6, 3, 0), paint: RED, surf: 'paint' },
        { geo: lathe([[-3.4, 1.42], [-2.4, 1.44]], 14).translate(-2.6, 3, 0), paint: RED, surf: 'paint' },
      ];
      for (const x of [-6, -1.6]) parts.push({ geo: at(roundedBox(0.6, 1.3, 2.4, 0.12, 1), x, 1.6, 0), paint: YELLOW });
      for (let i = 0; i < 4; i++) {
        const g = plate([[-1.6, 0], [0.7, 0], [-0.6, 1.5], [-1.9, 1.7]], 0.3, 0.08).translate(-6, 1.2, 0);
        g.rotateX(i * 1.57 + 0.78).translate(0, 3, 0);
        parts.push({ geo: g, paint: RED, surf: 'paint' });
      }
      return parts;
    }
    const parts: PartSpec[] = [];
    parts.push(...wheelRow([3.6, 5], 0.8, 0.42), { geo: at(roundedBox(2.4, 0.9, 1.7, 0.25, 1), 4.3, 1.0, 0), paint: RED, surf: 'paint' });
    parts.push({ geo: at(ball(0.34, 8, 6), 3.9, 2.35, 0), paint: 0xffd2ac }, { geo: at(cone(0.45, 1.1, 8), 3.9, 1.4, 0), paint: 0xff8a2a }, { geo: at(ball(0.38, 8, 5), 3.9, 2.52, 0, 0, 0, 0, [1, 0.6, 1]), paint: YELLOW });
    const cases = [0xf0705c, 0x3f86ee, 0xffc533, 0x9a62dc, 0x3cbc7a, 0xff8fb4];
    for (let w = 0; w < 3; w++) {
      const x = 1.6 - w * 2.9;
      parts.push(...wheelRow([x - 0.8, x + 0.8], 0.75, 0.34), { geo: at(roundedBox(2.5, 0.25, 1.7, 0.08, 1), x, 0.75, 0), paint: STEEL, surf: 'metal' });
      for (let i = 0; i < 3; i++) parts.push({ geo: at(roundedBox(0.7, 0.8 + (i % 2) * 0.4, 1.1, 0.12, 1), x - 0.75 + i * 0.76, 1.35 + (i % 2) * 0.18, 0.1 - i * 0.1), paint: cases[(w * 3 + i) % 6]!, surf: 'planks' });
    }
    return parts;
  });
}

function archOutline(ro: number, ri: number, h: number, seg = 14): [number, number][] {
  const o: [number, number][] = [[ro, 0]];
  for (let i = 0; i <= seg; i++) o.push([Math.cos((i / seg) * Math.PI) * ro, h + Math.sin((i / seg) * Math.PI) * ro]);
  o.push([-ro, 0], [-ri, 0]);
  for (let i = seg; i >= 0; i--) o.push([Math.cos((i / seg) * Math.PI) * ri, h + Math.sin((i / seg) * Math.PI) * ri]);
  o.push([ri, 0]);
  return o;
}

/** An arched hangar, 42 m wide and 44 m deep, its door up, a warm hall behind it. `$c` is the roof. */
export function hangar(): Proto {
  return once('hangar', () => {
    const parts: PartSpec[] = [
      { geo: plate(archOutline(21, 19.8, 3), 44, 0.2), paint: '$c', surf: 'metal' },
      { geo: at(plate(archOutline(21.8, 18.9, 3), 1.8, 0.3), 0, 0, 22), paint: WHITE, surf: 'paint' },
    ];
    for (let i = 0; i < 4; i++) parts.push({ geo: at(plate(archOutline(21.5, 20.6, 3, 12), 0.9, 0.15), 0, 0, -20 + i * 11), paint: WHITE, surf: 'paint' });
    // The lit hall: back wall, lamps in rows, a floor of light.
    const back: [number, number][] = [[19.9, 0], ...Array.from({ length: 15 }, (_, i) => [Math.cos((i / 14) * Math.PI) * 19.9, 3 + Math.sin((i / 14) * Math.PI) * 19.9] as [number, number]), [-19.9, 0]];
    parts.push({ geo: at(plate(back, 0.5, 0.1), 0, 0, -12), paint: 0xffb45e, surf: 'lamp' });
    parts.push({ geo: at(new THREE.PlaneGeometry(39, 34), 0, 0.15, 5, -Math.PI / 2), paint: 0xffcf8a, surf: 'lamp' });
    for (let i = 0; i < 4; i++) parts.push({ geo: at(block(1.2, 9, 0.3), -12 + i * 8, 0, -11.5), paint: i % 2 ? 0xe88a3e : 0xd9743a, surf: 'lamp' });
    for (const x of [-9, 0, 9]) parts.push({ geo: at(block(5, 0.4, 1), x, 16.5, 12), paint: 0xfffbe0, surf: 'lamp' });
    // The sliding door halves pushed aside, with hazard stripes.
    for (const s of [-1, 1]) {
      parts.push({ geo: at(roundedBox(6, 13, 1.1, 0.2, 1), s * 17.6, 6.5, 23.2), paint: '$c', shade: -0.12, surf: 'metal' });
      for (let i = 0; i < 6; i++) parts.push({ geo: at(block(0.7, 2.2, 1.2), s * 15.1, i * 2.2, 23.2), paint: i % 2 ? YELLOW : NAVY });
    }
    // The hangar's sign: a round plate with a star above the door.
    parts.push({ geo: at(new THREE.CylinderGeometry(3.2, 3.2, 0.7, 20), 0, 25, 22.9, Math.PI / 2), paint: NAVY });
    parts.push({ geo: at(donut(3.2, 0.4, 20, 5), 0, 25, 23.2), paint: YELLOW });
    parts.push({ geo: at(star(2.3, 0.4), 0, 25, 23.5), paint: 0xffe25c, surf: 'lamp' });
    return parts;
  });
}

/** An upright tank with stripes, a dome, a ladder and a railing: radius 8, height 24. `$c` is the stripe. */
export function tank(): Proto {
  return once('tank', () => {
    const parts: PartSpec[] = [
      { geo: vlathe([[0, 8.3], [1, 8.3], [1.1, 8], [24, 8]], 20), paint: WHITE, surf: 'metal' },
      { geo: vlathe([[24, 8], [25.6, 6.4], [26.6, 3.6], [27, 0.1]], 20), paint: '$c', surf: 'metal' },
      { geo: vlathe([[4, 8.12], [7.4, 8.12]], 20), paint: '$c', surf: 'metal' },
      { geo: vlathe([[8.4, 8.12], [9.2, 8.12]], 20), paint: '$c', surf: 'metal' },
      { geo: at(donut(8.3, 0.16, 20, 4), 0, 25.4, 0, Math.PI / 2), paint: YELLOW },
      { geo: at(star(2.6, 0.4), 0, 16, 8.05), paint: '$c' },
      { geo: vlathe([[26.6, 0.9], [28.6, 0.7]], 8), paint: STEEL, surf: 'metal' },
    ];
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      parts.push({ geo: rod([Math.cos(a) * 8.3, 24, Math.sin(a) * 8.3], [Math.cos(a) * 8.3, 25.4, Math.sin(a) * 8.3], 0.1, 4), paint: YELLOW });
    }
    for (const x of [-0.6, 0.6]) parts.push({ geo: rod([x + 5.6, 0, 6.2], [x + 5.6, 25, 6.2], 0.12, 4), paint: RED });
    for (let i = 0; i < 12; i++) parts.push({ geo: at(block(1.2, 0.14, 0.14), 5.6, 1.4 + i * 2, 6.2), paint: RED });
    return parts;
  });
}

/** A ball tank on legs, radius 6, with a painted belt. */
export function sphereTank(): Proto {
  return once('sphereTank', () => {
    const parts: PartSpec[] = [
      { geo: at(ball(6, 18, 12), 0, 8.4, 0), paint: WHITE, surf: 'metal' },
      { geo: vlathe([[7.2, 6.12], [8.4, 6.22], [9.6, 6.12]], 20), paint: '$c', surf: 'metal' },
      { geo: at(donut(6.5, 0.2, 20, 4), 0, 10.4, 0, Math.PI / 2), paint: YELLOW },
      { geo: vlathe([[14, 1.1], [15.4, 0.9]], 8), paint: '$c', surf: 'metal' },
    ];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      parts.push({ geo: rod([Math.cos(a) * 6.2, 0, Math.sin(a) * 6.2], [Math.cos(a) * 5.4, 8, Math.sin(a) * 5.4], 0.34, 6), paint: STEEL, surf: 'metal' });
    }
    parts.push({ geo: rod([4.2, 0, 7.4], [2, 12, 4.4], 0.3, 5), paint: RED });
    return parts;
  });
}

let dishG: THREE.BufferGeometry | null = null;
/** A radar dish (turns about y), about 10 m across at scale 1. */
export function dishGeometry(): THREE.BufferGeometry {
  if (dishG) return dishG;
  const b = new Batch();
  b.as('metal');
  const bowl = lathe([[0, 0], [0.4, 1.6], [0.9, 3.2], [1.5, 4.5], [1.75, 5.0]], 18);
  bowl.rotateZ(0.5).translate(0.3, 6.5, 0);
  paintBy(bowl, (_p, n, out) => out.setHex(0xfffaf2).lerp(new THREE.Color(0x9fb0ec), Math.max(0, -n.x) * 0.35));
  b.geo(bowl);
  b.as('plain');
  b.geo(paintLit(donut(5.0, 0.22, 20, 5).rotateY(Math.PI / 2).translate(1.75, 0, 0).rotateZ(0.5).translate(0.3, 6.5, 0), 0xff7a4a));
  b.geo(paintLit(donut(2.6, 0.12, 16, 4).rotateY(Math.PI / 2).translate(0.86, 0, 0).rotateZ(0.5).translate(0.3, 6.5, 0), 0xff7a4a));
  b.geo(paintLit(lathe([[-0.7, 0], [-0.7, 1.2], [0, 1.5]], 10).rotateZ(0.5).translate(0.3, 6.5, 0), 0x7f8ae0));
  for (const s of [1, 0, -1]) b.geo(paintLit(rod([1.4, 6.6 + (s ? 0.6 : 2.6), s * 2.4], [3.7, 8.7, 0], 0.1, 4), 0x5a64b0));
  b.geo(paintLit(ball(0.5, 9, 7).translate(3.8, 8.8, 0), 0xff5a4a));
  b.geo(paintLit(post(0.7, 1.3, 5.4, 10), 0xc4cdf0));
  b.roundBox(0, 5.4, 0, 1.8, 1.8, 2.2, 0.4, 0x7f8ae0);
  dishG = markShared(b.build());
  return dishG;
}

export function dishBase(): Proto {
  return once('dishBase', () => [
    { geo: vlathe([[-0.4, 3.6], [0.7, 3.4], [0.8, 0.5]], 12), paint: STEEL, surf: 'stone' },
    { geo: at(roundedBox(2.4, 2.2, 1.8, 0.3, 1), 3.4, 1.0, 1.6), paint: CORAL, surf: 'metal' },
  ]);
}

/** A lamp mast, 26 m: a lattice post with six lamps looking down toward +z. */
export function floodMast(): Proto {
  return once('floodMast', () => {
    const parts: PartSpec[] = [{ geo: vlathe([[0, 1.1], [0.8, 1.0], [1, 0.5], [26, 0.34]], 8), paint: STEEL, surf: 'metal' }];
    for (let i = 0; i < 4; i++) parts.push({ geo: vlathe([[5 + i * 5, 0.62 - i * 0.05], [6.2 + i * 5, 0.6 - i * 0.05]], 8), paint: RED });
    parts.push({ geo: at(roundedBox(6.4, 3.4, 0.8, 0.25, 1), 0, 27.4, 0.2, 0.42), paint: NAVY, surf: 'metal' });
    for (let i = 0; i < 6; i++) parts.push({ geo: at(new THREE.CylinderGeometry(0.72, 0.6, 0.5, 10), -2 + (i % 3) * 2, 27.4 + (i < 3 ? 0.8 : -0.7), 0.75 + (i < 3 ? 0.3 : -0.3), Math.PI / 2 + 0.42), paint: 0xfff8d8, surf: 'lamp' });
    return parts;
  });
}

/** A radio mast with stays, 40 m, red and white. */
export function antennaMast(): Proto {
  return once('antennaMast', () => {
    const parts: PartSpec[] = [];
    for (let i = 0; i < 8; i++) parts.push({ geo: at(new THREE.CylinderGeometry(0.62 - i * 0.055, 0.68 - i * 0.055, 5, 6, 1, true), 0, 2.5 + i * 5, 0), paint: i % 2 ? WHITE : RED });
    for (const [y, r] of [[22, 1.8], [31, 1.3]] as const) parts.push({ geo: at(new THREE.CylinderGeometry(r, r * 0.6, 0.7, 10), 0, y, 0), paint: STEEL });
    for (let i = 0; i < 3; i++) {
      const a = i * 2.1 + 0.5;
      parts.push({ geo: rod([0, 30, 0], [Math.cos(a) * 14, 0, Math.sin(a) * 14], 0.07, 3), paint: NAVY });
    }
    parts.push({ geo: at(ball(0.8, 8, 6), 0, 40.6, 0), paint: 0xff5a4a, surf: 'lamp' });
    return parts;
  });
}

/** The control tower, 58 m: a striped shaft like a lighthouse, a glass crown, a turning-looking radar bar. */
export function controlTower(): Proto {
  return once('controlTower', () => {
    const r = (y: number): number => 6.4 - 2.6 * Math.min(1, y / 30) + Math.max(0, y - 36) * 0.16;
    const parts: PartSpec[] = [];
    for (let i = 0; i < 11; i++) parts.push({ geo: vlathe([[i * 4, r(i * 4)], [i * 4 + 4, r(i * 4 + 4)]], 18), paint: i % 2 ? CORAL : WHITE, surf: 'paint' });
    parts.push({ geo: vlathe([[43, 5.2], [46, 9.4], [47.4, 9.8], [47.5, 9.2]], 18), paint: TEAL, surf: 'metal' });
    parts.push({ geo: at(donut(10.2, 0.18, 24, 4), 0, 48.8, 0, Math.PI / 2), paint: YELLOW });
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      parts.push({ geo: rod([Math.cos(a) * 10, 47.2, Math.sin(a) * 10], [Math.cos(a) * 10.2, 48.8, Math.sin(a) * 10.2], 0.1, 4), paint: YELLOW });
    }
    parts.push({ geo: vlathe([[47.4, 7.4], [52.6, 9.0]], 12), paint: CYAN, surf: 'lamp' });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      parts.push({ geo: rod([Math.cos(a) * 7.5, 47.4, Math.sin(a) * 7.5], [Math.cos(a) * 9.15, 52.6, Math.sin(a) * 9.15], 0.22, 4), paint: WHITE });
    }
    // Somebody at the desk.
    for (const [x, c] of [[-3.4, 0xff8a2a], [0.6, 0x3f86ee], [4, 0xffc533]] as const) {
      const z = Math.sqrt(8.2 * 8.2 - x * x);
      parts.push({ geo: at(cone(0.9, 1.9, 8), x, 47.8, z), paint: mix(c, 0x2a3a7a, 0.45), surf: 'lamp' });
      parts.push({ geo: at(ball(0.62, 8, 6), x, 49.9, z), paint: 0x4a5a9a, surf: 'lamp' });
    }
    parts.push({ geo: vlathe([[52.6, 10.4], [53.8, 10.2], [55.4, 6.4], [56.4, 1.2]], 18), paint: WHITE, surf: 'metal' });
    parts.push({ geo: at(roundedBox(8, 1.6, 0.9, 0.3, 1), 0, 58.6, 0, 0, 0.5), paint: CORAL, surf: 'metal' });
    parts.push({ geo: vlathe([[56, 0.5], [58, 0.4]], 8), paint: NAVY });
    parts.push({ geo: rod([3.4, 55, 0], [3.4, 66, 0], 0.2, 5, 0.1), paint: RED });
    // Doors and little windows up the shaft.
    for (let i = 0; i < 4; i++) parts.push({ geo: at(new THREE.CircleGeometry(0.85, 12), 0, 10 + i * 8, r(10 + i * 8) + 0.1), paint: WARM, surf: 'lamp' });
    parts.push({ geo: at(roundedBox(2.6, 4, 0.6, 0.3, 1), 0, 2, 6.3), paint: NAVY });
    parts.push({ geo: vlathe([[-0.5, 10], [0.6, 9.6], [0.7, 6]], 18), paint: STEEL, surf: 'stone' });
    return parts;
  });
}

/** The assembly hall, 74 m wide and 92 m high: one tall door open, a rocket and its scaffold inside, a mural on the wall. */
export function assemblyHall(): Proto {
  return once('assemblyHall', () => {
    const parts: PartSpec[] = [
      // Walls round the open bay (x from 6 to 28).
      { geo: at(roundedBox(43, 92, 54, 1.2, 1), -15.5, 46, 0), paint: WHITE, surf: 'metal' },
      { geo: at(roundedBox(9, 92, 54, 1.2, 1), 32.5, 46, 0), paint: WHITE, surf: 'metal' },
      { geo: at(roundedBox(23, 14, 54, 0.8, 1), 17, 85, 0), paint: WHITE, surf: 'metal' },
      { geo: at(block(22, 78, 1), 17, 0, 4), paint: 0xffa850, surf: 'lamp' },
      { geo: at(roundedBox(78, 4, 58, 1.2, 1), 0, 93, 0), paint: TEAL, surf: 'metal' },
      { geo: at(roundedBox(28, 40, 44, 1, 1), -50, 20, 0), paint: STEEL, surf: 'metal' },
      { geo: at(roundedBox(30, 3, 46, 0.8, 1), -50, 41, 0), paint: CORAL, surf: 'metal' },
      { geo: at(roundedBox(43.2, 5, 54.4, 0.5, 1), -15.5, 12, 0), paint: CORAL, surf: 'paint' },
      { geo: at(roundedBox(9.2, 5, 54.4, 0.5, 1), 32.5, 12, 0), paint: CORAL, surf: 'paint' },
      // The mural: a night sky with a ringed planet, stars and a rocket.
      { geo: at(new THREE.CylinderGeometry(17, 17, 1, 30), -15.5, 56, 27, Math.PI / 2), paint: NAVY, surf: 'paint' },
      { geo: at(donut(17, 1, 32, 5), -15.5, 56, 27.4), paint: YELLOW },
      { geo: at(new THREE.CylinderGeometry(6.4, 6.4, 0.6, 22), -21, 51, 27.6, Math.PI / 2), paint: CORAL, surf: 'paint' },
      { geo: at(donut(9, 0.8, 26, 4), -21, 51, 27.9, 0, 0, 0.35, [1, 0.28, 1]), paint: WHITE },
      { geo: at(star(2.2, 0.4), -9, 48, 27.7), paint: YELLOW },
      { geo: at(star(1.5, 0.4), -22, 65, 27.7), paint: YELLOW },
      { geo: at(star(1.2, 0.4), -28, 58, 27.7), paint: WHITE },
      { geo: at(plate([[0, 9], [2.6, 5], [2.8, 0], [4.8, -3.4], [1.6, -2.4], [-1.6, -2.4], [-4.8, -3.4], [-2.8, 0], [-2.6, 5]], 0.5, 0.15), -10, 58, 27.8, 0, 0, -0.6), paint: WHITE },
      { geo: at(plate([[1.4, 0], [0, -4.6], [-1.4, 0]], 0.5, 0.1), -11.7, 55.6, 27.8, 0, 0, -0.6), paint: 0xffa21f },
    ];
    // Lamps up the door, floors of the scaffold, the rocket.
    for (const x of [6.4, 27.6]) for (let i = 0; i < 9; i++) parts.push({ geo: at(block(0.9, 1.4, 0.4), x, 6 + i * 8.4, 27.2), paint: WARM, surf: 'lamp' });
    for (let i = 1; i < 8; i++) parts.push({ geo: at(block(7, 0.8, 16), 24, i * 9.4, 14), paint: i % 2 ? YELLOW : 0xe88a3e });
    for (const z of [7, 21]) parts.push({ geo: at(block(0.9, 76, 0.9), 21, 0, z), paint: YELLOW });
    const body = (p: [number, number][], paint: Paint): void => void parts.push({ geo: vlathe(p, 16).translate(14, 0, 16), paint, surf: 'paint' });
    body([[4, 4], [5, 5], [34, 5]], WHITE);
    body([[34, 5], [36, 4.2], [50, 4.2]], RED);
    body([[50, 4.2], [56, 3.4], [63, 1.6], [66, 0.2]], WHITE);
    body([[18, 5.1], [22, 5.1]], NAVY);
    body([[0, 3.6], [4.4, 2.6]], NAVY);
    for (let i = 0; i < 6; i++) parts.push({ geo: at(block(2.6, 3.4, 0.4), -34 + i * 6.8, 22, 27.1), paint: i % 3 ? WARM : 0x7f9fe0, surf: 'lamp' });
    for (let i = 0; i < 4; i++) parts.push({ geo: at(block(3.4, 3, 0.4), -59.5 + i * 6.2, 26, 22.1), paint: i % 2 ? WARM : 0x7f9fe0, surf: 'lamp' });
    return parts;
  });
}

/** A crawler with a rocket and its tower on the back, 26 m long, 48 m high. */
export function crawler(): Proto {
  return once('crawler', () => {
    const parts: PartSpec[] = [
      { geo: at(roundedBox(26, 2.6, 18, 0.5, 1), 0, 5.6, 0), paint: STEEL, surf: 'metal' },
      { geo: at(roundedBox(26.4, 0.8, 18.4, 0.2, 1), 0, 7.1, 0), paint: YELLOW },
    ];
    for (const x of [-9, 9]) for (const z of [-7.4, 7.4]) {
      parts.push({ geo: at(roundedBox(8.6, 3.4, 3, 1.5, 1), x, 1.7, z), paint: TYRE });
      for (let i = 0; i < 4; i++) parts.push({ geo: at(new THREE.CylinderGeometry(0.85, 0.85, 3.3, 9), x - 2.7 + i * 1.8, 1.7, z, Math.PI / 2), paint: YELLOW });
      parts.push({ geo: at(block(2.4, 2.2, 2.4), x, 3.2, z), paint: NAVY });
    }
    for (const z of [9.3]) for (let i = 0; i < 9; i++) parts.push({ geo: at(block(1.4, 1.3, 0.3), -11.4 + i * 2.85, 5, z), paint: i % 2 ? NAVY : YELLOW });
    // The tower.
    for (const x of [-10.4, -5.6]) for (const z of [-2.6, 2.6]) parts.push({ geo: at(block(0.7, 40, 0.7), x, 7, z), paint: CORAL });
    for (let i = 0; i < 7; i++) {
      const y = 7 + i * 5.7;
      parts.push({ geo: at(block(6, 0.5, 6.4), -8, y + 5.4, 0), paint: i % 2 ? WHITE : CORAL });
      parts.push({ geo: rod([-10.4, y, 2.6], [-5.6, y + 5.5, 2.6], 0.24, 4), paint: CORAL });
      parts.push({ geo: rod([-5.6, y, -2.6], [-10.4, y + 5.5, -2.6], 0.24, 4), paint: CORAL });
    }
    for (const y of [18, 30]) parts.push({ geo: at(block(8, 1.1, 1.6), -2.4, y, 0), paint: YELLOW });
    parts.push({ geo: at(ball(0.7, 8, 6), -8, 48, 0), paint: 0xff5a4a, surf: 'lamp' });
    return parts;
  });
}

/** A launch pad: a mound with a flame trench, a lattice tower 60 m high with arms and lamps. The rocket stands at x = 12. */
export function launchPad(): Proto {
  return once('launchPad', () => {
    const parts: PartSpec[] = [
      { geo: vlathe([[-2, 34], [3, 28], [3.1, 0.1]], 8, 0.39).translate(6, 0, 0), paint: STEEL, surf: 'stone' },
      { geo: at(roundedBox(16, 3, 16, 0.6, 1), 12, 4.4, 0), paint: NAVY, surf: 'metal' },
    ];
    for (const x of [-9, -1]) for (const z of [-4, 4]) parts.push({ geo: at(block(1.1, 60, 1.1), x, 3, z), paint: CORAL });
    for (let i = 0; i < 8; i++) {
      const y = 3 + i * 7.4;
      parts.push({ geo: at(block(9.6, 0.7, 9.6), -5, y + 7, 0), paint: i % 2 ? WHITE : CORAL });
      parts.push({ geo: rod([-9, y, 4], [-1, y + 7.2, 4], 0.36, 4), paint: CORAL });
      parts.push({ geo: rod([-1, y, -4], [-9, y + 7.2, -4], 0.36, 4), paint: CORAL });
      if (i % 2) parts.push({ geo: at(block(5, 0.6, 0.4), -5, y + 5.6, 4.9), paint: WARM, surf: 'lamp' });
    }
    for (const y of [16, 28]) parts.push({ geo: at(block(10, 1.4, 2), 3.4, y, 0), paint: YELLOW });
    parts.push({ geo: rod([-5, 62, 0], [-5, 76, 0], 0.5, 5, 0.15), paint: RED });
    parts.push({ geo: at(block(20, 1.4, 1.4), -1, 64, 0), paint: YELLOW });
    return parts;
  });
}

/** A gatehouse with a barrier, 7 m wide. */
export function gatehouse(): Proto {
  return once('gatehouse', () => {
    const parts: PartSpec[] = [
      { geo: at(roundedBox(7, 4.2, 5, 0.4, 1), 0, 2.1, 0), paint: WHITE, surf: 'paint' },
      { geo: at(roundedBox(8.6, 0.8, 6.6, 0.3, 1), 0, 4.6, 0), paint: CORAL, surf: 'metal' },
      { geo: at(block(5.4, 1.9, 0.2), 0, 1.7, 2.5), paint: 0xaee6ff, surf: 'lamp' },
      { geo: at(roundedBox(1, 1.4, 1, 0.2, 1), 6, 0.9, 1), paint: YELLOW },
      { geo: at(star(1.2, 0.3), 0, 6.2, 2), paint: YELLOW },
      { geo: vlathe([[4.9, 0.12], [5.6, 0.12]], 5).translate(0, 0, 2), paint: NAVY },
    ];
    for (let i = 0; i < 8; i++) parts.push({ geo: at(block(1, 0.4, 0.3), 7 + i, 1.5, 1), paint: i % 2 ? WHITE : RED });
    return parts;
  });
}

/** A grandstand of four steps under a striped roof, 26 m wide; people sit at y = 1.1 + i * 1.1, z = 3.4 - i * 1.8. */
export function stand(): Proto {
  return once('stand', () => {
    const parts: PartSpec[] = [];
    for (let i = 0; i < 4; i++) parts.push({ geo: at(block(26, 1.1 + i * 1.1, 1.8), 0, 0, 3.4 - i * 1.8), paint: i % 2 ? 0xe8b06a : 0xf4c885, surf: 'planks' });
    for (let i = 0; i < 9; i++) parts.push({ geo: at(block(3, 0.3, 8.4), -12 + i * 3, 9, -0.6, 0.1), paint: i % 2 ? WHITE : CORAL, surf: 'cloth' });
    for (const x of [-12.4, 0, 12.4]) parts.push({ geo: rod([x, 0, -4.2], [x, 9, -4.2], 0.24, 6), paint: STEEL }, { geo: rod([x, 5.4, -4.2], [x, 9.2, 2.4], 0.16, 5), paint: STEEL });
    for (let i = 0; i < 9; i++) parts.push({ geo: at(plate([[-1.4, 0], [1.4, 0], [0, -1.3]], 0.15, 0.03), -12 + i * 3, 9, 3.6), paint: i % 2 ? CORAL : YELLOW, surf: 'cloth' });
    return parts;
  });
}

/** A low yellow sign with an arrow, for the taxiways. */
export function sign(): Proto {
  return once('sign', () => [
    { geo: at(roundedBox(3.6, 1.5, 0.5, 0.2, 1), 0, 1.3, 0), paint: NAVY },
    { geo: at(block(3.1, 1.0, 0.1), 0, 0.8, 0.27), paint: 0xffd23c, surf: 'lamp' },
    { geo: at(plate([[-0.9, -0.12], [0.2, -0.12], [0.2, -0.36], [0.9, 0], [0.2, 0.36], [0.2, 0.12], [-0.9, 0.12]], 0.08, 0.01), 0, 1.3, 0.36), paint: 0x2a2f5a },
    ...[-1.2, 1.2].map((x) => ({ geo: at(block(0.2, 0.8, 0.2), x, 0, 0), paint: STEEL }) as PartSpec),
  ]);
}

/** A mast with a wind sock. */
export function windsock(): Proto {
  return once('windsock', () => [
    { geo: rod([0, 0, 0], [0, 7, 0], 0.16, 6), paint: WHITE },
    ...[0, 1, 2, 3].map((i) => ({ geo: at(new THREE.CylinderGeometry(0.75 - i * 0.12, 0.85 - i * 0.12, 1.2, 9, 1, true), 0.8 + i * 1.16, 6.8 - i * 0.22, 0, 0, 0, -1.75), paint: i % 2 ? WHITE : CORAL, surf: 'cloth' }) as PartSpec),
  ]);
}

/* ───────────── A rocket that takes off, far away ───────────── */

let puffGeo: THREE.BufferGeometry | null = null;
let climbGeo: THREE.BufferGeometry | null = null;

/** Every `period` seconds a rocket climbs from (x, y, z) into the sky on a column of smoke. */
export function liftOff(kit: Kit, x: number, y: number, z: number, scale: number, period: number, phase: number, materials: { solid: THREE.Material; flame: THREE.Material }, rocketGeo: () => THREE.BufferGeometry): void {
  puffGeo ??= markShared(paintLit(ball(1, 9, 7), 0xfff6f0, 0.2));
  if (!climbGeo) {
    const f = new Batch();
    f.geo(paintLit(at(cone(1.9, 15, 10), 0, 0.6, 0, Math.PI), 0xffb03c));
    f.geo(paintLit(at(cone(1.1, 9, 8), 0, 0.8, 0, Math.PI), 0xfff6d0));
    climbGeo = markShared(f.build());
  }
  const N = kit.count(30, 16);
  const puffs = new THREE.InstancedMesh(puffGeo, materials.solid, N);
  puffs.name = 'lift-off-smoke';
  puffs.frustumCulled = false;
  const ship = new THREE.Group();
  const flame = new THREE.Mesh(climbGeo, materials.flame);
  ship.add(new THREE.Mesh(rocketGeo(), materials.solid), flame);
  ship.name = 'lift-off';
  ship.scale.setScalar(scale);
  kit.group.add(puffs, ship);
  const T = 9; // seconds of climbing
  const height = (t: number): number => 4 * t * t * scale * 1.7;
  const lean = (h: number): number => h * h * 0.00022;
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  const place = (time: number): void => {
    const t = (((time / period + phase) % 1) * period) - 1.5;
    const flying = t > 0;
    const tt = Math.min(Math.max(t, 0), T);
    const h = height(tt);
    ship.visible = t < T;
    ship.position.set(x + lean(h), y + 5 * scale + h, z);
    ship.rotation.z = -Math.min(0.5, h * 0.00044);
    flame.visible = t > -1;
    flame.scale.set(1, flying ? 0.9 + Math.sin(time * 40) * 0.12 : 0.35, 1);
    for (let i = 0; i < N; i++) {
      // Puffs are born along the climb and at the pad, swell, and thin out at the end.
      const ground = i < N * 0.3;
      const born = ground ? -1 + (i / (N * 0.3)) * 1.6 : ((i - N * 0.3) / (N * 0.7)) * T;
      const age = t - born;
      if (age <= 0) {
        s.setScalar(0);
        p.set(x, y, z);
      } else {
        const life = Math.min(1, age / 11);
        const size = (ground ? 13 : 7.5) * scale * (1 - Math.pow(1 - Math.min(1, age / 3), 2)) * (1 - Math.pow(life, 3));
        const a = i * 2.4;
        if (ground) p.set(x + Math.cos(a) * (8 + age * 5) * scale, y + 5 * scale + (i % 3) * 3 * scale, z + Math.sin(a) * (8 + age * 5) * scale);
        else {
          const hh = height(born);
          p.set(x + lean(hh) + Math.cos(a) * age * 0.9 * scale, y + 4 * scale + hh - 6 * scale, z + Math.sin(a) * age * 0.9 * scale);
        }
        s.setScalar(Math.max(0, size));
      }
      puffs.setMatrixAt(i, m.compose(p, q, s));
    }
    puffs.instanceMatrix.needsUpdate = true;
  };
  place(0);
  kit.anim((f) => place(f.time));
}
