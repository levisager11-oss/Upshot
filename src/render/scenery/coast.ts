/**
 * Coast and open sea (1.2 to 3.0 km, bright midday). A sandy beach with huts, parasols, a
 * lifeguard tower and a pier, then open turquoise water with foam on every shore: sandbars and
 * islands where the world has land, a lighthouse on its rocky headland, sea stacks, sailing
 * boats and buoys bobbing behind the corridor, far islands in the haze. The beach comes back at
 * the far end, warming toward the desert.
 */
import type * as THREE from 'three';
import type { ChunkSpec, SceneryProvider } from '../contracts';
import { colorAt } from '../style';
import { protoGeometry, type Paint } from './kitA/batch';
import { ChunkBuilder, disposeChunk, updateChunk, type Mover } from './kitA/chunk';
import { coastIsles } from './kitA/field';
import { bird, bunting, critterGeometry, dog, dolphin, flyer, person, seal, whale, type Pose } from './kitA/life';
import { Placer } from './kitA/placer';
import { crowd, settle } from './meadows';
import { beachBar, beachHut, buoy, cutter, farTree, iceVan, lampBall, lifeguard, lighthouse, palm, parasol, pier, rowboat, sailboat, sandcastle, seaStack, starfish, stone, towel, tuft, warmProps, farmhouse } from './kitA/props';

const ROCK: Paint = ['groundDark', 'propA', 0.18];
const HUTS: Paint[] = [0xf0584a, 0x27b8c8, 0xffc533, 0x3cbc7a, 0xff8ab8, 0x5a8af0];
const SAILS: Paint[] = [0xf0343c, 0xffb52e];
const SHADES: Paint[] = [0xf0343c, 0x2f8fe8, 0xffc533, 0xff7ab0, 0x3cbc7a];
const PALM: Paint[] = ['plant', ['plant', 'near', 0.4]];

let boatGeo: THREE.BufferGeometry | null = null;
let boatGeoB: THREE.BufferGeometry | null = null;
let buoyGeo: THREE.BufferGeometry | null = null;
let cutterGeo: THREE.BufferGeometry | null = null;
let gullGeo: THREE.BufferGeometry | null = null;
let dolphinGeo: THREE.BufferGeometry | null = null;
let whaleGeo: THREE.BufferGeometry | null = null;

