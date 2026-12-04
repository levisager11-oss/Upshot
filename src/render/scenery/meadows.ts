/**
 * Meadows (0 to 1.2 km, fresh morning): the farm the catapult stands on. A quilt of fields in
 * stripes of green and gold, hedgerows, round trees, the red barn and silo, windmills turning on
 * the hills, hay bales, sheep, a pond wherever the world has water, and soft hills far away.
 *
 * Chunks along the region are different scenes (farmyard, windmill hill, orchard and sheep,
 * farmstead, fields running out to the coast), with the same layers under all of them.
 */
import type * as THREE from 'three';
import type { ChunkSpec, SceneryProvider } from '../contracts';
import { protoGeometry, type Paint } from './kitA/batch';
import { ChunkBuilder, disposeChunk, updateChunk, type Mover } from './kitA/chunk';
import { Placer } from './kitA/placer';
import {
  baleStack,
  barn,
  bush,
  farBarn,
  farTree,
  farmhouse,
  fence,
  flowers,
  hedge,
  jetty,
  midTree,
  poplar,
  reeds,
  roundBale,
  roundTree,
  rowboat,
  scarecrow,
  sheep,
  silo,
  stone,
  windmillSails,
  windmillTower,
  warmProps,
  WOOD,
} from './kitA/props';

const LEAVES: Paint[] = ['plant', ['plant', 'mid', 0.5], ['plant', 'groundAccent', 0.22], ['plant', 'groundDark', 0.4]];
const FLOWERS: Paint[] = ['propA', 'lamp', ['propA', 'propB', 0.5]];

let sailsGeo: THREE.BufferGeometry | null = null;

function leaf(p: Placer): { leaf: Paint } {
  return { leaf: p.rng.pick(LEAVES) };
}

