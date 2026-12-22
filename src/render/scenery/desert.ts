/**
 * Desert canyons (3.0 to 5.0 km, golden afternoon). Big banded shapes behind the plane: mesas,
 * long canyon walls, a rock arch, hoodoos and a far line of buttes sinking into the warm haze.
 * Saguaros, barrel cacti and prickly pears up close, dry riverbeds running out of the distance,
 * tumbleweeds rolling by, and an oasis with palms and adobe houses wherever the world has water.
 */
import type * as THREE from 'three';
import type { ChunkSpec, SceneryProvider } from '../contracts';
import { protoGeometry, type Paint, type Proto } from './kitA/batch';
import { ChunkBuilder, disposeChunk, updateChunk, type Mover } from './kitA/chunk';
import { riverbed } from './kitA/field';
import { camel, critterGeometry, flyer, goat, person, type Pose } from './kitA/life';
import { Placer } from './kitA/placer';
import { crowd, settle } from './meadows';
import { adobe, balloon, barrelCactus, bazaar, hoodoo, mesa, palm, pricklyPear, reeds, rockArch, saguaro, skull, stone, tent, tuft, tumbleweed, warmProps } from './kitA/props';

const NEAR_BANDS: Paint[] = ['near', ['mid', 'propB', 0.4], 'mid', ['near', 'mid', 0.25], ['groundAccent', 'propB', 0.3], ['near', 'propA', 0.12]];
const MID_BANDS: Paint[] = [['near', 'far', 0.25], ['mid', 'propB', 0.35], ['mid', 'far', 0.2], ['near', 'mid', 0.5], ['groundAccent', 'far', 0.3]];
const FAR_BANDS: Paint[] = ['far', ['far', 'mid', 0.35], ['far', 'propB', 0.3]];
const ROCK: Paint = ['near', 'mid', 0.4];
const PALM: Paint = ['plant', 'groundAccent', 0.2];

const variants = new Map<string, { proto: Proto; h: number }>();
/** Rock masses are built once at 100 m across and scaled to size where they stand. */
function variant(key: string, layers: number[], bands: Paint[], seed: number, points: number, talus?: Paint, inset?: number, rough?: number, taper?: number): { proto: Proto; h: number } {
  let v = variants.get(key);
  if (!v) {
    const ls = layers.map((h) => h * 100);
    v = { proto: mesa({ rx: 50, rz: 50, layers: ls, bands, seed, points, talus, top: ['mid', 'near', 0.35], inset, rough, taper }), h: ls.reduce((a, b) => a + b, 0) };
    variants.set(key, v);
  }
  return v;
}
type Mass = { proto: Proto; h: number };
/** Strata: thick and thin layers, never all alike. */
const STRATA = [
  [0.34, 0.1, 0.28, 0.14, 0.2],
  [0.22, 0.3, 0.09, 0.26],
  [0.4, 0.16, 0.12, 0.24, 0.1],
  [0.18, 0.12, 0.34, 0.2],
];
const mesaNear = (v: number): Mass => variant(`mn${v}`, STRATA[v % 4]!, NEAR_BANDS.slice(v % 2), 10 + v, 12, ['groundDark', 'mid', 0.3], 0.06, 0.5, 0.93);
const butte = (v: number): Mass => variant(`bt${v}`, [0.5, 0.2, 0.42, 0.3, 0.18].slice(0, 3 + (v % 3)), MID_BANDS.slice(v % 2), 30 + v, 10, ['groundDark', 'far', 0.4], 0.1, 0.5, 0.86);
const farButte = (v: number): Mass => variant(`fb${v}`, [0.55, 0.3, 0.42, 0.2].slice(0, 2 + (v % 3)), FAR_BANDS, 50 + v, 9, ['far', 'groundDark', 0.3], 0.1, 0.55, 0.8);
const wall = (v: number): Mass => variant(`wl${v}`, STRATA[(v + 1) % 4]!, NEAR_BANDS.slice(v % 3), 70 + v, 18, ['groundDark', 'mid', 0.25], 0.05, 0.6, 0.9);
let archProto: Proto | null = null;
const arch = (): Proto => (archProto ??= rockArch(14, 20, NEAR_BANDS, 90));

let tumbleGeo: THREE.BufferGeometry | null = null;
let vultureGeo: THREE.BufferGeometry | null = null;
let balloonGeo: THREE.BufferGeometry | null = null;

