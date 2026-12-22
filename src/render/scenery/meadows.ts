/**
 * Meadows (0 to 1.2 km, fresh morning): the farm the catapult stands on. A quilt of fields in
 * stripes of green and gold, hedgerows, round trees, the red barn and silo, windmills turning on
 * the hills, hay bales, sheep, a pond wherever the world has water, and soft hills far away.
 *
 * Chunks along the region are different scenes (farmyard, windmill hill, orchard and sheep,
 * farmstead, fields running out to the coast), with the same layers under all of them.
 */
import type * as THREE from 'three';
import { hash2 } from '../../core/math';
import type { ChunkSpec, SceneryProvider } from '../contracts';
import { protoGeometry, type Paint } from './kitA/batch';
import { bird, bunting, cow, critterGeometry, dog, flag, flyer, person, pig, woolly, type Critter, type LifeOpts, type Pose } from './kitA/life';
import { ChunkBuilder, disposeChunk, updateChunk, type Mover } from './kitA/chunk';
import { Placer } from './kitA/placer';
import {
  appleTree,
  arrowSign,
  baleStack,
  balloon,
  barn,
  bush,
  farBarn,
  farTree,
  farmhouse,
  fence,
  flowers,
  hedge,
  jetty,
  laundry,
  midTree,
  poplar,
  pumpkins,
  reeds,
  roundBale,
  roundTree,
  rowboat,
  scarecrow,
  silo,
  stand,
  stone,
  sunflowers,
  tractor,
  well,
  windmillSails,
  windmillTower,
  warmProps,
  WOOD,
} from './kitA/props';

const LEAVES: Paint[] = ['plant', 'plant', ['plant', 0x9be83a, 0.45], ['plant', 0x9be83a, 0.7], ['plant', 'groundDark', 0.5], ['plant', 0x0f6a5a, 0.4]];
/** Blossom: now and then a whole tree in pink or white. */
const BLOSSOM: Paint[] = [0xff9ec8, 0xffd3e4, 0xffb35a];
const FLOWERS: Paint[] = ['propA', 'lamp', ['propA', 'propB', 0.5], 0xff7ab0, 0x8a6af0];

let sailsGeo: THREE.BufferGeometry | null = null;
const moving = new Map<string, THREE.BufferGeometry>();
/** Geometry of something that drives, flies or floats, made once. */
function shared(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let g = moving.get(key);
  if (!g) moving.set(key, (g = make()));
  return g;
}

/** Puts an animal or a person on the ground; returns whether there was room. */
export function settle(p: Placer, c: Critter, x: number, z: number, rotY: number, o: LifeOpts & { r?: number; y?: number; force?: boolean } = {}): boolean {
  const r = (o.r ?? 1.1) * (o.scale ?? 1);
  if (!o.force && !p.ok(x, z, r, 2)) return false;
  p.cb.life.add(c, x, o.y ?? p.y(x, z), z, rotY, (hash2(Math.round(x * 10), Math.round(z * 10)) % 1000) / 1000, o);
  p.take(x, z, r);
  return true;
}

const POSES: Pose[] = ['wave', 'cheer', 'wave', 'point', 'cheer', 'camera'];
/** A loose group of people looking at the flight path. */
export function crowd(p: Placer, x: number, z: number, n: number, o: { wide?: number; deep?: number; outfit?: 'summer' | 'winter' | 'crew' | 'robe'; scale?: number } = {}): void {
  for (let i = 0; i < n; i++) {
    const px = x + ((i + 0.5) / n - 0.5) * (o.wide ?? n * 1.7) + p.rng.range(-0.5, 0.5);
    const pz = z - p.rng.range(0, o.deep ?? 3);
    const kid = p.rng.next() < 0.28;
    settle(p, person(p.rng.int(0, 39), p.rng.pick(POSES), o.outfit), px, pz, p.rng.range(-0.35, 0.45), { scale: (o.scale ?? 1.25) * (kid ? 0.68 : p.rng.range(0.92, 1.08)), joy: 1, jump: kid ? 0.7 : p.rng.next() < 0.5 ? 0.45 : 0, r: 0.6 });
  }
}

function leaf(p: Placer): { leaf: Paint } {
  return { leaf: p.rng.next() < 0.07 ? p.rng.pick(BLOSSOM) : p.rng.pick(LEAVES) };
}