/** A windmill on the ground at (x, z); sails added to the movers. */
function windmill(p: Placer, movers: Mover[], x: number, z: number, scale = 1): boolean {
  if (!p.put(windmillTower(), x, z, { r: 6 * scale, h: 20 * scale, scale, shadow: 5.5 * scale, maxSlope: 0.25 })) return false;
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
    else p.put(midTree(p.rng.int(0, 2)), tx, tz, { r: 3.2 * s, h: 10, scale: s, vars: leaf(p), shadow: 3.4 * s });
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
  if (scene === 0) {
    // The farmyard: barn and silo behind the catapult, bales, a scarecrow, fences round the yard.
    p.put(barn(), 14, -66, { r: 11, h: 12, force: true, shadow: 10 });
    p.put(silo(), -9, -70, { r: 4, h: 17, force: true, shadow: 3.6 });
    p.put(silo(), -17, -76, { r: 4, h: 17, force: true, shadow: 3.6, scale: [0.85, 0.8, 0.85] });
    p.put(baleStack(), 34, -40, { r: 3, h: 3, rotY: 0.2, shadow: 2.6 });
    p.put(roundBale(), 40, -34, { r: 1.4, h: 2, shadow: 1.2 });
    p.put(roundBale(), 43, -36.5, { r: 1.4, h: 2, rotY: 0.4, shadow: 1.2 });
    p.put(scarecrow(), 96, -40, { r: 1.5, h: 4, shadow: 1 });
    for (let x = 60; x < 230; x += 5) if (rng.next() > 0.06) p.cb.props.add(fence(), [x, p.y(x, -31), -31], 0, 1, { vars: { fence: 'propB' } });
    windmill(p, movers, 168, -150);
    copse(p, 210, -90, 4, false);
  } else if (scene === -1) {
    // Behind the catapult: the farmhouse, its garden and the lane.
    p.put(farmhouse(), x0 + 190, -58, { r: 8, h: 9, force: true, shadow: 7, vars: { wall: 'propB', roof: 'propA' } });
    p.put(roundTree(1), x0 + 170, -46, { r: 4, h: 10, vars: leaf(p), shadow: 4 });
    p.put(roundTree(2), x0 + 214, -48, { r: 4, h: 10, vars: leaf(p), shadow: 4 });
    for (let x = x0 + 120; x < x0 + 186; x += 5) p.cb.props.add(fence(), [x, p.y(x, -31), -31], 0, 1, { vars: { fence: 'propB' } });
    p.scatter(6, [x0 + 120, x0 + 230], [-48, -36], (x, z) => p.put(flowers(), x, z, { r: 1, h: 0.8, vars: { f: rng.pick(FLOWERS) } }));
    windmill(p, movers, x0 + 70, -190, 1.1);
  } else if (scene === 1) {
    // Windmill hill: two mills on the rise, wheat with bales.
    windmill(p, movers, W(rng.range(40, 90)), -rng.range(200, 260), 1.15);
    windmill(p, movers, W(rng.range(140, 200)), -rng.range(300, 380), 1.2);
    p.scatter(cb.n(14), [x0, x1], [-140, -40], (x, z) => p.put(roundBale(), x, z, { r: 1.5, h: 2, rotY: rng.range(-0.5, 0.5), shadow: 1.2 }));
  } else if (scene === 2) {
    // Orchard and sheep pasture.
    const ox = W(rng.range(20, 60));
    for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) p.put(roundTree(3 + ((i + j) % 2)), ox + i * 13 + (j % 2) * 6, -40 - j * 12, { r: 4, h: 9, scale: 0.75, vars: { leaf: ['plant', 'groundAccent', 0.15] }, shadow: 3 });
    const fx = W(rng.range(130, 160));
    for (let i = 0; i < 9; i++) {
      const sx = fx + rng.range(-25, 35);
      const sz = -rng.range(32, 70);
      p.put(sheep(), sx, sz, { r: 1.6, h: 2, rotY: rng.range(-1, 1) + (rng.next() < 0.5 ? Math.PI : 0), shadow: 1.3 });
    }
    for (let x = fx - 30; x < fx + 45; x += 5) p.cb.props.add(fence(), [x, p.y(x, -28), -28], 0, 1, { vars: { fence: WOOD } });
    windmill(p, movers, W(rng.range(60, 180)), -rng.range(420, 520), 1.3);
  } else if (scene === 3) {
    // A farmstead in the middle distance with a poplar lane.
    const fx = W(rng.range(60, 180));
    const fz = -rng.range(170, 230);
    p.put(farmhouse(), fx, fz, { r: 8, h: 9, force: true, shadow: 7, vars: { wall: 'propB', roof: 'propA' } });
    p.put(farBarn(), fx + 22, fz - 8, { r: 9, h: 10, force: true, shadow: 8, vars: { wall: 'propA' } });
    p.put(silo(), fx + 34, fz - 4, { r: 4, h: 17, shadow: 3.5, scale: 0.9 });
    copse(p, fx - 26, fz - 6, 3, false);
    for (let z = -40; z > fz + 10; z -= 11) {
      p.put(poplar(), fx - 9, z, { r: 2.2, h: 12, vars: { leaf: ['plant', 'mid', 0.3] }, shadow: 2 });
      p.put(poplar(), fx + 9, z - 5, { r: 2.2, h: 12, vars: { leaf: ['plant', 'mid', 0.3] }, shadow: 2 });
    }
  } else {
    // Hay meadows rolling out toward the sea.
    p.scatter(cb.n(10), [x0, x1], [-160, -40], (x, z) => p.put(baleStack(), x, z, { r: 3, h: 3, rotY: rng.range(-0.4, 0.4), shadow: 2.6 }));
    windmill(p, movers, W(rng.range(40, 200)), -rng.range(260, 340), 1.1);
  }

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
    jettyDone = true;
  }

  /* ── Layers common to every scene ── */
  // Front: low, sparse things only (flowers, bushes, bales).
  p.scatter(cb.n(10), [x0, x1], [18, 110], (x, z) => p.put(flowers(), x, z, { r: 1, h: 0.8, vars: { f: rng.pick(FLOWERS) } }));
  p.scatter(cb.n(4), [x0, x1], [24, 140], (x, z) => p.put(bush(rng.int(0, 2)), x, z, { r: 2.2, h: 2.4, vars: leaf(p), shadow: 1.8, rotY: rng.range(0, 6) }));
  if (rng.next() < 0.5) p.scatter(1, [x0, x1], [30, 90], (x, z) => p.put(roundBale(), x, z, { r: 1.5, h: 2, shadow: 1.2 }));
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
        if (rng.next() < 0.5) p.put(roundTree(rng.int(0, 4)), x + len, z - 2, { r: 4, h: 10, vars: leaf(p), shadow: 4 });
      }
      x += len + rng.range(20, 60);
    }
  }
  // Near trees and bushes.
  p.scatter(cb.n(9), [x0, x1], [-150, -34], (x, z) => p.put(roundTree(rng.int(0, 4)), x, z, { r: 4.6, h: 12, vars: leaf(p), shadow: 4.4, scale: rng.range(1.0, 1.35), rotY: rng.range(0, 6) }));
  p.scatter(cb.n(8), [x0, x1], [-120, -26], (x, z) => p.put(bush(rng.int(0, 2)), x, z, { r: 2.2, h: 2.4, vars: leaf(p), shadow: 1.8, rotY: rng.range(0, 6) }));
  p.scatter(cb.n(4), [x0, x1], [-120, -30], (x, z) => p.put(stone(rng.int(0, 3)), x, z, { r: 1.4, h: 1.2, scale: rng.range(0.7, 1.4), vars: { rock: ['far', 'groundDark', 0.4] }, rotY: rng.range(0, 6) }));
  // Middle: copses and lone trees on the hills.
  for (let i = 0; i < cb.n(5); i++) {
    const x = rng.range(x0 + 10, x1 - 10);
    if (rng.next() < p.keep(x)) copse(p, x, -rng.range(170, 560), rng.int(3, 6), false);
  }
  p.scatter(cb.n(10), [x0, x1], [-600, -160], (x, z) => p.put(midTree(rng.int(0, 2)), x, z, { r: 4.5, h: 14, vars: leaf(p), scale: rng.range(1.2, 1.6), shadow: 4.4 }));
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
