/**
 * Kit A's models: farm, beach and desert props. Each is built once (lazily) as a Proto and
 * stamped into chunks. Base at y = 0; the front (doors, faces) looks toward +z, the camera.
 * Colours are palette keys, so a barn at a region border takes on the light of both regions.
 */
import * as THREE from 'three';
import { ball, cone, donut, post, rock, roundedBox } from '../../style';
import { Proto, type Paint, type PartSpec } from './batch';
import { at, block, lump, plate, prism, vlathe } from './shapes';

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

/** A round broadleaf tree, ~9 m: trunk and three soft clumps. */
export function roundTree(v: number): Proto {
  return once(`tree${v}`, () => {
    const s = v * 7 + 1;
    return [
      { geo: post(0.36, 0.55, 4.2, 6), paint: WOOD, shade: -0.3 },
      { geo: at(post(0.2, 0.28, 1.8, 5), 0.6, 2.6, 0, 0, 0, -0.7), paint: WOOD, shade: -0.3 },
      { geo: at(lump(3.2, s, 8, 6), 0, 6.3, 0, 0, v, 0, [1, 0.88, 1]), paint: '$leaf', vshade: (p) => (p.y > 1.5 ? 0.05 : p.y < -1.5 ? -0.08 : 0) },
      { geo: at(lump(2.3, s + 1, 6, 5), 2.0, 5.0, 0.6), paint: '$leaf', shade: -0.04 },
      { geo: at(lump(2.1, s + 2, 6, 5), -1.9, 5.3, -0.3), paint: '$leaf', shade: 0.03 },
    ];
  });
}

/** A simple tree for the middle distance. */
export function midTree(v: number): Proto {
  return once(`midtree${v}`, () => [
    { geo: post(0.4, 0.6, 3.6, 5), paint: WOOD, shade: -0.35 },
    { geo: at(lump(3.3, v + 40, 6, 5), 0, 6, 0, 0, 0, 0, [1, 0.9 + v * 0.06, 1]), paint: '$leaf' },
  ]);
}

/** A tall poplar (rows along tracks). */
export function poplar(): Proto {
  return once('poplar', () => [
    { geo: post(0.3, 0.45, 2.4, 5), paint: WOOD, shade: -0.35 },
    { geo: at(lump(1, 61, 7, 7, 0.08), 0, 7.6, 0, 0, 0, 0, [1.9, 6.2, 1.9]), paint: '$leaf', vshade: topLight },
  ]);
}

/** A far tree: one blob, no trunk worth drawing. */
export function farTree(): Proto {
  return once('fartree', () => [{ geo: at(lump(3.6, 71, 6, 4, 0.1), 0, 3.4, 0, 0, 0, 0, [1, 1.15, 1]), paint: '$leaf' }]);
}

export function bush(v: number): Proto {
  return once(`bush${v}`, () => [
    { geo: at(lump(1.5, 80 + v, 7, 5), 0, 0.9, 0, 0, 0, 0, [1.3, 0.85, 1.1]), paint: '$leaf' },
    { geo: at(lump(1.0, 90 + v, 6, 4), 1.2, 0.7, 0.3), paint: '$leaf', shade: 0.05 },
  ]);
}