/** A windmill on the ground at (x, z); sails added to the movers. */
function windmill(p: Placer, movers: Mover[], x: number, z: number, scale = 1): boolean {
  if (!p.put(windmillTower(), x, z, { r: 6 * scale, h: 20 * scale, scale, maxSlope: 0.25 })) return false;
  const y = p.lowest(x, z, 3.6 * scale);
  movers.push({ x, y: y + 15.6 * scale, z: z + 3.35 * scale, rotY: 0, scale, phase: p.rng.range(0, 6), kind: 'spin', speed: 0.5 + p.rng.range(0, 0.25) });
  return true;
}

function copse(p: Placer, x: number, z: number, n: number, far: boolean): void {
  for (let i = 0; i < n; i++) {
    const tx = x + p.rng.range(-14, 14);
    const tz = z + p.rng.range(-10, 10);
    const s = p.rng.range(1.1, 1.6);
    if (far) p.put(farTree(), tx, tz, { r: 3 * s, h: 8, scale: s, vars: { leaf: p.rng.pick(['mid', 'plant', ['mid', 'far', 0.3]] as Paint[]) } });
    else p.put(midTree(p.rng.int(0, 2)), tx, tz, { r: 3.2 * s, h: 10, scale: s, vars: leaf(p)});
  }
}

