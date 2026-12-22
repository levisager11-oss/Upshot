/**
 * Kit A's models: farm, beach and desert props. Each is built once (lazily) as a Proto and
 * stamped into chunks. Base at y = 0; the front (doors, faces) looks toward +z, the camera.
 * Colours are palette keys, so a barn at a region border takes on the light of both regions.
 */
import * as THREE from 'three';
import { ball, cone, donut, post, rock, roundedBox } from '../../style';
import { Proto, type Paint, type PartSpec } from './batch';
import { at, block, foliage, lump, plate, prism, vlathe } from './shapes';

/** Wood: a warm brown made from the palette. */
export const WOOD: Paint = 'wood';
/** Slate roofs and dark parts: palette colours pushed into shade. */
const SLATE: Paint = ['far', 'propA', 0.18];

const cache = new Map<string, Proto>();
function once(key: string, make: () => PartSpec[]): Proto {
  let p = cache.get(key);
  if (!p) {
    p = new Proto(make());
    cache.set(key, p);
  }
  return p;
}

const topLight = (p: THREE.Vector3): number => Math.max(-0.12, Math.min(0.08, (p.y - 3) * 0.03));

/* ───────────── Trees and greenery ───────────── */

/** A round broadleaf tree, ~10 m: a forked trunk under a heap of scalloped leaf clumps. */
export function roundTree(v: number): Proto {
  return once(`tree${v}`, () => {
    const s = v * 7 + 1;
    const wide = 1 + (v % 3) * 0.12;
    const tall = 1 + ((v * 2) % 3) * 0.12;
    const crown = (p: THREE.Vector3): number => Math.max(-0.16, Math.min(0.1, (p.y - 6.2) * 0.035));
    const spots: [number, number, number, number, number][] = [[0, 7.0, 0, 2.7, 11], [2.0, 5.7, 0.7, 2.0, 9], [-2.0, 5.9, 0.4, 2.05, 9], [0.3, 5.3, 1.7, 1.75, 8], [0.4, 5.6, -1.7, 1.9, 8], [-0.9, 8.2, 0.5, 1.6, 8]];
    return [
      { geo: vlathe([[0, 0.95], [0.35, 0.62], [1.2, 0.46], [3.4, 0.4], [4.8, 0.3]], 7), paint: WOOD, shade: -0.05, surf: 'bark' },
      { geo: at(post(0.18, 0.28, 2.4, 5), 0.2, 2.7, 0.1, 0.25, 0, -0.8), paint: WOOD, shade: -0.05, surf: 'bark' },
      { geo: at(post(0.16, 0.26, 2.2, 5), -0.2, 3.0, 0, 0, 0, 0.8), paint: WOOD, shade: -0.05, surf: 'bark' },
      ...spots.map(([x, y, z, r, w], i) => ({ geo: at(foliage(r, s + i, w, Math.max(6, w - 3)), x * wide, 4 + (y - 4) * tall, z), paint: '$leaf', vshade: crown, shade: i === 5 ? 0.06 : 0, surf: 'leaf' }) as PartSpec),
    ];
  });
}

/** An apple tree: the round tree in small, hung with red apples. */
export function appleTree(v: number): Proto {
  return once(`apple${v}`, () => {
    const parts: PartSpec[] = [
      { geo: vlathe([[0, 0.7], [0.4, 0.45], [2.4, 0.36], [3.4, 0.3]], 6), paint: WOOD, surf: 'bark' },
      { geo: at(foliage(2.3, v + 11, 10, 7), 0, 5.0, 0), paint: '$leaf', surf: 'leaf' },
      { geo: at(foliage(1.6, v + 12, 8, 6), 1.5, 4.2, 0.5), paint: '$leaf', shade: -0.05, surf: 'leaf' },
      { geo: at(foliage(1.6, v + 13, 8, 6), -1.5, 4.3, 0.3), paint: '$leaf', shade: 0.03, surf: 'leaf' },
    ];
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4 + v;
      const y = 3.6 + ((i * 0.37) % 1) * 2.6;
      const r = 2.25 - Math.abs(y - 4.7) * 0.4;
      parts.push({ geo: at(new THREE.IcosahedronGeometry(0.27, 1), Math.cos(a) * r, y, Math.sin(a) * r), paint: 0xf0343c, lit: 0.2 });
    }
    return parts;
  });
}

/** A simple tree for the middle distance. */
export function midTree(v: number): Proto {
  return once(`midtree${v}`, () => [
    { geo: post(0.4, 0.7, 3.8, 5), paint: WOOD, shade: -0.1, surf: 'bark' },
    { geo: at(foliage(3.0, v + 40, 9, 6), 0, 6.4 + v * 0.3, 0), paint: '$leaf', shade: 0.03, surf: 'leaf' },
    { geo: at(foliage(2.2, v + 43, 7, 5), v % 2 ? 1.8 : -1.8, 4.9, 0.7), paint: '$leaf', shade: -0.05, surf: 'leaf' },
  ]);
}

/** A tall poplar (rows along tracks). */
export function poplar(): Proto {
  return once('poplar', () => [
    { geo: post(0.3, 0.55, 2.6, 5), paint: WOOD, surf: 'bark' },
    { geo: at(foliage(1, 61, 8, 7, 0.22), 0, 5.2, 0, 0, 0, 0, [2.0, 3.6, 2.0]), paint: '$leaf', vshade: topLight, surf: 'leaf' },
    { geo: at(foliage(1, 62, 8, 7, 0.22), 0, 9.6, 0, 0, 1, 0, [1.6, 4.2, 1.6]), paint: '$leaf', vshade: topLight, surf: 'leaf' },
  ]);
}

/** A far tree: one blob, no trunk worth drawing. */
export function farTree(): Proto {
  return once('fartree', () => [{ geo: at(foliage(3.8, 71, 6, 5, 0.16), 0, 3.4, 0, 0, 0, 0, [1, 1.15, 1]), paint: '$leaf', surf: 'leaf' }]);
}

export function bush(v: number): Proto {
  return once(`bush${v}`, () => [
    { geo: at(foliage(1.5, 80 + v, 9, 6), 0, 0.9, 0, 0, 0, 0, [1.3, 0.9, 1.1]), paint: '$leaf', surf: 'leaf' },
    { geo: at(foliage(1.0, 90 + v, 8, 5), 1.4, 0.7, 0.3), paint: '$leaf', shade: 0.05, surf: 'leaf' },
    { geo: at(foliage(0.8, 95 + v, 7, 5), -1.4, 0.55, 0.5), paint: '$leaf', shade: -0.04, surf: 'leaf' },
  ]);
}

/** One piece of hedgerow, 6 m long along x. */
export function hedge(): Proto {
  return once('hedge', () => [
    { geo: at(foliage(1.7, 101, 8, 5), -1.5, 1.2, 0, 0, 0, 0, [1.25, 0.95, 0.85]), paint: '$leaf', surf: 'leaf' },
    { geo: at(foliage(1.7, 102, 8, 5), 1.6, 1.3, 0.1, 0, 0, 0, [1.3, 1, 0.85]), paint: '$leaf', shade: 0.03, surf: 'leaf' },
  ]);
}

/** Five sunflowers, as tall as a person and all looking at the morning sun. */
export function sunflowers(v: number): Proto {
  return once(`sun${v}`, () => {
    const parts: PartSpec[] = [];
    for (let i = 0; i < 5; i++) {
      const x = -2.6 + i * 1.3 + ((v * 7 + i * 3) % 5) * 0.1;
      const h = 2.3 + ((v * 3 + i * 5) % 4) * 0.22;
      const z = ((i * 7 + v) % 3) * 0.3 - 0.3;
      parts.push({ geo: at(post(0.07, 0.1, h, 5), x, 0, z), paint: 'plant' });
      parts.push({ geo: at(ball(0.42, 6, 4), x + 0.4, h * 0.45, z, 0, 0, 0.3, [1, 0.25, 0.6]), paint: 'plant', shade: 0.05 });
      parts.push({ geo: at(ball(0.42, 6, 4), x - 0.4, h * 0.62, z, 0, 0, -0.3, [1, 0.25, 0.6]), paint: 'plant', shade: 0.05 });
      const face = (g: THREE.BufferGeometry, dz: number): THREE.BufferGeometry => at(at(g, 0, 0, dz), x, h, z + 0.1, -0.25, 0, 0);
      const petals: [number, number][] = [];
      for (let k = 0; k < 20; k++) petals.push([Math.cos((k / 20) * Math.PI * 2) * (k % 2 ? 0.5 : 0.76), Math.sin((k / 20) * Math.PI * 2) * (k % 2 ? 0.5 : 0.76)]);
      parts.push({ geo: face(plate(petals, 0.1, 0), 0), paint: 0xffc91f, lit: 0.04 });
      parts.push({ geo: face(at(ball(0.36, 8, 5), 0, 0, 0, 0, 0, 0, [1, 1, 0.45]), 0.08), paint: 0x7a4422, surf: 'fur' });
    }
    return parts;
  });
}

/** Pumpkins among their leaves. */
export function pumpkins(): Proto {
  return once('pumpkins', () => {
    const parts: PartSpec[] = [{ geo: at(foliage(0.9, 130, 7, 5), 0.2, 0.15, -0.4, 0, 0, 0, [2.2, 0.55, 1.2]), paint: 'plant', surf: 'leaf' }];
    for (const [x, z, r] of [[-1.1, 0.4, 0.72], [0.7, 0.6, 0.56], [1.9, -0.1, 0.8]] as const) {
      const g = new THREE.SphereGeometry(r, 14, 7);
      const P = g.getAttribute('position');
      for (let i = 0; i < P.count; i++) {
        const k = 0.93 + 0.09 * Math.abs(Math.cos(Math.atan2(P.getZ(i), P.getX(i)) * 3.5));
        P.setXYZ(i, P.getX(i) * k, P.getY(i) * 0.78, P.getZ(i) * k);
      }
      g.computeVertexNormals();
      parts.push({ geo: at(g, x, r * 0.72, z), paint: 0xff8420, lit: 0.14 });
      parts.push({ geo: at(post(0.06, 0.12, 0.35, 5), x, r * 1.4, z, 0, 0, 0.3), paint: 'plant', shade: -0.1 });
    }
    return parts;
  });
}