/** One piece of hedgerow, 6 m long along x. */
export function hedge(): Proto {
  return once('hedge', () => [
    { geo: at(lump(1.6, 101, 7, 4), 0, 1.3, 0, 0, 0, 0, [2.2, 0.95, 0.85]), paint: '$leaf' },
  ]);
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
      { geo: plate(gable, 16, 0.25), paint: red, shade: -0.02 },
      { geo: at(plate(roof, 17.2, 0.12), 0, 0, 0), paint: SLATE, shade: -0.38 },
      // Stone footing.
      { geo: block(12.4, 0.7, 16.4), paint: ['far', 'propB', 0.5], shade: -0.15 },
      // Big doors on the gable, with white frame and X braces.
      { geo: block(5.0, 4.4, 0.3, [0, 0.4, 8.05]), paint: red, shade: -0.18 },
      { geo: block(0.45, 4.8, 0.4, [-2.7, 0.4, 8.1]), paint: trim },
      { geo: block(0.45, 4.8, 0.4, [2.7, 0.4, 8.1]), paint: trim },
      { geo: block(5.85, 0.45, 0.4, [0, 4.75, 8.1]), paint: trim },
      { geo: block(0.35, 6.4, 0.3, [-1.25, 0.25, 8.25], [0, 0, 0.84]), paint: trim },
      { geo: block(0.35, 6.4, 0.3, [1.25, 0.25, 8.25], [0, 0, -0.84]), paint: trim },
      { geo: block(0.35, 6.4, 0.3, [-1.25, 0.25, 8.25], [0, 0, 0.84]), paint: trim },
      { geo: block(0.3, 4.4, 0.35, [0, 0.4, 8.2]), paint: trim },
      // Loft door.
      { geo: block(2.2, 2.0, 0.3, [0, 6.1, 8.05]), paint: SLATE, shade: -0.25 },
      { geo: block(2.9, 0.35, 0.4, [0, 5.85, 8.1]), paint: trim },
      { geo: block(2.9, 0.35, 0.4, [0, 8.1, 8.1]), paint: trim },
      { geo: block(0.35, 2.4, 0.4, [-1.3, 5.95, 8.1]), paint: trim },
      { geo: block(0.35, 2.4, 0.4, [1.3, 5.95, 8.1]), paint: trim },
      // Corner boards.
      ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => ({ geo: block(0.45, 4.8, 0.45, [sx * 5.95, 0, sz * 7.95]), paint: trim }) as PartSpec)),
      // Side windows (the camera sees the -x side).
      ...[-4, 2].map((z) => ({ geo: block(0.3, 1.5, 1.8, [-6.08, 2.2, z]), paint: trim }) as PartSpec),
      ...[-4, 2].map((z) => ({ geo: block(0.32, 1.0, 1.3, [-6.12, 2.45, z]), paint: SLATE, shade: -0.3 }) as PartSpec),
      // Cupola with a little roof.
      { geo: block(1.8, 1.6, 1.8, [0, 10.1, -1]), paint: trim },
      { geo: block(1.0, 0.9, 1.9, [0, 10.45, -1]), paint: SLATE, shade: -0.3 },
      { geo: at(cone(1.65, 1.5, 4), 0, 11.7, -1, 0, Math.PI / 4), paint: SLATE, shade: -0.38 },
      { geo: at(post(0.15, 0.15, 1.2, 4), 0, 13.0, -1), paint: trim },
      { geo: at(cone(0.35, 0.9, 4), 0.1, 13.8, -1, 0, 0, -Math.PI / 2), paint: 'propA' },
      // Lean-to shed on the far side.
      { geo: block(5, 3.6, 12, [8.5, 0, -1.5]), paint: red, shade: -0.1 },
      { geo: at(block(6.2, 0.4, 13, [0, 0, 0]), 8.8, 3.75, -1.5, 0, 0, -0.32), paint: SLATE, shade: -0.38 },
      { geo: block(3.2, 2.6, 0.3, [8.6, 0, 4.55]), paint: SLATE, shade: -0.3 },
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
      { geo: plate(gable, 12, 0.2), paint: '$wall' },
      { geo: plate(roof, 13, 0.12), paint: SLATE, shade: -0.35 },
      { geo: block(3.6, 3.4, 0.3, [0, 0, 6.05]), paint: 'propB' },
    ];
  });
}

