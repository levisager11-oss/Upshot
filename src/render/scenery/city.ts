/**
 * Night city (7 to 9 km, night with a big moon). The rocket slides along a lamp-lit boulevard;
 * behind it an elevated railway with trains gliding by, then a river full of reflected lights,
 * then a skyline in layers: towers with thousands of warm and cool windows, neon signs and
 * blinking roof beacons, sinking into the blue haze. In front: a park strip with little trees
 * strung with lights, a side street with parked cars.
 *
 * Chunks are scenes in a fixed order: old town with a clock tower, a neon strip, the Ferris
 * wheel, downtown, the suspension bridge over the harbour bay, the radio mast.
 */
import * as THREE from 'three';
import { noise1, smoothstep } from '../../core/math';
import type { ChunkSpec, SceneryProvider } from '../contracts';
import type { World } from '../../core/contracts';
import type { Rng } from '../../core/math';
import { colorAt, donut, mix, paintLit, place, shade, toon } from '../style';
import { Batch } from './kitB/batch';
import { Kit, disposeChunk, markShared, pointScaleHook, runAnims } from './kitB/kit';
import { kitUniforms, lightsMaterial } from './kitB/lights';
import { WATER_BED, WATER_Y, borderFade, buildGround, buildWater, groundAt, isWet, waterDistance, wetRuns, type GroundStyle, type WaterArea } from './kitB/terrain';
import { cityColors, neon, streetLamp, strut, tower, waterTank, type CityColors, type NeonShape } from './kitB/urban';

type Scene = 'oldtown' | 'neon' | 'wheel' | 'downtown' | 'bridge' | 'radio';
const ORDER: Scene[] = ['oldtown', 'neon', 'wheel', 'downtown', 'bridge', 'neon', 'radio', 'downtown'];

/** The river behind the railway: banks (z). */
const BANK_NEAR = -60;
const BANK_FAR = -128;
/** The elevated railway. */
const RAIL_Z = -36;
const DECK_Y = 13;
/** Height of the rails: above the smoothed ground (a pure function of x). */
function railY(world: World, x: number): number {
  const g = (k: number): number => Math.max(0, world.groundHeight(k));
  return DECK_Y + (g(x - 160) + g(x - 80) + g(x) + g(x + 80) + g(x + 160)) / 5;
}

const c1 = new THREE.Color();
const c2 = new THREE.Color();
const c3 = new THREE.Color();

function sceneAt(world: World, x: number): { scene: Scene; x0: number } {
  const span = world.regionAt(x);
  const x0 = Math.floor(x / 240) * 240;
  const local = Math.floor((x0 + 120 - span.start) / 240);
  return { scene: ORDER[(((local + span.lap * 2) % ORDER.length) + ORDER.length) % ORDER.length]!, x0 };
}

/** The harbour bay of a bridge chunk (a pure function of x, so ground and water agree). */
function bayAt(world: World, x: number): { x0: number; x1: number } | null {
  const { scene, x0 } = sceneAt(world, x);
  if (scene !== 'bridge' || world.regionAt(x0 + 120).id !== 'city') return null;
  return { x0: x0 + 72, x1: x0 + 172 };
}

/** Is the river here? (Not too close to the region's ends: it fades into the neighbours.) */
function riverHere(world: World, x: number): boolean {
  return world.regionAt(x).id === 'city' && borderFade(world, x) > 0.35;
}