/** Reeds at the water's edge. */
export function reeds(): Proto {
  return once('reeds', () => {
    const parts: PartSpec[] = [];
    const spots = [[0, 0, 2.2], [0.6, 0.3, 1.7], [-0.5, 0.4, 2.0], [0.2, -0.5, 1.5], [-0.3, -0.2, 2.5]] as const;
    for (const [x, z, h] of spots) {
      parts.push({ geo: at(cone(0.16, h, 4), x, 0, z, 0, 0, 0.08), paint: 'plant', shade: 0.05 });
      if (h > 1.9) parts.push({ geo: at(post(0.16, 0.16, 0.6, 5), x + 0.05, h - 0.9, z), paint: WOOD, shade: -0.2 });
    }
    return parts;
  });
}

/** A little cluster of flowers, ~0.6 m. */
export function flowers(): Proto {
  return once('flowers', () => {
    const parts: PartSpec[] = [{ geo: at(lump(0.7, 120, 6, 4), 0, 0.2, 0, 0, 0, 0, [1.4, 0.5, 1.2]), paint: 'plant' }];
    const spots = [[0, 0.55, 0], [0.6, 0.45, 0.3], [-0.5, 0.5, 0.2], [0.2, 0.4, -0.5], [-0.3, 0.45, -0.3]] as const;
    spots.forEach(([x, y, z], i) => parts.push({ geo: at(new THREE.OctahedronGeometry(0.24), x, y, z), paint: i % 2 ? '$f' : 'propB', shade: 0.1, lit: 0.05 }));
    return parts;
  });
}

/* ───────────── Farm ───────────── */

/** The red barn: gambrel gable facing the camera, white trim, cupola, lean-to shed. */
export function barn(): Proto {
  return once('barn', () => {
    const red: Paint = 'propA';
    const trim: Paint = 'propB';
    const gable: [number, number][] = [[-6, 0], [6, 0], [6, 4.8], [4.5, 7.8], [2.1, 9.7], [0, 10.0], [-2.1, 9.7], [-4.5, 7.8], [-6, 4.8]];
    const roof: [number, number][] = [[-6.9, 4.4], [-5.2, 8.1], [-2.4, 10.3], [0, 10.7], [2.4, 10.3], [5.2, 8.1], [6.9, 4.4], [6.2, 4.4], [4.6, 7.7], [2.1, 9.6], [0, 9.9], [-2.1, 9.6], [-4.6, 7.7], [-6.2, 4.4]];
    const parts: PartSpec[] = [
      { geo: plate(gable, 16, 0.25), paint: red, shade: 0.02, surf: 'planks' },
      { geo: at(plate(roof, 17.2, 0.12), 0, 0, 0), paint: 0x5a6f96, surf: 'roof' },
      // Stone footing.
      { geo: block(12.4, 0.7, 16.4), paint: 0xb8b2b8, surf: 'stone' },
      // Big doors on the gable, with white frame and X braces.
      { geo: block(5.0, 4.4, 0.3, [0, 0.4, 8.05]), paint: red, shade: -0.12, surf: 'planks' },
      { geo: block(0.45, 4.8, 0.4, [-2.7, 0.4, 8.1]), paint: trim, surf: 'planks' },
      { geo: block(0.45, 4.8, 0.4, [2.7, 0.4, 8.1]), paint: trim, surf: 'planks' },
      { geo: block(5.85, 0.45, 0.4, [0, 4.75, 8.1]), paint: trim, surf: 'planks' },
      { geo: block(0.35, 6.4, 0.3, [-1.25, 0.25, 8.25], [0, 0, 0.84]), paint: trim, surf: 'planks' },
      { geo: block(0.35, 6.4, 0.3, [1.25, 0.25, 8.25], [0, 0, -0.84]), paint: trim, surf: 'planks' },
      { geo: block(0.35, 6.4, 0.3, [-1.25, 0.25, 8.25], [0, 0, 0.84]), paint: trim, surf: 'planks' },
      { geo: block(0.3, 4.4, 0.35, [0, 0.4, 8.2]), paint: trim, surf: 'planks' },
      // Loft door.
      { geo: block(2.2, 2.0, 0.3, [0, 6.1, 8.05]), paint: 0x3f5a86 },
      { geo: block(2.9, 0.35, 0.4, [0, 5.85, 8.1]), paint: trim, surf: 'planks' },
      { geo: block(2.9, 0.35, 0.4, [0, 8.1, 8.1]), paint: trim, surf: 'planks' },
      { geo: block(0.35, 2.4, 0.4, [-1.3, 5.95, 8.1]), paint: trim, surf: 'planks' },
      { geo: block(0.35, 2.4, 0.4, [1.3, 5.95, 8.1]), paint: trim, surf: 'planks' },
      // Corner boards.
      ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => ({ geo: block(0.45, 4.8, 0.45, [sx * 5.95, 0, sz * 7.95]), paint: trim, surf: 'planks' }) as PartSpec)),
      // Side windows (the camera sees the -x side).
      ...[-4, 2].map((z) => ({ geo: block(0.3, 1.5, 1.8, [-6.08, 2.2, z]), paint: trim, surf: 'planks' }) as PartSpec),
      ...[-4, 2].map((z) => ({ geo: block(0.32, 1.0, 1.3, [-6.12, 2.45, z]), paint: 0x3f5a86 }) as PartSpec),
      // Cupola with a little roof.
      { geo: block(1.8, 1.6, 1.8, [0, 10.1, -1]), paint: trim, surf: 'planks' },
      { geo: block(1.0, 0.9, 1.9, [0, 10.45, -1]), paint: 0x3f5a86 },
      { geo: at(cone(1.65, 1.5, 4), 0, 11.7, -1, 0, Math.PI / 4), paint: 0x5a6f96, surf: 'roof' },
      { geo: at(post(0.15, 0.15, 1.2, 4), 0, 13.0, -1), paint: trim, surf: 'planks' },
      { geo: at(cone(0.35, 0.9, 4), 0.1, 13.8, -1, 0, 0, -Math.PI / 2), paint: 'propA' },
      // Lean-to shed on the far side.
      { geo: block(5, 3.6, 12, [8.5, 0, -1.5]), paint: red, surf: 'planks' },
      { geo: at(block(6.2, 0.4, 13, [0, 0, 0]), 8.8, 3.75, -1.5, 0, 0, -0.32), paint: 0x5a6f96, surf: 'roof' },
      { geo: block(3.2, 2.6, 0.3, [8.6, 0, 4.55]), paint: 0x3f5a86 },
    ];
    return parts;
  });
}

/** A smaller barn for the middle distance (no trim). */
export function farBarn(): Proto {
  return once('farbarn', () => {
    const gable: [number, number][] = [[-5, 0], [5, 0], [5, 4], [3.6, 6.4], [0, 8.0], [-3.6, 6.4], [-5, 4]];
    const roof: [number, number][] = [[-5.7, 3.7], [-4.2, 6.7], [0, 8.8], [4.2, 6.7], [5.7, 3.7], [5.0, 3.7], [3.6, 6.2], [0, 7.9], [-3.6, 6.2], [-5.0, 3.7]];
    return [
      { geo: plate(gable, 12, 0.2), paint: '$wall', surf: 'planks' },
      { geo: plate(roof, 13, 0.12), paint: 0x5a6f96, surf: 'roof' },
      { geo: block(3.6, 3.4, 0.3, [0, 0, 6.05]), paint: 'propB' },
    ];
  });
}

/** A grain silo with a red dome and bands. */
export function silo(): Proto {
  return once('silo', () => [
    { geo: vlathe([[0, 3.3], [0.6, 3.3], [0.6, 3.1], [14, 3.1]], 10), paint: ['propB', 'far', 0.45], vshade: (p) => (p.y < 1 ? -0.1 : 0), surf: 'metal' },
    { geo: vlathe([[13.9, 3.25], [14.9, 3.0], [15.9, 2.3], [16.6, 1.2], [16.9, 0]], 10), paint: 'propA', shade: -0.05 },
    ...[4, 8, 12].map((y) => ({ geo: at(donut(3.15, 0.18, 10, 3), 0, y, 0, Math.PI / 2), paint: ['propB', 'far', 0.6], shade: -0.22 }) as PartSpec),
    { geo: at(post(0.3, 0.3, 1.2, 5), 0, 16.7, 0), paint: 'propB' },
  ]);
}

/** A farmhouse: cream walls, red roof, chimney, green shutters. */
export function farmhouse(): Proto {
  return once('farmhouse', () => {
    const parts: PartSpec[] = [
      { geo: at(roundedBox(9, 5, 7, 0.3, 1), 0, 2.5, 0), paint: '$wall', surf: 'plain' },
      { geo: at(roundedBox(9.3, 1, 7.3, 0.2, 1), 0, 0.5, 0), paint: 0xb8b2b8, surf: 'stone' },
      { geo: at(plate([[-4.4, 0], [4.4, 0], [0, 3.5]], 10.2, 0.15), 0, 4.9, 0, 0, Math.PI / 2), paint: '$roof', surf: 'roof' },
      { geo: block(1.1, 3.2, 1.1, [2.6, 5.4, -1.2]), paint: 0xc4694a, surf: 'brick' },
      { geo: block(1.2, 2.2, 0.3, [0, 0, 3.55]), paint: '$roof', shade: -0.3 },
      { geo: at(plate([[-1.3, 0], [1.3, 0], [0, 0.8]], 1.4, 0.06), 0, 2.4, 3.9), paint: '$roof', shade: -0.15 },
    ];
    for (const x of [-2.9, 2.9]) {
      parts.push({ geo: block(1.2, 1.3, 0.3, [x, 1.9, 3.55]), paint: 0x6fc4f0 });
      parts.push({ geo: block(0.45, 1.4, 0.3, [x - 0.9, 1.85, 3.6]), paint: 'plant', shade: -0.05 });
      parts.push({ geo: block(0.45, 1.4, 0.3, [x + 0.9, 1.85, 3.6]), paint: 'plant', shade: -0.05 });
    }
    for (const z of [-1.5, 1.5]) parts.push({ geo: block(0.3, 1.2, 1.1, [-4.55, 2.0, z]), paint: 0x6fc4f0 });
    return parts;
  });
}