function build(spec: ChunkSpec): THREE.Object3D {
  warmProps();
  const cb = new ChunkBuilder(spec);
  cb.ground();
  const p = new Placer(cb);
  const { x0, x1, span } = spec;
  const rng = p.rng;
  const k = Math.floor((x0 - span.start) / 240);
  const last = Math.floor((span.end - span.start) / 240) - 1;
  const scene = k <= 0 ? 0 : k >= last ? 6 : ((k - 1 + span.lap * 3) % 5) + 1;
  const boats: Mover[] = [];
  const boatsB: Mover[] = [];
  const buoys: Mover[] = [];
  const cutters: Mover[] = [];
  const leapers: Mover[] = [];

  /** Water deep enough for a boat at (x, z)? */
  const deep = (x: number, z: number, d = 1.6): boolean => p.sample(x, z).h < -d;

  const boat = (x: number, z: number): boolean => {
    if (!p.ok(x, z, 6, 10, { wet: true, minH: -1.8 })) return false;
    p.take(x, z, 6);
    (rng.next() < 0.5 ? boats : boatsB).push({ x, y: 0.05, z, rotY: rng.range(-0.5, 0.5) + (rng.next() < 0.3 ? Math.PI : 0), scale: rng.range(1.4, 1.8), phase: rng.range(0, 6), kind: 'bob', speed: rng.range(0.9, 1.4) });
    return true;
  };
  const addBuoy = (x: number, z: number): boolean => {
    if (!p.ok(x, z, 2, 2.7, { wet: true, minH: -1.2 })) return false;
    p.take(x, z, 2);
    buoys.push({ x, y: 0, z, rotY: rng.range(0, 6), scale: 1.4, phase: rng.range(0, 6), kind: 'bob', speed: rng.range(1.2, 1.8) });
    return true;
  };

  /** Where the first dry sand is going away from the plane at x (NaN if none within `max`). */
  const shore = (x: number, dir: number, max: number): number => {
    for (let z = 18; z < max; z += 10) {
      if (p.sample(x, dir * z).h > 0.7) {
        let zz = z;
        while (zz > 18 && p.sample(x, dir * (zz - 2)).h > 0.7) zz -= 2;
        return dir * zz;
      }
    }
    return NaN;
  };

  /** Beach dressing along a shore between x a..b: huts in a row, parasols, a lifeguard tower. */
  const beach = (a: number, b: number, back: boolean): void => {
    // Find the shoreline per x (first dry sand going away from the water).
    let hutX = a + rng.range(4, 20);
    let huts = rng.int(0, 5);
    for (let x = a; x < b; x += 6) {
      const dir = back ? -1 : 1;
      const zs = shore(x, dir, back ? 640 : 320);
      if (Number.isNaN(zs)) continue;
      if (back && x >= hutX && rng.next() < p.keep(x)) {
        if (p.put(beachHut(), x, zs + dir * rng.range(14, 17), { r: 2.2, h: 4.5, vars: { c: HUTS[huts % HUTS.length]! }})) {
          huts++;
          hutX = x + (huts % 5 === 0 ? rng.range(50, 90) : rng.range(5.5, 7));
        } else hutX = x + 3;
      }
      if (rng.next() < 0.3 * p.keep(x)) {
        // A family's place on the sand: parasol, towels, somebody waving.
        const px = x + rng.range(-2, 2);
        const pz = zs + dir * rng.range(4, 11);
        const c = rng.pick(SHADES);
        if (p.put(parasol(), px, pz, { r: 2.1, h: 3.4, scale: 1.25, vars: { c }, rotY: rng.range(0, 6) })) {
          p.put(towel(rng.int(0, 2)), px + 2.6, pz + 1.2, { r: 1.2, h: 0.4, scale: 1.2, vars: { c: rng.pick(SHADES) }, rotY: rng.range(-0.5, 0.5) });
          if (rng.next() < 0.7) settle(p, person(rng.int(0, 39), rng.pick(['wave', 'cheer', 'sit', 'point'] as Pose[])), px - 1.8, pz + 1.6, rng.range(-0.5, 0.5), { scale: 1.25, jump: rng.next() < 0.4 ? 0.6 : 0, r: 0.6 });
        }
      }
      if (rng.next() < 0.1 * p.keep(x)) p.put(starfish(), x, zs + dir * rng.range(0, 6), { r: 0.6, h: 0.3, vars: { c: rng.pick([0xff7a4a, 0xff8ab8, 0xffc533] as Paint[]) }, rotY: rng.range(0, 6) });
      if (rng.next() < 0.1 * p.keep(x)) settle(p, person(rng.int(0, 39), 'cheer'), x, zs + dir * rng.range(-3, 1), rng.range(-0.4, 0.4), { scale: 1.2, jump: 0.5, r: 0.6, force: true, y: Math.max(-0.8, p.sample(x, zs).h - 0.7) });
      if (rng.next() < 0.08 * p.keep(x)) p.put(tuft(), x, zs + dir * rng.range(22, 40), { r: 1, h: 2, rotY: rng.range(0, 6) });
      if (rng.next() < 0.1 * p.keep(x)) p.put(palm(rng.int(0, 2)), x, zs + dir * rng.range(24, 40), { r: 3, h: 10, vars: { leaf: rng.pick(PALM) }, rotY: rng.range(0, 6) });
    }
  };

  /* ── Scenes ── */
  if (scene === 0) {
    beach(x0, x1, true);
    beach(x0, x1, false);
    const lx = x0 + rng.range(70, 170);
    const lz = shore(lx, -1, 400);
    if (!Number.isNaN(lz)) {
      p.put(lifeguard(), lx, lz - 10, { r: 3, h: 9, scale: 1.15 });
      p.put(beachBar(), lx - 24, lz - 14, { r: 4, h: 7, scale: 1.3 });
      crowd(p, lx - 23, lz - 6, 5);
      p.put(iceVan(), lx + 22, lz - 15, { r: 3.4, h: 7, scale: 1.25, rotY: -0.1 });
      crowd(p, lx + 21, lz - 8, 6, { deep: 1.5 });
      cb.life.add(bunting(14), lx - 14, p.y(lx, lz - 14) + 6, lz - 14, 0, 0);
      settle(p, dog(2), lx + 10, lz - 5, 0.4, { scale: 1.3, jump: 0.9 });
    }
    p.scatter(cb.n(4), [x0, x1], [18, 60], (x, z) => p.put(sandcastle(), x, z, { r: 1.6, h: 2.2, rotY: rng.range(-0.4, 0.4) }));
  } else if (scene === 6) {
    crowd(p, x0 + 100, shore(x0 + 100, -1, 400) - 5, 5);
    beach(x0, x1, true);
    beach(x0, x1, false);
    p.scatter(cb.n(8), [x0, x1], [-200, -30], (x, z) => p.put(palm(rng.int(0, 2)), x, z, { r: 3, h: 10, vars: { leaf: rng.pick(PALM) }, rotY: rng.range(0, 6) }));
  } else if (scene === 1) {
    // The pier: from the beach far behind out toward the corridor, with boats moored.
    const px = x0 + rng.range(60, 160);
    const zs = shore(px, -1, 700);
    const end = -40;
    const start = Number.isNaN(zs) ? -150 : zs + 8;
    for (let z = start; z < end; z += 10) {
      cb.props.add(pier(), [px, 0, z], 0, 1);
      p.take(px, z, 3);
    }
    p.cb.props.add(rowboat(), [px + 4, 0, end - 6], 0.2, 1.3);
    for (let i = 0; i < 5; i++) settle(p, person(i * 7 + 2, i % 2 ? 'wave' : 'cheer'), px + (i % 2 ? 0.8 : -0.8), end - 5 - i * 3.4, rng.range(-0.3, 0.3), { y: 2.0, force: true, scale: 1.2, jump: i % 2 ? 0.4 : 0 });
    cutters.push({ x: px + 34, y: 0.05, z: end - 12, rotY: 0.2, scale: 1.7, phase: 1, kind: 'bob', speed: 1.1 });
    boat(px + 18, end - 20);
    boat(px - 22, end - 34);
    if (!Number.isNaN(zs)) beach(x0, x1, true);
    for (let i = 0; i < 4; i++) addBuoy(x0 + 30 + i * 55 + rng.range(-8, 8), rng.range(22, 34));
  } else if (scene === 2 || scene === 5) {
    // Open sea: a regatta of sailing boats, sea stacks, a line of buoys in front.
    p.scatter(cb.n(5), [x0, x1], [-320, -40], (x, z) => boat(x, z));
    p.scatter(cb.n(2), [x0, x1], [-420, -70], (x, z) => p.put(seaStack(rng.int(0, 2)), x, z, { r: 8, h: 30, wet: true, minH: -1, y: -2, rotY: rng.range(0, 6), scale: rng.range(0.7, 1.15), vars: { rock: ROCK } }));
    for (let i = 0; i < 3; i++) addBuoy(x0 + 40 + i * 80 + rng.range(-10, 10), rng.range(24, 40));
  } else {
    // Archipelago: small islands, more boats, rocks.
    p.scatter(cb.n(4), [x0, x1], [-300, -40], (x, z) => boat(x, z));
    p.scatter(cb.n(1), [x0, x1], [-300, -60], (x, z) => p.put(seaStack(rng.int(0, 2)), x, z, { r: 8, h: 30, wet: true, minH: -1, y: -2, rotY: rng.range(0, 6), scale: rng.range(0.6, 0.9), vars: { rock: ROCK } }));
    for (let i = 0; i < 2; i++) addBuoy(x0 + 60 + i * 110 + rng.range(-10, 10), rng.range(24, 40));
  }

  /* ── Islands and headlands of this coast in this chunk (the lighthouse is the first) ── */
  coastIsles(span).forEach((isle, idx) => {
    if (isle.x < x0 - isle.r || isle.x > x1 + isle.r) return;
    if (idx === 0 && isle.x >= x0 && isle.x < x1) {
      // The lighthouse on its rocks, with the keeper's cottage.
      const ly = p.y(isle.x, isle.z);
      cb.props.add(lighthouse(), [isle.x, ly - 0.4, isle.z], 0, 1.4);
      p.take(isle.x, isle.z, 6);
      cb.lamp([isle.x, ly - 0.4 + 23.9 * 1.4, isle.z], colorAt(spec.world, isle.x, 'lamp').getHex(), 22, lampBall());
      p.put(farmhouse(), isle.x - 16, isle.z + 6, { r: 6, h: 9, scale: 0.7, vars: { wall: 'propB', roof: 'propA' }, rotY: 0.3 });
    }
    // Rocks round the shore, palms on top.
    const n = Math.round(Math.min(isle.r / 6, 16) * cb.density);
    for (let i = 0; i < n; i++) {
      const a = rng.range(0, Math.PI * 2);
      const rr = isle.r * rng.range(0.85, 1.05);
      const x = isle.x + Math.cos(a) * rr;
      const z = isle.z + Math.sin(a) * rr * 0.75;
      if (x < x0 || x >= x1 || z > -16) continue;
      const s = rng.range(1.4, 3.2) * (1 + isle.r / 120);
      cb.props.add(stone(rng.int(0, 3)), [x, -0.6, z], rng.range(0, 6), s, { vars: { rock: ROCK } });
    }
    const near = isle.z > -480;
    const palms = Math.round(Math.min(near ? 7 : 9, isle.r / (near ? 9 : 22)) * cb.density);
    for (let i = 0; i < palms; i++) {
      const a = rng.range(0, Math.PI * 2);
      const rr = isle.r * Math.sqrt(rng.next()) * 0.6;
      const x = isle.x + Math.cos(a) * rr;
      const z = isle.z + Math.sin(a) * rr * 0.75;
      if (near) p.put(palm(rng.int(0, 2)), x, z, { r: 3, h: 10, vars: { leaf: rng.pick(PALM) }, rotY: rng.range(0, 6), scale: 1.3, minH: 0.8 });
      else p.put(farTree(), x, z, { r: 6, h: 10, vars: { leaf: rng.pick(PALM) }, scale: [1.6, 2.2, 1.6], minH: 0.8 });
    }
  });

  /* ── Sandbars in the corridor: rocks and grass on their tips, away from the plane ── */
  for (let x = x0; x < x1; x += 6) {
    const c = cb.field.col(x);
    if (!c.land || c.d < 6 || rng.next() > 0.3) continue;
    const z = -rng.range(20, c.W * 0.8);
    const roll = rng.next();
    if (roll < 0.3) settle(p, seal(), x, z, rng.range(-0.6, 0.6) + (rng.next() < 0.5 ? Math.PI : 0), { scale: 1.4, r: 1.3, jump: 0.5 });
    else if (roll < 0.42) settle(p, bird(0), x, z, rng.range(-3, 3), { scale: 1.2, r: 0.6 });
    else p.put(roll < 0.7 ? tuft() : stone(rng.int(0, 3)), x, z, { r: 1.5, h: 1.8, vars: { rock: ROCK }, rotY: rng.range(0, 6) });
  }

  /* ── Out at sea: dolphins leaping alongside, a whale now and then, a cutter with its gulls ── */
  if (scene !== 0 && scene !== 6) {
    const dx = x0 + rng.range(40, 160);
    const dz = -rng.range(24, 60);
    if (deep(dx, dz) && deep(dx + 12, dz)) for (let i = 0; i < 3; i++) leapers.push({ x: dx + i * 5, y: 0, z: dz - i * 3.4, rotY: 0, scale: 1.5, phase: i * 0.55, kind: 'leap', speed: 1 });
    if (rng.next() < 0.55) p.scatter(1, [x0 + 20, x1 - 20], [-150, -70], (x, z) => {
      if (!deep(x, z, 3)) return false;
      p.take(x, z, 12);
      whaleGeo ??= critterGeometry(whale());
      cb.set(whaleGeo, [{ x, y: 0.4, z, rotY: rng.range(-0.3, 0.3), scale: 1.9, phase: 0, kind: 'bob', speed: 0.6 }], true);
      return true;
    }, 8);
    if (rng.next() < 0.6) p.scatter(1, [x0 + 20, x1 - 20], [-120, -45], (x, z) => {
      if (!p.ok(x, z, 9, 10, { wet: true, minH: -1.8 })) return false;
      p.take(x, z, 9);
      cutters.push({ x, y: 0.05, z, rotY: rng.range(-0.3, 0.3), scale: 1.7, phase: rng.range(0, 6), kind: 'bob', speed: 1.1 });
      return true;
    }, 6);
  }
  const gulls: Mover[] = [];
  for (let i = 0; i < cb.n(7); i++) gulls.push({ x: x0 + rng.range(0, 240), y: rng.range(9, 40), z: -rng.range(26, 100), rotY: 0, scale: rng.range(0.9, 1.4), phase: rng.range(0, 40), kind: 'fly', speed: rng.range(0.6, 1), range: rng.range(12, 30) });
  gullGeo ??= critterGeometry(flyer(0));
  cb.set(gullGeo, gulls, true);
  if (leapers.length) {
    dolphinGeo ??= critterGeometry(dolphin());
    cb.set(dolphinGeo, leapers, true);
  }

  /* ── Far: sea stacks and boats in the haze ── */
  p.scatter(cb.n(1), [x0, x1], [-900, -450], (x, z) => p.put(seaStack(rng.int(0, 2)), x, z, { r: 12, h: 30, wet: true, minH: -1, y: -2, scale: rng.range(1.2, 1.8), vars: { rock: ROCK } }));
  p.scatter(cb.n(3), [x0, x1], [-800, -340], (x, z) => deep(x, z) && boat(x, z));

  boatGeo ??= protoGeometry(sailboat(), spec.world, 2100, { c: SAILS[0]! });
  boatGeoB ??= protoGeometry(sailboat(), spec.world, 2100, { c: SAILS[1]! });
  buoyGeo ??= protoGeometry(buoy(), spec.world, 2100, { c: 'propA' });
  if (cutters.length) {
    cutterGeo ??= protoGeometry(cutter(), spec.world, 2100);
    cb.set(cutterGeo, cutters);
  }
  cb.set(boatGeo, boats);
  cb.set(boatGeoB, boatsB);
  cb.set(buoyGeo, buoys);
  return cb.finish();
}

export const coast: SceneryProvider = {
  region: 'coast',
  build,
  update: updateChunk,
  dispose: disposeChunk,
};