function build(spec: ChunkSpec): THREE.Object3D {
  warmProps();
  const cb = new ChunkBuilder(spec);
  cb.ground();
  const p = new Placer(cb);
  const { x0, x1, span } = spec;
  const k = Math.floor((x0 - span.start) / 240);
  const home = span.lap === 0 && span.start === 0;
  const scene = home && k <= 0 ? k : ((((k + span.lap * 2) % 4) + 4) % 4) + 1;
  const movers: Mover[] = [];
  const rng = p.rng;
  const W = (x: number): number => x0 + x;

  /* ── Landmarks per scene ── */
  const tractors: Mover[] = [];
  if (scene === 0) {
    // The farmyard: barn and silos behind the catapult, and the whole village come to watch.
    p.put(barn(), 14, -66, { r: 11, h: 12, force: true});
    p.put(silo(), -9, -70, { r: 4, h: 17, force: true});
    p.put(silo(), -17, -76, { r: 4, h: 17, force: true, scale: [0.85, 0.8, 0.85] });
    p.put(baleStack(), 33, -47, { r: 3, h: 3, rotY: 0.2, force: true, scale: 1.2 });
    p.put(roundBale(), 40, -44, { r: 1.4, h: 2, scale: 1.3 });
    p.put(scarecrow(), 96, -40, { r: 1.5, h: 4, scale: 1.3 });
    p.put(stand(), 24, -27, { r: 5, h: 3, force: true});
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < 6; i++) {
        if (rng.next() < 0.1) continue;
        settle(p, person(row * 6 + i + 3, i % 3 === 1 ? 'cheer' : 'sit'), 24 - 3.7 + i * 1.5, -27.1 - row * 1.35, rng.range(-0.2, 0.3), { y: p.y(24, -27) + 0.86 + row * 0.85, scale: 1.05 * (i % 4 === 2 ? 0.75 : 1), jump: i % 3 === 1 ? 0.4 : 0, r: 0.3, force: true });
      }
    }
    crowd(p, 42, -24, 7);
    crowd(p, 60, -28, 5);
    cb.life.add(bunting(12), 18, p.y(18, -31) + 6.4, -31.2, 0, 0);
    cb.life.add(bunting(14), 36, p.y(36, -31) + 6, -31.2, 0, 0.3);
    for (const [x, c, d] of [[18, 0xf0343c, 0xffffff], [30.2, 0xffc533, 0xf0343c], [36, 0x2f8fe8, 0xffffff], [50, 0xf0343c, 0xffc533]] as const) settle(p, flag(c, d, 7), x, -31.2, 0, { r: 0.4, force: true });
    settle(p, dog(0), 37, -20, -0.9, { scale: 1.3, jump: 0.8 });
    for (let i = 0; i < 6; i++) settle(p, bird(i % 3 === 2 ? 2 : 0), -4 + rng.range(-9, 9), -rng.range(24, 40), rng.range(-3, 3), { scale: 1.35, r: 0.6, jump: 0.6 });
    p.put(arrowSign(), 64, -19, { r: 1, h: 4, force: true});
    for (let x = 66; x < 230; x += 5) if (rng.next() > 0.06) p.cb.props.add(fence(), [x, p.y(x, -31), -31], 0, 1, { vars: { fence: 0xffffff } });
    for (let i = 0; i < 6; i++) settle(p, cow(i), rng.range(110, 225), -rng.range(35, 62), rng.range(-0.7, 0.7) + (i % 2 ? Math.PI : 0), { r: 2.2, scale: 1.15 });
    windmill(p, movers, 168, -150);
    copse(p, 210, -90, 4, false);
  } else if (scene === -1) {
    // Behind the catapult: the farmhouse, its garden and the lane.
    p.put(farmhouse(), x0 + 190, -58, { r: 8, h: 9, force: true, vars: { wall: 'propB', roof: 'propA' } });
    p.put(roundTree(1), x0 + 170, -46, { r: 4, h: 10, vars: leaf(p)});
    p.put(roundTree(2), x0 + 214, -48, { r: 4, h: 10, vars: leaf(p)});
    p.put(well(), x0 + 176, -33, { r: 1.6, h: 4, scale: 1.1 });
    p.put(laundry(), x0 + 196, -40, { r: 2, h: 3, force: true });
    settle(p, person(9, 'wave'), x0 + 184, -36, 0.4, { scale: 1.25 });
    for (let i = 0; i < 4; i++) settle(p, pig(), x0 + rng.range(130, 160), -rng.range(34, 44), rng.range(-3, 3), { scale: 1.25, r: 1.4 });
    for (let x = x0 + 120; x < x0 + 186; x += 5) p.cb.props.add(fence(), [x, p.y(x, -31), -31], 0, 1, { vars: { fence: 0xffffff } });
    p.scatter(6, [x0 + 120, x0 + 230], [-48, -36], (x, z) => p.put(flowers(), x, z, { r: 1, h: 0.8, vars: { f: rng.pick(FLOWERS) } }));
    windmill(p, movers, x0 + 70, -190, 1.1);
  } else if (scene === 1) {
    // Windmill hill: two mills on the rise, wheat with bales, a tractor at work.
    windmill(p, movers, W(rng.range(40, 90)), -rng.range(200, 260), 1.15);
    windmill(p, movers, W(rng.range(140, 200)), -rng.range(300, 380), 1.2);
    p.scatter(cb.n(14), [x0, x1], [-140, -40], (x, z) => p.put(roundBale(), x, z, { r: 1.7, h: 2, scale: 1.3, rotY: rng.range(-0.5, 0.5)}));
    tractors.push({ x: W(30), y: p.y(W(80), -66), z: -66, rotY: 0, scale: 1.25, phase: 0, kind: 'drive', speed: 2.6, range: 170 });
    for (let i = 0; i < cb.n(9); i++) p.put(sunflowers(i % 2), W(20 + i * 7.6), -33 - (i % 2) * 3.4, { r: 2.4, h: 3, scale: 1.25, force: true });
  } else if (scene === 2) {
    // Orchard and sheep pasture.
    const ox = W(rng.range(20, 60));
    for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) p.put(appleTree((i + j) % 2), ox + i * 13 + (j % 2) * 6, -40 - j * 12, { r: 3, h: 9, scale: 1.05, vars: { leaf: ['plant', 0x9be83a, 0.3] }});
    crowd(p, ox + 26, -33, 4);
    const fx = W(rng.range(130, 160));
    for (let i = 0; i < 12; i++) {
      const sx = fx + rng.range(-28, 42);
      const sz = -rng.range(32, 74);
      settle(p, woolly(i), sx, sz, rng.range(-1, 1) + (rng.next() < 0.5 ? Math.PI : 0), { scale: 1.3, jump: i % 3 === 0 ? 1.1 : 0, r: 1.3 });
    }
    settle(p, dog(1), fx - 6, -31, 0.3, { scale: 1.3, jump: 0.8 });
    settle(p, person(14, 'point'), fx - 10, -31.5, 0.2, { scale: 1.3 });
    for (let x = fx - 30; x < fx + 45; x += 5) p.cb.props.add(fence(), [x, p.y(x, -28), -28], 0, 1, { vars: { fence: WOOD } });
    windmill(p, movers, W(rng.range(60, 180)), -rng.range(420, 520), 1.3);
  } else if (scene === 3) {
    // A farmstead in the middle distance with a poplar lane.
    const fx = W(rng.range(60, 180));
    const fz = -rng.range(150, 200);
    p.put(farmhouse(), fx, fz, { r: 8, h: 9, force: true, vars: { wall: 'propB', roof: 'propA' } });
    p.put(farBarn(), fx + 22, fz - 8, { r: 9, h: 10, force: true, vars: { wall: 'propA' } });
    p.put(silo(), fx + 34, fz - 4, { r: 4, h: 17, scale: 0.9 });
    copse(p, fx - 26, fz - 6, 3, false);
    for (let z = -40; z > fz + 10; z -= 11) {
      p.put(poplar(), fx - 9, z, { r: 2.2, h: 12, vars: { leaf: ['plant', 'mid', 0.3] }});
      p.put(poplar(), fx + 9, z - 5, { r: 2.2, h: 12, vars: { leaf: ['plant', 'mid', 0.3] }});
    }
    for (let i = 0; i < 7; i++) settle(p, cow(i + k), W(rng.range(10, 225)), -rng.range(33, 80), rng.range(-0.7, 0.7) + (i % 2 ? Math.PI : 0), { r: 2.2, scale: 1.2 });
    p.scatter(cb.n(5), [x0, x1], [-48, -30], (x, z) => p.put(pumpkins(), x, z, { r: 2.6, h: 1.5, scale: 1.3}));
  } else {
    // Hay meadows rolling out toward the sea.
    p.scatter(cb.n(8), [x0, x1], [-160, -40], (x, z) => p.put(baleStack(), x, z, { r: 3.4, h: 3, scale: 1.25, rotY: rng.range(-0.4, 0.4)}));
    windmill(p, movers, W(rng.range(40, 200)), -rng.range(260, 340), 1.1);
    crowd(p, W(rng.range(60, 180)), -31, 5);
    tractors.push({ x: W(40), y: p.y(W(100), -48), z: -48, rotY: 0, scale: 1.25, phase: 20, kind: 'drive', speed: 2.4, range: 150 });
  }
  if (tractors.length) cb.set(shared(`tractor${scene % 2}`, () => protoGeometry(tractor(scene % 2), spec.world, 600)), tractors);
  // Balloons hang over the hills, birds circle over the fields.
  if (rng.next() < 0.7) {
    const v = rng.int(0, 2);
    cb.set(shared(`balloon${v}`, () => protoGeometry(balloon(v), spec.world, 600)), [{ x: W(rng.range(20, 220)), y: rng.range(48, 95), z: -rng.range(120, 260), rotY: rng.range(-0.5, 0.5), scale: rng.range(1.3, 1.8), phase: rng.range(0, 20), kind: 'float', speed: 1 }]);
  }
  const flock: Mover[] = [];
  for (let i = 0; i < cb.n(5); i++) flock.push({ x: W(rng.range(0, 240)), y: rng.range(18, 60), z: -rng.range(40, 120), rotY: 0, scale: rng.range(1, 1.5), phase: rng.range(0, 40), kind: 'fly', speed: rng.range(0.7, 1.1), range: rng.range(16, 34) });
  cb.set(shared('swallow', () => critterGeometry(flyer(1))), flock, true);

  /* ── Pond dressing wherever the corridor is water ── */
  for (let x = x0; x < x1; x += 6) {
    const c = cb.field.col(x);
    if (c.land || c.d > 4) continue;
    // Shore of a pond: reeds on both banks, sometimes a jetty.
    for (const side of [-1, 1]) {
      for (let k2 = 0; k2 < 3; k2++) {
        const z = side * (c.W * rng.range(0.55, 0.95));
        if (Math.abs(z) < 16) continue;
        const s = p.sample(x + rng.range(-4, 4), z);
        if (s.h > -0.6 && s.h < 0.8) p.put(reeds(), x + rng.range(-4, 4), z, { r: 1.2, h: 2.5, force: Math.abs(z) > 16, y: 0, rotY: rng.range(0, 6) });
      }
    }
  }
  let jettyDone = false;
  for (let x = x0 + 30; x < x1 - 30 && !jettyDone; x += 6) {
    const c = cb.field.col(x);
    if (c.land || c.d < 14 || c.W < 50) continue;
    const zEdge = -c.W + 6;
    for (let z = zEdge, n = 0; n < 4; z += 5, n++) p.cb.props.add(jetty(), [x, 0, z], 0, 1);
    p.cb.props.add(rowboat(), [x + 3.5, 0, zEdge + 12], 0.3, 1);
    settle(p, person(22, 'sit'), x, zEdge + 16, 0.2, { y: 0.8, force: true, scale: 1.1 });
    for (let i = 0; i < 6; i++) settle(p, bird(1), x + rng.range(-12, 14), zEdge + rng.range(8, 22), rng.range(-3, 3), { y: -0.35, force: true, scale: 1.3, r: 0.5 });
    jettyDone = true;
  }

  /* ── Layers common to every scene ── */
  // Front: low, sparse things only (flowers, bushes, bales).
  p.scatter(cb.n(10), [x0, x1], [18, 110], (x, z) => p.put(flowers(), x, z, { r: 1, h: 0.8, vars: { f: rng.pick(FLOWERS) } }));
  p.scatter(cb.n(4), [x0, x1], [24, 140], (x, z) => p.put(bush(rng.int(0, 2)), x, z, { r: 2.2, h: 2.4, vars: leaf(p), rotY: rng.range(0, 6) }));
  if (rng.next() < 0.5) p.scatter(1, [x0, x1], [30, 90], (x, z) => p.put(roundBale(), x, z, { r: 1.5, h: 2}));
  // Low hedges between the front fields.
  for (const z of [36, 75]) {
    let x = x0 + rng.range(0, 40);
    while (x < x1) {
      const len = rng.range(20, 45);
      if (rng.next() < 0.35 * p.keep(x)) for (let hx = x; hx < Math.min(x + len, x1 - 3); hx += 6.4) p.put(hedge(), hx, z, { r: 2.5, h: 3, scale: [1, 0.8, 1], vars: { leaf: ['plant', 'groundDark', 0.5] } });
      x += len + rng.range(40, 90);
    }
  }
  // Hedgerows along field boundaries.
  for (const z of [-51, -136, -212]) {
    let x = x0 + rng.range(0, 30);
    while (x < x1) {
      const len = rng.range(25, 70);
      if (rng.next() < 0.5 * p.keep(x)) {
        for (let hx = x; hx < Math.min(x + len, x1 - 3); hx += 6.4) p.put(hedge(), hx, z + rng.range(-0.6, 0.6), { r: 2.5, h: 3, vars: { leaf: ['plant', 'groundDark', 0.5] }, shade: rng.range(-0.04, 0.04) });
        if (rng.next() < 0.5) p.put(roundTree(rng.int(0, 4)), x + len, z - 2, { r: 4, h: 10, vars: leaf(p)});
      }
      x += len + rng.range(20, 60);
    }
  }
  // Near trees and bushes.
  p.scatter(cb.n(9), [x0, x1], [-150, -34], (x, z) => p.put(roundTree(rng.int(0, 4)), x, z, { r: 4.6, h: 12, vars: leaf(p), scale: rng.range(1.0, 1.35), rotY: rng.range(0, 6) }));
  p.scatter(cb.n(8), [x0, x1], [-120, -26], (x, z) => p.put(bush(rng.int(0, 2)), x, z, { r: 2.2, h: 2.4, vars: leaf(p), rotY: rng.range(0, 6) }));
  p.scatter(cb.n(4), [x0, x1], [-120, -30], (x, z) => p.put(stone(rng.int(0, 3)), x, z, { r: 1.4, h: 1.2, scale: rng.range(0.7, 1.4), vars: { rock: ['far', 'groundDark', 0.4] }, rotY: rng.range(0, 6) }));
  // Middle: copses and lone trees on the hills.
  for (let i = 0; i < cb.n(5); i++) {
    const x = rng.range(x0 + 10, x1 - 10);
    if (rng.next() < p.keep(x)) copse(p, x, -rng.range(170, 560), rng.int(3, 6), false);
  }
  p.scatter(cb.n(10), [x0, x1], [-600, -160], (x, z) => p.put(midTree(rng.int(0, 2)), x, z, { r: 4.5, h: 14, vars: leaf(p), scale: rng.range(1.2, 1.6)}));
  if (rng.next() < 0.35) p.scatter(1, [x0 + 20, x1 - 20], [-560, -300], (x, z) => p.put(farBarn(), x, z, { r: 9, h: 10, vars: { wall: 'propA' }, rotY: rng.range(-0.4, 0.4), maxSlope: 0.3 }));
  // Far: tree clumps on the hill tops, a far windmill now and then.
  for (let i = 0; i < cb.n(6); i++) copse(p, rng.range(x0 + 10, x1 - 10), -rng.range(620, 1400), rng.int(3, 7), true);
  if (rng.next() < 0.4) {
    const x = rng.range(x0 + 20, x1 - 20);
    windmill(p, movers, x, -rng.range(700, 1100), 1.6);
  }

  if (movers.length) {
    sailsGeo ??= protoGeometry(windmillSails(), spec.world, 600);
    cb.set(sailsGeo, movers);
  }
  return cb.finish();
}

export const meadows: SceneryProvider = {
  region: 'meadows',
  build,
  update: updateChunk,
  dispose: disposeChunk,
};