/** A grain silo with a red dome and bands. */
export function silo(): Proto {
  return once('silo', () => [
    { geo: vlathe([[0, 3.3], [0.6, 3.3], [0.6, 3.1], [14, 3.1]], 10), paint: ['propB', 'far', 0.45], vshade: (p) => (p.y < 1 ? -0.1 : 0) },
    { geo: vlathe([[13.9, 3.25], [14.9, 3.0], [15.9, 2.3], [16.6, 1.2], [16.9, 0]], 10), paint: 'propA', shade: -0.05 },
    ...[4, 8, 12].map((y) => ({ geo: at(donut(3.15, 0.18, 10, 3), 0, y, 0, Math.PI / 2), paint: ['propB', 'far', 0.6], shade: -0.22 }) as PartSpec),
    { geo: at(post(0.3, 0.3, 1.2, 5), 0, 16.7, 0), paint: 'propB' },
  ]);
}

/** A farmhouse: cream walls, red roof, chimney, green shutters. */
export function farmhouse(): Proto {
  return once('farmhouse', () => {
    const parts: PartSpec[] = [
      { geo: at(roundedBox(9, 5, 7, 0.3, 1), 0, 2.5, 0), paint: '$wall' },
      { geo: at(plate([[-4.4, 0], [4.4, 0], [0, 3.5]], 10.2, 0.15), 0, 4.9, 0, 0, Math.PI / 2), paint: '$roof', shade: -0.12 },
      { geo: block(1.1, 3.2, 1.1, [2.6, 5.4, -1.2]), paint: ['propB', 'propA', 0.4], shade: -0.15 },
      { geo: block(1.2, 2.2, 0.3, [0, 0, 3.55]), paint: '$roof', shade: -0.3 },
      { geo: at(plate([[-1.3, 0], [1.3, 0], [0, 0.8]], 1.4, 0.06), 0, 2.4, 3.9), paint: '$roof', shade: -0.15 },
    ];
    for (const x of [-2.9, 2.9]) {
      parts.push({ geo: block(1.2, 1.3, 0.3, [x, 1.9, 3.55]), paint: SLATE, shade: -0.1 });
      parts.push({ geo: block(0.45, 1.4, 0.3, [x - 0.9, 1.85, 3.6]), paint: 'plant', shade: -0.05 });
      parts.push({ geo: block(0.45, 1.4, 0.3, [x + 0.9, 1.85, 3.6]), paint: 'plant', shade: -0.05 });
    }
    for (const z of [-1.5, 1.5]) parts.push({ geo: block(0.3, 1.2, 1.1, [-4.55, 2.0, z]), paint: SLATE, shade: -0.1 });
    return parts;
  });
}

/** A smock windmill's tower and cap; the sails are separate (they turn). Hub at (0, 15.6, 3.0). */
export function windmillTower(): Proto {
  return once('mill', () => [
    { geo: vlathe([[0, 4.6], [2.4, 4.6], [2.4, 4.3]], 8, Math.PI / 8), paint: 'propA', shade: -0.28 },
    { geo: vlathe([[2.4, 4.0], [14.2, 2.5]], 8, Math.PI / 8), paint: 'propB', vshade: (p) => (p.y < 4 ? -0.06 : 0) },
    { geo: at(donut(4.3, 0.25, 8, 4), 0, 5.2, 0, Math.PI / 2, Math.PI / 8), paint: WOOD, shade: -0.1 },
    { geo: vlathe([[14.0, 2.9], [15.4, 2.95], [16.6, 2.3], [17.5, 1.2], [17.9, 0]], 10), paint: 'propA', shade: -0.12 },
    { geo: at(new THREE.CylinderGeometry(0.55, 0.7, 2.2, 6), 0, 15.6, 2.4, Math.PI / 2), paint: WOOD, shade: -0.3 },
    { geo: block(1.6, 2.6, 0.3, [0, 0, 4.45]), paint: WOOD, shade: -0.2 },
    { geo: block(1.0, 1.2, 0.3, [0, 8.5, 3.4], [-0.1, 0, 0]), paint: SLATE, shade: -0.15 },
    { geo: block(1.0, 1.2, 0.3, [0, 11.8, 2.95], [-0.1, 0, 0]), paint: SLATE, shade: -0.15 },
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
      parts.push({ geo: arm(at(plate([[0.3, 2.2], [2.2, 2.2], [2.2, 9.6], [0.3, 9.6]], 0.3, 0.06), 0, 0, -0.1)), paint: 'propB', shade: 0.05 });
      for (const y of [3.6, 5.4, 7.2]) parts.push({ geo: arm(block(2.1, 0.3, 0.3, [1.25, y, 0.15])), paint: WOOD, shade: -0.1 });
    }
    return parts;
  });
}

