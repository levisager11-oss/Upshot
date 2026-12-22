/**
 * The evening city (7 to 9 km, the blue hour with a pink horizon). The rocket slides along a
 * boulevard; behind it cars and sightseeing buses, an elevated railway, a river with a paddle
 * steamer, colourful old houses along the quay, flats with roof gardens, art-deco towers and a
 * skyline sinking into the haze. In front: a park strip with a bandstand, fairy lights, hot-dog
 * carts, and a side street with parked cars. Half the town is out to see the rocket.
 *
 * Chunks are scenes in a fixed order: old town with a clock tower, a strip of shops with a party
 * on their roofs, the fairground with the Ferris wheel, downtown, the suspension bridge over the
 * harbour bay, the lookout tower.
 */
import * as THREE from 'three';
import { noise1, smoothstep } from '../../core/math';
import type { ChunkSpec, SceneryProvider } from '../contracts';
import type { World } from '../../core/contracts';
import type { Rng } from '../../core/math';
import { colorAt, donut, glow, mix, paintLit, place, shade, toon } from '../style';
import { protoGeometry } from './kitA/batch';
import type { Mover } from './kitA/chunk';
import { bunting, dog, flag, person, type Pose } from './kitA/life';
import { roundTree } from './kitA/props';
import { Batch } from './kitB/batch';
import { airship, bandstand, bench, bus, car, carousel, carouselTop, fountain, hotdog, kiosk, stall, steamer, tubTree } from './kitB/cityprops';
import { Kit, disposeChunk, markShared, pointScaleHook, runAnims } from './kitB/kit';
import { fireworks, kitUniforms, lightsMaterial } from './kitB/lights';
import { WATER_BED, WATER_Y, borderFade, buildGround, buildWater, groundAt, isWet, waterDistance, wetRuns, type GroundStyle, type WaterArea } from './kitB/terrain';
import { HUES, billboard, cityColors, dome, globe, house, neon, shopFront, streetLamp, strut, type CityColors, type House, type HouseStyle, type NeonShape } from './kitB/urban';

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
    rows: [12, 10, -10, -12, -17, -17.6, -22, -29, -29.6, BANK_NEAR + 2, BANK_NEAR, BANK_NEAR - 1.5, BANK_FAR + 1.5, BANK_FAR, BANK_FAR - 2, -135, -160, -420, -423, 60, 63, 78, 81],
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
      else if (z < 0 && z >= -17.2) out.copy(pave).lerp(c3.setHex(0xffd9c8), 0.3);
      else if (z < 0 && z >= -29.2) out.copy(asphalt).lerp(pave, 0.12);
      else if (z < 0 && z > BANK_NEAR - 1) out.copy(pave).lerp(c3.setHex(0xffd9c8), 0.22);
      else if (z > 60 && z < 81) out.copy(asphalt);
      else if (z > 0 && az <= 13) out.copy(pave).lerp(c3.setHex(0xffd9c8), 0.3);
      else if (z > 0) {
        // The park: a lawn in the evening light with a winding path.
        out.setHex(colAt(spec, x, 'ground')).lerp(c3.setHex(0x35b07a), 0.72 * smoothstep(0, 0.5, borderFade(world, x)));
        out.multiplyScalar(0.94 + noise1(x / 31 + z / 47, 5) * 0.08);
      } else {
        out.copy(pave).lerp(c3.setHex(0xd8b8e0), 0.18);
        const lawn = smoothstep(0.12, 0.28, noise1(x / 70 + z / 90, 15)) * smoothstep(-150, -175, z);
        out.lerp(c3.setHex(0x35a87a), lawn * 0.8);
      }
    },
    surf(x, z, y) {
      if (y < -0.5) return 'plain';
      const az = Math.abs(z);
      if (az <= 10 || (z > 60 && z < 81) || (z < -17.2 && z >= -29.2)) return 'road';
      if (z > 13) return 'grass';
      if (z < -175) return noise1(x / 70 + z / 90, 15) > 0.2 ? 'grass' : 'stone';
      return 'stone';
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

/** A rounded train car, 22 m long, origin at the middle of its floor. */
function trainCar(): THREE.BufferGeometry {
  if (carGeo) return carGeo;
  const b = new Batch();
  b.roundBox(0, 2.1, 0, 21.4, 3.8, 3.4, 0.9, 0xc9d3ff, 0xe9eeff);
  b.roundBox(0, 0.45, 0, 20.6, 0.7, 3.0, 0.25, 0x3a4278);
  b.roundBox(0, 2.7, 0, 21.5, 0.5, 3.5, 0.2, 0xff7f6a);
  const w = b.as('lamp');
  const glass = new THREE.Color(0xfff0c8);
  for (let i = 0; i < 6; i++) {
    const x = -8.4 + i * 3.36;
    w.rectZ(x, 2.0, 1.73, 2.4, 1.3, glass);
    w.rectZ(x, 2.0, -1.73, 2.4, 1.3, glass, -1);
  }
  w.rectX(-10.75, 2.0, 0, 1.8, 1.3, glass, -1);
  carGeo = markShared(b.build());
  return carGeo;
}

let wheelGeo: THREE.BufferGeometry | null = null;
let gondolaGeo: THREE.BufferGeometry | null = null;
const WHEEL_R = 30;
const GONDOLAS = 16;

/** The Ferris wheel's turning part: rim, spokes and hub (in its own frame, axis along z). */
function wheel(): THREE.BufferGeometry {
  if (wheelGeo) return wheelGeo;
  const b = new Batch();
  const put = (g: THREE.BufferGeometry, col: number): void => b.geo(paintLit(g, col));
  for (const z of [-1.6, 1.6]) {
    put(place(donut(WHEEL_R, 0.55, 48, 6), { at: [0, 0, z] }), 0xfff2e0);
    put(place(donut(WHEEL_R * 0.92, 0.3, 40, 4), { at: [0, 0, z] }), 0xff8fd0);
    put(place(donut(WHEEL_R * 0.5, 0.35, 28, 5), { at: [0, 0, z] }), 0xffc533);
  }
  for (let i = 0; i < GONDOLAS; i++) {
    const a = (i / GONDOLAS) * Math.PI * 2;
    for (const z of [-1.6, 1.6]) {
      const g = new THREE.CylinderGeometry(0.22, 0.3, WHEEL_R, 5, 1, true);
      g.translate(0, WHEEL_R / 2, 0);
      g.rotateZ(a);
      g.translate(0, 0, z);
      put(g, i % 2 ? 0xffe9d6 : 0xff8fb4);
    }
    put(place(new THREE.CylinderGeometry(0.25, 0.25, 3.4, 5).rotateX(Math.PI / 2), { at: [Math.cos(a) * WHEEL_R, Math.sin(a) * WHEEL_R, 0] }), 0xffc533);
  }
  put(place(new THREE.CylinderGeometry(2.4, 2.4, 4.6, 16).rotateX(Math.PI / 2), {}), 0xf0343c);
  put(place(new THREE.CylinderGeometry(1.5, 1.5, 5.0, 16).rotateX(Math.PI / 2), {}), 0xffc533);
  wheelGeo = markShared(b.build());
  return wheelGeo;
}

/** A gondola like a teacup with a parasol and two people in it (white: each gets its own tint). */
function gondola(): THREE.BufferGeometry {
  if (gondolaGeo) return gondolaGeo;
  const b = new Batch();
  const put = (g: THREE.BufferGeometry, col: number): void => b.geo(paintLit(g, col));
  put(new THREE.CylinderGeometry(1.75, 1.25, 1.9, 14).translate(0, -3.6, 0), 0xffffff);
  put(new THREE.CylinderGeometry(1.95, 1.95, 0.3, 14).translate(0, -2.6, 0), 0xffe9c8);
  put(new THREE.CylinderGeometry(0.12, 0.12, 3.2, 6).translate(0, -1.6, 0), 0xffe9c8);
  put(new THREE.ConeGeometry(2.2, 1.0, 14).translate(0, -0.6, 0), 0xffffff);
  for (const s of [-1, 1]) {
    put(new THREE.SphereGeometry(0.42, 9, 7).translate(s * 0.7, -1.9, 0.5), s > 0 ? 0xffd8b8 : 0xc89070);
    put(new THREE.ConeGeometry(0.5, 0.9, 8).translate(s * 0.7, -2.6, 0.5), s > 0 ? 0x4f8df0 : 0xffc533);
  }
  gondolaGeo = markShared(b.build());
  return gondolaGeo;
}

/* ───────────── Traffic ───────────── */

let trafficGeo: THREE.BufferGeometry[] | null = null;
const CAR_TINTS = [0xf0343c, 0x2fb3b0, 0xffc533, 0xffffff, 0x4f8df0, 0xff8fb4, 0x3cbc5a, 0xffa21f, 0x9a62dc];

/** A car, a van (both white: tinted one by one) and a bus, with their lamps. */
function trafficModels(world: World): THREE.BufferGeometry[] {
  trafficGeo ??= [car(0), car(2), bus()].map((proto, k) => {
    const all = new Batch();
    all.raw(protoGeometry(proto, world, 8000, { c: 0xffffff }));
    all.as('lamp');
    const nose = k === 2 ? 4.56 : 2.25;
    const w = k === 2 ? 0.95 : 0.66;
    for (const s of [-1, 1]) {
      globe(all, nose, k === 2 ? 1.1 : 0.98, s * w, 0.27, c1.setHex(0xfff3c4));
      all.box(-nose - 0.02, 0.85, s * w, 0.12, 0.3, 0.4, c1.setHex(0xff3a3a));
    }
    return markShared(all.build());
  });
  return trafficGeo;
}

/**
 * Cars along the whole region on one timetable (like the trains), so they drive on from chunk to
 * chunk: two lanes behind the boulevard, one each way.
 */
function traffic(kit: Kit, gy: (x: number, z: number) => number): void {
  const { world, span, x0, x1 } = kit.spec;
  const from = span.start + 60;
  const len = span.end - 60 - from;
  if (len < 200) return;
  const models = trafficModels(world);
  const bodies = models.map((m) => new THREE.InstancedMesh(m, toon(), 10));
  for (const m of bodies) {
    m.name = 'traffic';
    m.frustumCulled = false;
    m.count = 0;
    kit.group.add(m);
  }
  // How big a car is at x: it shrinks away where the road runs into water or out of town.
  const step = 6;
  const n = Math.ceil((x1 - x0) / step) + 1;
  const size = Float32Array.from({ length: n }, (_, i) => {
    const x = x0 + i * step;
    return isWet(world, x) ? 0 : Math.min(1, waterDistance(world, x, 14) / 14) * smoothstep(0.25, 0.5, borderFade(world, x));
  });
  const ys = [-20.6, -26.2].map((z) => Float32Array.from({ length: n }, (_, i) => gy(x0 + i * step, z)));
  const gap = kit.density > 0.6 ? 34 : 62;
  const count = Math.floor(len / gap);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
  const pos = new THREE.Vector3();
  const scl = new THREE.Vector3();
  const none = new THREE.Quaternion();
  const col = new THREE.Color();
  const place = (time: number): void => {
    const used = [0, 0, 0];
    for (let lane = 0; lane < 2; lane++) {
      const speed = lane ? 11 : 13;
      for (let i = 0; i < count; i++) {
        const s = (((i + ((i * 7) % 5) * 0.09) * gap + time * speed) % len + len) % len;
        const x = lane ? from + len - s : from + s;
        if (x < x0 || x >= x1) continue;
        const f = (x - x0) / step;
        const a = Math.floor(f);
        const b = Math.min(n - 1, a + 1);
        const k = size[a]! + (size[b]! - size[a]!) * (f - a);
        if (k < 0.05) continue;
        const kind = (i * 5 + lane * 3) % 11 === 0 ? 2 : (i * 3 + lane) % 7 === 0 ? 1 : 0;
        const at = used[kind]!;
        if (at >= 10) continue;
        used[kind] = at + 1;
        const bounce = Math.abs(Math.sin(time * 9 + i)) * 0.05;
        pos.set(x, ys[lane]![a]! + (ys[lane]![b]! - ys[lane]![a]!) * (f - a) + bounce, lane ? -26.2 : -20.6);
        q.copy(lane ? turn : none);
        scl.setScalar(1.25 * k);
        m.compose(pos, q, scl);
        bodies[kind]!.setMatrixAt(at, m);
        bodies[kind]!.setColorAt(at, col.setHex(kind === 2 ? 0xffffff : CAR_TINTS[(i * 4 + lane) % CAR_TINTS.length]!));
      }
    }
    for (let k = 0; k < 3; k++) {
      bodies[k]!.count = used[k]!;
      bodies[k]!.visible = used[k]! > 0;
      bodies[k]!.instanceMatrix.needsUpdate = true;
      if (bodies[k]!.instanceColor) bodies[k]!.instanceColor!.needsUpdate = true;
    }
  };
  for (const b of bodies) b.setColorAt(0, col.setHex(0xffffff));
  place(0);
  kit.anim((f) => place(f.time));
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
    const deckC = c1.setHex(mix(0x3fb6b0, kit.col(mx, 'mid'), 0.15)).clone();
    const deckTop = c2.setHex(0xffe9d6).clone();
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
      const carModel = trainCar();
      const bodies = new THREE.InstancedMesh(carModel, toon(), 8);
      bodies.name = 'train';
      bodies.frustumCulled = false;
      bodies.count = 0;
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
            n++;
          }
        }
        bodies.count = n;
        bodies.visible = n > 0;
        bodies.instanceMatrix.needsUpdate = true;
      };
      placeTrains(0);
      kit.group.add(bodies);
      kit.anim((f) => placeTrains(f.time));
    }

    traffic(kit, gy);

    /* ── Far skyline: tall towers sinking into the haze, beacons blinking ── */
    const nFar = kit.count(10, 6);
    for (let i = 0; i < nFar; i++) {
      const x = spec.x0 + (240 * (i + rng.range(0, 1))) / nFar;
      const z = -rng.range(720, 1500);
      const f = 0.3 + 0.7 * fadeAt(x);
      const depth = (-z - 700) / 800;
      const h = rng.range(80, 240) * (1 + depth * 0.5) * f * (scene === 'downtown' ? 1.25 : 1);
      house(kit, rng, x, gy(x, z), z, rng.range(32, 62), 30, h, farC, 'far');
    }

    /* ── Middle: across the river, the city proper ── */
    const open = (x: number, half: number, z: number): boolean => !(bay && x + half > bay.x0 - 4 && x - half < bay.x1 + 4 && z > -440);
    /** Keeps landmarks clear: [x, half width, z from, z to]. */
    const keep: [number, number, number, number][] = [];
    const clear = (x: number, half: number, z: number): boolean => keep.every(([kx, kw, z0, z1]) => Math.abs(x - kx) > kw + half || z < z0 || z > z1);
    const markX = mx + rng.range(-25, 25);
    if (scene === 'oldtown') keep.push([markX, 15, -215, -100]);
    if (scene === 'wheel') keep.push([mx, 80, -205, -100]);
    if (scene === 'radio') keep.push([markX, 42, -290, -100]);

    // The quay: old houses shoulder to shoulder.
    for (let x = spec.x0 + 2; x < spec.x1 - 8;) {
      const w = rng.pick([7.2, 10.8, 10.8, 14.4]);
      const cx = x + w / 2;
      x += w;
      if (fadeAt(cx) < 0.3 || !open(cx, w / 2 + 2, -148) || !clear(cx, w / 2, -148) || x > spec.x1) continue;
      const g = gy(cx, -150);
      const hs = house(kit, rng, cx, g, -148.5, w, 10.8, rng.range(12, 24) * (0.5 + 0.5 * fadeAt(cx)), midC, 'town', HUES[(Math.floor(cx / 7) * 5) % HUES.length]!);
      if (rng.chance(0.5)) shopFront(kit, rng, hs, midC);
      if (rng.chance(0.08)) x += 4;
    }
    const blocks = (n: number, zMin: number, zMax: number, hMin: number, hMax: number, style: HouseStyle): void => {
      for (let i = 0; i < n; i++) {
        const x = spec.x0 + (240 * (i + rng.range(0.2, 0.8))) / n;
        const z = -rng.range(zMin, zMax);
        const w = rng.range(style === 'flats' ? 16 : 20, style === 'flats' ? 28 : 34);
        if (!open(x, w / 2 + 6, z) || !clear(x, w / 2, z) || rng.next() > fadeAt(x) + 0.25) continue;
        const f = 0.4 + 0.6 * fadeAt(x);
        const hs = house(kit, rng, x, gy(x, z), z, w, rng.range(15, 24), rng.range(hMin, hMax) * f, midC, style);
        if (style === 'flats' && rng.chance(0.3)) billboard(kit, rng, hs.x, hs.roof + 0.4, hs.z + hs.d * 0.3, Math.min(18, hs.w * 0.85), midC);
        else if (style === 'flats' && rng.chance(0.4)) neon(kit, hs.x, hs.roof + 6, hs.z + hs.d * 0.3, rng.range(5, 7), rng.pick([near.pink, near.cool, near.coral, near.warm]), rng.pick(['star', 'heart', 'moon', 'cup', 'rocket'] as NeonShape[]), true);
      }
    };
    if (scene === 'downtown') {
      blocks(kit.count(5, 3), 185, 230, 36, 60, 'flats');
      blocks(kit.count(5, 3), 270, 380, 90, 170, 'deco');
      blocks(kit.count(5, 3), 420, 600, 130, 250, 'deco');
    } else if (scene === 'oldtown') {
      blocks(kit.count(6, 4), 185, 250, 20, 38, 'flats');
      blocks(kit.count(4, 2), 330, 560, 60, 130, 'deco');
    } else {
      blocks(kit.count(5, 3), 185, 260, 28, 56, 'flats');
      blocks(kit.count(5, 3), 330, 590, 70, 170, 'deco');
    }

    /* ── People ── */
    const crowd = (cx: number, cz: number, n: number, wide: number, deep = 1.5, y?: number, scale = 1.25): void => {
      for (let i = 0; i < kit.count(n, 1); i++) {
        const x = cx + rng.range(-wide, wide);
        const z = cz + rng.range(-deep, deep);
        if (Math.abs(z) < 14.5 || isWet(world, x) || fadeAt(x) < 0.25) continue;
        kit.who(person(rng.int(0, 39), rng.pick(['wave', 'cheer', 'point', 'camera', 'cheer'] as Pose[]), 'summer'), x, y ?? gy(x, z), z, rng.range(-0.6, 0.6), { scale: scale * rng.range(0.92, 1.08), jump: rng.chance(0.5) ? 0.7 : 0 });
      }
    };
    /** A string of lamps sagging between two points. */
    const garland = (ax: number, ay: number, az: number, bx: number, by: number, bz: number, sag: number, n: number): void => {
      const cols = [near.warm, near.pink, near.cool, 0xffffff];
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const [x, y, z] = [ax + (bx - ax) * t, ay + (by - ay) * t - Math.sin(t * Math.PI) * sag, az + (bz - az) * t];
        globe(kit.lit, x, y, z, 0.22, c1.setHex(cols[i % 4]!));
        kit.light(x, y, z, 1.8, cols[i % 4]!, -2, i * 0.21, 0.8);
      }
    };
    /** A party on a roof: lamps, dancers, a flag. */
    const roofParty = (h: House, n: number): void => {
      const y = h.roof + 0.1;
      const [w, d] = [h.w / 2 - 1, h.d / 2 - 1];
      for (const sx of [-1, 1]) kit.solid.as('plain').box(h.x + sx * w, y, h.z + d, 0.25, 4.6, 0.25, c1.setHex(0x5a50b8));
      garland(h.x - w, y + 4.4, h.z + d, h.x + w, y + 4.4, h.z + d, 1.2, Math.max(5, Math.round(h.w / 1.6)));
      crowd(h.x, h.z + d * 0.4, n, w - 0.6, d * 0.4, y, 1.2);
    };

    /* ── The scene's landmark and what goes on around it ── */
    if (scene === 'oldtown') {
      clockTower(kit, rng, markX, -168, gy, near);
      if (fadeAt(mx) > 0.4) {
        // A square on this side of the river: a fountain, a kiosk, café tables.
        const x = mx + rng.range(-30, 30);
        if (!isWet(world, x)) {
          kit.put(fountain(), x, gy(x, -48), -48, { scale: 1.15 });
          kit.light(x, gy(x, -48) + 3, -46, 9, near.cool, -4, -1, 0.35);
          crowd(x, -40.5, 6, 12, 1);
          for (const s of [-1, 1]) kit.put(tubTree(s + 1), x + s * 10, gy(x, -48), -46, { scale: 1.4, vars: { leaf: 0x3fae6c } });
          kit.put(kiosk(), x + 20, gy(x + 20, -50), -50, { scale: 1.3 });
        }
      }
    }
    if (scene === 'neon') {
      // A strip of shops on the near bank, a party on every second roof.
      const shapes: NeonShape[] = ['rocket', 'cup', 'star', 'heart', 'arrow', 'moon', 'bars'];
      let k = rng.int(0, 6);
      for (let x = spec.x0 + 8; x < spec.x1 - 16;) {
        const w = rng.pick([14.4, 18, 21.6]);
        const cx = x + w / 2;
        x += w + (rng.chance(0.3) ? 7 : 0.6);
        if (fadeAt(cx) < 0.45 || isWet(world, cx) || waterDistance(world, cx, 14) < 14) continue;
        const hs = house(kit, rng, cx, gy(cx, -50), -50, w, 10.8, rng.range(9, 17), near, 'flats', HUES[(k * 5) % HUES.length]!);
        shopFront(kit, rng, hs, near);
        if (k % 2) {
          const col = rng.pick([near.pink, near.cool, near.coral, near.warm]);
          neon(kit, hs.x, hs.roof + 5.6, hs.z + 2.2, rng.range(5, 6.4), col, shapes[k % shapes.length]!, true);
          kit.spill.pool(hs.x, WATER_Y + 0.06, BANK_NEAR - 26, 4, c3.setHex(col).multiplyScalar(0.5), 0.7, 5);
        } else roofParty(hs, 6);
        k++;
      }
    }
    if (scene === 'wheel') {
      ferrisWheel(kit, mx + 22, -165, gy, near);
      // The fairground at its feet: a carousel, stalls, flags, lamps.
      const cx = mx - 40;
      const cy = gy(cx, -160);
      kit.put(carousel(), cx, cy, -158, { scale: 1.35 });
      const top = new THREE.Mesh(carouselGeo ??= markShared(protoGeometry(carouselTop(), world, 8000)), toon());
      top.position.set(cx, cy, -158);
      top.scale.setScalar(1.35);
      top.name = 'carousel';
      kit.group.add(top);
      kit.anim((f) => { if (!f.reduceMotion) top.rotation.y = f.time * 0.4; });
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        if (Math.sin(a) > -0.5) kit.light(cx + Math.cos(a) * 10, cy + 8.4, -158 + Math.sin(a) * 10, 2.6, i % 2 ? near.warm : 0xffffff, -1.4, i / 16, 0.9);
      }
      for (let i = 0; i < 6; i++) {
        const x = mx - 74 + i * 27;
        if (!open(x, 4, -138)) continue;
        kit.put(stall(i), x, gy(x, -138), -138, { scale: 1.4, rotY: rng.range(-0.15, 0.15) });
        crowd(x + 5, -134, 3, 5, 1);
      }
      for (let i = 0; i < 5; i++) kit.who(flag(HUES[i * 2]!, 0xffffff, 9), mx - 80 + i * 38, gy(mx, -145), -146, 0, { scale: 1.1 });
      garland(mx - 80, cy + 9, -140, mx - 10, cy + 9, -140, 3, 22);
      garland(mx - 10, cy + 9, -140, mx + 74, cy + 9, -140, 3, 24);
      searchlights(kit, [[mx - 74, -190, near.pink], [mx + 78, -190, near.cool]], gy);
    }
    if (scene === 'bridge' && bay) {
      suspensionBridge(kit, bay, gy, near, midC);
      fireworks(kit, [[(bay.x0 + bay.x1) / 2 - 24, 128, -330], [(bay.x0 + bay.x1) / 2 + 32, 150, -350], [(bay.x0 + bay.x1) / 2, 178, -370]], [near.pink, near.warm, near.cool, 0xa6ff9a]).onBeforeRender = pointScaleHook;
    }
    if (scene === 'radio') {
      lookoutTower(kit, markX, -262, gy, near);
      searchlights(kit, [[markX - 34, -262, near.cool], [markX + 34, -262, near.warm]], gy);
    }
    if (scene === 'downtown') {
      // The airship, drifting over the roofs.
      const items: Mover[] = [{ x: mx, y: 122, z: -235, rotY: 0, scale: 1.25, phase: rng.next() * 6, kind: 'bob', speed: 0.35 }];
      const ship = kit.movers(airshipGeo ??= markShared(protoGeometry(airship(), world, 8000)), items);
      if (ship) ship.name = 'airship';
      searchlights(kit, [[mx - 70, -262, near.warm], [mx + 74, -262, near.pink]], gy);
    }

    /* ── The river: a paddle steamer, little boats with lanterns ── */
    if (scene !== 'bridge' && riverOn(mx) && !isWet(world, mx)) {
      if (scene === 'oldtown' || scene === 'radio' || scene === 'wheel') {
        const x = mx + rng.range(-50, 50);
        const items: Mover[] = [{ x, y: WATER_Y + 0.9, z: -97, rotY: 0, scale: 1.25, phase: rng.next() * 6, kind: 'bob', speed: 0.8 }];
        kit.movers(steamerGeo ??= markShared(protoGeometry(steamer(), world, 8000)), items);
        garland(x - 14, 11, -93, x + 15, 11, -93, 2, 14);
        kit.spill.pool(x, WATER_Y + 0.07, -82, 9, c1.setHex(near.warm).multiplyScalar(0.4), 1.6, 1.3);
      }
    }

    /* ── The pavement behind the boulevard: spectators, benches, trees in tubs ── */
    for (let x = spec.x0 + 10; x < spec.x1 - 4; x += 20) {
      if (isWet(world, x) || waterDistance(world, x, 10) < 10 || fadeAt(x) < 0.3) continue;
      const k = rng.int(0, 5);
      if (k < 3) crowd(x, -15.6, 4, 4.5, 0.5);
      else if (k === 3) kit.put(bench(), x, gy(x, -16), -16, { scale: 1.35 });
      else kit.put(tubTree(k), x, gy(x, -15.8), -15.8, { scale: 1.15, vars: { leaf: 0x3fae6c } });
    }
    // The near quay between the railway and the river.
    for (let x = spec.x0 + 14; x < spec.x1 - 4; x += 30) {
      if (isWet(world, x) || !riverOn(x) || fadeAt(x) < 0.4 || scene === 'neon') continue;
      crowd(x, -56, 3, 8, 1);
      if (rng.chance(0.6)) kit.put(tubTree(rng.int(0, 2)), x + 8, gy(x, -54), -54, { scale: 1.5, vars: { leaf: 0x3fae6c } });
    }
    for (let x = spec.x0 + 20; x < spec.x1; x += 34) if (riverOn(x) && open(x, 8, -140) && fadeAt(x) > 0.4) crowd(x, -135, 4, 9, 2);

    /* ── In front: the park with trees full of fairy lights, a bandstand, carts, a side street ── */
    const leafs = [0x2f9a6c, 0x3fae5c, 0x4a9a8a];
    for (let i = 0; i < kit.count(9, 4); i++) {
      const x = rng.range(spec.x0 + 4, spec.x1 - 4);
      const z = rng.range(27, 56);
      if (isWet(world, x) || waterDistance(world, x, 16) < 16 || fadeAt(x) < rng.next() * 0.5) continue;
      const k = rng.range(0.4, 0.5);
      const y = gy(x, z);
      kit.put(roundTree(rng.int(0, 5)), x, y, z, { scale: k, rotY: rng.range(0, 6), vars: { leaf: leafs[i % 3]! } });
      const lc = rng.pick([near.warm, near.cool, near.pink]);
      for (let j = 0; j < 9; j++) {
        const a = j * 2.4;
        const yy = 4.4 + (j % 4) * 1.2;
        kit.light(x + Math.cos(a) * 3.1 * k, y + yy * k, z + Math.sin(a) * 3.1 * k, 1.0, lc, -2, j * 0.13, 1);
      }
    }
    if (fadeAt(mx) > 0.4) {
      const x = spec.x0 + rng.range(50, 190);
      if (!isWet(world, x) && waterDistance(world, x, 14) >= 14) {
        if (scene === 'oldtown' || scene === 'radio') {
          kit.put(bandstand(), x, gy(x, 40), 40, { scale: 0.7 });
          crowd(x, 31, 6, 7, 1.5, undefined, 1.1);
        } else kit.put(hotdog(), x, gy(x, 24), 24, { scale: 1.1, rotY: 0.2 });
        crowd(x + 8, 22, 4, 5, 2, undefined, 1.15);
        kit.who(dog(rng.int(0, 3)), x - 9, gy(x, 23), 23, 0.5, { scale: 1.2, jump: 0.8 });
      }
      if (scene === 'neon' || scene === 'downtown') kit.who(bunting(16), mx - 8, gy(mx, 20) + 4.5, 20, 0);
    }
    for (let x = spec.x0 + rng.range(4, 20); x < spec.x1 - 5; x += rng.range(11, 30)) {
      if (isWet(world, x) || waterDistance(world, x, 12) < 12 || fadeAt(x) < 0.2) continue;
      const v = rng.pick([0, 0, 1, 2]);
      kit.put(car(v), x, gy(x, 74), 74, { scale: 1.2, rotY: rng.chance(0.5) ? 0 : Math.PI, vars: { c: v === 1 ? 0xffd02e : rng.pick(CAR_TINTS) } });
    }
    for (let x = spec.x0 + 5; x < spec.x1; x += 40) {
      if (isWet(world, x) || waterDistance(world, x, 12) < 12) continue;
      streetLamp(kit, x, gy(x, 64), 64, 5.0, 1, near, postCol);
      kit.spill.pool(x, gy(x, 66) + 0.06, 67, 6, c3.setHex(near.warm).multiplyScalar(0.1));
    }
    // Beyond the side street: hedges, sparse.
    for (let i = 0; i < kit.count(8, 3); i++) {
      const x = rng.range(spec.x0, spec.x1);
      const z = rng.range(95, 300);
      if (isWet(world, x)) continue;
      kit.solid.as('leaf').roundBox(x, gy(x, z) + 0.5, z, rng.range(8, 20), 1.9, 2.4, 0.7, leafs[i % 3]!);
      kit.solid.as('plain');
    }

    return kit.finish();
  },
  update(chunk, frame) {
    kitUniforms.uTime.value = frame.time;
    runAnims(chunk, frame);
  },
  dispose: disposeChunk,
};