/** A smock windmill's tower and cap; the sails are separate (they turn). Hub at (0, 15.6, 3.0). */
export function windmillTower(): Proto {
  return once('mill', () => [
    { geo: vlathe([[0, 4.6], [2.4, 4.6], [2.4, 4.3]], 8, Math.PI / 8), paint: 0xc4694a, surf: 'brick' },
    { geo: vlathe([[2.4, 4.0], [14.2, 2.5]], 8, Math.PI / 8), paint: 'propB', surf: 'planks' },
    { geo: at(donut(4.3, 0.25, 8, 4), 0, 5.2, 0, Math.PI / 2, Math.PI / 8), paint: WOOD, shade: -0.1 },
    { geo: vlathe([[14.0, 2.9], [15.4, 2.95], [16.6, 2.3], [17.5, 1.2], [17.9, 0]], 10), paint: 'propA', surf: 'roof' },
    { geo: at(new THREE.CylinderGeometry(0.55, 0.7, 2.2, 6), 0, 15.6, 2.4, Math.PI / 2), paint: WOOD, shade: -0.3 },
    { geo: block(1.6, 2.6, 0.3, [0, 0, 4.45]), paint: WOOD, shade: -0.2 },
    { geo: block(1.0, 1.2, 0.3, [0, 8.5, 3.4], [-0.1, 0, 0]), paint: 0x4a78b4 },
    { geo: block(1.0, 1.2, 0.3, [0, 11.8, 2.95], [-0.1, 0, 0]), paint: 0x4a78b4 },
  ]);
}

/** Four lattice sails around the origin, turning in the x–y plane. */
export function windmillSails(): Proto {
  return once('sails', () => {
    const parts: PartSpec[] = [{ geo: ball(0.75, 8, 6), paint: WOOD, shade: -0.25 }];
    for (let k = 0; k < 4; k++) {
      const r = (k * Math.PI) / 2;
      const arm = (g: THREE.BufferGeometry): THREE.BufferGeometry => g.rotateZ(r);
      parts.push({ geo: arm(block(0.5, 9.6, 0.45, [0, 0.4, 0])), paint: WOOD, shade: -0.2 });
      parts.push({ geo: arm(at(plate([[0.3, 2.2], [2.2, 2.2], [2.2, 9.6], [0.3, 9.6]], 0.3, 0.06), 0, 0, -0.1)), paint: 0xffffff, surf: 'cloth' });
      for (const y of [3.6, 5.4, 7.2]) parts.push({ geo: arm(block(2.1, 0.3, 0.3, [1.25, y, 0.15])), paint: WOOD, shade: -0.1 });
    }
    return parts;
  });
}

/** Fence piece 5 m along x: a post and two rails. */
export function fence(): Proto {
  return once('fence', () => [
    { geo: block(0.36, 1.5, 0.36, [0, 0, 0]), paint: '$fence', shade: -0.05, surf: 'planks' },
    { geo: block(5, 0.3, 0.3, [2.5, 0.55, 0]), paint: '$fence', surf: 'planks' },
    { geo: block(5, 0.3, 0.3, [2.5, 1.1, 0]), paint: '$fence', surf: 'planks' },
  ]);
}

/** A round hay bale lying with its face to the camera. */
export function roundBale(): Proto {
  return once('rbale', () => [
    {
      geo: at(new THREE.CylinderGeometry(0.95, 0.95, 1.25, 9), 0, 0.95, 0, Math.PI / 2),
      paint: 0xf4c13a,
      surf: 'hay',
      vshade: (_p, n) => (Math.abs(n.z) > 0.8 ? 0.1 : -0.04),
    },
    { geo: at(donut(0.5, 0.15, 9, 3), 0, 0.95, 0.64), paint: 0xd99a24, surf: 'hay' },
  ]);
}

/** Six square bales stacked 3-2-1. */
export function baleStack(): Proto {
  return once('bstack', () => {
    const parts: PartSpec[] = [];
    const spots = [[-1.7, 0], [0, 0], [1.7, 0], [-0.85, 1], [0.85, 1], [0, 2]] as const;
    spots.forEach(([x, row], i) => parts.push({ geo: block(1.6, 0.85, 1.0, [x, row * 0.86, 0]), paint: 0xf4c13a, surf: 'hay', shade: i % 2 ? 0.03 : -0.03 }));
    return parts;
  });
}

/** A little red tractor (or, with `v` 1, a green one) facing +x, pulling a cart of hay. */
export function tractor(v: number): Proto {
  return once(`tractor${v}`, () => {
    const body = v ? 0x2fa84a : 0xf0343c;
    const wheel = (x: number, z: number, r: number, w: number): PartSpec[] => [
      { geo: at(new THREE.CylinderGeometry(r, r, w, 14), x, r, z, Math.PI / 2), paint: 0x3a3548 },
      { geo: at(new THREE.CylinderGeometry(r * 0.56, r * 0.56, w * 1.12, 10), x, r, z, Math.PI / 2), paint: 0xffc533 },
      { geo: at(new THREE.CylinderGeometry(r * 0.18, r * 0.18, w * 1.3, 7), x, r, z, Math.PI / 2), paint: 0x3a3548 },
    ];
    const parts: PartSpec[] = [
      { geo: at(roundedBox(2.4, 1.0, 1.15, 0.22, 1), 1.0, 1.65, 0), paint: body, surf: 'paint' },
      { geo: at(roundedBox(0.5, 1.15, 1.25, 0.12, 1), 2.1, 1.6, 0), paint: 0xd9dfec, surf: 'metal' },
      { geo: at(roundedBox(1.7, 0.8, 1.7, 0.2, 1), -0.6, 1.35, 0), paint: body, surf: 'paint' },
      { geo: at(roundedBox(0.5, 1.1, 0.95, 0.18, 1), -1.25, 2.15, 0), paint: 0x4a3f56 },
      { geo: at(post(0.09, 0.11, 1.5, 6), 1.35, 2.1, 0.35), paint: 0x4a3f56 },
      { geo: at(post(0.05, 0.05, 1.0, 5), 0.0, 1.7, 0, 0, 0, 0.5), paint: 0x4a3f56 },
      { geo: at(donut(0.34, 0.07, 10, 4), -0.45, 2.55, 0, 0, Math.PI / 2, 0.5), paint: 0x3a3548 },
      ...[0.35, -0.35].map((z) => ({ geo: at(ball(0.2, 8, 6), 2.38, 1.85, z), paint: 0xfff2b0, lit: 0.02 }) as PartSpec),
      ...wheel(-0.75, 0.95, 1.05, 0.5), ...wheel(-0.75, -0.95, 1.05, 0.5), ...wheel(1.75, 0.8, 0.58, 0.36), ...wheel(1.75, -0.8, 0.58, 0.36),
      // The cart, heaped with hay.
      { geo: block(1.4, 0.14, 0.14, [-2.4, 0.75, 0]), paint: 0x4a3f56 },
      { geo: at(roundedBox(3.4, 0.3, 2.0, 0.08, 1), -4.7, 1.05, 0), paint: WOOD, surf: 'planks' },
      ...[1, -1].map((z) => ({ geo: block(3.4, 0.7, 0.14, [-4.7, 1.15, z * 0.98]), paint: WOOD, shade: 0.08, surf: 'planks' }) as PartSpec),
      { geo: at(foliage(1.2, 140, 10, 6, 0.12), -4.7, 1.75, 0, 0, 0, 0, [1.4, 0.95, 0.85]), paint: 0xf4c13a, surf: 'hay' },
      ...wheel(-4.7, 1.12, 0.62, 0.3), ...wheel(-4.7, -1.12, 0.62, 0.3),
      // The farmer.
      { geo: at(roundedBox(0.6, 0.8, 0.75, 0.2, 1), -0.95, 2.45, 0), paint: 0x3a6fd0, surf: 'cloth' },
      { geo: at(ball(0.36, 10, 7), -0.9, 3.2, 0), paint: 0xffd2ac },
      { geo: at(new THREE.CylinderGeometry(0.62, 0.66, 0.08, 12), -0.9, 3.4, 0), paint: 0xffd77a, surf: 'hay' },
      { geo: at(post(0.26, 0.36, 0.3, 9), -0.9, 3.4, 0), paint: 0xffd77a, surf: 'hay' },
      ...[1, -1].map((z) => ({ geo: at(post(0.09, 0.1, 0.62, 5), -0.85, 2.65, z * 0.32, 0, 0, -1.25), paint: 0x3a6fd0 }) as PartSpec),
    ];
    return parts;
  });
}