/** Fence piece 5 m along x: a post and two rails. */
export function fence(): Proto {
  return once('fence', () => [
    { geo: block(0.36, 1.5, 0.36, [0, 0, 0]), paint: '$fence', shade: -0.05 },
    { geo: block(5, 0.3, 0.3, [2.5, 0.55, 0]), paint: '$fence' },
    { geo: block(5, 0.3, 0.3, [2.5, 1.1, 0]), paint: '$fence' },
  ]);
}

/** A round hay bale lying with its face to the camera. */
export function roundBale(): Proto {
  return once('rbale', () => [
    {
      geo: at(new THREE.CylinderGeometry(0.95, 0.95, 1.25, 9), 0, 0.95, 0, Math.PI / 2),
      paint: ['groundAccent', 'propB', 0.25],
      vshade: (_p, n) => (Math.abs(n.z) > 0.8 ? 0.1 : -0.04),
    },
    { geo: at(donut(0.5, 0.15, 9, 3), 0, 0.95, 0.64), paint: 'groundAccent', shade: -0.12 },
  ]);
}

/** Six square bales stacked 3-2-1. */
export function baleStack(): Proto {
  return once('bstack', () => {
    const parts: PartSpec[] = [];
    const spots = [[-1.7, 0], [0, 0], [1.7, 0], [-0.85, 1], [0.85, 1], [0, 2]] as const;
    spots.forEach(([x, row], i) => parts.push({ geo: block(1.6, 0.85, 1.0, [x, row * 0.86, 0]), paint: ['groundAccent', 'propB', 0.2], shade: i % 2 ? 0.03 : -0.03 }));
    return parts;
  });
}

/** A woolly sheep facing +x. */
export function sheep(): Proto {
  return once('sheep', () => [
    { geo: at(lump(1, 140, 8, 6, 0.1), 0, 1.15, 0, 0, 0, 0, [1.3, 0.85, 0.9]), paint: 'propB', shade: 0.12 },
    { geo: at(ball(0.45, 7, 5), 1.25, 1.35, 0, 0, 0, 0, [1.2, 1, 0.85]), paint: SLATE, shade: -0.55 },
    { geo: at(ball(0.2, 5, 4), 1.1, 1.65, 0.38, 0, 0, 0, [0.6, 0.6, 1.3]), paint: SLATE, shade: -0.5 },
    { geo: at(ball(0.2, 5, 4), 1.1, 1.65, -0.38, 0, 0, 0, [0.6, 0.6, 1.3]), paint: SLATE, shade: -0.5 },
    ...[[-0.6, 0.35], [0.6, 0.35], [-0.6, -0.35], [0.6, -0.35]].map(([x, z]) => ({ geo: block(0.3, 0.6, 0.3, [x!, 0, z!]), paint: SLATE, shade: -0.55 }) as PartSpec),
  ]);
}

/** A scarecrow with a straw hat. */
export function scarecrow(): Proto {
  return once('scarecrow', () => [
    { geo: block(0.3, 3.0, 0.3), paint: WOOD, shade: -0.2 },
    { geo: block(2.6, 0.3, 0.3, [0, 2.2, 0]), paint: WOOD, shade: -0.2 },
    { geo: at(roundedBox(1.0, 1.2, 0.6, 0.15, 1), 0, 1.95, 0.1), paint: 'propA', shade: -0.1 },
    { geo: at(ball(0.42, 8, 6), 0, 3.0, 0.1), paint: ['groundAccent', 'propB', 0.4] },
    { geo: at(new THREE.CylinderGeometry(0.75, 0.75, 0.3, 10), 0, 3.3, 0.1), paint: 'groundAccent', shade: -0.05 },
    { geo: at(cone(0.42, 0.55, 8), 0, 3.4, 0.1), paint: 'groundAccent' },
  ]);
}