let carouselGeo: THREE.BufferGeometry | null = null;
let airshipGeo: THREE.BufferGeometry | null = null;
let steamerGeo: THREE.BufferGeometry | null = null;

/* ───────────── Landmarks ───────────── */

let beamGeo: THREE.BufferGeometry | null = null;
/** Searchlights sweeping the sky: [x, z, colour]. */
function searchlights(kit: Kit, at: [number, number, number][], gy: (x: number, z: number) => number): void {
  if (!beamGeo) {
    const n = 14;
    const pos: number[] = [];
    const col: number[] = [];
    const H = 330;
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2;
      const a1 = ((i + 1) / n) * Math.PI * 2;
      const p = (a: number, k: number): number[] => [Math.cos(a) * (1.6 + k * 24), k * H, Math.sin(a) * (1.6 + k * 24)];
      pos.push(...p(a0, 0), ...p(a1, 0), ...p(a1, 1), ...p(a0, 0), ...p(a1, 1), ...p(a0, 1));
      const b = [0.26, 0.26, 0.26];
      const z = [0, 0, 0];
      col.push(...b, ...b, ...z, ...b, ...z, ...z);
    }
    beamGeo = new THREE.BufferGeometry();
    beamGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    beamGeo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    markShared(beamGeo);
  }
  at.forEach(([x, z, color], i) => {
    const mesh = new THREE.Mesh(beamGeo!, glow(color, 0.8, { additive: true, vertexColors: true }));
    mesh.position.set(x, gy(x, z) + 2, z);
    mesh.name = 'searchlight';
    mesh.renderOrder = 5;
    mesh.frustumCulled = false;
    kit.group.add(mesh);
    const aim = (t: number): void => {
      mesh.rotation.set(-0.25 + Math.sin(t * 0.21 + i * 2) * 0.12, 0, Math.sin(t * 0.33 + i * 2.6 + x) * 0.42);
    };
    aim(0);
    kit.anim((f) => { if (!f.reduceMotion) aim(f.time); });
    kit.solid.as('metal').roundBox(x, gy(x, z) + 1.2, z, 4.4, 2.6, 4.4, 0.8, 0x5a64a8);
    kit.solid.as('plain');
    kit.light(x, gy(x, z) + 3, z, 9, color, 0, -1, 0.8);
  });
}