function build(spec: ChunkSpec): THREE.Object3D {
  warmProps();
  const cb = new ChunkBuilder(spec);
  cb.ground();
  const p = new Placer(cb);
  const { x0, x1, span } = spec;
  const rng = p.rng;
  const k = Math.floor((x0 - span.start) / 240);
  const last = Math.floor((span.end - span.start) / 240) - 1;
  const scene = k <= 0 ? 0 : k >= last ? 7 : ((k - 1 + span.lap * 2) % 6) + 1;
  const movers: Mover[] = [];

  /** A big rock mass: scaled variant set on its lowest ground. */
  const mass = (m: Mass, x: number, z: number, rx: number, rz: number, h: number, rot = 0, force = false): boolean => {
    const r = Math.max(rx, rz);
    if (!force && !p.ok(x, z, r * 0.8, h, { minH: 0.2 })) return false;
    if (Math.abs(z) - r < 14) return false;
    const y = Math.min(p.y(x, z), p.y(x - rx * 0.7, z), p.y(x + rx * 0.7, z), p.y(x, z + rz * 0.7)) - 0.5;
    cb.props.add(m.proto, [x, y, z], rot, [rx / 50, h / m.h, rz / 50]);
    p.take(x, z, r * 0.8);
    return true;
  };
  const cactus = (x: number, z: number, big = true): boolean => {
    const roll = rng.next();
    if (big && roll < 0.5) return p.put(saguaro(rng.int(0, 2)), x, z, { r: 3, h: 12, rotY: rng.range(0, 6), scale: rng.range(1.4, 1.9) });
    if (roll < 0.75) return p.put(barrelCactus(), x, z, { r: 1.8, h: 2.4, rotY: rng.range(0, 6), scale: rng.range(1.3, 1.9) });
    return p.put(pricklyPear(), x, z, { r: 2.2, h: 5.5, rotY: rng.range(0, 6), scale: rng.range(1.2, 1.5) });
  };

  /** A line of camels, one behind the other, with their driver ahead. */
  const caravan = (x: number, z: number, n: number): void => {
    for (let i = 0; i < n; i++) settle(p, camel(i), x - i * 7.5, z + Math.sin(i * 0.8) * 1.2, rng.range(-0.08, 0.08), { scale: 1.25, r: 2.2 });
    settle(p, person(rng.int(0, 39), 'point', 'robe'), x + 5.5, z + 0.4, 0.5, { scale: 1.3 });
  };

  /* ── Scenes ── */
  if (scene === 0) {
    // Out of the sea: dunes with grass and a few palms, first low mesas behind.
    p.scatter(cb.n(14), [x0, x1], [-160, -24], (x, z) => p.put(tuft(), x, z, { r: 1, h: 2, rotY: rng.range(0, 6), scale: 1.2 }));
    p.scatter(cb.n(4), [x0, x1], [-140, -30], (x, z) => p.put(palm(rng.int(0, 2)), x, z, { r: 3, h: 10, vars: { leaf: PALM }, rotY: rng.range(0, 6), scale: 1.2 }));
    p.scatter(1, [x0 + 60, x1], [-420, -300], (x, z) => mass(mesaNear(rng.int(0, 3)), x, z, rng.range(40, 60), rng.range(26, 36), rng.range(30, 40), rng.range(0, 6)));
  } else if (scene === 1) {
    // Mesa valley.
    caravan(x0 + rng.range(120, 190), -rng.range(36, 48), 5);
    p.scatter(3, [x0, x1], [-480, -220], (x, z) => mass(mesaNear(rng.int(0, 3)), x, z, rng.range(45, 85), rng.range(28, 48), rng.range(38, 62), rng.range(0, 6)), 8);
  } else if (scene === 2) {
    // Canyon walls close behind the plane.
    mass(wall(rng.int(0, 3)), x0 + rng.range(60, 110), -rng.range(120, 150), rng.range(95, 120), rng.range(24, 30), rng.range(40, 52), rng.range(-0.08, 0.08), true);
    p.scatter(1, [x0 + 150, x1], [-330, -260], (x, z) => mass(wall(rng.int(0, 3)), x, z, rng.range(90, 120), rng.range(24, 32), rng.range(50, 66), rng.range(-0.1, 0.1)), 8);
  } else if (scene === 3) {
    // The arch, with hoodoos around it.
    const ax = x0 + rng.range(80, 160);
    const az = -rng.range(110, 140);
    cb.props.add(arch(), [ax, p.y(ax, az) - 0.5, az], rng.range(-0.15, 0.15), 1.25);
    p.take(ax, az, 26);
    p.scatter(cb.n(7), [x0, x1], [-220, -40], (x, z) => p.put(hoodoo(rng.int(0, 2)), x, z, { r: 3, h: 14, rotY: rng.range(0, 6), scale: rng.range(0.9, 1.5), vars: { rock: ROCK }}));
    p.scatter(1, [x0, x1], [-520, -380], (x, z) => mass(butte(rng.int(0, 3)), x, z, rng.range(30, 45), rng.range(25, 35), rng.range(70, 90), rng.range(0, 6)));
  } else if (scene === 4) {
    // Adobe hamlet with palms (and an oasis if the world has water here).
    const hx = x0 + rng.range(50, 150);
    for (let i = 0; i < 3; i++) p.put(bazaar(i), hx + 2 + i * 9, -34 - (i % 2) * 2, { r: 3, h: 4, scale: 1.3, rotY: rng.range(-0.12, 0.12) });
    for (let i = 0; i < 3; i++) crowd(p, hx + 3 + i * 9, -26, 3, { outfit: 'robe', deep: 2 });
    for (let i = 0; i < 6; i++) p.put(adobe(), hx - 8 + i * 11 + rng.range(-2, 2), -rng.range(48, 74), { r: 4.5, h: 6, rotY: rng.range(-0.3, 0.3), scale: rng.range(1.1, 1.5) });
    settle(p, camel(1), hx + 34, -33, Math.PI + 0.3, { scale: 1.25, r: 2.2 });
    settle(p, camel(0), hx + 40, -38, 0.4, { scale: 1.25, r: 2.2 });
    p.scatter(cb.n(5), [hx - 30, hx + 70], [-90, -30], (x, z) => p.put(palm(rng.int(0, 2)), x, z, { r: 3, h: 10, vars: { leaf: PALM }, rotY: rng.range(0, 6), scale: 1.3 }));
    p.scatter(1, [x0, x1], [-480, -300], (x, z) => mass(mesaNear(rng.int(0, 3)), x, z, rng.range(50, 80), rng.range(30, 40), rng.range(40, 55), rng.range(0, 6)));
  } else if (scene === 5) {
    // Hoodoo field along a dry riverbed, a nomads' camp beside it.
    const cx = x0 + rng.range(60, 180);
    for (let i = 0; i < 3; i++) p.put(tent(i), cx + i * 12 - 12, -40 - (i % 2) * 8, { r: 4.6, h: 6, scale: 1.25, rotY: rng.range(-0.3, 0.3) });
    crowd(p, cx, -30, 5, { outfit: 'robe' });
    settle(p, camel(0), cx + 24, -34, Math.PI - 0.2, { scale: 1.25, r: 2.2 });
    p.scatter(cb.n(12), [x0, x1], [-260, -30], (x, z) => p.put(hoodoo(rng.int(0, 2)), x, z, { r: 3, h: 16, rotY: rng.range(0, 6), scale: rng.range(0.8, 1.7), vars: { rock: ROCK }}));
    p.scatter(1, [x0, x1], [-520, -360], (x, z) => mass(mesaNear(rng.int(0, 3)), x, z, rng.range(50, 80), rng.range(30, 40), rng.range(40, 55), rng.range(0, 6)));
  } else if (scene === 6) {
    // Giant buttes.
    caravan(x0 + rng.range(110, 200), -rng.range(30, 44), 3);
    p.scatter(2, [x0, x1], [-420, -200], (x, z) => mass(butte(rng.int(0, 3)), x, z, rng.range(26, 40), rng.range(22, 32), rng.range(80, 110), rng.range(0, 6)), 8);
  } else {
    // Toward the next region: open sand, scattered rocks.
    p.scatter(cb.n(6), [x0, x1], [-200, -30], (x, z) => p.put(stone(rng.int(0, 3)), x, z, { r: 2, h: 2, rotY: rng.range(0, 6), scale: rng.range(1.2, 2.4), vars: { rock: ROCK } }));
  }

  /* ── Oasis wherever the corridor is water ── */
  for (let x = x0; x < x1; x += 6) {
    const c = cb.field.col(x);
    if (c.land || rng.next() > 0.35) continue;
    for (const side of [-1, 1]) {
      const z = side * c.W * rng.range(0.9, 1.15);
      if (Math.abs(z) < 16) continue;
      if (side < 0 || rng.next() < 0.3) p.put(palm(rng.int(0, 2)), x + rng.range(-3, 3), z - (side < 0 ? rng.range(2, 12) : 0), { r: 2.6, h: side < 0 ? 12 : 5.9, vars: { leaf: PALM }, rotY: rng.range(0, 6), scale: side < 0 ? 1.3 : 0.55, minH: 0.25 });
      if (rng.next() < 0.5) p.put(reeds(), x + rng.range(-3, 3), side * c.W * rng.range(0.6, 0.85), { r: 1.2, h: 2.5, y: 0, force: true, rotY: rng.range(0, 6) });
    }
  }

  /* ── Common layers ── */
  // Front: low cacti, stones, tumbleweeds.
  p.scatter(cb.n(5), [x0, x1], [18, 120], (x, z) => cactus(x, z, false));
  p.scatter(cb.n(5), [x0, x1], [18, 140], (x, z) => p.put(stone(rng.int(0, 3)), x, z, { r: 1.5, h: 1.6, rotY: rng.range(0, 6), scale: rng.range(0.8, 1.6), vars: { rock: ROCK } }));
  for (let i = 0; i < Math.round(2 * cb.density); i++) {
    const z = rng.next() < 0.6 ? rng.range(18, 40) : -rng.range(20, 30);
    movers.push({ x: x0 + rng.range(0, 160), y: p.y(x0 + 80, z) + 0.75, z, rotY: 0, scale: rng.range(0.9, 1.3), phase: rng.range(0, 30), kind: 'roll', speed: rng.range(1.5, 2.5), range: 70 });
  }
  // Near: cacti and boulders.
  p.scatter(cb.n(14), [x0, x1], [-160, -20], (x, z) => cactus(x, z));
  p.scatter(cb.n(6), [x0, x1], [-200, -24], (x, z) => p.put(stone(rng.int(0, 3)), x, z, { r: 2.5, h: 3, rotY: rng.range(0, 6), scale: rng.range(1.5, 3.2), vars: { rock: ROCK }}));
  // Dry riverbeds: pale pebbles and boulders along them.
  const comp = cb.field.col(x0 + 120).comps.find((c) => c.id === 'desert');
  if (comp) {
    p.scatter(cb.n(16), [x0, x1], [-500, -40], (x, z) => riverbed(comp, x, z) > 0.4 && p.put(stone(rng.int(0, 3)), x, z, { r: 1.2, h: 1.5, rotY: rng.range(0, 6), scale: rng.range(0.6, 1.4), vars: { rock: ['groundAccent', 'propB', 0.3] }, minH: -5 }), 10);
  }
  // Goats on the rocks, bones in the sand, somebody waving from beside the track.
  p.scatter(cb.n(3), [x0, x1], [-90, -26], (x, z) => settle(p, goat(), x, z, rng.range(-3, 3), { scale: 1.25, jump: 1, r: 1.2 }));
  p.scatter(1, [x0, x1], [-60, -20], (x, z) => p.put(skull(), x, z, { r: 1, h: 1.4, scale: 1.3, rotY: rng.range(-0.6, 0.6) }));
  if (rng.next() < 0.5) p.scatter(1, [x0 + 20, x1 - 20], [-32, -22], (x, z) => settle(p, person(rng.int(0, 39), rng.pick(['wave', 'cheer', 'camera'] as Pose[])), x, z, 0.2, { scale: 1.3, jump: 0.5 }));
  const circling: Mover[] = [];
  const vx = x0 + rng.range(60, 180);
  for (let i = 0; i < 3; i++) circling.push({ x: vx, y: 46 + i * 7, z: -90, rotY: 0, scale: 1.9, phase: i * 6, kind: 'fly', speed: 0.6, range: 20 + i * 5 });
  vultureGeo ??= critterGeometry(flyer(2));
  cb.set(vultureGeo, circling, true);
  if (rng.next() < 0.4) {
    balloonGeo ??= protoGeometry(balloon(0), spec.world, 4000);
    cb.set(balloonGeo, [{ x: x0 + rng.range(20, 220), y: rng.range(60, 110), z: -rng.range(120, 260), rotY: 0, scale: rng.range(1.3, 1.8), phase: rng.range(0, 20), kind: 'float', speed: 1 }]);
  }
  // Middle: a mesa or butte now and then.
  if (rng.next() < 0.6) p.scatter(1, [x0, x1], [-640, -420], (x, z) => mass(butte(rng.int(0, 3)), x, z, rng.range(30, 50), rng.range(25, 40), rng.range(60, 90), rng.range(0, 6)));
  // Far: the line of buttes in the haze.
  p.scatter(cb.n(4), [x0, x1], [-1500, -750], (x, z) => mass(farButte(rng.int(0, 3)), x, z, rng.range(40, 90), rng.range(30, 60), rng.range(80, 160), rng.range(0, 6)), 6);

  if (movers.length) {
    tumbleGeo ??= protoGeometry(tumbleweed(), spec.world, 4000);
    cb.set(tumbleGeo, movers);
  }
  return cb.finish();
}

export const desert: SceneryProvider = {
  region: 'desert',
  build,
  update: updateChunk,
  dispose: disposeChunk,
};