/** A wooden jetty piece 5 m long along z, deck 0.6 m above water. */
export function jetty(): Proto {
  return once('jetty', () => [
    { geo: block(2.6, 0.35, 5.1, [0, 0.45, 0]), paint: WOOD, shade: 0.1 },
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
  return once(`stone${v}`, () => [{ geo: at(rock(1, 200 + v, 0), 0, 0.45, 0, 0, 0, 0, [1.2, 0.8, 1]), paint: '$rock' }]);
}

/* ───────────── Coast ───────────── */

/** A beach parasol with stripes. */
export function parasol(): Proto {
  return once('parasol', () => {
    const parts: PartSpec[] = [{ geo: post(0.15, 0.15, 2.8, 5), paint: 'propB', shade: -0.05 }];
    for (let k = 0; k < 8; k++) {
      const g = new THREE.ConeGeometry(2.0, 0.85, 2, 1, false, (k * Math.PI) / 4, Math.PI / 4);
      parts.push({ geo: at(g, 0, 2.75, 0), paint: k % 2 ? 'propB' : '$c', lit: 0.08 });
    }
    parts.push({ geo: at(ball(0.2, 6, 4), 0, 3.25, 0), paint: '$c' });
    return parts;
  });
}

/** A beach hut on short stilts: painted walls, white roof and stripes. */
export function beachHut(): Proto {
  return once('hut', () => [
    ...[[-1.1, -1], [1.1, -1], [-1.1, 1], [1.1, 1]].map(([x, z]) => ({ geo: block(0.3, 0.7, 0.3, [x!, 0, z!]), paint: WOOD, shade: -0.2 }) as PartSpec),
    { geo: block(2.8, 0.3, 2.9, [0, 0.6, 0.2]), paint: WOOD },
    { geo: at(roundedBox(2.6, 2.7, 2.4, 0.12, 1), 0, 2.25, 0), paint: '$c' },
    { geo: at(plate([[-1.65, 0], [1.65, 0], [0, 1.3]], 2.9, 0.1), 0, 3.55, 0), paint: 'propB' },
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
    { geo: at(roundedBox(2.6, 2.2, 2.4, 0.12, 1), 0, 5.0, -0.3), paint: 'propB' },
    { geo: block(1.8, 0.9, 0.3, [0, 4.7, 0.95]), paint: SLATE, shade: -0.1 },
    { geo: at(plate([[-1.8, 0], [1.8, 0], [0, 1.0]], 3.0, 0.1), 0, 6.1, -0.3), paint: 'propA' },
    { geo: block(0.2, 3.0, 0.2, [1.4, 6.0, -1.2]), paint: 'propB' },
    { geo: at(plate([[0, 0], [1.6, 0.4], [0, 0.9]], 0.3, 0.05), 1.5, 8.0, -1.2), paint: 'propA', shade: 0.05 },
    { geo: block(0.6, 0.3, 4.2, [0, 1.6, 2.6], [-0.85, 0, 0]), paint: WOOD, shade: -0.1 },
  ]);
}

/** A pier piece, 10 m along z: deck, a handrail on each side, posts into the water. */
export function pier(): Proto {
  return once('pier', () => [
    { geo: block(3.4, 0.4, 10.05, [0, 1.6, 0]), paint: WOOD, shade: 0.12 },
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
      parts.push({ geo: vlathe([[y0, ra], [y1, rb]], 14), paint: b % 2 ? 'propB' : 'propA', shade: b % 2 ? 0 : -0.02 });
    }
    parts.push({ geo: vlathe([[-0.5, 4.6], [0.9, 4.4], [0.9, 3.8]], 14), paint: ['groundDark', 'far', 0.5], shade: -0.15 });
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
    { geo: at(plate([[0, 0], [0, 7.6], [-3.4, 0]], 0.3, 0.05), 0.45, 1.6, 0), paint: 'propB', shade: 0.05, lit: 0.06 },
    { geo: at(plate([[0, 0], [0, 6.6], [2.7, 0]], 0.3, 0.05), 0.8, 1.4, 0.05), paint: '$c', lit: 0.06 },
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
      return { geo: g, paint: part.paint, lit: part.lit, vshade: (p: THREE.Vector3, n: THREE.Vector3) => (n.y > 0.7 ? 0.06 : -0.1 + 0.012 * (p.y % 7)) };
    });
    const top = 23 + v * 1.5;
    parts.push({ geo: at(lump(3.4, 330 + v, 7, 4), 0, top, 0, 0, 0, 0, [1.15, 0.35, 1.0]), paint: 'plant', shade: 0.05 });
    parts.push({ geo: at(rock(1, 340 + v, 0), 4.5, 0.5, 2, 0, v, 0, [3, 2.2, 2.6]), paint: '$rock', shade: -0.12 });
    return parts;
  });
}