/** A hot-air balloon with coloured gores, a face-sized star band and two people in the basket. */
export function balloon(v: number): Proto {
  return once(`balloon${v}`, () => {
    const set = [[0xf0343c, 0xfff3dd, 0xffc533], [0x2f8fe8, 0xffffff, 0xff8a2a], [0x8a5ae0, 0xffc533, 0xff7ab0]][v % 3]!;
    const parts: PartSpec[] = [];
    const prof: [number, number][] = [[0, 1.2], [1.4, 2.0], [3.6, 3.9], [6.4, 5.3], [9.0, 5.5], [11.4, 4.6], [13.2, 2.8], [14.0, 1.1], [14.15, 0.01]];
    for (let k = 0; k < 12; k++) {
      const pts = prof.map(([y, r]) => new THREE.Vector2(r, y + 5));
      const g = new THREE.LatheGeometry(pts, 2, (k / 12) * Math.PI * 2, (Math.PI * 2) / 12);
      parts.push({ geo: g, paint: set[k % 2]!, surf: 'cloth', lit: 0.16 });
    }
    parts.push({ geo: vlathe([[12.7, 5.62], [13.9, 5.66], [15.0, 5.52]], 24), paint: set[2]!, surf: 'cloth' });
    for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]] as const) parts.push({ geo: at(post(0.05, 0.05, 3.4, 4), x * 0.85, 1.9, z * 0.85, z * 0.06, 0, -x * 0.06), paint: 0xfff3dd });
    parts.push({ geo: at(roundedBox(2.2, 1.7, 2.2, 0.25, 1), 0, 1.0, 0), paint: 0xb9743a, surf: 'hay' });
    parts.push({ geo: at(roundedBox(2.45, 0.3, 2.45, 0.12, 1), 0, 1.85, 0), paint: 0x7a4422, surf: 'planks' });
    for (const [x, c] of [[-0.45, 0xffd2ac], [0.5, 0xc98454]] as const) {
      parts.push({ geo: at(ball(0.36, 9, 7), x, 2.75, 0.3), paint: c });
      parts.push({ geo: at(ball(0.4, 9, 5), x, 2.9, 0.24, 0, 0, 0, [1, 0.8, 1]), paint: x < 0 ? 0xf0343c : 0x2a2230 });
      parts.push({ geo: at(roundedBox(0.6, 0.6, 0.45, 0.16, 1), x, 2.2, 0.3), paint: x < 0 ? 0x3cbc5a : 0xffc533 });
    }
    parts.push({ geo: at(cone(0.35, 1.1, 7), 0, 3.6, 0), paint: 0xffb23c, lit: 0 });
    return parts;
  });
}

/** A round draw-well with a tiled roof. */
export function well(): Proto {
  return once('well', () => [
    { geo: vlathe([[0, 1.35], [1.3, 1.25], [1.3, 0.95], [0.6, 0.9]], 12), paint: 0xc4bcc4, surf: 'stone' },
    ...[1, -1].map((x) => ({ geo: block(0.24, 3.0, 0.24, [x * 1.1, 0.9, 0]), paint: WOOD, surf: 'planks' }) as PartSpec),
    { geo: at(plate([[-1.5, 0], [1.5, 0], [0, 1.2]], 3.2, 0.1), 0, 3.5, 0, 0, Math.PI / 2), paint: 'propA', surf: 'roof' },
    { geo: at(post(0.12, 0.12, 2.2, 6), -1.1, 2.8, 0, 0, 0, -Math.PI / 2), paint: WOOD },
    { geo: at(post(0.3, 0.24, 0.5, 8), 0.1, 1.7, 0), paint: WOOD, surf: 'planks' },
  ]);
}

/** Washing on a line between two posts, 7 m along x. */
export function laundry(): Proto {
  return once('laundry', () => {
    const parts: PartSpec[] = [0, 7].map((x) => ({ geo: block(0.2, 2.8, 0.2, [x, 0, 0]), paint: WOOD, surf: 'planks' }) as PartSpec);
    parts.push({ geo: block(7, 0.06, 0.06, [3.5, 2.65, 0]), paint: 0xfff3dd });
    [0xffffff, 0xf0343c, 0x2f8fe8, 0xffc533, 0xff7ab0].forEach((c, i) => {
      const w = i % 2 ? 0.8 : 1.15;
      parts.push({ geo: at(roundedBox(w, i % 2 ? 1.2 : 1.6, 0.1, 0.04, 1), 0.95 + i * 1.28, i % 2 ? 2.05 : 1.85, 0, 0.08 * (i % 3), 0, 0), paint: c, surf: 'cloth' });
    });
    return parts;
  });
}

/** A signpost with an arrow pointing the way the rocket flies. */
export function arrowSign(): Proto {
  return once('arrow', () => [
    { geo: block(0.3, 3.4, 0.3), paint: WOOD, surf: 'planks' },
    { geo: at(plate([[-1.6, -0.55], [1.2, -0.55], [2.1, 0], [1.2, 0.55], [-1.6, 0.55]], 0.24, 0.05), 0.2, 2.7, 0.2, 0, 0, 0.08), paint: 0xffc533, surf: 'planks' },
    { geo: at(plate([[-1.0, -0.14], [0.5, -0.14], [0.5, -0.36], [1.2, 0], [0.5, 0.36], [0.5, 0.14], [-1.0, 0.14]], 0.08, 0), 0.2, 2.7, 0.36, 0, 0, 0.08), paint: 0xf0343c },
  ]);
}

/** A wooden stand with three steps, 9 m along x, to sit and watch from. */
export function stand(): Proto {
  return once('stand', () => {
    const parts: PartSpec[] = [];
    for (let k = 0; k < 3; k++) {
      parts.push({ geo: at(roundedBox(9, 0.24, 1.3, 0.06, 1), 0, 0.75 + k * 0.85, -k * 1.35), paint: k % 2 ? 0xfff0d6 : 0xf0584a, surf: 'planks' });
      for (const x of [-4, 0, 4]) parts.push({ geo: block(0.24, 0.7 + k * 0.85, 0.24, [x, 0, -k * 1.35]), paint: WOOD, surf: 'planks' });
    }
    parts.push({ geo: at(roundedBox(9.2, 1.3, 0.2, 0.06, 1), 0, 3.2, -3.5), paint: 0xf0584a, surf: 'planks' });
    return parts;
  });
}

/** A scarecrow with a straw hat. */
export function scarecrow(): Proto {
  return once('scarecrow', () => [
    { geo: block(0.3, 3.0, 0.3), paint: WOOD, shade: -0.2 },
    { geo: block(2.6, 0.3, 0.3, [0, 2.2, 0]), paint: WOOD, shade: -0.2 },
    { geo: at(roundedBox(1.0, 1.2, 0.6, 0.15, 1), 0, 1.95, 0.1), paint: 'propA', shade: -0.1 },
    { geo: at(ball(0.42, 8, 6), 0, 3.0, 0.1), paint: ['groundAccent', 'propB', 0.4] },
    { geo: at(new THREE.CylinderGeometry(0.75, 0.75, 0.3, 10), 0, 3.3, 0.1), paint: 0xf4c13a, surf: 'hay' },
    { geo: at(cone(0.42, 0.55, 8), 0, 3.4, 0.1), paint: 0xf4c13a, surf: 'hay' },
  ]);
}

/** A wooden jetty piece 5 m long along z, deck 0.6 m above water. */
export function jetty(): Proto {
  return once('jetty', () => [
    { geo: block(2.6, 0.35, 5.1, [0, 0.45, 0]), paint: WOOD, shade: 0.12, surf: 'planks' },
    ...[-1.15, 1.15].map((x) => ({ geo: block(0.36, 2.6, 0.36, [x, -1.6, 2.2]), paint: WOOD, shade: -0.2 }) as PartSpec),
  ]);
}

/** A little rowing boat (static, moored). */
export function rowboat(): Proto {
  return once('rowboat', () => [
    { geo: at(vlathe([[-0.5, 0.2], [0, 0.85], [0.5, 1.0]], 10), 0, 0.1, 0, 0, 0, 0, [2.2, 0.8, 1.0]), paint: 'propA' },
    { geo: block(0.5, 0.3, 1.7, [0, 0.35, 0]), paint: WOOD },
  ]);
}

/** Rocks: four shapes. */
export function stone(v: number): Proto {
  return once(`stone${v}`, () => [{ geo: at(rock(1, 200 + v, 0), 0, 0.45, 0, 0, 0, 0, [1.2, 0.8, 1]), paint: '$rock', surf: 'rock' }]);
}

/* ───────────── Coast ───────────── */

/** A beach parasol with stripes. */
export function parasol(): Proto {
  return once('parasol', () => {
    const parts: PartSpec[] = [{ geo: post(0.15, 0.15, 2.8, 5), paint: 'propB', shade: -0.05 }];
    for (let k = 0; k < 8; k++) {
      const g = new THREE.ConeGeometry(2.0, 0.85, 2, 1, false, (k * Math.PI) / 4, Math.PI / 4);
      parts.push({ geo: at(g, 0, 2.75, 0), paint: k % 2 ? 'propB' : '$c', lit: 0.08, surf: 'cloth' });
    }
    parts.push({ geo: at(ball(0.2, 6, 4), 0, 3.25, 0), paint: '$c' });
    return parts;
  });
}

/** A beach hut on short stilts: painted walls, white roof and stripes. */
export function beachHut(): Proto {
  return once('hut', () => [
    ...[[-1.1, -1], [1.1, -1], [-1.1, 1], [1.1, 1]].map(([x, z]) => ({ geo: block(0.3, 0.7, 0.3, [x!, 0, z!]), paint: WOOD, shade: -0.2 }) as PartSpec),
    { geo: block(2.8, 0.3, 2.9, [0, 0.6, 0.2]), paint: WOOD, surf: 'planks' },
    { geo: at(roundedBox(2.6, 2.7, 2.4, 0.12, 1), 0, 2.25, 0), paint: '$c', surf: 'planks' },
    { geo: at(plate([[-1.65, 0], [1.65, 0], [0, 1.3]], 2.9, 0.1), 0, 3.55, 0), paint: 'propB', surf: 'planks' },
    { geo: block(1.0, 1.9, 0.3, [0, 0.9, 1.15]), paint: 'propB', shade: -0.05 },
    { geo: block(0.3, 2.6, 0.3, [-0.95, 0.9, 1.2]), paint: 'propB' },
    { geo: block(0.3, 2.6, 0.3, [0.95, 0.9, 1.2]), paint: 'propB' },
    { geo: block(1.2, 0.3, 0.8, [0, 0.25, 1.75]), paint: WOOD },
  ]);
}

