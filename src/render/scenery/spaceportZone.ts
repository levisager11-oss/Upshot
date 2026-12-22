/**
 * Spaceport zone (9 to 10 km, sunrise): the approach to the spaceport. The rocket slides along a
 * runway whose edge lights chase toward x = 10,000; grass with daisies, then the apron with trucks
 * and crews at work, hangars you can look into, striped tanks, turning radar dishes, a garden of
 * retired rockets with a grandstand, the control tower, the assembly hall with a rocket inside and
 * a crawler taking the next one out. Far away rockets stand on their pads, and now and then one
 * takes off.
 *
 * The big spaceport model (another package) stands at x = 10,000 behind the plane: on the way
 * there (lap 0) the last 150 m before it and after it stay clear behind the plane. In Beyond,
 * where it is missing, the last chunk gets its own launch pad so the region still ends on a high.
 */
import * as THREE from 'three';
import { DOCK_X } from '../../core/constants';
import { noise1, smoothstep } from '../../core/math';
import type { ChunkSpec, SceneryProvider } from '../contracts';
import { colorAt, glow, mix, toon } from '../style';
import { protoGeometry } from './kitA/batch';
import type { Mover } from './kitA/chunk';
import { astronaut, bunting, dog, flag, person, type Pose } from './kitA/life';
import { Kit, disposeChunk, markShared, runAnims } from './kitB/kit';
import { kitUniforms } from './kitB/lights';
import { peak } from './kitB/peaks';
import { ROCKETS, antennaMast, assemblyHall, controlTower, crawler, dishBase, dishGeometry, floodMast, gatehouse, hangar, launchPad, liftOff, rocketModel, sign, sphereTank, stand, tank, truck, windsock } from './kitB/port';
import { borderFade, buildGround, buildWater, groundAt, isWet, waterDistance, wetRuns, WATER_BED, type GroundStyle } from './kitB/terrain';

type Scene = 'perimeter' | 'hangars' | 'tower' | 'tanks' | 'approach';
const ORDER: Scene[] = ['perimeter', 'hangars', 'tower', 'tanks', 'approach'];
/** Runway edge lights stand at |z| = EDGE. */
const EDGE = 11.5;
/** Where nothing may stand behind the plane on the way to the spaceport (lap 0). */
const CLEAR = { x0: DOCK_X - 150, x1: DOCK_X + 150, zNear: -6, zFar: -128 };

const c1 = new THREE.Color();
const c2 = new THREE.Color();
const c3 = new THREE.Color();

function groundStyle(spec: ChunkSpec): GroundStyle {
  const world = spec.world;
  return {
    step: 8,
    rows: [EDGE + 1, EDGE + 0.4, EDGE - 1, -EDGE + 1, -EDGE - 0.4, -EDGE - 1, -28, -28.6, -60, -62, -118, -119, -200, -205, 40, 42],
    shape(x, z, base) {
      let h = base;
      if (isWet(world, x)) h = z > -60 ? WATER_BED : base + 0.6;
      else if (waterDistance(world, x, 12) < 12) h = Math.max(base, 0.6);
      // Far away: low rolling land rising toward the hills.
      if (z < -700) h += Math.max(0, (-z - 700) * 0.04 + noise1(x / 260, 41) * 25) * borderFade(world, x);
      return h;
    },
    paint(x, z, y, _n, out) {
      const ground = c1.setHex(colAt(spec, x, 'ground'));
      const dark = c2.setHex(colAt(spec, x, 'groundDark'));
      if (y < -0.4) {
        out.setHex(colAt(spec, x, 'waterDeep'));
        return;
      }
      const az = Math.abs(z);
      const green = c3.setHex(0x62c46a).lerp(ground, 0.16 * (1 - borderFade(world, x)));
      if (az < EDGE + 0.5) out.copy(dark);
      else if (z > 0) out.copy(green);
      else if (z > -28.5) out.copy(green);
      else if (z > -118.5) {
        // Concrete apron in big slabs.
        const slab = (Math.floor(x / 24) + Math.floor(z / 24)) & 1;
        out.copy(ground).lerp(dark, slab ? 0.12 : 0.0);
      } else {
        // Meadows out to the hills, paler with distance.
        const n = noise1(x / 90 + z / 130, 7);
        out.copy(green).lerp(tint.setHex(0xa8cc5c), smoothstep(0.45, 0.75, n) * 0.5);
        out.lerp(tint.setHex(colAt(spec, x, 'haze')), smoothstep(-400, -2400, z) * 0.55);
      }
    },
    surf(x, z, y) {
      if (y < -0.4) return 'plain';
      if (Math.abs(z) < EDGE + 0.5) return 'road';
      if (z > 0 || z > -28.5) return 'grass';
      if (z > -118.5) return 'stone';
      return isWet(world, x) ? 'plain' : 'grass';
    },
  };
}
const tint = new THREE.Color();