/** A palm tree leaning toward +x: ringed trunk, drooping fronds, coconuts. ~9 m. */
export function palm(v: number): Proto {
  return once(`palm${v}`, () => {
    const parts: PartSpec[] = [];
    const lean = 0.12 + v * 0.06;
    let x = 0;
    let y = 0;
    let ang = 0;
    for (let k = 0; k < 6; k++) {
      ang = lean * (k + 1) * 0.55;
      const len = 1.55;
      const seg = post(0.3 - k * 0.012, 0.36 - k * 0.012, len + 0.1, 6);
      seg.rotateZ(-ang);
      seg.translate(x, y, 0);
      parts.push({ geo: seg, paint: WOOD, shade: k % 2 ? -0.08 : 0.04 });
      x += Math.sin(ang) * len;
      y += Math.cos(ang) * len;
    }
    const inner: [number, number][] = [[0, -0.2], [2.2, -0.75], [2.4, 0], [2.2, 0.75], [0, 0.2]];
    const outer: [number, number][] = [[0, -0.75], [2.4, -0.1], [2.4, 0.1], [0, 0.75]];
    for (let k = 0; k < 7; k++) {
      const yaw = (k / 7) * Math.PI * 2 + v;
      const droop = 0.25 + (k % 2) * 0.18;
      const a = plate(inner, 0.3, 0);
      a.rotateX(Math.PI / 2);
      a.rotateZ(-droop);
      const b = plate(outer, 0.3, 0);
      b.rotateX(Math.PI / 2);
      b.rotateZ(-droop - 0.55);
      b.translate(Math.cos(droop) * 2.25, -Math.sin(droop) * 2.25, 0);
      for (const g of [a, b]) {
        g.rotateY(yaw);
        g.translate(x, y + 0.1, 0);
        parts.push({ geo: g, paint: '$leaf', shade: k % 2 ? -0.05 : 0.04, lit: 0.25 });
      }
    }
    parts.push({ geo: at(new THREE.OctahedronGeometry(0.55), x, y - 0.25, 0), paint: WOOD, shade: -0.3 });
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
      { geo: vlathe([[0, 2.4], [h * 0.18, 1.7], [h * 0.35, 1.25], [h * 0.5, 1.6], [h * 0.68, 1.1], [h * 0.86, 0.95], [h, 1.2]], 9), paint: '$rock', vshade: (p) => (Math.floor(p.y / 2.2) % 2 ? 0.05 : -0.06) },
      { geo: at(rock(1, 400 + v, 0), 0.2, h + 0.8, 0, 0, v, 0, [2.2, 1.0, 2.0]), paint: '$rock', shade: -0.12 },
    ];
  });
}