/** A lifeguard tower with a red flag. */
export function lifeguard(): Proto {
  return once('lifeguard', () => [
    ...[[-1.2, -1.2], [1.2, -1.2], [-1.2, 1.2], [1.2, 1.2]].map(([x, z]) => ({ geo: at(block(0.32, 4.0, 0.32), x!, 0, z!, x! * 0.04, 0, -z! * 0.0), paint: 'propB', shade: -0.05 }) as PartSpec),
    { geo: block(3.4, 0.35, 3.4, [0, 3.6, 0]), paint: WOOD },
    { geo: at(roundedBox(2.6, 2.2, 2.4, 0.12, 1), 0, 5.0, -0.3), paint: 'propB', surf: 'planks' },
    { geo: block(1.8, 0.9, 0.3, [0, 4.7, 0.95]), paint: SLATE, shade: -0.1 },
    { geo: at(plate([[-1.8, 0], [1.8, 0], [0, 1.0]], 3.0, 0.1), 0, 6.1, -0.3), paint: 'propA' },
    { geo: block(0.2, 3.0, 0.2, [1.4, 6.0, -1.2]), paint: 'propB' },
    { geo: at(plate([[0, 0], [1.6, 0.4], [0, 0.9]], 0.3, 0.05), 1.5, 8.0, -1.2), paint: 'propA', shade: 0.05 },
    { geo: block(0.6, 0.3, 4.2, [0, 1.6, 2.6], [-0.85, 0, 0]), paint: WOOD, shade: -0.1 },
  ]);
}

/** An ice-cream van with a giant cone on its roof, its hatch toward the plane. */
export function iceVan(): Proto {
  return once('icevan', () => {
    const wheel = (x: number): PartSpec[] => [
      { geo: at(new THREE.CylinderGeometry(0.55, 0.55, 0.4, 12), x, 0.55, 1.15, Math.PI / 2), paint: 0x3a3548 },
      { geo: at(new THREE.CylinderGeometry(0.28, 0.28, 0.46, 9), x, 0.55, 1.15, Math.PI / 2), paint: 0xffffff },
      { geo: at(new THREE.CylinderGeometry(0.55, 0.55, 0.4, 12), x, 0.55, -1.15, Math.PI / 2), paint: 0x3a3548 },
    ];
    const parts: PartSpec[] = [
      { geo: at(roundedBox(5.4, 2.6, 2.6, 0.4, 1), 0, 1.95, 0), paint: 0xfff6e6, surf: 'paint' },
      { geo: at(roundedBox(5.5, 0.8, 2.7, 0.25, 1), 0, 1.0, 0), paint: 0xff7ab0, surf: 'paint' },
      { geo: at(roundedBox(1.5, 1.4, 2.4, 0.35, 1), 3.0, 1.35, 0), paint: 0xff7ab0, surf: 'paint' },
      { geo: at(roundedBox(0.2, 1.0, 2.0, 0.08, 1), 2.72, 2.45, 0, 0, 0, 0.15), paint: 0x8fdcf5 },
      { geo: block(2.4, 1.1, 0.2, [-0.6, 1.75, 1.28]), paint: 0x7a4a5e },
      { geo: at(roundedBox(2.8, 0.14, 0.9, 0.05, 1), -0.6, 1.7, 1.6), paint: 0xffffff },
      ...[0, 1, 2, 3, 4].map((i) => ({ geo: at(roundedBox(0.56, 0.12, 1.1, 0.04, 1), -1.72 + i * 0.56, 3.05, 1.7, 0.42), paint: i % 2 ? 0xffffff : 0xf0343c, surf: 'cloth' }) as PartSpec),
      // The cone.
      { geo: at(cone(0.62, 1.5, 9), 0.2, 4.7, 0, Math.PI), paint: 0xe8a552, surf: 'hay' },
      { geo: at(foliage(0.75, 3, 10, 7, 0.14), 0.2, 4.95, 0), paint: 0xffb3cf },
      { geo: at(foliage(0.55, 4, 9, 6, 0.14), 0.2, 5.65, 0), paint: 0xfff6e6 },
      { geo: at(ball(0.2, 7, 5), 0.2, 6.2, 0), paint: 0xf0343c, lit: 0.2 },
      ...wheel(-1.6), ...wheel(2.0),
    ];
    return parts;
  });
}

/** A towel with someone sunbathing on it (or, with `v` 2, a beach ball and a bucket). */
export function towel(v: number): Proto {
  return once(`towel${v}`, () => {
    const parts: PartSpec[] = [];
    for (let i = 0; i < 5; i++) parts.push({ geo: block(0.56, 0.12, 1.5, [-1.12 + i * 0.56, 0, 0]), paint: i % 2 ? 0xffffff : '$c', surf: 'cloth' });
    if (v === 2) {
      for (let k = 0; k < 6; k++) parts.push({ geo: at(new THREE.SphereGeometry(0.55, 2, 8, (k / 6) * Math.PI * 2, Math.PI / 3), 2.3, 0.55, 0.3, 0, 0, 0.5), paint: k % 2 ? 0xffffff : [0xf0343c, 0xffc533, 0x2f8fe8][(k / 2) | 0]! });
      parts.push({ geo: at(post(0.34, 0.24, 0.5, 9), -2.0, 0, 0.4), paint: 0xffc533 });
      return parts;
    }
    const skin = [0xffd2ac, 0xc98454][v % 2]!;
    const suit = [0xf0343c, 0x2f8fe8][v % 2]!;
    parts.push({ geo: at(roundedBox(0.95, 0.3, 0.6, 0.14, 1), 0.1, 0.28, 0), paint: suit, surf: 'cloth' });
    parts.push({ geo: at(ball(0.32, 9, 7), 0.9, 0.42, 0), paint: skin });
    parts.push({ geo: at(ball(0.34, 9, 5), 0.96, 0.46, -0.02, 0, 0, 0, [0.9, 0.9, 1.05]), paint: v ? 0x2a2230 : 0xe0a23a, surf: 'fur' });
    for (const z of [0.17, -0.17]) parts.push({ geo: at(post(0.11, 0.12, 0.95, 6), -0.35, 0.24, z, 0, 0, Math.PI / 2), paint: skin });
    for (const z of [0.42, -0.42]) parts.push({ geo: at(post(0.08, 0.1, 0.7, 5), 0.5, 0.22, z * 0.9, 0, z * 0.9, 1.4), paint: skin });
    return parts;
  });
}

/** A palm-roofed beach bar with a string of lamps. */
export function beachBar(): Proto {
  return once('beachbar', () => {
    const parts: PartSpec[] = [
      { geo: block(6.4, 0.3, 4, [0, 0.2, 0]), paint: WOOD, surf: 'planks', shade: 0.1 },
      { geo: at(roundedBox(5.6, 1.2, 0.5, 0.08, 1), 0, 1.0, 1.4), paint: 0x27b8c8, surf: 'planks' },
      { geo: at(roundedBox(6, 0.16, 0.9, 0.05, 1), 0, 1.7, 1.45), paint: WOOD, shade: 0.2, surf: 'planks' },
      ...[[-2.9, 1.7], [2.9, 1.7], [-2.9, -1.7], [2.9, -1.7]].map(([x, z]) => ({ geo: at(post(0.12, 0.16, 3.2, 6), x!, 0.3, z!), paint: WOOD, surf: 'bark' }) as PartSpec),
      { geo: at(cone(4.6, 2.3, 9), 0, 4.2, 0, 0, 0.3, 0, [1.05, 1, 0.8]), paint: 0xe5b45a, surf: 'hay' },
      { geo: at(cone(2.4, 1.5, 9), 0, 5.2, 0, 0, 0, 0, [1.05, 1, 0.8]), paint: 0xf2c974, surf: 'hay' },
    ];
    for (let i = 0; i < 4; i++) parts.push({ geo: at(post(0.3, 0.24, 0.12, 9), -2.1 + i * 1.4, 1.1, 2.3), paint: [0xf0343c, 0xffc533, 0xff7ab0, 0x3cbc5a][i]! }, { geo: at(post(0.06, 0.06, 0.9, 5), -2.1 + i * 1.4, 0.3, 2.3), paint: WOOD });
    for (let i = 0; i < 9; i++) parts.push({ geo: at(ball(0.13, 6, 4), -3 + i * 0.75, 3.05 - Math.sin((i / 8) * Math.PI) * 0.4, 1.95), paint: ['lamp', 0xffffff, 0.4], lit: 0 });
    for (const [x, c] of [[-1.6, 0x3cbc5a], [-0.9, 0xf0343c], [0.3, 0xffa21f], [1.1, 0x2f8fe8]] as const) parts.push({ geo: at(post(0.08, 0.12, 0.42, 6), x, 1.78, 1.4), paint: c });
    return parts;
  });
}

/** A fishing cutter with a wheelhouse, nets and fenders (instanced; bobs). Bow toward +x. */
export function cutter(): Proto {
  return once('cutter', () => {
    const hull: [number, number][] = [[-4.2, -1.3], [3.0, -1.3], [4.6, 0], [3.0, 1.3], [-4.2, 1.3]];
    return [
      { geo: prism(hull, 1.5, 0.3).translate(0, -0.5, 0), paint: 0x2f6fd0, surf: 'planks' },
      { geo: prism(hull.map(([x, z]) => [x * 1.05, z * 1.08] as [number, number]), 0.35, 0.08).translate(0, 0.85, 0), paint: 0xffffff },
      { geo: prism(hull, 0.4, 0.1).translate(0, -0.7, 0), paint: 0xf0343c },
      { geo: at(roundedBox(2.4, 2.0, 1.9, 0.18, 1), -1.9, 2.1, 0), paint: 0xfff6e6, surf: 'planks' },
      { geo: at(roundedBox(2.8, 0.25, 2.3, 0.1, 1), -1.9, 3.2, 0), paint: 0xf0343c },
      { geo: block(0.2, 0.7, 1.4, [-0.72, 2.1, 0]), paint: 0x8fdcf5 },
      ...[-2.4, -1.4].map((x) => ({ geo: block(0.6, 0.7, 0.2, [x, 2.1, 0.92]), paint: 0x8fdcf5 }) as PartSpec),
      { geo: at(post(0.1, 0.14, 5.2, 6), 0.9, 1, 0), paint: WOOD, surf: 'planks' },
      { geo: at(post(0.07, 0.09, 3.6, 5), 0.9, 3.0, 0, 0, 0, -1.0), paint: WOOD },
      { geo: at(plate([[0, 0], [1.5, 0.35], [0, 0.8]], 0.12, 0.02), 0.95, 5.3, 0), paint: 0xffc533, surf: 'cloth' },
      { geo: at(foliage(0.8, 7, 8, 5, 0.2), 2.2, 1.35, 0, 0, 0, 0, [1.3, 0.7, 1]), paint: 0x3fb08a, surf: 'cloth' },
      ...[-3, -1, 1].map((x) => ({ geo: at(donut(0.36, 0.13, 9, 5), x, 0.45, 1.5), paint: 0xffa21f }) as PartSpec),
    ];
  });
}