const colCache = new Map<string, number>();
let colSpec: ChunkSpec | null = null;
function colAt(spec: ChunkSpec, x: number, key: Parameters<Kit['col']>[1]): number {
  if (spec !== colSpec) {
    colSpec = spec;
    colCache.clear();
  }
  const xi = Math.round(x / 10);
  const k = key + xi;
  let v = colCache.get(k);
  if (v === undefined) {
    v = colorAtHex(spec, xi * 10, key);
    colCache.set(k, v);
  }
  return v;
}
const tmpC = new THREE.Color();
function colorAtHex(spec: ChunkSpec, x: number, key: Parameters<Kit['col']>[1]): number {
  return colorAt(spec.world, x, key, tmpC).getHex();
}

let dishMat: THREE.Material | null = null;
const rocketGeos: THREE.BufferGeometry[] = [];
let truckGeo: THREE.BufferGeometry | null = null;

export const spaceportZone: SceneryProvider = {
  region: 'spaceport',
  build(spec) {
    const kit = new Kit(spec);
    const { rng, world } = spec;
    const style = groundStyle(spec);
    const gy = (x: number, z: number): number => groundAt(world, style, x, z);
    const fadeAt = (x: number): number => borderFade(world, x);
    const span = spec.span;
    const local = Math.max(0, Math.floor((spec.x0 + 120 - span.start) / 240));
    const scene = ORDER[Math.min(local, ORDER.length - 1)]!;
    const mx = (spec.x0 + spec.x1) / 2;
    const dock = span.lap === 0 ? DOCK_X : Infinity;
    /** True where a prop at (x, z) would stand in the spaceport's keep-clear zone. */
    const blocked = (x: number, z: number, r = 0): boolean =>
      span.lap === 0 && x + r > CLEAR.x0 && x - r < CLEAR.x1 && z - r < CLEAR.zNear && z + r > CLEAR.zFar;

    buildGround(kit, style);
    const areas = wetRuns(world, spec.x0, spec.x1, 6)
      .map((r) => ({ x0: Math.max(spec.x0, r.x0), x1: Math.min(spec.x1, r.x1), zNear: 430, zFar: -64 }))
      .filter((a) => a.x1 > a.x0);
    buildWater(kit, areas, (x, z, out) => out.setHex(kit.col(x, 'water')).lerp(c1.setHex(kit.col(x, 'waterDeep')), smoothstep(0, -60, z) * 0.6));

    /* ── The runway: centre line, edge lights chasing toward the spaceport, markings ── */
    const paintW = c1.setHex(mix(kit.col(mx, 'propB'), kit.col(mx, 'ground'), 0.25)).clone();
    const yellow = c2.setHex(kit.col(mx, 'groundAccent')).clone();
    for (let x = Math.ceil(spec.x0 / 20) * 20; x < spec.x1; x += 20) {
      if (isWet(world, x) || isWet(world, x + 10) || isWet(world, x + 20)) continue;
      kit.solid.rectY(x + 5, gy(x + 5, 0) + 0.05, 0, 10, 0.6, paintW);
      // The side lines in 5 m pieces, each on its own patch of ground, so they hug slopes.
      for (let k = 0; k < 4; k++) {
        const sx = x + 2.5 + k * 5;
        kit.solid.rectY(sx, gy(sx, EDGE - 2) + 0.05, EDGE - 2, 5, 0.35, paintW);
        kit.solid.rectY(sx, gy(sx, -EDGE + 2) + 0.05, -EDGE + 2, 5, 0.35, paintW);
      }
    }
    const toDock = (x: number): number => (span.lap === 0 ? smoothstep(DOCK_X - 900, DOCK_X - 60, x) : 0);
    for (let x = Math.ceil(spec.x0 / 15) * 15; x < spec.x1; x += 15) {
      if (isWet(world, x) || isWet(world, x - 1) || isWet(world, x + 1)) continue;
      const near = toDock(x);
      // The "rabbit": a flash that runs along the lights toward x = 10,000 every 2.5 s.
      const phase = (((-x / 300) % 1) + 1) % 1;
      for (const z of [EDGE, -EDGE]) {
        const g = gy(x, z);
        kit.solid.box(x, g - 0.05, z, 0.6, 0.32, 0.6, c3.setHex(0xc4cdf0));
        kit.light(x, g + 0.45, z, 2.2 + near * 1.6, kit.col(x, 'lamp'), 0, -1, 0.75 + near * 0.4);
        kit.light(x, g + 0.5, z, 4 + near * 3, mix(kit.col(x, 'lamp'), 0xffffff, 0.6), 2.5, phase, 1);
      }
    }
    // Painted apron markings: a taxi line with dashes, parking boxes, hazard chevrons.
    for (let x = Math.ceil(spec.x0 / 12) * 12; x < spec.x1; x += 12) {
      if (isWet(world, x)) continue;
      kit.solid.rectY(x + 3, gy(x, -33) + 0.05, -33, 6, 0.6, yellow);
      kit.solid.rectY(x + 6, gy(x, -61) + 0.05, -61, 12, 0.35, paintW);
      // Blue taxiway lights along the taxi line.
      if (x % 36 === 0 && !blocked(x, -30)) kit.light(x, gy(x, -30) + 0.3, -30, 1.8, mix(kit.col(x, 'lamp'), 0x5f7fff, 0.6), 0, -1, 0.9);
    }
    // Parking boxes with hazard stripes along the apron.
    for (let x = Math.ceil(spec.x0 / 48) * 48 + 8; x < spec.x1 - 20; x += 48) {
      if (isWet(world, x) || blocked(x, -48, 10)) continue;
      const g = gy(x, -48) + 0.05;
      kit.solid.rectY(x, g, -40, 18, 0.4, yellow);
      kit.solid.rectY(x - 9, g, -48, 0.4, 16, yellow);
      kit.solid.rectY(x + 9, g, -48, 0.4, 16, yellow);
      for (let k = 0; k < 4; k++) kit.solid.rectY(x - 6 + k * 4, g + 0.01, -54, 2, 2, k % 2 ? paintW : yellow);
    }

    /* ── Far: low green hills, launch pads with rockets, one of them taking off ── */
    const hill = {
      rock: new THREE.Color(mix(0x6fc08a, kit.col(mx, 'haze'), 0.5)),
      snow: new THREE.Color(mix(0x9fd878, kit.col(mx, 'haze'), 0.35)),
      foot: new THREE.Color(mix(0x7cc890, kit.col(mx, 'haze'), 0.62)),
    };
    for (let i = 0; i < 3; i++) {
      const x = spec.x0 + (240 * (i + rng.range(0.1, 0.9))) / 3;
      const z = -rng.range(1500, 2100);
      const h = rng.range(90, 170) * (0.4 + 0.6 * fadeAt(x));
      peak(kit.far, rng, x, gy(x, z) - 10, z, h * rng.range(2.8, 3.8), h, hill, { snow: 0.6, segments: 26, depth: 0.5 });
    }
    const padAt = (x: number, z: number, s: number, model: number, rises: boolean): void => {
      const y = gy(x, z);
      kit.put(launchPad(), x, y, z, { scale: s });
      kit.light(x - 5 * s, y + 77 * s, z, 9 * s, 0xff5a4a, rng.range(1.5, 2.3));
      if (rises) {
        liftOff(kit, x + 12 * s, y, z, s * 1.35, 26, rng.next(), { solid: toon(), flame: glow(0xffffff, 1.5, { vertexColors: true }) }, () => {
          const k = model % ROCKETS;
          return (rocketGeos[k] ??= markShared(protoGeometry(rocketModel(k), world, DOCK_X)));
        });
      } else kit.put(rocketModel(model), x + 12 * s, y + 5.6 * s, z, { scale: s * 1.45 });
    };
    if (fadeAt(mx) > 0.4) {
      padAt(rng.range(spec.x0 + 30, spec.x1 - 40), -rng.range(760, 1000), rng.range(1.7, 2.1), local, local % 2 === 1);
      if (local % 2 === 0) padAt(rng.range(spec.x0 + 30, spec.x1 - 30), -rng.range(480, 620), rng.range(0.9, 1.15), local + 2, false);
    }

    /* ── Near: the scene ── */
    const dishes: THREE.Matrix4[] = [];
    const dishAt = (x: number, z: number, s: number): void => {
      if (blocked(x, z, 8 * s) || fadeAt(x) < 0.3) return;
      const y = gy(x, z);
      kit.put(dishBase(), x, y, z, { scale: s, rotY: rng.range(0, 6) });
      dishes.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y + 0.6 * s, z), new THREE.Quaternion(), new THREE.Vector3(s, s, s)));
    };
    const crew = (cx: number, cz: number, n: number, wide: number, deep = 1.5): void => {
      for (let i = 0; i < kit.count(n, 1); i++) {
        const x = cx + rng.range(-wide, wide);
        const z = cz + rng.range(-deep, deep);
        if (Math.abs(z) < 14.5 || isWet(world, x) || fadeAt(x) < 0.25 || (blocked(x, z) && z > -30)) continue;
        kit.who(person(rng.int(0, 39), rng.pick(['wave', 'cheer', 'wave', 'point', 'cheer'] as Pose[]), 'crew'), x, gy(x, z), z, rng.range(-0.6, 0.6), { scale: rng.range(1.2, 1.4), jump: rng.chance(0.5) ? 0.8 : 0 });
      }
    };
    const trucksAlong = (n: number, z0: number, z1: number): void => {
      for (let i = 0; i < n; i++) {
        const x = spec.x0 + (240 * (i + rng.range(0.2, 0.8))) / n;
        const z = -rng.range(z0, z1);
        if (blocked(x, z, 8) || isWet(world, x) || fadeAt(x) < rng.next() * 0.8) continue;
        kit.put(truck(rng.int(0, 4)), x, gy(x, z), z, { scale: 1.25, rotY: rng.chance(0.6) ? rng.range(-0.15, 0.15) : Math.PI + rng.range(-0.5, 0.5) });
        crew(x + 6, z + 4, 2, 3, 0.8);
      }
    };
    const masts = (n: number): void => {
      for (let i = 0; i < n; i++) {
        const x = spec.x0 + (240 * (i + 0.5)) / n + rng.range(-20, 20);
        const z = -rng.range(100, 114);
        if (blocked(x, z, 3) || fadeAt(x) < 0.3) continue;
        kit.put(floodMast(), x, gy(x, z), z, { scale: rng.range(0.95, 1.15) });
        kit.light(x, gy(x, z) + 28, z + 1.5, 13, 0xfff0c0, 0, -1, 0.4);
      }
    };
    const stripes = [0xff7a4a, 0x2fb8b4, 0xffc533, 0x3f86ee, 0xff8fb4];

    if (scene === 'perimeter') {
      // The visitors' garden: retired rockets on plinths, a grandstand, the gate.
      const gx = mx - 78;
      if (fadeAt(gx) > 0.3) {
        kit.put(gatehouse(), gx, gy(gx, -36), -36, { scale: 1.3 });
        crew(gx + 8, -31, 2, 2, 0.5);
      }
      for (let i = 0; i < 4; i++) {
        const x = mx - 40 + i * 32;
        const z = -78 - (i % 2) * 16;
        if (fadeAt(x) < 0.4) continue;
        const y = gy(x, z);
        kit.solid.as('stone').roundBox(x, y + 0.8, z, 13, 1.8, 13, 0.5, 0xfff4e6);
        kit.solid.as('plain');
        kit.put(rocketModel(i + 1), x, y + 1.6, z, { rotY: 0, scale: 1.05 });
        for (let k = 0; k < kit.count(3, 1); k++) kit.who(person(rng.int(0, 39), rng.pick(['camera', 'wave', 'point'] as Pose[]), 'summer'), x + rng.range(-7, 7), gy(x, z + 11), z + 11, rng.range(-0.5, 0.5), { scale: 1.3, jump: 0.5 });
      }
      const sx = mx + 92;
      if (fadeAt(sx) > 0.4) {
        const y = gy(sx, -44);
        kit.put(stand(), sx, y, -44, { scale: 1.2 });
        for (let i = 0; i < 4; i++) for (let k = 0; k < kit.count(8, 3); k++) {
          if (rng.chance(0.15)) continue;
          kit.who(person(rng.int(0, 39), rng.pick(['cheer', 'wave', 'cheer', 'camera'] as Pose[]), 'summer'), sx + (-11.5 + (23 * (k + rng.range(0.2, 0.8))) / kit.count(8, 3)) * 1.2, y + (1.1 + i * 1.1) * 1.2, -44 + (3.4 - i * 1.8) * 1.2, rng.range(-0.3, 0.3), { scale: 1.2, jump: 0.8 });
        }
      }
      for (let x = spec.x0 + 4; x < spec.x1; x += 8) {
        if (isWet(world, x) || fadeAt(x) < 0.25 || Math.abs(x - gx - 8) < 12) continue;
        kit.solid.box(x, gy(x, -29.5) - 0.2, -29.5, 0.3, 2, 0.3, c1.setHex(0xfffaf2));
        kit.solid.box(x + 4, gy(x, -29.5) + 1.4, -29.5, 8, 0.3, 0.2, c1);
        kit.solid.box(x + 4, gy(x, -29.5) + 0.7, -29.5, 8, 0.25, 0.2, c1.setHex(0xff7a4a));
      }
      for (let i = 0; i < 3; i++) dishAt(spec.x0 + 40 + i * 75 + rng.range(-10, 10), -rng.range(150, 220), rng.range(1.8, 2.6));
    } else if (scene === 'hangars') {
      for (let i = 0; i < 4; i++) {
        const x = spec.x0 + 32 + i * 58;
        if (fadeAt(x) < 0.4) continue;
        const z = -146 - (i % 2) * 6;
        const y = gy(x, z);
        kit.put(hangar(), x, y, z, { vars: { c: stripes[(i + 1) % 5]! }, scale: 1.12 });
        // What they are building in there.
        if (i % 2) kit.put(truck(3), x + 1, y + 0.2, z + 12, { rotY: -0.5, scale: 1.7 });
        else kit.put(rocketModel(i + 2), x + (i ? -5 : 5), y + 0.2, z + 8, { scale: 0.62 });
        kit.spill.pool(x, y + 0.1, z + 36, 17, c3.setHex(0xffb060).multiplyScalar(0.25), 1, 0.9);
        crew(x, z + 32, 3, 9, 3);
      }
      trucksAlong(kit.count(5, 3), 42, 88);
      masts(2);
      // Astronauts marching out along a red carpet.
      const ax = mx + 6;
      kit.solid.as('cloth').rectY(ax, gy(ax, -36) + 0.08, -36, 46, 4.6, c1.setHex(0xf0343c));
      kit.solid.as('plain');
      for (let i = 0; i < 6; i++) kit.who(astronaut(i, i % 3 === 1 ? 'cheer' : 'wave'), ax - 16 + i * 6.4, gy(ax, -36), -36, rng.range(-0.2, 0.3), { scale: 1.65, jump: 0.7 });
      for (const [k, s] of [[-24, 0], [24, 1]] as const) kit.who(flag(s ? 0x2fb8b4 : 0xff7a4a, 0xffffff, 8), ax + k, gy(ax, -36), -36, 0);
    } else if (scene === 'tower') {
      const tx = mx - 10;
      kit.put(controlTower(), tx, gy(tx, -142), -142, { scale: 1.25 });
      kit.light(tx + 4, gy(tx, -142) + 83, -142, 9, 0xff5a4a, 1.5);
      kit.light(tx, gy(tx, -142) + 63, -128, 34, 0x9df2ff, -5, -1, 0.2);
      dishAt(tx + 62, -152, 2.6);
      dishAt(tx + 100, -205, 3.6);
      dishAt(tx - 72, -230, 3.6);
      for (let i = 0; i < 5; i++) {
        const x = spec.x0 + 18 + i * 17;
        if (fadeAt(x) > 0.5) kit.put(sphereTank(), x, gy(x, -88), -88 - (i % 2) * 20, { vars: { c: stripes[i]! }, scale: 1.05 });
      }
      trucksAlong(kit.count(4, 2), 42, 74);
      masts(2);
    } else if (scene === 'tanks') {
      for (let i = 0; i < 5; i++) {
        const x = spec.x0 + 24 + i * 24;
        const z = -112 - (i % 2) * 24;
        if (fadeAt(x) < 0.4 || blocked(x, z, 10)) continue;
        const k = 0.9 + ((i * 3) % 4) * 0.1;
        kit.put(tank(), x, gy(x, z), z, { vars: { c: stripes[(i + 2) % 5]! }, scale: k });
        kit.light(x, gy(x, z) + 29.5 * k, z, 4, 0xff5a4a, 2.6);
      }
      kit.solid.as('metal').box(spec.x0 + 72, gy(spec.x0 + 72, -98) + 0.8, -98, 120, 1.1, 1.1, c1.setHex(0xffc533));
      kit.solid.box(spec.x0 + 72, gy(spec.x0 + 72, -95.6) + 0.8, -95.6, 120, 1.1, 1.1, c1.setHex(0x2fb8b4));
      kit.solid.as('plain');
      const ax = spec.x1 - 46;
      if (fadeAt(ax) > 0.5) {
        kit.put(assemblyHall(), ax, gy(ax, -236), -236, { scale: 1.05 });
        kit.spill.pool(ax + 18, gy(ax, -190) + 0.1, -192, 22, c3.setHex(0xffb060).multiplyScalar(0.28), 0.8, 1.2);
      }
      const cx = spec.x1 - 92;
      if (!blocked(cx, -74, 14) && fadeAt(cx) > 0.4) {
        kit.put(crawler(), cx, gy(cx, -74), -74, { scale: 1.1 });
        kit.put(rocketModel(0), cx + 3.6, gy(cx, -74) + 8.2, -74, { scale: 1.3 });
        crew(cx + 2, -60, 6, 14, 1.5);
      }
      masts(2);
      trucksAlong(kit.count(3, 2), 42, 56);
    } else {
      // The approach: keep clear behind the plane, line the way with flags and light bars.
      for (let x = Math.ceil(spec.x0 / 30) * 30; x < spec.x1; x += 30) {
        for (const z of [-26, 24]) {
          if (z < 0 && blocked(x, z, 1) && x < dock) {
            // Only flat light bars inside the clear zone (under half a metre).
            kit.lit.rectY(x, gy(x, z) + 0.12, z, 12, 0.6, c1.setHex(0xffe08a));
            kit.light(x, gy(x, z) + 0.4, z, 5, kit.col(x, 'lamp'), 2.5, (((-x / 300) % 1) + 1) % 1, 0.9);
            continue;
          }
          if (z > 0 || !blocked(x, z, 1)) kit.who(flag(stripes[Math.abs(Math.round(x / 30)) % 5]!, 0xffffff, z > 0 ? 4.8 : 9), x, gy(x, z), z, 0);
        }
      }
      const px = spec.x0 + 50;
      if (span.lap >= 1 && fadeAt(px) > 0.2) {
        // Beyond: no spaceport here, so this stretch ends at its own launch pad.
        padAt(px, -190, 0.95, 0, false);
        kit.put(floodMast(), px - 50, gy(px - 50, -112), -112);
        kit.put(floodMast(), px + 60, gy(px + 60, -112), -112);
      } else {
        // Far behind the clear zone: dishes and masts frame the way to the spaceport.
        for (let i = 0; i < 2; i++) dishAt(spec.x0 + 30 + i * 60, -rng.range(170, 230), 3);
        trucksAlong(kit.count(2, 1), 142, 180);
      }
    }
    for (let i = 0; i < kit.count(2, 1); i++) {
      const x = rng.range(spec.x0, spec.x1);
      const z = -rng.range(260, 400);
      if (fadeAt(x) < 0.3) continue;
      kit.put(antennaMast(), x, gy(x, z), z, { scale: rng.range(1.1, 1.5) });
    }
    // A truck or two on their way along the taxi line.
    if (fadeAt(mx) > 0.6 && !blocked(mx, -36, 40) && scene !== 'hangars') {
      const items: Mover[] = [{ x: mx, y: gy(mx, -37), z: -37, rotY: 0, scale: 1.3, phase: rng.next(), kind: 'drive', speed: 7, range: 90 }];
      kit.movers((truckGeo ??= markShared(protoGeometry(truck(4), world, DOCK_X))), items);
    }
    // Crews and dogs on the grass between runway and apron, waving.
    for (let x = spec.x0 + 16; x < spec.x1 - 8; x += 40) {
      if (isWet(world, x) || waterDistance(world, x, 12) < 12 || blocked(x, -24, 6)) continue;
      const k = rng.int(0, 4);
      if (k < 2) crew(x, -24, 3, 5, 1.2);
      else if (k === 2) kit.put(windsock(), x, gy(x, -25), -25, { scale: 1.1 });
      else if (k === 3) kit.who(dog(rng.int(0, 3)), x, gy(x, -22), -22, 0.3, { scale: 1.3, jump: 1 });
      else kit.put(sign(), x, gy(x, -20), -20, { scale: 1.2 });
    }

    /* ── In front of the plane: grass, blue taxi lights, low signs, people behind a fence ── */
    for (let x = Math.ceil(spec.x0 / 25) * 25; x < spec.x1; x += 25) {
      if (isWet(world, x) || waterDistance(world, x, 20) < 20) continue;
      kit.light(x, gy(x, 20) + 0.4, 20, 1.6, 0x7fb4ff, 0, -1, 0.9);
      kit.solid.box(x, gy(x, 20), 20, 0.4, 0.4, 0.4, c1.setHex(0xc4cdf0));
    }
    for (let i = 0; i < kit.count(4, 2); i++) {
      const x = rng.range(spec.x0, spec.x1);
      const z = rng.range(22, 36);
      if (isWet(world, x) || waterDistance(world, x, 16) < 16) continue;
      kit.put(sign(), x, gy(x, z), z);
    }
    for (let x = spec.x0 + 2; x < spec.x1; x += 8) {
      if (isWet(world, x) || waterDistance(world, x, 10) < 10) continue;
      kit.solid.box(x, gy(x, 48) - 0.2, 48, 0.3, 1.7, 0.3, c1.setHex(0xfffaf2));
      kit.solid.box(x + 4, gy(x, 48) + 1.2, 48, 8, 0.25, 0.25, c1);
    }
    if (fadeAt(mx) > 0.5) {
      const x = mx + rng.range(-60, 60);
      if (!isWet(world, x) && waterDistance(world, x, 24) >= 24) {
        for (let i = 0; i < kit.count(9, 3); i++) kit.who(person(rng.int(0, 39), rng.pick(['cheer', 'wave', 'camera'] as Pose[]), 'summer'), x + rng.range(-14, 14), gy(x, 46), rng.range(44, 47), Math.PI + rng.range(-0.4, 0.4), { scale: 1.15, jump: 0.7 });
        kit.who(bunting(16), x - 8, gy(x, 48) + 3.4, 48.4, 0);
      }
    }

    if (dishes.length) {
      dishMat ??= toon({ side: THREE.DoubleSide });
      const inst = new THREE.InstancedMesh(dishGeometry(), dishMat, dishes.length);
      inst.name = 'dishes';
      const speeds = dishes.map(() => rng.range(0.15, 0.4) * (rng.chance(0.5) ? 1 : -1));
      const starts = dishes.map(() => rng.range(0, 6.3));
      const pos = dishes.map((m) => new THREE.Vector3().setFromMatrixPosition(m));
      const scl = dishes.map((m) => new THREE.Vector3().setFromMatrixScale(m));
      const q = new THREE.Quaternion();
      const m = new THREE.Matrix4();
      const up = new THREE.Vector3(0, 1, 0);
      const turn = (time: number): void => {
        for (let i = 0; i < dishes.length; i++) {
          q.setFromAxisAngle(up, starts[i]! + time * speeds[i]!);
          inst.setMatrixAt(i, m.compose(pos[i]!, q, scl[i]!));
        }
        inst.instanceMatrix.needsUpdate = true;
      };
      turn(0);
      inst.computeBoundingSphere();
      kit.group.add(inst);
      kit.anim((f) => turn(f.time));
    }
    return kit.finish();
  },
  update(chunk, frame) {
    kitUniforms.uTime.value = frame.time;
    runAnims(chunk, frame);
  },
  dispose: disposeChunk,
};
