/**
 * Spaceport zone (9 to 10 km, starry before dawn): the approach to the spaceport. The rocket
 * slides along a runway whose edge lights chase toward x = 10,000; behind it concrete aprons
 * with painted markings, hangars with glowing doors, parked service trucks, fuel tanks, turning
 * radar dishes, floodlight masts, a control tower and an assembly hall; far away launch gantries
 * with rockets on their pads and low hills, all sinking into the indigo haze.
 *
 * The big spaceport model (another package) stands at x = 10,000 behind the plane: on the way
 * there (lap 0) the last 150 m before it and after it stay clear behind the plane. In Beyond,
 * where it is missing, the last chunk gets its own launch pad so the region still ends on a high.
 */
import * as THREE from 'three';
import { DOCK_X } from '../../core/constants';
import type { Rng } from '../../core/math';
import { noise1, smoothstep } from '../../core/math';
import type { ChunkSpec, SceneryProvider } from '../contracts';
import { colorAt, mix, shade, toon } from '../style';
import { Kit, disposeChunk, runAnims } from './kitB/kit';
import { kitUniforms } from './kitB/lights';
import { peak } from './kitB/peaks';
import { antennaMast, assemblyHall, controlTower, dishGeometry, floodMast, hangar, launchPad, portColors, sphereTank, tank, truck, type PortColors } from './kitB/port';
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
    rows: [EDGE + 1, EDGE - 1, -EDGE + 1, -EDGE - 1, -30, -32, -60, -62, -200, -205, 40, 42],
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
      if (az < EDGE) out.copy(dark);
      else if (z < 0 && z > -205) {
        // Concrete apron in big slabs.
        const slab = (Math.floor(x / 24) + Math.floor(z / 24)) & 1;
        out.copy(ground).lerp(dark, slab ? 0.12 : 0.02);
      } else if (z > 0 && z < 42) out.copy(dark).lerp(ground, 0.35);
      else {
        // Scrub land in the dark: blue-violet with a touch of green.
        out.copy(dark).lerp(c3.setHex(0x2f5a6a), 0.12 + noise1(x / 40 + z / 60, 7) * 0.08);
        out.lerp(ground, smoothstep(-700, -2000, z) * 0.3);
      }
    },
  };
}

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
    const nc = portColors(kit, mx, 'near');
    const mc = portColors(kit, mx, 'mid');
    const fc = portColors(kit, mx, 'far');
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
        kit.solid.box(x, g - 0.05, z, 0.6, 0.32, 0.6, c3.setHex(nc.steel));
        kit.light(x, g + 0.45, z, 2.2 + near * 1.6, kit.col(x, 'lamp'), 0, -1, 0.75 + near * 0.4);
        kit.light(x, g + 0.5, z, 4 + near * 3, mix(kit.col(x, 'lamp'), 0xffffff, 0.6), 2.5, phase, 1);
      }
    }
    // Painted apron markings: a taxi line with dashes, parking boxes, hazard chevrons.
    for (let x = Math.ceil(spec.x0 / 12) * 12; x < spec.x1; x += 12) {
      if (isWet(world, x)) continue;
      kit.solid.rectY(x + 3, gy(x, -31) + 0.05, -31, 6, 0.5, yellow);
      kit.solid.rectY(x + 6, gy(x, -61) + 0.05, -61, 12, 0.35, paintW);
      // Blue taxiway lights along the taxi line.
      if (x % 36 === 0 && !blocked(x, -33)) kit.light(x, gy(x, -33) + 0.3, -33, 1.8, mix(kit.col(x, 'lamp'), 0x5f7fff, 0.6), 0, -1, 0.9);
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

    /* ── Far: low hills and launch gantries with rockets on their pads ── */
    const hill = {
      rockLit: new THREE.Color(mix(fc.wall, kit.col(mx, 'rim'), 0.18)),
      rockShade: new THREE.Color(shade(fc.wall, -0.15)),
      snowLit: new THREE.Color(mix(fc.wall, kit.col(mx, 'rim'), 0.25)),
      snowShade: new THREE.Color(shade(fc.wall, -0.05)),
      foot: new THREE.Color(kit.col(mx, 'haze')),
    };
    for (let i = 0; i < 3; i++) {
      const x = spec.x0 + (240 * (i + rng.range(0.1, 0.9))) / 3;
      const z = -rng.range(1500, 2100);
      const h = rng.range(90, 190) * (0.4 + 0.6 * fadeAt(x));
      peak(kit.solid, rng, x, gy(x, z) - 10, z, h * rng.range(2.4, 3.4), h, hill, { snow: 2, segments: 8, depth: 0.5 });
    }
    if (rng.chance(0.75) && fadeAt(mx) > 0.4) {
      const x = rng.range(spec.x0 + 30, spec.x1 - 30);
      const z = -rng.range(800, 1300);
      launchPad(kit, rng, x, gy(x, z), z, rng.range(1.3, 1.7), fc);
    }

    /* ── Middle: antenna masts with beacons, the odd building ── */
    for (let i = 0; i < kit.count(3, 1); i++) {
      const x = rng.range(spec.x0, spec.x1);
      const z = -rng.range(330, 600);
      if (fadeAt(x) < 0.3) continue;
      antennaMast(kit, x, gy(x, z), z, rng.range(30, 60), mc);
    }

    /* ── Near: the scene ── */
    const dishes: THREE.Matrix4[] = [];
    const dishAt = (x: number, z: number, s: number): void => {
      if (blocked(x, z, 8 * s)) return;
      const y = gy(x, z);
      kit.solid.box(x, y - 0.5, z, 6 * s, 1.2, 6 * s, c1.setHex(mc.wall), c2.setHex(mc.wallTop));
      dishes.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y + 0.6, z), new THREE.Quaternion(), new THREE.Vector3(s, s, s)));
    };
    const trucksAlong = (n: number, z0: number, z1: number): void => {
      for (let i = 0; i < n; i++) {
        const x = rng.range(spec.x0 + 8, spec.x1 - 8);
        const z = -rng.range(z0, z1);
        if (blocked(x, z, 6) || isWet(world, x) || fadeAt(x) < rng.next() * 0.8) continue;
        truck(kit, rng, x, gy(x, z), z, nc, rng.chance(0.7) ? 0 : rng.range(-0.6, 0.6));
      }
    };
    const masts = (n: number): void => {
      for (let i = 0; i < n; i++) {
        const x = spec.x0 + (240 * (i + 0.5)) / n + rng.range(-20, 20);
        const z = -rng.range(70, 110);
        if (blocked(x, z, 3) || fadeAt(x) < 0.3) continue;
        floodMast(kit, x, gy(x, z), z, rng.range(22, 30), nc, z + 26);
      }
    };

    if (scene === 'perimeter') {
      // A fence and a gatehouse, radar dishes and masts.
      const fz = -24;
      for (let x = spec.x0 + 2; x < spec.x1; x += 6) {
        if (isWet(world, x) || fadeAt(x) < 0.25) continue;
        kit.solid.box(x, gy(x, fz) - 0.2, fz, 0.35, 3, 0.35, c1.setHex(nc.steel));
        kit.solid.box(x + 3, gy(x, fz) + 2.3, fz, 6, 0.3, 0.3, c1);
        kit.solid.box(x + 3, gy(x, fz) + 1.2, fz, 6, 0.3, 0.3, c1);
      }
      for (let i = 0; i < 3; i++) dishAt(spec.x0 + 40 + i * 75 + rng.range(-10, 10), -rng.range(120, 200), rng.range(1.4, 2.2));
      for (let i = 0; i < 3; i++) {
        const x = rng.range(spec.x0 + 20, spec.x1 - 20);
        const z = -rng.range(60, 140);
        if (fadeAt(x) < 0.5) continue;
        antennaMast(kit, x, gy(x, z), z, rng.range(24, 40), nc);
      }
      const gx = mx + rng.range(-40, 40);
      if (fadeAt(gx) > 0.4) {
        kit.solid.roundBox(gx, gy(gx, -36) + 2, -36, 8, 4.4, 6, 0.4, nc.white, nc.wallTop);
        kit.lit.rectZ(gx, gy(gx, -36) + 2.4, -32.95, 6, 1.6, c1.setHex(nc.warm));
        kit.light(gx, gy(gx, -36) + 5, -33, 6, nc.warm, -4, -1, 0.5);
      }
      trucksAlong(kit.count(2, 1), 45, 70);
    } else if (scene === 'hangars') {
      const n = 3;
      for (let i = 0; i < n; i++) {
        const x = spec.x0 + 45 + i * 75 + rng.range(-6, 6);
        if (fadeAt(x) < 0.4) continue;
        const z = -rng.range(130, 150);
        hangar(kit, rng, x, gy(x, z), z, rng.range(40, 52), rng.range(40, 55), mc);
      }
      trucksAlong(kit.count(5, 3), 40, 90);
      masts(2);
      dishAt(spec.x1 - 20, -260, 2.5);
    } else if (scene === 'tower') {
      const tx = mx + rng.range(-40, 20);
      controlTower(kit, tx, gy(tx, -160), -160, mc);
      for (let i = 0; i < 2; i++) dishAt(tx + 60 + i * 40, -rng.range(110, 220), rng.range(1.6, 2.6));
      dishAt(tx - 70, -240, 3.2);
      for (let i = 0; i < 4; i++) {
        const x = spec.x0 + 20 + i * 18;
        if (fadeAt(x) > 0.5) sphereTank(kit, x, gy(x, -95), -95 - (i % 2) * 18, 5.5, nc);
      }
      trucksAlong(kit.count(3, 2), 40, 70);
      masts(2);
    } else if (scene === 'tanks') {
      for (let i = 0; i < 5; i++) {
        const x = spec.x0 + 30 + i * 30 + rng.range(-5, 5);
        const z = -rng.range(85, 150);
        if (fadeAt(x) < 0.4 || blocked(x, z, 10)) continue;
        tank(kit, x, gy(x, z), z, rng.range(7, 10), rng.range(18, 30), nc, i % 2 ? nc.orange : nc.yellow);
      }
      const ax = spec.x1 - 50;
      if (fadeAt(ax) > 0.5) assemblyHall(kit, rng, ax, gy(ax, -330), -330, mc);
      masts(3);
      trucksAlong(kit.count(3, 2), 40, 70);
    } else {
      // The approach: keep clear behind the plane, line the way with flags and light bars.
      for (let x = Math.ceil(spec.x0 / 30) * 30; x < spec.x1; x += 30) {
        for (const z of [-26, 24]) {
          if (z < 0 && blocked(x, z, 1) && x < dock) {
            // Only flat light bars inside the clear zone (under half a metre).
            kit.lit.rectY(x, gy(x, z) + 0.12, z, 12, 0.6, c1.setHex(kit.col(x, 'lamp')).multiplyScalar(0.7));
            kit.light(x, gy(x, z) + 0.4, z, 5, kit.col(x, 'lamp'), 2.5, (((-x / 300) % 1) + 1) % 1, 0.9);
            continue;
          }
          if (z > 0 || !blocked(x, z, 1)) flag(kit, rng, x, gy(x, z), z, nc, z > 0 ? 4.5 : 9);
        }
      }
      const px = spec.x0 + 50;
      if (span.lap >= 1 && fadeAt(px) > 0.2) {
        // Beyond: no spaceport here, so this stretch ends at its own launch pad.
        launchPad(kit, rng, px, gy(px, -230), -230, 0.8, mc);
        floodMast(kit, px - 50, gy(px - 50, -120), -120, 28, nc, -100);
        floodMast(kit, px + 60, gy(px + 60, -120), -120, 28, nc, -100);
      } else {
        // Far behind the clear zone: dishes and masts frame the way to the spaceport.
        for (let i = 0; i < 2; i++) dishAt(spec.x0 + 30 + i * 60, -rng.range(170, 230), 2.4);
        trucksAlong(kit.count(2, 1), 140, 180);
      }
    }

    /* ── In front of the plane: blue taxi lights, low signs, a low fence ── */
    for (let x = Math.ceil(spec.x0 / 25) * 25; x < spec.x1; x += 25) {
      if (isWet(world, x) || waterDistance(world, x, 20) < 20) continue;
      kit.light(x, gy(x, 41) + 0.4, 41, 1.6, mix(kit.col(x, 'lamp'), 0x6fa0ff, 0.5), 0, -1, 0.9);
      kit.solid.box(x, gy(x, 41), 41, 0.4, 0.4, 0.4, c1.setHex(nc.steel));
    }
    for (let i = 0; i < kit.count(4, 2); i++) {
      const x = rng.range(spec.x0, spec.x1);
      const z = rng.range(22, 36);
      if (isWet(world, x) || waterDistance(world, x, 16) < 16) continue;
      sign(kit, rng, x, gy(x, z), z, nc);
    }
    for (let x = spec.x0 + 2; x < spec.x1; x += 8) {
      if (isWet(world, x) || waterDistance(world, x, 10) < 10) continue;
      kit.solid.box(x, gy(x, 95) - 0.2, 95, 0.3, 2.2, 0.3, c1.setHex(nc.steel));
      kit.solid.box(x + 4, gy(x, 95) + 1.6, 95, 8, 0.3, 0.3, c1);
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

/** A pennant on a pole. */
function flag(kit: Kit, rng: Rng, x: number, y: number, z: number, c: PortColors, h: number): void {
  kit.solid.box(x, y - 0.2, z, 0.35, h, 0.35, c1.setHex(c.steel));
  const col = rng.chance(0.5) ? c.orange : c.white;
  const f = c2.setHex(col);
  kit.solid.tri(x, y + h - 0.2, z, x + 3.2, y + h - 1.1, z, x, y + h - 2.2, z, 0, 0, 1, f);
  kit.solid.tri(x, y + h - 0.2, z, x, y + h - 2.2, z, x + 3.2, y + h - 1.1, z, 0, 0, -1, f);
  kit.light(x, y + h + 0.2, z, 1.4, c.beacon, 2.2, rng.next());
}

/** A low taxiway sign: a yellow board with dark bars. */
function sign(kit: Kit, rng: Rng, x: number, y: number, z: number, c: PortColors): void {
  kit.solid.box(x, y, z, 3.4, 1.6, 0.5, c1.setHex(c.dark));
  kit.lit.rectZ(x, y + 1, z + 0.27, 3, 1.1, c2.setHex(c.yellow).multiplyScalar(0.8));
  kit.solid.rectZ(x - 0.4 + rng.range(-0.3, 0.3), y + 1, z + 0.3, 1.2, 0.35, c3.setHex(c.dark));
}