/** An upturned sand-coloured rock with starfish and mussels for the shore. */
export function starfish(): Proto {
  return once('starfish', () => {
    const pts: [number, number][] = [];
    for (let k = 0; k < 10; k++) pts.push([Math.cos((k / 10) * Math.PI * 2) * (k % 2 ? 0.24 : 0.7), Math.sin((k / 10) * Math.PI * 2) * (k % 2 ? 0.24 : 0.7)]);
    return [{ geo: at(plate(pts, 0.18, 0.06), 0, 0.12, 0, -Math.PI / 2), paint: '$c' }];
  });
}

/** A flat-roofed merchant's stall under a striped awning, with a carpet, jars and fruit. */
export function bazaar(v: number): Proto {
  return once(`bazaar${v}`, () => {
    const c = [0xf0343c, 0x2f8fe8, 0x9a4ad0][v % 3]!;
    const parts: PartSpec[] = [];
    for (const [x, z] of [[-2.2, 1.2], [2.2, 1.2], [-2.2, -1.2], [2.2, -1.2]] as const) parts.push({ geo: at(post(0.1, 0.12, z > 0 ? 2.7 : 3.3, 5), x, 0, z), paint: WOOD, surf: 'planks' });
    for (let i = 0; i < 6; i++) parts.push({ geo: at(roundedBox(0.84, 0.14, 3.1, 0.05, 1), -2.1 + i * 0.84, 3.0, 0, 0.22), paint: i % 2 ? 0xfff3dd : c, surf: 'cloth' });
    for (let i = 0; i < 6; i++) parts.push({ geo: at(plate([[-0.42, 0], [0.42, 0], [0, -0.55]], 0.08, 0), -2.1 + i * 0.84, 2.62, 1.56), paint: i % 2 ? 0xfff3dd : c, surf: 'cloth' });
    parts.push({ geo: at(roundedBox(4.2, 0.9, 1.1, 0.1, 1), 0, 0.45, 0.5), paint: WOOD, shade: 0.1, surf: 'planks' });
    const fruit = [0xffa21f, 0xf0343c, 0x9be83a];
    for (let i = 0; i < 9; i++) parts.push({ geo: at(ball(0.24, 7, 5), -1.7 + (i % 5) * 0.42 + (i > 4 ? 0.2 : 0), 1.05 + (i > 4 ? 0.28 : 0), 0.5), paint: fruit[(i + v) % 3]!, lit: 0.18 });
    for (const x of [0.9, 1.6]) parts.push({ geo: vlathe([[0, 0.12], [0.2, 0.32], [0.5, 0.28], [0.65, 0.12], [0.8, 0.18]], 9).translate(x, 0.9, 0.5), paint: x < 1 ? 0x27b8c8 : 0xc4694a });
    parts.push({ geo: at(roundedBox(2.4, 0.08, 1.6, 0.02, 1), 0.4, 0.06, 2.4), paint: c, surf: 'cloth' });
    parts.push({ geo: at(roundedBox(1.7, 0.1, 1.0, 0.02, 1), 0.4, 0.07, 2.4), paint: 0xffc533, surf: 'cloth' });
    return parts;
  });
}

/** A nomad's tent with a pointed roof. */
export function tent(v: number): Proto {
  return once(`tent${v}`, () => {
    const c = [0xfff3dd, 0xf2b45a, 0xf08a6a][v % 3]!;
    const parts: PartSpec[] = [
      { geo: vlathe([[0, 3.2], [2.0, 2.9], [2.25, 3.25], [3.2, 1.5], [4.7, 0.12]], 8, Math.PI / 8), paint: c, surf: 'cloth' },
      { geo: vlathe([[1.95, 3.0], [2.3, 3.34]], 8, Math.PI / 8), paint: 0xf0343c },
      { geo: at(plate([[-0.9, 0], [0.9, 0], [0, 2.1]], 0.2, 0.02), 0, 0, 2.98, -0.14), paint: 0x5a3a56 },
      { geo: at(post(0.06, 0.08, 1.4, 5), 0, 4.5, 0), paint: WOOD },
      { geo: at(plate([[0, 0], [1.2, 0.3], [0, 0.6]], 0.08, 0.02), 0, 5.25, 0), paint: 0x2f8fe8, surf: 'cloth' },
    ];
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
      parts.push({ geo: at(post(0.03, 0.03, 3.1, 3), Math.cos(a) * 4.6, 0, Math.sin(a) * 4.6, -Math.sin(a) * 0.62, 0, Math.cos(a) * 0.62), paint: WOOD });
    }
    return parts;
  });
}

/** A bleached skull with horns. */
export function skull(): Proto {
  return once('skull', () => [
    { geo: at(ball(0.55, 9, 7), 0, 0.5, 0, 0, 0, 0, [0.9, 0.9, 1]), paint: 0xfff3dd },
    { geo: at(roundedBox(0.5, 0.42, 0.9, 0.15, 1), 0, 0.28, 0.6), paint: 0xfff3dd },
    ...[1, -1].map((s) => ({ geo: at(ball(0.16, 6, 5), s * 0.26, 0.55, 0.42), paint: 0x4a3040 }) as PartSpec),
    ...[1, -1].map((s) => ({ geo: at(new THREE.TorusGeometry(0.55, 0.12, 5, 9, 2.0), s * 0.85, 0.95, 0, 0, 0, s > 0 ? -1.7 : 2.8), paint: 0xe8d2a8 }) as PartSpec),
  ]);
}

/** A pier piece, 10 m along z: deck, a handrail on each side, posts into the water. */
export function pier(): Proto {
  return once('pier', () => [
    { geo: block(3.4, 0.4, 10.05, [0, 1.6, 0]), paint: WOOD, shade: 0.12, surf: 'planks' },
    ...[-1.55, 1.55].map((x) => ({ geo: block(0.4, 5.8, 0.4, [x, -3, 4.6]), paint: WOOD, shade: -0.25 }) as PartSpec),
    ...[-1.55, 1.55].map((x) => ({ geo: block(0.3, 0.3, 10.05, [x, 2.8, 0]), paint: 'propB' }) as PartSpec),
  ]);
}

/** The lighthouse: striped tower, gallery, lantern room (its lamp is a separate glow). */
export function lighthouse(): Proto {
  return once('lighthouse', () => {
    const parts: PartSpec[] = [];
    const r0 = 3.7;
    const r1 = 2.6;
    const H = 22;
    for (let b = 0; b < 5; b++) {
      const y0 = (b * H) / 5;
      const y1 = ((b + 1) * H) / 5;
      const ra = r0 + (r1 - r0) * (y0 / H);
      const rb = r0 + (r1 - r0) * (y1 / H);
      parts.push({ geo: vlathe([[y0, ra], [y1, rb]], 14), paint: b % 2 ? 'propB' : 'propA', surf: 'brick' });
    }
    parts.push({ geo: vlathe([[-0.5, 4.6], [0.9, 4.4], [0.9, 3.8]], 14), paint: 0xb8b2b8, surf: 'stone' });
    parts.push({ geo: vlathe([[H, 2.6], [H + 0.2, 3.7], [H + 0.9, 3.7], [H + 0.9, 2.2]], 14), paint: SLATE, shade: -0.3 });
    parts.push({ geo: at(donut(3.5, 0.15, 16, 4), 0, H + 1.9, 0, Math.PI / 2), paint: 'propB' });
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      parts.push({ geo: block(0.15, 1.0, 0.15, [Math.cos(a) * 3.5, H + 0.9, Math.sin(a) * 3.5]), paint: 'propB' });
    }
    parts.push({ geo: vlathe([[H + 3.6, 2.4], [H + 4.6, 1.8], [H + 5.4, 0.8], [H + 5.7, 0]], 12), paint: 'propA', shade: -0.18 });
    parts.push({ geo: at(ball(0.35, 6, 4), 0, H + 6.0, 0), paint: 'propA' });
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      parts.push({ geo: block(0.3, 2.7, 0.3, [Math.cos(a) * 1.85, H + 0.9, Math.sin(a) * 1.85]), paint: SLATE, shade: -0.35 });
    }
    parts.push({ geo: block(1.4, 2.4, 0.4, [0, 0.9, 3.7]), paint: WOOD, shade: -0.2 });
    for (const y of [7.5, 14]) parts.push({ geo: block(0.8, 1.1, 0.3, [0, y, r0 - (r0 - r1) * (y / H) + 0.02]), paint: SLATE, shade: -0.25 });
    return parts;
  });
}