/** An adobe house with protruding roof beams. */
export function adobe(): Proto {
  return once('adobe', () => [
    { geo: at(roundedBox(6, 3.4, 4.6, 0.5, 1), 0, 1.7, 0), paint: ['groundAccent', 'propB', 0.35] },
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

/** A mesa or butte from an outline: stacked, slightly set-back layers in banded colours. */
export function mesa(opts: { rx: number; rz: number; layers: number[]; bands: Paint[]; seed: number; points?: number; talus?: Paint; top?: Paint; inset?: number; rough?: number; taper?: number }): Proto {
  const n = opts.points ?? 11;
  const jit: number[] = [];
  const rough = opts.rough ?? 0.46;
  for (let i = 0; i < n; i++) jit.push(1.12 - rough + rough * frac(Math.sin((i + 1) * 12.9898 + opts.seed * 78.233) * 43758.5453));
  const parts: PartSpec[] = [];
  let y = 0;
  const total = opts.layers.reduce((s, h) => s + h, 0);
  let kNext = 1;
  opts.layers.forEach((hgt, l) => {
    const k = kNext - (l === opts.layers.length - 1 ? 0.04 : 0);
    const outline: [number, number][] = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const j = jit[i]! * (1 + 0.07 * Math.sin(l * 2.1 + i * 1.7 + opts.seed));
      outline.push([Math.cos(a) * opts.rx * k * j, Math.sin(a) * opts.rz * k * j]);
    }
    const g = prism(outline, hgt + 0.4, 0.5);
    // Sloping sides: each layer narrows toward its top (the lowest one most, like scree).
    const taper = l === 0 ? Math.min(opts.taper ?? 0.92, 0.84) : (opts.taper ?? 0.92);
    // The next layer starts a little inside this one's top, leaving a ledge.
    kNext = k * taper - (opts.inset ?? 0.085) * 0.4;
    const pa = g.getAttribute('position');
    for (let i = 0; i < pa.count; i++) {
      const f = 1 + (taper - 1) * Math.min(1, Math.max(0, pa.getY(i) / (hgt + 0.4)));
      pa.setXYZ(i, pa.getX(i) * f, pa.getY(i), pa.getZ(i) * f);
    }
    g.computeVertexNormals();
    g.translate(0, y - 0.2, 0);
    const y0 = y;
    parts.push({
      geo: g,
      paint: l === opts.layers.length - 1 && opts.top ? opts.top : opts.bands[l % opts.bands.length]!,
      lit: 0.1,
      vshade: (p, nn) => (nn.y > 0.7 ? 0.08 : -0.2 + 0.24 * Math.min(1, Math.max(0, (p.y - y0) / hgt))),
    });
    y += hgt;
  });
  if (opts.talus) {
    const r = Math.max(opts.rx, opts.rz);
    const g = vlathe([[-1, 1.22], [total * 0.08, 0.92], [total * 0.13, 0.6]], 14);
    g.scale(r * (opts.rx / r), 1, r * (opts.rz / r));
    parts.push({ geo: g, paint: opts.talus, shade: -0.04 });
  }
  return new Proto(parts);
}

function frac(v: number): number {
  return v - Math.floor(v);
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
      parts.push({ geo: g, paint: part.paint, lit: part.lit, shade: part.shade - 0.02 });
    }
  }
  const torus = new THREE.TorusGeometry(spanX, 4.2, 7, 18, Math.PI);
  torus.scale(1, 0.78, 1.5);
  torus.translate(0, pillarH - 1, 0);
  parts.push({ geo: torus, paint: bands[1 % bands.length]!, lit: 0.12, vshade: (p) => (Math.floor((p.y + 100) / 3.2) % 2 ? 0.05 : -0.06) });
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
  [poplar, farTree, hedge, reeds, flowers, barn, farBarn, silo, farmhouse, windmillTower, windmillSails, fence, roundBale, baleStack, sheep, scarecrow, jetty, rowboat, parasol, beachHut, lifeguard, pier, lighthouse, sailboat, buoy, sandcastle, tuft, barrelCactus, pricklyPear, adobe, tumbleweed].forEach((f) => f());
}