function clockTower(kit: Kit, rng: Rng, x: number, z: number, gy: (x: number, z: number) => number, c: CityColors): void {
  const y = gy(x, z);
  const wall = new THREE.Color(0xf2a06a);
  const trim = new THREE.Color(0xfff0dc);
  const b = kit.solid;
  b.as('brick').box(x, y - 1, z, 12, 61, 12, wall, trim, wall);
  b.as('plain');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(x + sx * 6, y - 1, z + sz * 6, 1.8, 61, 1.8, trim);
  for (const yy of [9, 34, 58]) b.box(x, y + yy, z, 13.8, 1.2, 13.8, trim);
  // The belfry with the clock, wider than the shaft.
  b.box(x, y + 59.5, z, 15, 13, 15, wall, trim, wall);
  b.box(x, y + 72.2, z, 17, 1.4, 17, trim);
  const face = c1.setHex(mix(c.warm, 0xffffff, 0.5)).clone();
  const hand = c2.setHex(0x2a2468).clone();
  b.geo(paintLit(place(donut(5.4, 0.6, 30, 6), { at: [x, y + 66, z + 7.6] }), 0xffc533));
  kit.lit.discZ(x, y + 66, z + 7.62, 5.2, face, 24);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    b.box(x + Math.cos(a) * 4.3, y + 65.7 + Math.sin(a) * 4.3, z + 7.75, i % 3 ? 0.35 : 0.8, i % 3 ? 0.35 : 0.8, 0.1, hand);
  }
  b.box(x, y + 65.8, z + 7.9, 0.55, 3.8, 0.2, hand);
  b.box(x + 1.2, y + 65.7, z + 7.9, 2.9, 0.6, 0.2, hand);
  kit.lit.rectX(x - 7.55, y + 66, z, 8.4, 8.4, face, -1);
  b.box(x - 7.7, y + 65.8, z, 0.2, 3.6, 0.55, hand);
  // Roof: a copper spire with four little ones.
  const roof = new THREE.ConeGeometry(12, 22, 4, 1, true).rotateY(Math.PI / 4).toNonIndexed();
  roof.computeVertexNormals();
  roof.translate(x, y + 73.6 + 11, z);
  roof.setAttribute('surf', new THREE.BufferAttribute(new Float32Array(roof.getAttribute('position').count).fill(12.2), 1));
  b.geo(paintLit(roof, 0x3fc0a8));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const t = new THREE.ConeGeometry(1.7, 7, 6).translate(x + sx * 7, y + 77, z + sz * 7);
    b.geo(paintLit(t, 0x3fc0a8));
  }
  globe(b, x, y + 96, z, 1.1, c3.setHex(0xffc533));
  kit.light(x, y + 96, z, 7, c.warm, -4, -1, 0.8);
  // Tall arched windows, a door.
  for (let i = 0; i < 5; i++) for (const dx of i === 0 ? [0] : [-2.4, 2.4]) {
    const yy = y + (i === 0 ? 3.2 : 9 + i * 9);
    if (i === 3 && rng.chance(0.2)) continue;
    kit.lit.rectZ(x + dx, yy, z + 6.08, i ? 1.7 : 3.2, i ? 4 : 5, c3.setHex(c.warm));
    kit.lit.discZ(x + dx, yy + (i ? 2 : 2.5), z + 6.08, i ? 0.85 : 1.6, c3, 12);
  }
  kit.light(x, y + 66, z + 9, 18, c.warm, -6, -1, 0.32);
}