/** A sailing boat (instanced; bobs). Length ~7 m along x, mast ~9 m. */
export function sailboat(): Proto {
  return once('sailboat', () => [
    { geo: at(vlathe([[-0.6, 0.15], [0, 1.0], [0.55, 1.1], [0.7, 1.05]], 12), 0, 0, 0, 0, 0, 0, [3.6, 1, 1.25]), paint: 'propB', vshade: (p) => (p.y < 0.05 ? -0.05 : 0) },
    { geo: at(donut(1.02, 0.12, 14, 3), 0, 0.42, 0, Math.PI / 2, 0, 0, [3.55, 1, 1.2]), paint: '$c' },
    { geo: at(roundedBox(2.2, 0.9, 1.4, 0.2, 1), -0.6, 1.05, 0), paint: 'propB', shade: -0.05 },
    { geo: post(0.15, 0.18, 9.5, 5).translate(0.6, 0.6, 0), paint: WOOD, shade: -0.1 },
    { geo: at(plate([[0, 0], [0, 7.6], [-3.4, 0]], 0.3, 0.05), 0.45, 1.6, 0), paint: 'propB', shade: 0.05, lit: 0.06, surf: 'cloth' },
    { geo: at(plate([[0, 0], [0, 6.6], [2.7, 0]], 0.3, 0.05), 0.8, 1.4, 0.05), paint: '$c', lit: 0.06, surf: 'cloth' },
    { geo: block(3.6, 0.25, 0.25, [-1.2, 1.5, 0]), paint: WOOD },
  ]);
}

/** A red and white channel buoy (instanced; bobs). */
export function buoy(): Proto {
  return once('buoy', () => [
    { geo: vlathe([[-0.6, 0.3], [-0.2, 0.9], [0.5, 1.0], [0.8, 0.8], [1.0, 0]], 10), paint: '$c' },
    { geo: vlathe([[0.45, 1.03], [0.7, 0.92]], 10), paint: 'propB' },
    { geo: block(0.3, 1.3, 0.3, [0, 0.9, 0]), paint: 'propB', shade: -0.1 },
    { geo: at(ball(0.32, 7, 5), 0, 2.35, 0), paint: '$c', shade: 0.05 },
  ]);
}

/** A sea stack: a tall banded rock pillar with a grassy cap. ~24 m. */
export function seaStack(v: number): Proto {
  return once(`stack${v}`, () => {
    const m = mesa({ rx: 6.5 - v * 0.6, rz: 5.5, layers: [7, 6, 5.5, 4.5 + v * 1.5], bands: ['$rock', ['$rock', 'propB', 0.25], ['$rock', 'groundDark', 0.3]], seed: 50 + v, points: 9 });
    const parts: PartSpec[] = m.parts.map((part) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(part.pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(part.nor, 3));
      return { geo: g, paint: part.paint, lit: part.lit, surf: 'rock' as const, vshade: (p: THREE.Vector3, n: THREE.Vector3) => (n.y > 0.7 ? 0.06 : -0.06 + 0.012 * (p.y % 7)) };
    });
    const top = 23 + v * 1.5;
    parts.push({ geo: at(lump(3.4, 330 + v, 7, 4), 0, top, 0, 0, 0, 0, [1.15, 0.35, 1.0]), paint: 'plant', shade: 0.05, surf: 'grass' });
    parts.push({ geo: at(rock(1, 340 + v, 0), 4.5, 0.5, 2, 0, v, 0, [3, 2.2, 2.6]), paint: '$rock', shade: -0.08, surf: 'rock' });
    return parts;
  });
}

/** A palm tree leaning toward +x: a ringed trunk that swells at the foot, arching feathered fronds, coconuts. ~10 m. */
export function palm(v: number): Proto {
  return once(`palm${v}`, () => {
    const parts: PartSpec[] = [];
    const lean = 0.12 + v * 0.06;
    let x = 0;
    let y = 0;
    let ang = 0;
    for (let k = 0; k < 7; k++) {
      ang = lean * (k + 1) * 0.5;
      const len = 1.4;
      const r = 0.42 - k * 0.026 + (k === 0 ? 0.2 : 0);
      const seg = vlathe([[0, r * 0.86], [len * 0.82, r * 1.06], [len + 0.12, r * 0.8]], 7);
      seg.rotateZ(-ang);
      seg.translate(x, y, 0);
      parts.push({ geo: seg, paint: WOOD, shade: k % 2 ? 0 : 0.12, surf: 'bark' });
      x += Math.sin(ang) * len;
      y += Math.cos(ang) * len;
    }
    // A frond is a spine of three bent pieces with a folded, notched leaf on either side.
    for (let k = 0; k < 9; k++) {
      const yaw = (k / 9) * Math.PI * 2 + v * 1.3;
      const lift = k % 3 === 0 ? 0.75 : k % 3 === 1 ? 0.35 : 0.1;
      let px = 0;
      let py = 0;
      for (let j = 0; j < 3; j++) {
        const slope = lift - j * 0.62;
        const len = 1.75 - j * 0.15;
        const w0 = [0.35, 0.95, 0.75][j]!;
        const w1 = [0.95, 0.75, 0.05][j]!;
        for (const s of [1, -1]) {
          const leaf = plate([[0, 0], [len, 0], [len, s * w1], [len * 0.62, s * (w0 * 0.4 + w1 * 0.6) * 0.72], [len * 0.5, s * (w0 + w1) * 0.56], [len * 0.16, s * w0 * 0.72], [0, s * w0]], 0.09, 0);
          leaf.rotateX(Math.PI / 2 + s * 0.42);
          leaf.rotateZ(slope);
          leaf.translate(px, py, 0);
          leaf.rotateY(yaw);
          leaf.translate(x, y + 0.15, 0);
          parts.push({ geo: leaf, paint: '$leaf', shade: (k % 2 ? -0.05 : 0.04) + (s > 0 ? 0.03 : -0.03), lit: 0.16, surf: 'needles' });
        }
        px += Math.cos(slope) * len;
        py += Math.sin(slope) * len;
      }
    }
    for (const [dx, dz] of [[0.32, 0.25], [-0.3, 0.3], [0.05, -0.36]] as const) parts.push({ geo: at(ball(0.34, 7, 5), x + dx, y - 0.25, dz), paint: 0x8a5a34, surf: 'fur' });
    return parts;
  });
}

/** A sandcastle, ~1.4 m. */
export function sandcastle(): Proto {
  return once('castle', () => [
    { geo: block(2.4, 0.8, 1.8), paint: 'ground', shade: -0.04 },
    ...[[-0.9, -0.6], [0.9, -0.6], [-0.9, 0.6], [0.9, 0.6]].map(([x, z]) => ({ geo: vlathe([[0, 0.42], [1.2, 0.34], [1.2, 0.42], [1.45, 0.42]], 6).translate(x!, 0, z!), paint: 'ground' }) as PartSpec),
    { geo: at(vlathe([[0.6, 0.55], [1.5, 0.4], [1.9, 0]], 8), 0, 0, 0), paint: 'ground', shade: 0.04 },
    { geo: at(plate([[0, 0], [0.7, 0.25], [0, 0.5]], 0.3, 0.05), 0, 2.1, 0), paint: 'propA' },
    { geo: block(0.3, 0.6, 0.3, [0, 1.8, 0]), paint: 'propB' },
  ]);
}

/** Dune grass tuft. */
export function tuft(): Proto {
  return once('tuft', () => {
    const parts: PartSpec[] = [];
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      parts.push({ geo: at(cone(0.17, 1.2 + (k % 3) * 0.3, 3), Math.cos(a) * 0.3, 0, Math.sin(a) * 0.3, Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35), paint: ['plant', 'groundAccent', 0.5], shade: (k % 2) * 0.06 - 0.04 });
    }
    return parts;
  });
}

/* ───────────── Desert ───────────── */

/** A saguaro cactus with ribs and one or two arms. ~7 m. */
export function saguaro(v: number): Proto {
  return once(`saguaro${v}`, () => {
    const ribs = (p: THREE.Vector3): number => (Math.sin(Math.atan2(p.z, p.x) * 8) > 0 ? 0.05 : -0.04);
    const cap = (r: number, len: number): THREE.BufferGeometry => new THREE.CapsuleGeometry(r, len, 2, 8);
    const parts: PartSpec[] = [{ geo: at(cap(0.62, 5.6 + v * 0.8), 0, 3.4 + v * 0.4, 0), paint: 'plant', vshade: ribs }];
    const arm = (side: number, y: number, up: number): void => {
      parts.push({ geo: at(cap(0.42, 0.9), side * 0.95, y, 0, 0, 0, Math.PI / 2), paint: 'plant', vshade: ribs });
      parts.push({ geo: at(cap(0.42, up), side * 1.45, y + up / 2 + 0.1, 0), paint: 'plant', vshade: ribs });
    };
    arm(1, 3.2, 2.2);
    if (v !== 1) arm(-1, 4.1 + v * 0.3, 1.5);
    parts.push({ geo: at(ball(0.22, 6, 4), 0.1, 6.65 + v * 0.8, 0.3), paint: 'lamp', shade: 0.1, lit: 0.04 });
    return parts;
  });
}

/** A round barrel cactus with a flower on top. */
export function barrelCactus(): Proto {
  return once('barrel', () => [
    { geo: at(ball(0.8, 12, 8), 0, 0.65, 0, 0, 0, 0, [1, 0.95, 1]), paint: 'plant', shade: 0.04, vshade: (p) => (Math.sin(Math.atan2(p.z, p.x) * 6) > 0 ? 0.06 : -0.05) },
    { geo: at(new THREE.OctahedronGeometry(0.3), 0, 1.45, 0, 0, 0, 0, [1, 0.6, 1]), paint: ['lamp', 'propB', 0.2], shade: 0.05, lit: 0.02 },
  ]);
}

/** Prickly pear: flat pads. */
export function pricklyPear(): Proto {
  return once('pear', () => {
    const spots = [[0, 0.75, 0, 0], [0.45, 2.0, 0.1, -0.5], [-0.5, 1.95, -0.1, 0.55], [0.1, 3.1, 0.2, -0.15]] as const;
    return spots.map(([x, y, z, r], i) => ({ geo: at(ball(0.75, 7, 5), x, y, z, 0, 0.3, r, [0.75, 1.0, 0.3]), paint: 'plant', shade: i % 2 ? 0.08 : 0.02 }) as PartSpec);
  });
}