function groundStyle(spec: ChunkSpec): GroundStyle {
  const world = spec.world;
  return {
    step: 8,
    rows: [12, 10, -10, -12, -22, -30, BANK_NEAR + 2, BANK_NEAR, BANK_NEAR - 1.5, BANK_FAR + 1.5, BANK_FAR, BANK_FAR - 2, -135, -160, -420, -423, 60, 63, 78, 81],
    shape(x, z, base) {
      let h = base;
      // Harbour basins where the world has water at the play plane.
      if (isWet(world, x)) h = z > BANK_NEAR ? WATER_BED : base;
      else if (base < 0.6 && waterDistance(world, x, 8) < 8) h = 0.6;
      // The river (and its bay).
      if (riverHere(world, x) || isWet(world, x)) {
        if (z < BANK_NEAR && z > BANK_FAR) h = WATER_BED - 1;
        const bay = bayAt(world, x);
        if (bay && x > bay.x0 && x < bay.x1 && z <= BANK_FAR + 2 && z > -421) h = WATER_BED - 1;
      }
      // Land must stand clear of the water surface near it.
      if (h > WATER_BED && h < 0.6 && !isWet(world, x)) h = Math.max(h, 0.6);
      return h;
    },
    paint(x, z, y, _n, out) {
      const asphalt = c1.setHex(colAt(spec, x, 'groundDark'));
      const pave = c2.setHex(colAt(spec, x, 'groundAccent'));
      const az = Math.abs(z);
      if (y < -0.5) {
        out.setHex(colAt(spec, x, 'waterDeep'));
        return;
      }
      if (az <= 10) out.copy(asphalt);
      else if (az <= 12.5) out.copy(pave).multiplyScalar(0.85);
      else if (z < 0 && z > -30) out.copy(asphalt).lerp(pave, 0.15);
      else if (z <= -30 && z > BANK_NEAR - 1) out.copy(pave).lerp(asphalt, 0.45);
      else if (z > 60 && z < 81) out.copy(asphalt);
      else if (z > 0) {
        // The park: dark lawn with paths.
        out.setHex(colAt(spec, x, 'ground'));
        out.lerp(c3.setHex(0x2f6a6a), 0.25 + noise1(x / 31 + z / 47, 5) * 0.08);
      } else out.copy(pave).lerp(asphalt, 0.6);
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
    v = colorFor(spec.world, xi * 10, key);
    colCache.set(k, v);
  }
  return v;
}
const tmpC = new THREE.Color();
function colorFor(world: World, x: number, key: Parameters<Kit['col']>[1]): number {
  return colorAt(world, x, key, tmpC).getHex();
}

/* ───────────── Shared models (made once) ───────────── */

let carGeo: THREE.BufferGeometry | null = null;
let carLitGeo: THREE.BufferGeometry | null = null;

/** A rounded train car, 22 m long, origin at the middle of its floor. */
function trainCar(): { body: THREE.BufferGeometry; lit: THREE.BufferGeometry } {
  if (carGeo && carLitGeo) return { body: carGeo, lit: carLitGeo };
  const b = new Batch();
  b.roundBox(0, 2.1, 0, 21.4, 3.8, 3.4, 0.9, 0xc9d3ff, 0xe9eeff);
  b.roundBox(0, 0.45, 0, 20.6, 0.7, 3.0, 0.25, 0x3a4278);
  b.roundBox(0, 2.7, 0, 21.5, 0.5, 3.5, 0.2, 0xff7f6a);
  carGeo = markShared(b.build());
  const w = new Batch();
  const glass = new THREE.Color(0xfff0c8);
  for (let i = 0; i < 6; i++) {
    const x = -8.4 + i * 3.36;
    w.rectZ(x, 2.0, 1.73, 2.4, 1.3, glass);
    w.rectZ(x, 2.0, -1.73, 2.4, 1.3, glass, -1);
  }
  w.rectX(-10.75, 2.0, 0, 1.8, 1.3, glass, -1);
  carLitGeo = markShared(w.build());
  return { body: carGeo, lit: carLitGeo };
}

let wheelGeo: THREE.BufferGeometry | null = null;
let gondolaGeo: THREE.BufferGeometry | null = null;
const WHEEL_R = 30;
const GONDOLAS = 16;

/** The Ferris wheel's turning part: rim, spokes and hub (in its own frame, axis along z). */
function wheel(): THREE.BufferGeometry {
  if (wheelGeo) return wheelGeo;
  const parts: THREE.BufferGeometry[] = [];
  const rim = 0xe9eeff;
  for (const z of [-1.6, 1.6]) parts.push(paintLit(place(donut(WHEEL_R, 0.45, 40, 5), { at: [0, 0, z] }), rim));
  parts.push(paintLit(place(donut(WHEEL_R * 0.55, 0.3, 28, 4), { at: [0, 0, 1.6] }), 0xff8fd0));
  for (let i = 0; i < GONDOLAS; i++) {
    const a = (i / GONDOLAS) * Math.PI * 2;
    for (const z of [-1.6, 1.6]) {
      const g = new THREE.CylinderGeometry(0.2, 0.2, WHEEL_R, 4, 1, true);
      g.translate(0, WHEEL_R / 2, 0);
      g.rotateZ(a);
      g.translate(0, 0, z);
      parts.push(paintLit(g, 0xc9d3ff));
    }
  }
  parts.push(paintLit(place(new THREE.CylinderGeometry(1.6, 1.6, 4.6, 12).rotateX(Math.PI / 2), {}), 0x7f8fd0));
  const b = new Batch();
  for (const p of parts) b.geo(p);
  wheelGeo = markShared(b.build());
  return wheelGeo;
}

function gondola(): THREE.BufferGeometry {
  if (gondolaGeo) return gondolaGeo;
  const b = new Batch();
  const body = new THREE.Color(0x7fe0ff);
  const roof = new THREE.Color(0xc9f4ff);
  b.box(0, -3.6, 0, 2.6, 2.4, 2.4, body, roof, new THREE.Color(0x9fe9ff));
  b.box(0, -1.25, 0, 3.0, 0.5, 2.8, roof, roof, roof);
  b.box(0, -1.2, 0, 0.35, 1.2, 0.35, roof, roof, roof);
  gondolaGeo = markShared(b.build());
  return gondolaGeo;
}

/* ───────────── The provider ───────────── */

export const city: SceneryProvider = {
  region: 'city',
  build(spec) {
    const kit = new Kit(spec);
    const { rng, world } = spec;
    const style = groundStyle(spec);
    const gy = (x: number, z: number): number => groundAt(world, style, x, z);
    const fadeAt = (x: number): number => borderFade(world, x);
    const { scene } = sceneAt(world, spec.x0 + 120);
    const mx = (spec.x0 + spec.x1) / 2;
    const near = cityColors(kit, mx, 'near');
    const midC = cityColors(kit, mx, 'mid');
    const farC = cityColors(kit, mx, 'far');
    const postCol = shade(kit.col(mx, 'near'), 0.15);

    buildGround(kit, style);

    /* ── Water: the river, the bay, harbour basins ── */
    const areas: WaterArea[] = [];
    let rx0: number | null = null;
    for (let x = spec.x0; x <= spec.x1; x += 6) {
      const on = riverHere(world, x) || isWet(world, x);
      if (on && rx0 === null) rx0 = x;
      if ((!on || x >= spec.x1) && rx0 !== null) {
        areas.push({ x0: rx0, x1: Math.min(spec.x1, x), zNear: BANK_NEAR - 0.5, zFar: BANK_FAR + 0.5 });
        rx0 = null;
      }
    }
    const bay = bayAt(world, mx);
    if (bay && riverHere(world, mx)) areas.push({ x0: bay.x0, x1: bay.x1, zNear: BANK_FAR + 0.6, zFar: -421 });
    for (const r of wetRuns(world, spec.x0, spec.x1, 6)) {
      const a = { x0: Math.max(spec.x0, r.x0), x1: Math.min(spec.x1, r.x1), zNear: 430, zFar: BANK_NEAR - 0.5 };
      if (a.x1 > a.x0) areas.push(a);
    }
    buildWater(kit, areas, (x, z, out) => {
      out.setHex(kit.col(x, 'water'));
      out.lerp(c1.setHex(kit.col(x, 'waterDeep')), smoothstep(BANK_NEAR - 4, BANK_NEAR - 30, z) * smoothstep(BANK_FAR + 4, BANK_FAR + 30, z) * 0.7);
    });
    const riverOn = (x: number): boolean => riverHere(world, x) || isWet(world, x);

    /* ── Embankments: stone walls with a railing and lamps, reflections on the water ── */
    const stone = c1.setHex(shade(kit.col(mx, 'groundAccent'), -0.15)).clone();
    const stoneTop = c2.setHex(kit.col(mx, 'groundAccent')).clone();
    for (let x = spec.x0; x < spec.x1; x += 24) {
      const xm = x + 12;
      if (!riverOn(xm) || isWet(world, xm)) continue;
      for (const bz of [BANK_NEAR, BANK_FAR]) {
        const g = gy(xm, bz === BANK_NEAR ? BANK_NEAR + 3 : BANK_FAR - 3);
        if (bay && bz === BANK_FAR && xm > bay.x0 - 4 && xm < bay.x1 + 4) continue;
        kit.solid.box(xm, WATER_Y - 2, bz, 24, g - WATER_Y + 2.9, 1.6, stone, stoneTop, stone);
      }
    }
    // Where the river starts or ends (toward the region's borders): a quay wall closes it.
    for (let x = spec.x0; x < spec.x1; x += 6) {
      if (riverOn(x) === riverOn(x + 6)) continue;
      const ex = riverOn(x) ? x + 6 : x;
      const g = gy(ex, BANK_NEAR + 3);
      kit.solid.box(ex, WATER_Y - 2, (BANK_NEAR + BANK_FAR) / 2, 2.4, g - WATER_Y + 2.9, BANK_NEAR - BANK_FAR + 1.6, stone, stoneTop, stone);
      for (const z of [BANK_NEAR - 12, (BANK_NEAR + BANK_FAR) / 2, BANK_FAR + 12]) streetLamp(kit, ex + (riverOn(x) ? 2 : -2), g, z, 6.5, 0, near, postCol);
    }
    for (let x = spec.x0 + 9; x < spec.x1; x += 30) {
      if (!riverOn(x) || isWet(world, x) || fadeAt(x) < 0.4) continue;
      const g = gy(x, BANK_NEAR + 3);
      streetLamp(kit, x, g, BANK_NEAR + 2.5, 6.5, -1, near, postCol);
      // Its reflection: a long wobbly streak on the water toward the camera... seen from the
      // camera the streak runs away from it, across the river.
      kit.spill.pool(x, WATER_Y + 0.05, BANK_NEAR - 18, 3.2, c3.setHex(shade(near.warm, -0.2)).multiplyScalar(0.55), 0.5, 5.5);
      const gf = gy(x + 15, BANK_FAR - 3);
      if (!(bay && x + 15 > bay.x0 - 6 && x + 15 < bay.x1 + 6)) {
        streetLamp(kit, x + 15, gf, BANK_FAR - 2.5, 6.5, 1, near, postCol);
        kit.spill.pool(x + 15, WATER_Y + 0.05, BANK_FAR + 20, 3, c3.setHex(shade(near.warm, -0.2)).multiplyScalar(0.45), 0.5, 5);
      }
    }

    /* ── The boulevard: lane markings, lamps both sides, pools of light ── */
    const mark = c1.setHex(mix(kit.col(mx, 'groundAccent'), 0xffffff, 0.35)).clone();
    for (let x = spec.x0 + 2; x < spec.x1; x += 9) {
      if (isWet(world, x) || isWet(world, x + 5)) continue;
      const g = gy(x + 2.5, 0);
      kit.solid.rectY(x + 2.5, g + 0.04, 0, 5, 0.4, mark);
    }
    for (let x = spec.x0 + 6; x < spec.x1; x += 24) {
      if (isWet(world, x)) continue;
      const g = gy(x, -16);
      streetLamp(kit, x, g, -16.5, 8, 1, near, postCol);
      kit.spill.pool(x, gy(x, -12) + 0.06, -12.5, 6.5, c3.setHex(near.warm).multiplyScalar(0.11));
      if (fadeAt(x) > 0.3 && rng.chance(0.6)) {
        const xf = x + 12;
        if (!isWet(world, xf) && waterDistance(world, xf, 12) >= 12) {
          streetLamp(kit, xf, gy(xf, 16), 16.5, 5.2, -1, near, postCol);
          kit.spill.pool(xf, gy(xf, 13) + 0.06, 14, 5.5, c3.setHex(near.warm).multiplyScalar(0.1));
        }
      }
    }

    /* ── The elevated railway ── */
    const span = spec.span;
    const railStart = span.start + 140;
    const railEnd = span.end - 140;
    const deckC = c1.setHex(mix(kit.col(mx, 'mid'), kit.col(mx, 'groundAccent'), 0.5)).clone();
    const deckTop = c2.setHex(kit.col(mx, 'groundAccent')).clone();
    const deckFront = c3.setHex(shade(deckC.getHex(), 0.08)).clone();
    for (let x = Math.ceil(spec.x0 / 30) * 30; x < spec.x1; x += 30) {
      if (x < railStart || x > railEnd) continue;
      const g = gy(x, RAIL_Z) - 0.5;
      const top = railY(world, x) - 2.4;
      kit.solid.roundBox(x, (g + top) / 2, RAIL_Z, 2.2, top - g, 2.2, 0.4, deckC.getHex());
    }
    {
      const a = Math.max(spec.x0, railStart);
      const b = Math.min(spec.x1, railEnd);
      for (let s0 = a; s0 < b; s0 += 30) {
        const s1 = Math.min(b, s0 + 30);
        const y = railY(world, (s0 + s1) / 2);
        const cx = (s0 + s1) / 2;
        kit.solid.box(cx, y - 1.6, RAIL_Z, s1 - s0 + 0.2, 1.8, 7, deckC, deckTop, deckFront);
        kit.solid.box(cx, y + 0.2, RAIL_Z + 3.4, s1 - s0 + 0.2, 0.6, 0.35, deckTop, deckTop, deckTop);
        kit.solid.box(cx, y + 0.2, RAIL_Z - 3.4, s1 - s0 + 0.2, 0.6, 0.35, deckTop, deckTop, deckTop);
        // Little lights under the deck edge.
        for (let x = s0 + 5; x < s1; x += 10) kit.light(x, y - 1.8, RAIL_Z + 3.6, 1.6, near.cool, 0, -1, 0.6);
      }
      // End stations where the line starts and stops.
      for (const sx of [railStart, railEnd]) {
        if (sx < spec.x0 || sx >= spec.x1) continue;
        const dir = sx === railStart ? 1 : -1;
        const cx = sx + dir * 10;
        const ry = railY(world, cx);
        kit.solid.box(cx, ry - 2, RAIL_Z, 34, 9, 12, deckC, deckTop, deckFront);
        kit.solid.box(cx, ry + 7, RAIL_Z, 37, 1.2, 14, deckTop, deckTop, deckTop);
        kit.lit.rectZ(cx, ry + 2.4, RAIL_Z + 6.05, 30, 3, c1.setHex(near.warm));
        neon(kit, cx, ry + 11.5, RAIL_Z + 6.2, 3.2, near.cool, 'arrow', true);
        for (let k = -1; k <= 1; k += 2) {
          const px = cx + k * 14;
          const pg = gy(px, RAIL_Z) - 0.5;
          kit.solid.box(px, pg, RAIL_Z, 3, ry - 2 - pg, 3, deckC);
        }
      }
    }
    // Trains: a shared timetable along the whole line, so cars glide seamlessly across chunks.
    if (railEnd > spec.x0 && railStart < spec.x1) {
      const car = trainCar();
      const bodies = new THREE.InstancedMesh(car.body, toon(), 8);
      const lits = new THREE.InstancedMesh(car.lit, toonGlow(), 8);
      bodies.name = 'train';
      lits.name = 'train-lit';
      bodies.frustumCulled = lits.frustumCulled = false;
      bodies.count = lits.count = 0;
      const m = new THREE.Matrix4();
      const len = railEnd - railStart;
      const placeTrains = (time: number): void => {
        let n = 0;
        for (let k = 0; k < 2; k++) {
          // Each train runs one way along the line and starts over from the station.
          const head = ((time * 24 + k * len * 0.5 + span.start * 0.37) % (len + 120)) - 60;
          const dir = k === 0 ? 1 : -1;
          for (let i = 0; i < 4; i++) {
            const s = head - i * 22.6;
            if (s < 8 || s > len - 8) continue;
            const x = dir > 0 ? railStart + s : railEnd - s;
            if (x < spec.x0 || x >= spec.x1) continue;
            m.makeTranslation(x, railY(world, x) + 0.5, RAIL_Z + (k === 0 ? 1.8 : -1.8));
            bodies.setMatrixAt(n, m);
            lits.setMatrixAt(n, m);
            n++;
          }
        }
        bodies.count = lits.count = n;
        bodies.instanceMatrix.needsUpdate = lits.instanceMatrix.needsUpdate = true;
      };
      placeTrains(0);
      kit.group.add(bodies, lits);
      kit.anim((f) => placeTrains(f.time));
    }

    /* ── Far skyline: tall towers sinking into the haze, beacons blinking ── */
    const nFar = kit.count(9, 5);
    for (let i = 0; i < nFar; i++) {
      const x = spec.x0 + (240 * (i + rng.range(0, 1))) / nFar;
      const z = -rng.range(700, 1500);
      const f = 0.3 + 0.7 * fadeAt(x);
      const depth = (-z - 700) / 800;
      const h = rng.range(70, 230) * (1 + depth * 0.5) * f * (scene === 'downtown' ? 1.25 : 1);
      tower(kit, rng, x, gy(x, z), z, rng.range(30, 60), rng.range(30, 50), h, farC, { lit: 0.26, dim: 0.55 + depth * 0.35, pitch: 6.5, floor: 8.5, setbacks: rng.int(0, 2), crown: rng.chance(0.5) ? 'antenna' : rng.chance(0.4) ? 'band' : 'none', sides: false });
    }

    /* ── Middle: across the river, the city proper ── */
    const midTowers = (count: number, zMin: number, zMax: number, hMin: number, hMax: number): void => {
      for (let i = 0; i < count; i++) {
        const x = spec.x0 + (240 * (i + rng.range(0.1, 0.9))) / count;
        const z = -rng.range(zMin, zMax);
        if (bay && x > bay.x0 - 25 && x < bay.x1 + 25 && z > -440) continue;
        if (rng.next() > fadeAt(x) + 0.25) continue;
        const f = 0.35 + 0.65 * fadeAt(x);
        const h = rng.range(hMin, hMax) * f;
        const w = rng.range(18, 34);
        const d = rng.range(16, 28);
        const top = tower(kit, rng, x, gy(x, z), z, w, d, h, midC, { lit: rng.range(0.35, 0.5), dim: (-z - 150) / 900, pitch: z < -330 ? 4.4 : 3.4, floor: z < -330 ? 5 : 3.8, setbacks: h > 70 ? rng.int(0, 2) : 0, crown: h > 90 ? rng.pick(['spire', 'band', 'antenna'] as const) : 'none' });
        if (h < 70 && rng.chance(0.5)) waterTank(kit, x + rng.range(-w, w) * 0.25, top, z + rng.range(-d, d) * 0.2, midC);
        if (rng.chance(0.25 * fadeAt(x))) neon(kit, x, top + 5, z + d * 0.3, rng.range(4, 7), rng.pick([near.pink, near.cool, near.coral, near.warm]), rng.pick(['star', 'heart', 'moon', 'frame'] as NeonShape[]), true);
        // Roof lights.
        if (rng.chance(0.5)) kit.light(x - w * 0.4, top + 0.6, z + d * 0.4, 2.4, near.beacon, rng.range(1.6, 3));
      }
    };
    if (scene === 'downtown') {
      midTowers(kit.count(7, 4), 170, 330, 90, 220);
      midTowers(kit.count(6, 3), 360, 560, 120, 260);
    } else if (scene === 'oldtown') {
      midTowers(kit.count(9, 5), 150, 260, 14, 34);
      midTowers(kit.count(5, 3), 330, 560, 50, 120);
    } else {
      midTowers(kit.count(6, 3), 160, 300, 25, 90);
      midTowers(kit.count(5, 3), 340, 600, 60, 170);
    }

    /* ── The scene's landmark ── */
    if (scene === 'oldtown') clockTower(kit, rng, mx + rng.range(-40, 40), -175, gy, near);
    if (scene === 'neon') neonStrip(kit, rng, gy, near, midC);
    if (scene === 'wheel') ferrisWheel(kit, mx + rng.range(-30, 30), -165, gy, near);
    if (scene === 'bridge' && bay) suspensionBridge(kit, bay, gy, near, midC);
    if (scene === 'radio') radioMast(kit, rng, mx + rng.range(-50, 50), -430, gy, near);

    /* ── In front: the park with little light-strung trees, benches, parked cars ── */
    const treeCol = shade(mix(kit.col(mx, 'propB'), kit.col(mx, 'near'), 0.7), -0.1);
    for (let i = 0; i < kit.count(9, 4); i++) {
      const x = rng.range(spec.x0 + 3, spec.x1 - 3);
      const z = rng.range(24, 56);
      if (isWet(world, x) || waterDistance(world, x, 16) < 16 || fadeAt(x) < rng.next() * 0.5) continue;
      parkTree(kit, rng, x, gy(x, z), z, treeCol, near);
    }
    for (let x = spec.x0 + rng.range(4, 20); x < spec.x1 - 5; x += rng.range(12, 34)) {
      if (isWet(world, x) || waterDistance(world, x, 12) < 12) continue;
      parkedCar(kit, rng, x, gy(x, 74), 74, near);
    }
    for (let x = spec.x0 + 5; x < spec.x1; x += 40) {
      if (isWet(world, x) || waterDistance(world, x, 12) < 12) continue;
      streetLamp(kit, x, gy(x, 64), 64, 5.0, 1, near, postCol);
      kit.spill.pool(x, gy(x, 66) + 0.06, 67, 6, c3.setHex(near.warm).multiplyScalar(0.1));
    }
    // Beyond the side street: low walls and hedges, sparse.
    for (let i = 0; i < kit.count(6, 2); i++) {
      const x = rng.range(spec.x0, spec.x1);
      const z = rng.range(95, 300);
      if (isWet(world, x)) continue;
      kit.solid.box(x, gy(x, z) - 0.3, z, rng.range(8, 20), 1.4, 2, c1.setHex(treeCol), c2.setHex(shade(treeCol, 0.15)));
    }

    return kit.finish();
  },
  update(chunk, frame) {
    kitUniforms.uTime.value = frame.time;
    runAnims(chunk, frame);
  },
  dispose: disposeChunk,
};

let glowMat: THREE.Material | null = null;
function toonGlow(): THREE.Material {
  glowMat ??= new THREE.MeshBasicMaterial({ color: new THREE.Color(1.2, 1.1, 0.85), fog: false, toneMapped: false });
  return glowMat;
}

/* ───────────── Landmarks ───────────── */

function clockTower(kit: Kit, rng: Rng, x: number, z: number, gy: (x: number, z: number) => number, c: CityColors): void {
  const y = gy(x, z);
  const wall = mix(c.wall, c.coral, 0.25);
  kit.solid.roundBox(x, y + 30, z, 12, 62, 12, 0.6, wall, mix(wall, c.wallTop, 0.5));
  kit.solid.roundBox(x, y + 64, z, 14, 6, 14, 0.5, mix(wall, c.wallTop, 0.3));
  // Clock faces (front and side), glowing like old glass.
  const face = c1.setHex(mix(c.warm, 0xffffff, 0.35));
  const hand = c2.setHex(c.wall);
  kit.lit.discZ(x, y + 64, z + 7.05, 4.6, face, 16);
  kit.solid.box(x, y + 64, z + 7.15, 0.5, 3.6, 0.2, hand);
  kit.solid.box(x + 1.1, y + 64, z + 7.15, 2.6, 0.5, 0.2, hand);
  kit.lit.rectX(x - 7.05, y + 64, z, 7.4, 7.4, face, -1);
  kit.solid.box(x - 7.15, y + 64, z, 0.2, 3.4, 0.5, hand);
  // Roof: a copper pyramid with a lantern on top.
  const roof = new THREE.ConeGeometry(10.5, 14, 4).rotateY(Math.PI / 4).translate(x, y + 67 + 7, z);
  kit.add(paintLit(roof, mix(c.cool, c.wall, 0.55)));
  kit.light(x, y + 82, z, 6, c.warm, -4, -1, 0.8);
  for (let i = 0; i < 6; i++) kit.lit.rectZ(x, y + 8 + i * 8.5, z + 6.05, 2, 3.5, c3.setHex(c.warm).multiplyScalar(rng.range(0.6, 1)));
  kit.light(x, y + 64, z + 9, 16, c.warm, -6, -1, 0.35);
}

function neonStrip(kit: Kit, rng: Rng, gy: (x: number, z: number) => number, c: CityColors, mid: CityColors): void {
  // A row of shops on the near embankment, each with a big sign.
  const shapes: NeonShape[] = ['rocket', 'star', 'heart', 'cup', 'arrow', 'moon', 'frame', 'bars'];
  const colors = [c.pink, c.cool, c.coral, c.warm];
  let x = kit.x0 + 10;
  while (x < kit.x1 - 14) {
    const w = rng.range(14, 24);
    if (borderFade(kit.spec.world, x) < 0.5 || isWet(kit.spec.world, x)) { x += w; continue; }
    const z = -50;
    const g = gy(x + w / 2, z);
    const h = rng.range(10, 22);
    const top = tower(kit, rng, x + w / 2, g, z, w - 1.5, 12, h, mid, { lit: 0.55, floor: 4, pitch: 3, sides: true });
    // Shop front: a lit window band and an awning.
    kit.lit.rectZ(x + w / 2, g + 2.2, z + 6.1, w - 4, 2.6, c1.setHex(mix(c.warm, 0xffffff, 0.2)));
    kit.solid.box(x + w / 2, g + 3.8, z + 7, w - 2, 0.5, 2.4, c2.setHex(rng.pick(colors)), c2);
    const col = rng.pick(colors);
    neon(kit, x + w / 2, top + 4.5, z + 2, rng.range(4.5, 6.5), col, rng.pick(shapes), true);
    // Its glow on the river.
    kit.spill.pool(x + w / 2, WATER_Y + 0.06, BANK_NEAR - 26, 4, c3.setHex(col).multiplyScalar(0.5), 0.7, 5);
    x += w + rng.range(2, 8);
  }
}

function ferrisWheel(kit: Kit, x: number, z: number, gy: (x: number, z: number) => number, c: CityColors): void {
  const y = gy(x, z);
  const hubY = y + WHEEL_R + 6;
  const leg = 0x9fa9e0;
  // A-frame legs on both sides of the wheel.
  for (const dz of [-4, 4]) {
    strut(kit, new THREE.Vector3(x - 14, y - 1, z + dz), new THREE.Vector3(x, hubY, z + dz * 0.5), 0.8, leg, 6);
    strut(kit, new THREE.Vector3(x + 14, y - 1, z + dz), new THREE.Vector3(x, hubY, z + dz * 0.5), 0.8, leg, 6);
  }
  kit.solid.roundBox(x, y + 1.5, z, 22, 3, 12, 0.6, mix(c.wall, c.coral, 0.3), c.wallTop);
  kit.lit.rectZ(x, y + 1.5, z + 6.05, 16, 1.4, c1.setHex(c.pink));
  const turning = new THREE.Group();
  turning.position.set(x, hubY, z);
  turning.name = 'wheel';
  const rim = new THREE.Mesh(wheel(), toon());
  turning.add(rim);
  // Lights on the rim and on the spokes (they turn with it).
  const pos: number[] = [];
  const col: number[] = [];
  const size: number[] = [];
  const blink: number[] = [];
  const cols = [c.pink, c.cool, c.warm];
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    pos.push(Math.cos(a) * WHEEL_R, Math.sin(a) * WHEEL_R, 2.2);
    c1.setHex(cols[i % 3]!);
    col.push(c1.r, c1.g, c1.b);
    size.push(3.2);
    blink.push(-2.5, i / 48);
  }
  for (let i = 0; i < GONDOLAS; i++) {
    const a = (i / GONDOLAS) * Math.PI * 2;
    for (let k = 1; k <= 4; k++) {
      pos.push(Math.cos(a) * WHEEL_R * (k / 5), Math.sin(a) * WHEEL_R * (k / 5), 2.2);
      c1.setHex(c.warm);
      col.push(c1.r, c1.g, c1.b);
      size.push(2);
      blink.push(-1.6, k * 0.2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('size', new THREE.Float32BufferAttribute(size, 1));
  g.setAttribute('blink', new THREE.Float32BufferAttribute(blink, 2));
  g.computeBoundingSphere();
  const pts = new THREE.Points(g, lightsMaterial());
  pts.renderOrder = 6;
  pts.onBeforeRender = pointScaleHook;
  turning.add(pts);
  kit.group.add(turning);
  const gondolas = new THREE.InstancedMesh(gondola(), toon(), GONDOLAS);
  gondolas.name = 'gondolas';
  gondolas.frustumCulled = false;
  kit.group.add(gondolas);
  const m = new THREE.Matrix4();
  const spin = (time: number): void => {
    const a0 = time * 0.06;
    turning.rotation.z = a0;
    for (let i = 0; i < GONDOLAS; i++) {
      const a = a0 + (i / GONDOLAS) * Math.PI * 2;
      m.makeTranslation(x + Math.cos(a) * WHEEL_R, hubY + Math.sin(a) * WHEEL_R, z);
      gondolas.setMatrixAt(i, m);
    }
    gondolas.instanceMatrix.needsUpdate = true;
  };
  spin(0);
  kit.anim((f) => spin(f.time));
  kit.light(x, hubY, z + 3, 9, c.pink, -4, -1, 0.6);
  // The wheel's colours on the river.
  kit.spill.pool(x, WATER_Y + 0.06, BANK_NEAR - 30, 9, c3.setHex(c.pink).multiplyScalar(0.35), 1.4, 3);
}


function suspensionBridge(kit: Kit, bay: { x0: number; x1: number }, gy: (x: number, z: number) => number, c: CityColors, mid: CityColors): void {
  const z = -270;
  const deckY = 22;
  const xa = bay.x0 - 70;
  const xb = bay.x1 + 70;
  const ta = bay.x0 - 8;
  const tb = bay.x1 + 8;
  const towerH = 78;
  const steel = mix(c.cool, c.wall, 0.45);
  const steelTop = mix(c.cool, 0xffffff, 0.2);
  // Deck with a lit edge.
  kit.solid.box((xa + xb) / 2, deckY - 2, z, xb - xa, 2.4, 14, c1.setHex(mid.wall), c2.setHex(mid.wallTop), c3.setHex(shade(mid.wall, 0.1)));
  kit.lit.rectZ((xa + xb) / 2, deckY - 1.6, z + 7.05, xb - xa, 0.5, c1.setHex(c.cool).multiplyScalar(0.8));
  // Ramps down to the banks at both ends.
  for (const [x0, dir] of [[xa, -1], [xb, 1]] as const) {
    kit.solid.box(x0 + dir * 25, gy(x0 + dir * 25, z), z, 50, deckY - 2 - gy(x0, z), 14, c1.setHex(mid.wall), c2.setHex(mid.wallTop));
  }
  // Towers: two legs and two cross beams each.
  for (const tx of [ta, tb]) {
    const g = Math.min(gy(tx, z), 0);
    for (const dz of [-6, 6]) kit.solid.roundBox(tx, (g - 4 + towerH) / 2, z + dz, 3.4, towerH - g + 4, 3.4, 0.5, steel, steelTop);
    for (const yy of [deckY + 12, towerH - 6]) kit.solid.box(tx, yy, z, 3, 3, 15, c1.setHex(steel), c2.setHex(steelTop));
    kit.light(tx, towerH + 1, z + 6, 5, c.beacon, 2.2, 0.1);
    kit.light(tx, towerH + 1, z - 6, 5, c.beacon, 2.2, 0.1);
  }
  // Main cables (sagging between the towers, falling to the deck ends) with string lights.
  const cableY = (x: number): number => {
    if (x < ta) return deckY + 1 + ((x - xa) / (ta - xa)) * (towerH - deckY - 1);
    if (x > tb) return deckY + 1 + ((xb - x) / (xb - tb)) * (towerH - deckY - 1);
    const t = (x - (ta + tb) / 2) / ((tb - ta) / 2);
    return deckY + 3 + t * t * (towerH - deckY - 3);
  };
  const v1 = new THREE.Vector3();
  const v2 = new THREE.Vector3();
  for (const dz of [-6.5, 6.5]) {
    const n = 24;
    for (let i = 0; i < n; i++) {
      const xA = xa + ((xb - xa) * i) / n;
      const xB = xa + ((xb - xa) * (i + 1)) / n;
      strut(kit, v1.set(xA, cableY(xA), z + dz), v2.set(xB, cableY(xB), z + dz), 0.35, steelTop, 4);
    }
    for (let x = xa + 6; x < xb; x += 6) {
      kit.light(x, cableY(x), z + dz, 3.6, mix(c.warm, 0xffffff, 0.4), -3, x / 60, 1);
      if (x > ta + 3 && x < tb - 3) strut(kit, v1.set(x, deckY, z + dz), v2.set(x, cableY(x), z + dz), 0.15, steel, 3);
    }
  }
  // Car lights crossing: little warm and red dots along the deck (breathing).
  for (let x = xa + 4; x < xb; x += 9) {
    kit.light(x, deckY + 1, z + 3, 1.4, c.warm, -2, (x * 0.13) % 1, 0.9);
    kit.light(x + 4, deckY + 1, z - 3, 1.2, c.beacon, -2, (x * 0.17) % 1, 0.7);
  }
  // Reflections of the necklace on the bay.
  for (let x = bay.x0 + 8; x < bay.x1; x += 12) kit.spill.pool(x, WATER_Y + 0.06, z + 40, 2.6, c1.setHex(c.warm).multiplyScalar(0.35), 0.6, 7);
  void kit.x0;
}

function radioMast(kit: Kit, rng: Rng, x: number, z: number, gy: (x: number, z: number) => number, c: CityColors): void {
  const y = gy(x, z);
  const h = 240;
  const red = c1.setHex(mix(c.beacon, 0xffffff, 0.15)).clone();
  const white = c2.setHex(mix(c.cool, 0xffffff, 0.5)).clone();
  // Tapered segments painted red and white, with platforms.
  const segs = 8;
  for (let i = 0; i < segs; i++) {
    const t = i / segs;
    const w = 9 * (1 - t * 0.75);
    const sh = h / segs;
    kit.solid.box(x, y + i * sh, z, w, sh, w, i % 2 ? white : red, i % 2 ? white : red);
    kit.solid.box(x, y + (i + 1) * sh - 1, z, w + 3, 1.2, w + 3, white, white);
    kit.light(x - w / 2 - 1, y + (i + 1) * sh, z + w / 2 + 1, 4.5, c.beacon, 2.4, 0.2 + i * 0.04);
  }
  kit.solid.box(x, y + h, z, 1.2, 40, 1.2, white, white);
  kit.light(x, y + h + 40, z, 9, 0xffffff, 1.3, 0);
  // Guy wires (thick enough to read).
  for (const [dx, dz] of [[-60, 30], [60, 30], [0, -70]]) {
    strut(kit, new THREE.Vector3(x, y + h * 0.7, z), new THREE.Vector3(x + dx, gy(x + dx, z + dz), z + dz), 0.2, mix(c.wall, c.cool, 0.4), 3);
  }
  void rng;
}

function parkTree(kit: Kit, rng: Rng, x: number, y: number, z: number, col: number, c: CityColors): void {
  const h = rng.range(3, 4.4);
  kit.solid.box(x, y, z, 0.4, h * 0.5, 0.4, c1.setHex(shade(col, -0.2)));
  const r = rng.range(1.4, 2.2);
  kit.solid.xform(blob(), x, y + h * 0.5 + r * 0.7, z, r, r * 0.9, r, rng.range(0, 6), (ny, out) => out.setHex(col).lerp(c2.setHex(shade(col, 0.25)), Math.max(0, ny)));
  // Fairy lights.
  const lc = rng.chance(0.5) ? c.warm : c.cool;
  for (let i = 0; i < 4; i++) {
    const a = rng.range(0, Math.PI * 2);
    kit.light(x + Math.cos(a) * r * 0.9, y + h * 0.5 + r * rng.range(0.3, 1.2), z + Math.sin(a) * r * 0.9, 0.9, lc, -2, -1, 1);
  }
}

let blobGeo: THREE.BufferGeometry | null = null;
function blob(): THREE.BufferGeometry {
  blobGeo ??= markShared(new THREE.IcosahedronGeometry(1, 1));
  if (!blobGeo.getAttribute('normal')) blobGeo.computeVertexNormals();
  return blobGeo;
}

function parkedCar(kit: Kit, rng: Rng, x: number, y: number, z: number, c: CityColors): void {
  const body = rng.pick([mix(c.coral, c.wall, 0.3), mix(c.cool, c.wall, 0.45), mix(c.warm, c.wall, 0.35), mix(0xffffff, c.wall, 0.5)]);
  kit.solid.roundBox(x, y + 0.9, z, 4.4, 1.1, 2, 0.4, body);
  kit.solid.roundBox(x - 0.3, y + 1.8, z, 2.4, 0.9, 1.8, 0.35, mix(body, 0xffffff, 0.15));
  kit.lit.rectX(x + 2.22, y + 0.95, z + 0.6, 0.4, 0.3, c1.setHex(c.warm), 1);
  kit.lit.rectX(x + 2.22, y + 0.95, z - 0.6, 0.4, 0.3, c1, 1);
  kit.lit.rectX(x - 2.22, y + 0.95, z + 0.6, 0.4, 0.3, c2.setHex(c.beacon), -1);
}