function ferrisWheel(kit: Kit, x: number, z: number, gy: (x: number, z: number) => number, c: CityColors): void {
  const y = gy(x, z);
  const hubY = y + WHEEL_R + 7;
  const leg = 0xfff2e0;
  // A-frame legs on both sides of the wheel.
  for (const dz of [-4, 4]) {
    for (const s of [-1, 1]) {
      strut(kit, new THREE.Vector3(x + s * 15, y - 1, z + dz * 1.4), new THREE.Vector3(x, hubY, z + dz * 0.6), 0.95, leg, 7);
      strut(kit, new THREE.Vector3(x + s * 10.6, y + 11, z + dz * 1.25), new THREE.Vector3(x - s * 5.2, y + 24, z + dz * 0.95), 0.4, 0xff8fb4, 5);
    }
  }
  kit.solid.as('planks').roundBox(x, y + 1.3, z, 30, 2.6, 15, 0.5, 0xff8fb4, 0xffe9d6);
  kit.solid.as('plain');
  kit.lit.rectZ(x, y + 1.4, z + 7.55, 25, 1.2, c1.setHex(c.warm));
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
  const bulb = (px: number, py: number, color: number, s: number, period: number, phase: number): void => {
    pos.push(px, py, 2.3);
    c1.setHex(color);
    col.push(c1.r, c1.g, c1.b);
    size.push(s);
    blink.push(-period, phase);
  };
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    bulb(Math.cos(a) * WHEEL_R, Math.sin(a) * WHEEL_R, cols[i % 3]!, 3.4, 2.5, i / 16);
  }
  for (let i = 0; i < GONDOLAS; i++) {
    const a = (i / GONDOLAS) * Math.PI * 2;
    for (let k = 1; k <= 7; k++) bulb((Math.cos(a) * WHEEL_R * k) / 8, (Math.sin(a) * WHEEL_R * k) / 8, k % 2 ? c.warm : c.pink, 2.2, 1.6, k * 0.14);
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
  for (let i = 0; i < GONDOLAS; i++) gondolas.setColorAt(i, c1.setHex(HUES[(i * 5) % HUES.length]!));
  kit.group.add(gondolas);
  const m = new THREE.Matrix4();
  const spin = (time: number): void => {
    const a0 = time * 0.07;
    turning.rotation.z = a0;
    for (let i = 0; i < GONDOLAS; i++) {
      const a = a0 + (i / GONDOLAS) * Math.PI * 2;
      m.makeRotationZ(Math.sin(time * 1.3 + i) * 0.07).setPosition(x + Math.cos(a) * WHEEL_R, hubY + Math.sin(a) * WHEEL_R, z);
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
  const steel = 0xf0604c;
  const steelTop = 0xffb09a;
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

/** The lookout tower: a slim white shaft with a mirrored ball near the top and people in the ring below it. */
function lookoutTower(kit: Kit, x: number, z: number, gy: (x: number, z: number) => number, c: CityColors): void {
  const y = gy(x, z);
  const b = kit.solid;
  const shaft = new THREE.CylinderGeometry(2.6, 7.5, 150, 16, 1, true).translate(x, y + 75, z);
  b.geo(paintLit(shaft, 0xfff0e6));
  // Red rings on the shaft, a skirt of legs at the foot.
  for (const [yy, r] of [[34, 6.5], [70, 5.3], [106, 4.1]] as const) b.geo(paintLit(new THREE.CylinderGeometry(r, r + 0.2, 6, 16, 1, true).translate(x, y + yy, z), 0xf0604c));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    strut(kit, new THREE.Vector3(x + Math.cos(a) * 22, y - 1, z + Math.sin(a) * 22), new THREE.Vector3(x, y + 40, z), 1.1, 0xf0604c, 6);
  }
  b.as('plain');
  dome(b, x, y - 0.5, z, 14, 0x4fc0e0);
  // The ring: a saucer with a lit band.
  b.geo(paintLit(new THREE.CylinderGeometry(17, 9, 6, 24).translate(x, y + 146, z), 0xffe9d6));
  kit.lit.geo(paintLit(new THREE.CylinderGeometry(16.4, 16.4, 3.4, 24, 1, true).translate(x, y + 150.6, z), c.warm));
  b.geo(paintLit(new THREE.CylinderGeometry(12, 17.4, 4, 24).translate(x, y + 154, z), 0x4fc0e0));
  // The ball, faceted like a glitter ball.
  const ball = new THREE.IcosahedronGeometry(9, 2);
  ball.computeVertexNormals();
  const n = ball.getAttribute('position').count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i += 3) {
    c1.setHex([0xbfe9ff, 0xffd0ea, 0xfff0c0, 0x9fc8ff, 0xffffff][(i / 3) % 5]!);
    for (let k = 0; k < 3; k++) col.set([c1.r, c1.g, c1.b], (i + k) * 3);
  }
  ball.setAttribute('color', new THREE.BufferAttribute(col, 3));
  ball.setAttribute('surf', new THREE.BufferAttribute(new Float32Array(n).fill(16.1), 1));
  b.geo(ball.translate(x, y + 165, z));
  // The mast in red and white.
  for (let i = 0; i < 6; i++) b.box(x, y + 173 + i * 8, z, 1.8 - i * 0.22, 8, 1.8 - i * 0.22, c2.setHex(i % 2 ? 0xffffff : 0xf0343c));
  kit.light(x, y + 222, z, 10, c.beacon, 1.6, 0);
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    kit.light(x + Math.cos(a) * 17.2, y + 148, z + Math.sin(a) * 17.2, 3.6, i % 2 ? c.pink : c.cool, -2, i / 18, 0.9);
  }
  for (let i = 0; i < 12; i++) {
    const a = i * 2.4;
    kit.light(x + Math.cos(a) * 9, y + 165 + Math.sin(i * 1.7) * 7, z + Math.abs(Math.sin(a)) * 9, 5, 0xffffff, 1.4 + (i % 3) * 0.5, i * 0.19, 0.9);
  }
}