/** A hoodoo: a thin eroded column with a balanced cap stone. */
export function hoodoo(v: number): Proto {
  return once(`hoodoo${v}`, () => {
    const h = 9 + v * 3;
    return [
      { geo: vlathe([[0, 2.4], [h * 0.18, 1.7], [h * 0.35, 1.25], [h * 0.5, 1.6], [h * 0.68, 1.1], [h * 0.86, 0.95], [h, 1.2]], 9), paint: '$rock', vshade: (p) => (Math.floor(p.y / 2.2) % 2 ? 0.08 : -0.06), surf: 'rock' },
      { geo: at(rock(1, 400 + v, 0), 0.2, h + 0.8, 0, 0, v, 0, [2.2, 1.0, 2.0]), paint: '$rock', shade: -0.1, surf: 'rock' },
    ];
  });
}

/** An adobe house with protruding roof beams. */
export function adobe(): Proto {
  return once('adobe', () => [
    { geo: at(roundedBox(6, 3.4, 4.6, 0.5, 1), 0, 1.7, 0), paint: ['groundAccent', 'propB', 0.35], surf: 'stone' },
    { geo: at(roundedBox(3.4, 2.0, 3.2, 0.4, 1), 1.0, 4.2, -0.5), paint: ['groundAccent', 'propB', 0.35], shade: 0.03 },
    { geo: block(1.1, 2.1, 0.3, [-1.2, 0, 2.3]), paint: WOOD, shade: -0.2 },
    { geo: block(0.9, 0.9, 0.3, [1.3, 1.6, 2.3]), paint: SLATE, shade: -0.25 },
    ...[-2.0, -0.7, 0.6, 1.9].map((x) => ({ geo: block(0.3, 0.3, 0.9, [x, 2.85, 2.5]), paint: WOOD, shade: -0.1 }) as PartSpec),
  ]);
}

/** A tumbleweed (instanced; rolls). */
export function tumbleweed(): Proto {
  return once('tumble', () => [{ geo: new THREE.IcosahedronGeometry(0.75, 1), paint: ['groundAccent', 'groundDark', 0.55], shade: -0.08 }]);
}

/** A small sphere for lamps (shared, never disposed). */
let lampGeo: THREE.BufferGeometry | null = null;
export function lampBall(): THREE.BufferGeometry {
  lampGeo ??= new THREE.SphereGeometry(1.25, 12, 8);
  return lampGeo;
}

/**
 * A mesa or butte: layers of rock standing on each other, each worn into upright ribs and gullies,
 * with a ledge where a hard layer meets a soft one and scree at the foot.
 */
export function mesa(opts: { rx: number; rz: number; layers: number[]; bands: Paint[]; seed: number; points?: number; talus?: Paint; top?: Paint; inset?: number; rough?: number; taper?: number }): Proto {
  const n = (opts.points ?? 11) * 4;
  const rough = opts.rough ?? 0.46;
  const parts: PartSpec[] = [];
  const total = opts.layers.reduce((s, h) => s + h, 0);
  const S = opts.seed * 7.13;
  const wave = (a: number, f: number, p: number): number => Math.sin(a * f + S * p + Math.sin(a * (f - 1) + S * 1.7) * 0.9);
  /** The outline: a few big bays, then ribs of rock with sharp gullies between them. */
  const rim = (a: number): number => 1 - rough * 0.42 + rough * 0.24 * wave(a, 3, 1) + rough * 0.16 * wave(a, 5, 2.3);
  const ribs = Math.round((opts.points ?? 11) * 1.4);
  const rib = (a: number, l: number): number => 1 - Math.pow(Math.abs(Math.sin(a * ribs * 0.5 + S + l * 0.7 + 0.6 * wave(a, 4, 3.1))), 0.55);
  let y = 0;
  let k = 1;
  opts.layers.forEach((hgt, l) => {
    const taper = l === 0 ? Math.min(opts.taper ?? 0.92, 0.84) : (opts.taper ?? 0.92);
    const lastLayer = l === opts.layers.length - 1;
    const next = k * taper - (opts.inset ?? 0.085) * 0.55;
    // Heights within the layer: foot, two rows of cliff, a rounded brow, then the ledge inward.
    const rows: [number, number, number][] = [[-0.06, 1.02, 0.3], [0.12, 0.985, 0.9], [0.5, 0.965, 1], [0.86, 0.95, 0.8], [0.98, 0.915, 0.4], [1.0, lastLayer ? 0.55 : 0.78, 0.15]];
    if (lastLayer) rows.push([1.03, 0.001, 0]);
    const pos: number[] = [];
    const idx: number[] = [];
    rows.forEach(([t, w, deep], r) => {
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * Math.PI * 2;
        const kk = r >= 5 ? k * taper * w : k * (1 + (taper - 1) * Math.max(0, t)) * (w + 0.03);
        const rr = rim(a) * (1 + 0.05 * Math.sin(l * 2.1 + a * 3 + S)) * (kk - deep * 0.1 * rib(a, l));
        pos.push(Math.cos(a) * opts.rx * rr, y + t * hgt + (t > 0.9 && t < 1.02 ? hgt * 0.03 * wave(a, 6, 4) : 0), Math.sin(a) * opts.rz * rr);
      }
      if (r > 0) for (let i = 0; i < n; i++) {
        const o = (r - 1) * (n + 1) + i;
        idx.push(o, o + n + 1, o + 1, o + 1, o + n + 1, o + n + 2);
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    // Close the seam's shading.
    const N = g.getAttribute('normal');
    for (let r = 0; r < rows.length; r++) {
      const p0 = r * (n + 1);
      const p1 = p0 + n;
      const x = N.getX(p0) + N.getX(p1);
      const yy = N.getY(p0) + N.getY(p1);
      const z = N.getZ(p0) + N.getZ(p1);
      const len = Math.hypot(x, yy, z) || 1;
      N.setXYZ(p0, x / len, yy / len, z / len);
      N.setXYZ(p1, x / len, yy / len, z / len);
    }
    const y0 = y;
    parts.push({
      geo: g,
      paint: lastLayer && opts.top ? opts.top : opts.bands[l % opts.bands.length]!,
      lit: 0.1,
      surf: 'rock',
      vshade: (p, nn) => (nn.y > 0.7 ? 0.1 : -0.12 + 0.16 * Math.min(1, Math.max(0, (p.y - y0) / hgt))),
    });
    y += hgt;
    k = next;
  });
  if (opts.talus) {
    const m = n;
    const pos: number[] = [];
    const idx: number[] = [];
    [[-1, 1.3], [total * 0.045, 1.12], [total * 0.12, 0.93], [total * 0.15, 0.7]].forEach(([yy, w], r) => {
      for (let i = 0; i <= m; i++) {
        const a = (i / m) * Math.PI * 2;
        const rr = rim(a) * w! * (1 + 0.06 * wave(a, 7, 5) * (r < 3 ? 1 : 0));
        pos.push(Math.cos(a) * opts.rx * rr, yy! * (1 + 0.25 * wave(a, 9, 6)), Math.sin(a) * opts.rz * rr);
      }
      if (r > 0) for (let i = 0; i < m; i++) {
        const o = (r - 1) * (m + 1) + i;
        idx.push(o, o + m + 1, o + 1, o + 1, o + m + 1, o + m + 2);
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    parts.push({ geo: g, paint: opts.talus, surf: 'dirt' });
  }
  return new Proto(parts);
}

/** A rock arch spanning x = -span..span, standing on two banded pillars. */
export function rockArch(spanX: number, pillarH: number, bands: Paint[], seed: number): Proto {
  const parts: PartSpec[] = [];
  for (const side of [-1, 1]) {
    const p = mesa({ rx: 5.5, rz: 6.5, layers: [pillarH * 0.4, pillarH * 0.35, pillarH * 0.25], bands, seed: seed + side, points: 8 });
    for (const part of p.parts) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(part.pos.slice(), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(part.nor.slice(), 3));
      g.translate(side * spanX, 0, 0);
      parts.push({ geo: g, paint: part.paint, lit: part.lit, shade: part.shade, surf: 'rock' });
    }
  }
  const torus = new THREE.TorusGeometry(spanX, 4.2, 7, 18, Math.PI);
  torus.scale(1, 0.78, 1.5);
  torus.translate(0, pillarH - 1, 0);
  parts.push({ geo: torus, paint: bands[1 % bands.length]!, lit: 0.12, surf: 'rock', vshade: (p) => (Math.floor((p.y + 100) / 3.2) % 2 ? 0.08 : -0.05) });
  return new Proto(parts);
}

let warmed = false;
/** Builds every model once, so the first chunk of a new region does not stall a frame. */
export function warmProps(): void {
  if (warmed) return;
  warmed = true;
  for (let v = 0; v < 5; v++) roundTree(v);
  for (let v = 0; v < 3; v++) {
    midTree(v);
    bush(v);
    palm(v);
    saguaro(v);
    hoodoo(v);
    seaStack(v);
  }
  for (let v = 0; v < 4; v++) stone(v);
  for (let v = 0; v < 2; v++) {
    appleTree(v);
    sunflowers(v);
    tractor(v);
  }
  for (let v = 0; v < 3; v++) balloon(v);
  pumpkins();
  for (let v = 0; v < 3; v++) {
    towel(v);
    bazaar(v);
    tent(v);
  }
  [iceVan, beachBar, cutter, starfish, skull].forEach((f) => f());
  [poplar, farTree, hedge, reeds, flowers, barn, farBarn, silo, farmhouse, windmillTower, windmillSails, fence, roundBale, baleStack, scarecrow, well, laundry, arrowSign, stand, jetty, rowboat, parasol, beachHut, lifeguard, pier, lighthouse, sailboat, buoy, sandcastle, tuft, barrelCactus, pricklyPear, adobe, tumbleweed].forEach((f) => f());
}
