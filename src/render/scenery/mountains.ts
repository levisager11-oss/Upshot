/**
 * Snowy mountains (5 to 7 km, a clear afternoon with a pink glow on the peaks). Snowfields at the
 * play plane, valley slopes rising behind, two layers of big ridged peaks, fir forests bent under
 * snow, a chalet village with smoking chimneys and a chapel, a piste with skiers and a cable car,
 * a frozen pond full of skaters (a lake where the world has water), an igloo with penguins, a
 * yeti who is glad about every visitor, and drifting snow.
 *
 * Each chunk is one "scene" (forest, village, pond, cable car, crags) in a fixed order along the
 * region, so the stretch tells a little story instead of repeating one tile.
 */
import * as THREE from 'three';
import { noise1, smoothstep } from '../../core/math';
import type { ChunkSpec, SceneryProvider } from '../contracts';
import { colorAt, mix } from '../style';
import { protoGeometry, type Proto } from './kitA/batch';
import type { Mover } from './kitA/chunk';
import { bunting, critterGeometry, dog, flag, flyer, goat, penguin, person, skater, skier, sledge, smoke, snowman, yeti, type Pose } from './kitA/life';
import { beam } from './kitB/alpine';
import { Kit, disposeChunk, instances, runAnims, trs } from './kitB/kit';
import { kitUniforms, snowMaterial } from './kitB/lights';
import { peak, type PeakColors } from './kitB/peaks';
import { CHALETS, cabin, chalet, chaletWindows, chapel, chocolateStand, drift, finishArch, firGeometry, gate, iceFall, igloo, lantern, snowFence, snowRock } from './kitB/snow';
import { WATER_BED, borderFade, buildGround, buildWater, groundAt, isWet, planeHeight, waterDistance, wetRuns, type GroundStyle } from './kitB/terrain';
import { toon } from '../style';

type Scene = 'forest' | 'village' | 'pond' | 'cable' | 'crags';
const ORDER: Scene[] = ['forest', 'village', 'pond', 'cable', 'forest', 'crags', 'village', 'forest'];

const c1 = new THREE.Color();
const c2 = new THREE.Color();
const c3 = new THREE.Color();

/** The piste of a cable-car chunk: where its middle is at depth d behind the plane, and how wide. */
const PISTE_W = 13;
const pisteX = (x0: number, d: number): number => x0 + 118 + Math.sin(d * 0.017 + 0.6) * 26;

function sceneOf(spec: ChunkSpec): Scene {
  const local = Math.floor((spec.x0 + 120 - spec.span.start) / 240);
  return ORDER[(local + spec.span.lap * 3) % ORDER.length]!;
}

/** The frozen pond of a pond chunk (where the world itself has no lake): its middle, size and level. */
interface Pond {
  x: number;
  z: number;
  w: number;
  d: number;
  y: number;
}
function pondOf(spec: ChunkSpec): Pond | null {
  const x = spec.x0 + 120;
  if (sceneOf(spec) !== 'pond' || borderFade(spec.world, x) < 0.5 || wetRuns(spec.world, spec.x0, spec.x1).length) return null;
  return { x, z: -88, w: 128, d: 92, y: planeHeight(spec.world, x) + 5 };
}

function groundStyle(spec: ChunkSpec): GroundStyle {
  const world = spec.world;
  const ice = pondOf(spec);
  const piste = sceneOf(spec) === 'cable' && borderFade(world, spec.x0 + 120) > 0.5;
  const onPiste = (x: number, z: number): number => {
    if (!piste || z > -20 || z < -330) return 0;
    return 1 - smoothstep(PISTE_W - 1, PISTE_W + 1, Math.abs(x - pisteX(spec.x0, -z)));
  };
  return {
    step: 5,
    rows: [-30, -48, -70, -100, -142, -192],
    shape(x, z, base) {
      const fade = borderFade(world, x);
      let h: number;
      if (z > 0) {
        // In front: soft drifts that fall away toward the camera (never hide the rocket).
        const drifts = noise1(x / 38 + z / 61, 3) * 1.6 + noise1(x / 13 - z / 21, 4) * 0.5;
        h = base - (z - 15) * 0.018 + drifts;
      } else {
        const d = -z - 15;
        const hills = noise1(x / 170 + z / 420, 21);
        const ridge = noise1(x / 62 - z / 140, 22);
        h = base + d * 0.085 + Math.max(0, d - 220) * 0.07 + hills * (3 + d * 0.07) + ridge * (1.2 + d * 0.026);
        h = Math.max(h, base + d * 0.02);
      }
      h = base + (h - base) * fade;
      // A hollow for the pond, so that all of it shows.
      if (ice) {
        const r = Math.hypot((x - ice.x) / (ice.w / 2), (z - ice.z) / (ice.d / 2));
        h += (ice.y - (r < 1.05 ? 1.4 : -0.5) - h) * (1 - smoothstep(1.1, 1.75, r));
      }
      // Lakes: where the world has water, carve an oval basin around it.
      const wd = waterDistance(world, x, 96);
      if (wd < 96) {
        h = Math.max(h, 0.9);
        const bulge = z > 0 ? 28 + Math.min(z, 300) * 0.16 : 28 - -z * 0.19;
        const lake = 1 - smoothstep(bulge - 6, bulge + 14, wd);
        h = h + (WATER_BED - 1.2 - h) * lake;
      }
      return h;
    },
    paint(x, z, y, n, out) {
      const ground = c2.setHex(colAt(spec, x, 'ground'));
      const dark = c3.setHex(colAt(spec, x, 'groundDark'));
      out.copy(ground);
      // Blue hollows and wind-blown patches.
      const patch = noise1(x / 23 + z / 37, 9) * 0.5 + noise1(x / 9 - z / 13, 10) * 0.25;
      out.lerp(dark, Math.max(0, patch - 0.05) * 0.5 + (1 - smoothstep(0.75, 0.97, n.y)) * 0.25);
      if (n.y < 0.84) out.lerp(c1.setHex(colAt(spec, x, 'groundAccent')), smoothstep(0.84, 0.74, n.y));
      // The groomed track the rocket slides along, and the piste.
      if (Math.abs(z) < 12) out.copy(ground).lerp(dark, 0.3);
      const p = onPiste(x, z);
      if (p > 0) out.lerp(c1.copy(ground).lerp(dark, 0.42), p);
      // Under the ice (seen at the shore).
      if (y < -0.3 && waterDistance(spec.world, x, 96) < 96) out.copy(c1.setHex(colAt(spec, x, 'waterDeep')));
    },
    surf(_x, z, _y, n) {
      return n.y < 0.8 && Math.abs(z) > 30 ? 'rock' : 'snow';
    },
  };
}

function colAt(spec: ChunkSpec, x: number, key: Parameters<Kit['col']>[1]): number {
  return colorCache.get(spec, x, key);
}

/** A tiny palette cache (colours change slowly along x: 10 m steps are plenty). */
const colorCache = {
  spec: null as ChunkSpec | null,
  map: new Map<string, number>(),
  tmp: new THREE.Color(),
  get(spec: ChunkSpec, x: number, key: Parameters<Kit['col']>[1]): number {
    if (spec !== this.spec) {
      this.spec = spec;
      this.map.clear();
    }
    const xi = Math.round(x / 10);
    const k = `${key}${xi}`;
    let v = this.map.get(k);
    if (v === undefined) {
      v = kitColor(spec, xi * 10, key);
      this.map.set(k, v);
    }
    return v;
  },
};

function kitColor(spec: ChunkSpec, x: number, key: Parameters<Kit['col']>[1]): number {
  return colorAt(spec.world, x, key, colorCache.tmp).getHex();
}

function peakColors(kit: Kit, x: number, layer: 'far' | 'mid' | 'near'): PeakColors {
  const light = kit.col(x, 'light');
  const rockCol = kit.col(x, layer === 'far' ? 'far' : layer === 'mid' ? 'mid' : 'near');
  return {
    rock: new THREE.Color(mix(rockCol, light, 0.08)),
    snow: new THREE.Color(mix(kit.col(x, 'ground'), light, 0.12)),
    foot: new THREE.Color(layer === 'far' ? mix(kit.col(x, 'haze'), rockCol, 0.35) : layer === 'near' ? mix(kit.col(x, 'groundDark'), rockCol, 0.2) : mix(kit.col(x, 'propA'), rockCol, 0.35)),
  };
}

export const mountains: SceneryProvider = {
  region: 'mountains',
  build(spec) {
    const kit = new Kit(spec);
    const { rng, world } = spec;
    const style = groundStyle(spec);
    const gy = (x: number, z: number): number => groundAt(world, style, x, z);
    const fadeAt = (x: number): number => borderFade(world, x);
    const span = spec.span;
    const scene = sceneOf(spec);
    const wet = wetRuns(world, spec.x0, spec.x1);
    const mx = (spec.x0 + spec.x1) / 2;
    const lamp = kit.col(mx, 'lamp');

    buildGround(kit, style);
    // Water: frozen-looking lakes where the world has water.
    const areas = wet
      .map((r) => ({ x0: Math.max(spec.x0, r.x0 - 70), x1: Math.min(spec.x1, r.x1 + 70), zNear: 430, zFar: -210 }))
      .filter((a) => a.x1 > a.x0);
    const iceCol = (x: number, z: number, out: THREE.Color): void => {
      out.setHex(mix(kit.col(x, 'water'), kit.col(x, 'foam'), 0.5));
      const wd = waterDistance(world, x, 64);
      out.lerp(c1.setHex(kit.col(x, 'waterDeep')), smoothstep(30, -10, wd) * smoothstep(240, 20, Math.abs(z)) * 0.4);
    };
    buildWater(kit, areas, iceCol);

    /* ── Far range: big peaks sinking into the haze ── */
    const nFar = 3;
    for (let i = 0; i < nFar; i++) {
      const x = spec.x0 + (240 * (i + rng.range(0.1, 0.9))) / nFar;
      const z = -rng.range(1050, 1550);
      const f = 0.45 + 0.55 * fadeAt(x);
      const h = rng.range(340, 640) * f;
      peak(kit.far, rng, x, gy(x, z) - 10, z, h * rng.range(0.62, 0.85), h, peakColors(kit, x, 'far'), { snow: rng.range(0.32, 0.46), depth: 0.7, segments: 30 });
    }
    // The Horn: one great peak you remember, a third of the way in (every lap).
    const hornX = span.start + 640;
    if (hornX >= spec.x0 && hornX < spec.x1) {
      peak(kit.far, rng.fork(77), hornX, gy(hornX, -1250) - 20, -1250, 430, 980, peakColors(kit, hornX, 'far'), { snow: 0.35, segments: 44, depth: 0.6 });
    }

    /* ── Middle range: closer peaks with forest at their feet ── */
    const nMid = scene === 'cable' ? 1 : 2;
    for (let i = 0; i < nMid; i++) {
      const x = spec.x0 + (240 * (i + rng.range(0.15, 0.85))) / nMid;
      const z = -rng.range(540, 820);
      const f = 0.35 + 0.65 * fadeAt(x);
      const h = rng.range(130, 250) * f;
      peak(kit.far, rng, x, gy(x, z) - 8, z, h * rng.range(0.9, 1.2), h, peakColors(kit, x, 'mid'), { snow: rng.range(0.38, 0.55), depth: 0.8 });
    }

    /* ── Forests: far firs on the slopes, near firs in groves ── */
    const farTrees: THREE.Matrix4[] = [];
    const farCols: THREE.Color[] = [];
    const nearTrees: THREE.Matrix4[][] = [[], [], []];
    const nearCols: THREE.Color[][] = [[], [], []];
    const tint = (k: number): THREE.Color => new THREE.Color().setScalar(k);
    /** What already stands somewhere: [x, z, radius]. */
    const taken: [number, number, number][] = [];
    const free = (x: number, z: number, r: number): boolean => taken.every(([a, b, q]) => Math.hypot(a - x, b - z) > q + r);
    const take = (x: number, z: number, r: number): void => void taken.push([x, z, r]);
    const pisteHere = scene === 'cable' && fadeAt(mx) > 0.5;
    const offPiste = (x: number, z: number): boolean => !pisteHere || z < -330 || Math.abs(x - pisteX(spec.x0, -z)) > PISTE_W + 3;

    const nFarTrees = kit.count(scene === 'forest' ? 130 : 90);
    for (let i = 0; i < nFarTrees; i++) {
      const x = rng.range(spec.x0, spec.x1);
      // Clustered: firs grow in bands along the slopes.
      const z = -rng.range(170, 480);
      if (noise1(x / 45 + z / 70, 31) < -0.15 || !offPiste(x, z)) continue;
      if (rng.next() > fadeAt(x) + 0.1) continue;
      const s = rng.range(1.1, 2.1);
      farTrees.push(trs(x, gy(x, z) - 0.5, z, rng.range(0, 6), s, s * rng.range(0.9, 1.25), s));
      farCols.push(tint(rng.range(0.86, 1.04)));
    }
    const grove = (cx: number, cz: number, n: number, spread: number, smin: number, smax: number): void => {
      for (let i = 0; i < n; i++) {
        const x = cx + rng.range(-spread, spread);
        const z = cz + rng.range(-spread, spread) * 0.6;
        if (x < spec.x0 || x >= spec.x1) continue;
        if (z > -18 && z < 16) continue;
        if (rng.next() > fadeAt(x) + 0.05) continue;
        if (isWet(world, x) && z > -200) continue;
        if (!offPiste(x, z) || !free(x, z, 2)) continue;
        const front = z > 0;
        const s = front ? rng.range(0.38, 0.6) : rng.range(smin, smax);
        if (!front) take(x, z, s * 1.6);
        const v = rng.int(0, 2);
        nearTrees[v]!.push(trs(x, gy(x, z) - 0.3, z, rng.range(0, 6), s, s * rng.range(0.9, 1.2), s, rng.range(-0.04, 0.04), rng.range(-0.04, 0.04)));
        nearCols[v]!.push(tint(rng.range(0.9, 1.05)));
      }
    };

    /* ── Pieces ── */
    const house = (v: number, x: number, y: number, z: number, scale: number, rotY: number): void => {
      kit.put(chalet(v), x, y, z, { scale, rotY });
      const { w, d, h } = CHALETS[v % 3]!;
      take(x, z, w * scale * 0.75);
      const win = chaletWindows(v);
      for (const [wx, wy] of [...win.front, win.gable]) kit.pane(x, y, z, rotY, wx * scale, wy * scale, (d / 2 + 0.22) * scale, 1.05 * scale, 1.05 * scale, lamp, rng.range(0.85, 1.05));
      for (const [wz, wy] of win.side) {
        // The left side: the same pane, seen from −x.
        kit.pane(x, y, z, rotY - Math.PI / 2, wz * scale, wy * scale, (w / 2 + 0.22) * scale, 1.05 * scale, 1.05 * scale, lamp, rng.range(0.85, 1.05));
      }
      const cx = w * 0.24 * scale;
      const cz = -d * 0.18 * scale;
      kit.who(smoke(rng.int(0, 1)), x + cx * Math.cos(rotY) + cz * Math.sin(rotY), y + (1.2 + h + (w / 2) * 0.62 + 2.1) * scale, z - cx * Math.sin(rotY) + cz * Math.cos(rotY), 0, { scale: scale * 1.1, joy: 0 });
    };
    const lamppost = (x: number, z: number, s = 1): void => {
      const y = gy(x, z);
      kit.put(lantern(), x, y, z, { scale: s });
      kit.light(x + 0.95 * s, y + 3.75 * s, z, 4 * s, lamp, -4, -1, 0.5);
    };
    const folk = (cx: number, cz: number, n: number, wide: number, deep = 3): void => {
      for (let i = 0; i < kit.count(n, 1); i++) {
        const x = cx + rng.range(-wide, wide);
        const z = cz + rng.range(-deep, deep);
        if (z > -14.5 && z < 14.5) continue;
        kit.who(person(rng.int(0, 39), rng.pick(['wave', 'cheer', 'point', 'camera', 'wave'] as Pose[]), 'winter'), x, gy(x, z) - 0.05, z, rng.range(-0.6, 0.6), { scale: rng.range(1.15, 1.35), jump: rng.chance(0.5) ? 0.6 : 0 });
      }
    };
    const put = (proto: Proto, x: number, z: number, scale = 1, rotY = 0, sink = 0): void => {
      kit.put(proto, x, gy(x, z) - sink, z, { scale, rotY });
      take(x, z, proto.radius * scale * 0.7);
    };
    const rocks = (n: number, z0: number, z1: number, a: number, b: number): void => {
      for (let i = 0; i < kit.count(n, 1); i++) {
        const x = rng.range(spec.x0, spec.x1);
        const z = -rng.range(z0, z1);
        const r = rng.range(a, b);
        if (isWet(world, x) || !offPiste(x, z) || !free(x, z, r)) continue;
        kit.put(snowRock(rng.int(0, 3)), x, gy(x, z) - r * 0.25, z, { scale: r, rotY: rng.range(0, 6) });
      }
    };

    const skaters: Mover[][] = [[], []];
    const skiers: Mover[][] = [[], [], []];
    const sledges: Mover[] = [];

    /* ── The scene of this chunk ── */
    if (scene === 'forest') {
      // A woodcutter's hut with a lantern, a snowman and a dog.
      const hx = rng.range(spec.x0 + 50, spec.x1 - 50);
      if (fadeAt(hx) > 0.6 && !isWet(world, hx)) {
        house(2, hx, gy(hx, -50) - 0.3, -50, 1.25, rng.range(-0.25, 0.1));
        lamppost(hx + 8, -40, 1.1);
        kit.who(snowman(rng.int(0, 5)), hx - 9, gy(hx - 9, -38), -38, 0.2, { scale: 1.5 });
        folk(hx - 5, -37, 3, 3, 1.5);
        kit.who(dog(0), hx + 3, gy(hx + 3, -38), -38, -0.6, { scale: 1.4, jump: 0.9 });
      }
      const ix = hx > mx ? spec.x0 + 45 : spec.x1 - 45;
      if (fadeAt(ix) > 0.5 && !isWet(world, ix)) {
        put(igloo(), ix, -44, 1.5, -0.2);
        for (let i = 0; i < 6; i++) {
          const px = ix + 7 + i * 2.2;
          const pz = -38 + Math.sin(i * 1.9) * 3;
          kit.who(penguin(), px, gy(px, pz) - 0.05, pz, -Math.PI / 2 + rng.range(-0.8, 0.8), { scale: 1.35, jump: 0.8 });
        }
      }
      const groves = kit.count(6, 3);
      for (let g = 0; g < groves; g++) grove(rng.range(spec.x0, spec.x1), -rng.range(32, 140), kit.count(15, 6), 26, 0.85, 1.7);
      rocks(6, 24, 110, 1.6, 3.6);
    } else if (scene === 'village') {
      const cx = spec.x0 + rng.range(90, 150);
      if (fadeAt(cx) > 0.5) {
        const y = gy(cx, -112) - 0.4;
        kit.put(chapel(), cx, y, -112, { scale: 1.35 });
        take(cx, -112, 11);
        for (let i = 0; i < 3; i++) kit.pane(cx, y, -112, -Math.PI / 2, (-5.5 + 2.2 + i * 3) * 1.35, 3.8 * 1.35, 3.82 * 1.35, 1.0 * 1.35, 2.2 * 1.35, lamp, 0.95);
        kit.pane(cx, y, -112, 0, 0, 9.0 * 1.35, 6.45 * 1.35, 1.2, 2.2, lamp, 0.95);
      }
      const n = kit.count(7, 5);
      for (let i = 0; i < n; i++) {
        const x = spec.x0 + 24 + ((spec.x1 - spec.x0 - 48) * (i + rng.range(0.3, 0.7))) / n;
        if (fadeAt(x) < 0.5) continue;
        const z = -(i % 2 ? rng.range(66, 86) : rng.range(36, 44));
        if (!free(x, z, 8)) continue;
        house(rng.int(0, 2), x, gy(x, z) - 0.5, z, rng.range(1.1, 1.35), rng.range(-0.22, 0.22));
      }
      // The lane: lanterns, a fence, snowmen, the village out to watch.
      for (let x = spec.x0 + 12; x < spec.x1; x += 26) if (fadeAt(x) > 0.4) lamppost(x, -25);
      for (let x = spec.x0 + 4; x < spec.x1; x += 6.4) if (fadeAt(x) > 0.3 && x % 60 > 9) kit.put(snowFence(), x, gy(x, -20.5), -20.5);
      for (let i = 0; i < 4; i++) {
        const x = spec.x0 + 30 + i * 58 + rng.range(-10, 10);
        if (fadeAt(x) < 0.4) continue;
        folk(x, -23, 4, 5, 1);
        if (i % 2) kit.who(snowman(i), x + 8, gy(x + 8, -24), -24, 0.1, { scale: 1.5 });
        else kit.who(dog(i), x - 7, gy(x - 7, -23), -23, 0, { scale: 1.4, jump: 0.8 });
      }
      const sx = spec.x0 + rng.range(60, 180);
      if (fadeAt(sx) > 0.5) {
        put(chocolateStand(), sx, -30, 1.35, 0.1);
        kit.who(bunting(16), sx + 4, gy(sx + 4, -30) + 6, -30, 0);
        kit.who(smoke(0), sx, gy(sx, -30) + 8, -30, 0, { scale: 0.7, joy: 0 });
      }
      grove(spec.x0 + 60, -150, kit.count(12, 5), 40, 0.9, 1.6);
      grove(spec.x1 - 50, -160, kit.count(12, 5), 40, 0.9, 1.6);
      grove(mx, -58, kit.count(9, 4), 100, 0.7, 1.2);
    } else if (scene === 'pond') {
      // A frozen pond behind the play plane (the lake does this job where the world has water).
      const ice = pondOf(spec);
      if (ice) {
        const { x: px, z: pz, w: pw, d: pd, y: py } = ice;
        pond(kit, px, py, pz, pw, pd);
        take(px, pz, pw * 0.46);
        for (let i = 0; i < 26; i++) {
          const a = (i / 26) * Math.PI * 2;
          const bx = px + Math.cos(a) * (pw / 2 + 1.5);
          const bz = pz + Math.sin(a) * (pd / 2 + 1.5);
          const s = rng.range(2.6, 4.6);
          kit.put(i % 5 === 0 ? snowRock(i % 4) : drift(i % 4), bx, py - 0.5, bz, { scale: s * (i % 5 === 0 ? 0.8 : 1), rotY: -a + Math.PI / 2 });
        }
        for (let i = 0; i < 7; i++) {
          const a = Math.PI * (1.08 + (i / 6) * 0.84);
          lamppost(px + Math.cos(a) * (pw / 2 + 7), pz + Math.sin(a) * (pd / 2 + 7), 1.2);
        }
        // Skaters going round, each on a line of their own.
        const ns = kit.count(13, 6);
        for (let i = 0; i < ns; i++) {
          const rx = pw * rng.range(0.16, 0.42);
          const rz = pd * rng.range(0.16, 0.4);
          const ox = rng.range(-6, 6);
          const oz = rng.range(-5, 5);
          const lobes = i % 4 === 3 ? 2 : 1;
          const path = new Float32Array(48 * 3);
          for (let k = 0; k < 48; k++) {
            const a = (k / 48) * Math.PI * 2;
            path.set([px + ox + Math.cos(a) * rx, py + 0.02, pz + oz + (lobes === 2 ? Math.sin(a * 2) * rz * 0.6 : Math.sin(a) * rz * (1 + 0.12 * Math.sin(a * 3 + i)))], k * 3);
          }
          skaters[i % 2]!.push({ x: 0, y: 0, z: 0, rotY: 0, scale: rng.range(1.25, 1.5), phase: rng.next(), kind: 'path', speed: rng.range(0.028, 0.05), path });
        }
        for (let i = 0; i < 5; i++) kit.who(penguin(), px - 20 + i * 2.6, py, pz + 27 - (i % 2) * 2, -Math.PI / 2 + rng.range(-1, 1), { scale: 1.3, jump: 0.7 });
        const hx = px + pw / 2 + 15;
        if (hx < spec.x1 - 4) house(2, hx, gy(hx, pz - 12) - 0.4, pz - 12, 1.2, -0.25);
        put(chocolateStand(), px - pw / 2 - 12, -46, 1.35, 0.2);
        folk(px - pw / 2 - 11, -38, 6, 6, 2);
        folk(px + 10, pz + pd / 2 + 9, 5, 26, 1);
        grove(px - pw / 2 - 20, pz - 40, kit.count(14, 6), 24, 0.9, 1.6);
        grove(px + 20, pz - 80, kit.count(18, 8), 44, 0.9, 1.8);
      } else if (wet.length) {
        // Lakeshore: a boat hut on the near bank, firs on the far side.
        const r = wet[0]!;
        const sx = Math.min(spec.x1 - 20, Math.max(spec.x0 + 20, r.x1 + 34));
        house(2, sx, gy(sx, -45) - 0.3, -45, 1.25, -0.2);
        lamppost(sx - 10, -32, 1.1);
        folk(sx, -34, 5, 6, 1.5);
        grove(mx, -250, kit.count(20, 8), 60, 1, 1.8);
      }
      for (let g = 0; g < 2; g++) grove(rng.range(spec.x0, spec.x1), -rng.range(28, 50), kit.count(6, 3), 18, 0.7, 1.2);
    } else if (scene === 'cable') {
      buildCableCar(kit, gy, house, take, peakColors(kit, spec.x0 + 160, 'mid'));
      if (pisteHere) {
        // Gates down the piste, a finish arch, skiers swinging from side to side.
        for (let d = 52; d < 300; d += 21) {
          const k = Math.round(d / 21);
          const x = pisteX(spec.x0, d) + (k % 2 ? 5.5 : -5.5);
          kit.put(gate(), x, gy(x, -d), -d, { scale: 1.35, vars: { c: k % 2 ? 0xf0343c : 0x2f7fe8 } });
        }
        const fx = pisteX(spec.x0, 33);
        kit.put(finishArch(), fx, gy(fx, -33) - 0.2, -33, { scale: 1.35 });
        folk(fx - 16, -27, 8, 6, 2);
        folk(fx + 17, -27, 8, 6, 2);
        kit.who(bunting(18), fx - 29, gy(fx - 29, -30) + 5, -30, 0);
        for (const s of [-1, 1]) for (let i = 0; i < 2; i++) kit.who(flag(i ? 0xffc533 : 0xf0343c, 0xffffff, 6), fx + s * (13 + i * 5), gy(fx + s * (13 + i * 5), -32), -32, 0);
        const line = (swing: number, wave: number, off: number, from: number): Float32Array => {
          const n = 90;
          const path = new Float32Array(n * 3);
          for (let k = 0; k < n; k++) {
            const d = from - (k / (n - 1)) * (from - 19);
            const x = pisteX(spec.x0, d) + Math.sin(d * wave + off) * swing;
            path.set([x, gy(x, -d) + 0.02, -d], k * 3);
          }
          return path;
        };
        const nk = kit.count(9, 5);
        for (let i = 0; i < nk; i++) skiers[i % 3]!.push({ x: 0, y: 0, z: 0, rotY: 0, scale: rng.range(1.35, 1.55), phase: i / nk + rng.range(-0.03, 0.03), kind: 'path', speed: rng.range(0.038, 0.05), path: line(rng.range(4, 8), rng.range(0.07, 0.11), rng.range(0, 6), rng.range(270, 325)), open: true });
        for (let i = 0; i < 2; i++) sledges.push({ x: 0, y: 0, z: 0, rotY: 0, scale: 1.4, phase: i * 0.5 + 0.2, kind: 'path', speed: 0.06, path: line(3, 0.03, i * 3, 150), open: true });
      }
      grove(spec.x0 + 45, -100, kit.count(18, 8), 40, 0.9, 1.7);
      grove(spec.x0 + 200, -80, kit.count(16, 7), 34, 0.8, 1.6);
      rocks(3, 24, 60, 1.4, 2.6);
    } else {
      // Crags: rocky spurs close behind the plane, a hut with a flag on the highest, ibex, the yeti.
      const n = kit.count(4, 3);
      let best = { x: 0, z: 0, y: -1e9 };
      for (let i = 0; i < n; i++) {
        const x = spec.x0 + (240 * (i + rng.range(0.25, 0.75))) / n;
        if (fadeAt(x) < 0.4) continue;
        const z = -rng.range(150, 250);
        const h = rng.range(45, 90) * fadeAt(x);
        const top = peak(kit.solid, rng, x, gy(x, z) - 4, z, h * 0.95, h, peakColors(kit, x, 'near'), { snow: rng.range(0.45, 0.62), depth: 0.85, flatTop: i === 0 ? 0.78 : undefined });
        take(x, z, h * 0.95);
        if (i === 0) best = { x, z, y: top };
      }
      if (best.y > -1e8) {
        house(2, best.x, best.y + 0.4, best.z, 1.2, 0.1);
        kit.who(flag(0xf0343c, 0xffffff, 9), best.x + 8, best.y + 0.4, best.z + 2, 0, { scale: 1.2 });
      }
      const yx = spec.x0 + rng.range(150, 200);
      if (fadeAt(yx) > 0.5) {
        // The yeti's ledge, with a frozen waterfall next to it.
        kit.put(iceFall(), yx + 16, gy(yx + 16, -72) - 1, -72, { scale: 1.1 });
        for (let i = 0; i < 6; i++) kit.put(snowRock(i % 4), yx - 9 + i * 7.5, gy(yx, -74) + (i > 1 ? 3 : -1), -76 - (i % 2) * 3, { scale: 6 + (i % 3) * 1.8, rotY: i });
        take(yx + 8, -72, 26);
        kit.who(yeti(), yx - 4, gy(yx - 4, -52) - 0.2, -52, 0.25, { scale: 1.5, jump: 1.2 });
        folk(yx - 22, -34, 3, 3, 1);
      }
      for (let i = 0; i < 6; i++) {
        const x = rng.range(spec.x0 + 5, spec.x1 - 5);
        const z = -rng.range(26, 70);
        if (free(x, z, 3) && fadeAt(x) > 0.3) kit.who(goat(), x, gy(x, z), z, rng.range(-3, 3), { scale: 1.45, jump: 1.2 });
      }
      for (let g = 0; g < 3; g++) grove(rng.range(spec.x0, spec.x1), -rng.range(30, 120), kit.count(11, 5), 24, 0.8, 1.6);
      rocks(9, 24, 100, 1.8, 4.5);
    }

    /* ── Everywhere: somebody waving now and then, choughs in the air ── */
    for (let i = 0; i < 2; i++) {
      const x = rng.range(spec.x0 + 10, spec.x1 - 10);
      if (!isWet(world, x) && fadeAt(x) > 0.2 && free(x, -24, 3)) folk(x, -23, 2, 2, 1);
    }
    const birds: Mover[] = [];
    for (let i = 0; i < 3; i++) birds.push({ x: mx + 30, y: gy(mx, -120) + 34 + i * 6, z: -110, rotY: 0, scale: 1.4, phase: i * 5 + rng.next() * 3, kind: 'fly', speed: 0.7, range: 24 + i * 6 });
    kit.movers(critterGeometry(flyer(1)), birds, true);
    skaters.forEach((m, i) => kit.movers(critterGeometry(skater(i * 5 + 3)), m, true));
    skiers.forEach((m, i) => kit.movers(critterGeometry(skier(i * 5 + 2)), m, true));
    kit.movers(critterGeometry(sledge(4)), sledges, true);

    /* ── In front of the plane: a few low saplings and snowy stones, sparse ── */
    for (let i = 0; i < kit.count(6, 2); i++) grove(rng.range(spec.x0, spec.x1), rng.range(40, 260), kit.count(5, 2), 16, 0.4, 0.55);
    for (let i = 0; i < kit.count(12, 5); i++) {
      const x = rng.range(spec.x0, spec.x1);
      const z = rng.range(22, 300);
      if (waterDistance(world, x, 60) < 60) continue;
      const r = rng.range(2.5, 6);
      kit.put(drift(rng.int(0, 3)), x, gy(x, z) - r * 0.12, z, { scale: [r, r * 0.6, r], rotY: rng.range(-0.4, 0.4) });
    }
    for (let i = 0; i < kit.count(6, 2); i++) {
      const x = rng.range(spec.x0, spec.x1);
      const z = rng.range(24, 260);
      if (isWet(world, x) || waterDistance(world, x, 40) < 40) continue;
      kit.put(snowRock(rng.int(0, 3)), x, gy(x, z) - 0.2, z, { scale: rng.range(0.7, 1.5), rotY: rng.range(0, 6) });
    }

    if (farTrees.length) kit.group.add(named(instances(firGeometry(world, 0, true), toon(), farTrees, farCols), 'firs-far'));
    nearTrees.forEach((m, v) => {
      if (!m.length) return;
      const mesh = named(instances(firGeometry(world, v), toon(), m, nearCols[v]), 'firs');
      mesh.userData.casts = true;
      kit.group.add(mesh);
    });

    /* ── Drifting snow around the rocket's height ── */
    const flakes = kit.count(900, 200);
    const sp = new Float32Array(flakes * 3);
    const seed = new Float32Array(flakes);
    for (let i = 0; i < flakes; i++) {
      sp[i * 3] = rng.range(spec.x0, spec.x1);
      sp[i * 3 + 1] = rng.range(0, 260);
      sp[i * 3 + 2] = rng.range(-170, 240);
      seed[i] = rng.next();
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    sg.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
    sg.boundingSphere = new THREE.Sphere(new THREE.Vector3((spec.x0 + spec.x1) / 2, 130, 30), 330);
    const snow = new THREE.Points(sg, snowMaterial());
    snow.name = 'snow';
    snow.renderOrder = 7;
    snow.onBeforeRender = snowScale;
    const base = gy((spec.x0 + spec.x1) / 2, 0);
    kit.group.add(snow);
    kit.anim((frame) => {
      snow.position.y = Math.max(base - 20, frame.rocket.y - 150);
      // Flakes catch the pink of the sky.
      colorAt(spec.world, frame.rocket.x, 'foam', snowColor).lerp(c1.setHex(colorAt(spec.world, frame.rocket.x, 'light', c2).getHex()), 0.18);
    });

    return kit.finish();
  },
  update(chunk, frame) {
    kitUniforms.uTime.value = frame.time;
    runAnims(chunk, frame);
  },
  dispose: disposeChunk,
};

const snowColor = (snowMaterial().uniforms.uColor!.value as THREE.Color);
const sizeVec = new THREE.Vector2();
function snowScale(this: THREE.Points, renderer: THREE.WebGLRenderer, _s: THREE.Scene, camera: THREE.Camera): void {
  renderer.getDrawingBufferSize(sizeVec);
  (this.material as THREE.ShaderMaterial).uniforms.uScale!.value = sizeVec.y / (2 * Math.tan(((camera as THREE.PerspectiveCamera).fov * Math.PI) / 360));
}


function named<T extends THREE.Object3D>(o: T, name: string): T {
  o.name = name;
  return o;
}

/** A flat sheet of ice with a frosted rim, a deep blue middle and the lines that skates have cut into it. */
function pond(kit: Kit, px: number, py: number, pz: number, pw: number, pd: number): void {
  const pos: number[] = [px, py, pz];
  const cols: number[] = [];
  const idx: number[] = [];
  const seg = 44;
  const rows = [0.4, 0.72, 0.9, 1.0, 1.07];
  const edge = (a: number): number => 1 + 0.05 * Math.sin(a * 3 + 1) + 0.03 * Math.sin(a * 5);
  for (const r of rows) for (let i = 0; i < seg; i++) {
    const a = (i / seg) * Math.PI * 2;
    pos.push(px + (Math.cos(a) * pw * r * edge(a)) / 2, py, pz + (Math.sin(a) * pd * r * edge(a)) / 2);
  }
  for (let i = 0; i < seg; i++) idx.push(0, 1 + ((i + 1) % seg), 1 + i);
  for (let q = 0; q < rows.length - 1; q++) for (let i = 0; i < seg; i++) {
    const a = 1 + q * seg + i;
    const b = 1 + q * seg + ((i + 1) % seg);
    idx.push(a, b, a + seg, b, b + seg, a + seg);
  }
  const water = kit.col(px, 'water');
  const deep = kit.col(px, 'waterDeep');
  const tone = [mix(water, deep, 0.45), mix(water, deep, 0.3), mix(water, 0xffffff, 0.12), mix(water, 0xffffff, 0.45), 0xffffff];
  for (let i = 0; i < pos.length / 3; i++) {
    c1.setHex(tone[i === 0 ? 0 : Math.floor((i - 1) / seg)]!);
    cols.push(c1.r, c1.g, c1.b);
  }
  // Skate lines: long loops and a few swirls, a hand wide.
  const line = (cx: number, cz: number, rx: number, rz: number, from: number, to: number, w: number): void => {
    const n = 26;
    const start = pos.length / 3;
    for (let i = 0; i <= n; i++) {
      const a = from + ((to - from) * i) / n;
      const fat = w * Math.sin((i / n) * Math.PI) + 0.02;
      for (const s of [-1, 1]) {
        pos.push(cx + Math.cos(a) * (rx + s * fat), py + 0.03, cz + Math.sin(a) * (rz + s * fat));
        cols.push(0.94, 0.98, 1);
      }
      if (i) idx.push(start + i * 2 - 2, start + i * 2, start + i * 2 - 1, start + i * 2 - 1, start + i * 2, start + i * 2 + 1);
    }
  };
  for (let i = 0; i < 15; i++) {
    const big = i < 9;
    const f = 0.12 + ((i * 0.37) % 1) * 0.3;
    const from = i * 1.9;
    line(px + Math.sin(i * 2.7) * pw * (big ? 0.05 : 0.24), pz + Math.cos(i * 1.7) * pd * (big ? 0.05 : 0.2), big ? pw * f : 3 + (i % 3) * 1.6, big ? pd * f : 3 + (i % 3) * 1.6, from, from + (big ? 2.2 + (i % 3) : 5.6), big ? 0.24 : 0.17);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute('surf', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3), 1));
  g.setIndex(idx);
  const mesh = new THREE.Mesh(g, toon({ rim: 0.35, land: true }));
  mesh.name = 'pond';
  kit.group.add(mesh);
}

/**
 * The cable car: a valley station by the track, pylons up the slope and a top station on the
 * shoulder of a mountain, two cabins passing each other (animated).
 */
function buildCableCar(kit: Kit, gy: (x: number, z: number) => number, house: (v: number, x: number, y: number, z: number, scale: number, rotY: number) => void, take: (x: number, z: number, r: number) => void, pc: PeakColors): void {
  const { rng } = kit;
  const x0 = kit.x0;
  const steel = 0x5a64a8;
  // Top station on a mountain shoulder.
  const tx = x0 + 175;
  const tz = -430;
  const topY = peak(kit.far, rng, tx, gy(tx, tz) - 6, tz, 180, 190, pc, { snow: 0.4, depth: 0.8, flatTop: 0.66 });
  // A second, taller peak behind it.
  peak(kit.far, rng, tx + 120, gy(tx + 120, tz - 200) - 6, tz - 200, 270, 390, pc, { snow: 0.38, depth: 0.75 });
  const vx = x0 + 40;
  const vz = -44;
  const vy = gy(vx, vz);
  house(1, vx, vy - 0.4, vz, 1.5, 0);
  house(1, tx, topY + 1, tz + 6, 1.7, 0);
  take(vx, vz, 14);
  const a = new THREE.Vector3(vx + 6, vy + 15, vz - 6);
  const b = new THREE.Vector3(tx - 6, topY + 13, tz + 6);
  // Pylons along the line, standing on the ground below it.
  const pts: THREE.Vector3[] = [a];
  const n = 3;
  for (let i = 1; i <= n; i++) {
    const t = i / (n + 1);
    const px = a.x + (b.x - a.x) * t;
    const pz = a.z + (b.z - a.z) * t;
    const g = gy(px, pz);
    const lineY = a.y + (b.y - a.y) * t;
    const top = Math.max(g + 18, lineY + Math.sin(t * Math.PI) * 10);
    const spread = 2 + (top - g) * 0.06;
    beam(kit, px - spread, g - 1, pz, px - 0.5, top, pz, 0.6, steel, 6);
    beam(kit, px + spread, g - 1, pz, px + 0.5, top, pz, 0.6, steel, 6);
    for (const k of [0.25, 0.5, 0.75]) beam(kit, px - spread * (1 - k), g + (top - g) * k, pz, px + spread * (1 - k), g + (top - g) * k, pz, 0.35, steel, 6);
    kit.solid.roundBox(px, top + 0.4, pz, 8, 1, 1.4, 0.3, 0xf0343c, 0xffffff);
    take(px, pz, 4);
    kit.light(px + 3.6, top + 1.4, pz, 3, 0xff6a5a, 2.2, i * 0.1, 0.8);
    pts.push(new THREE.Vector3(px, top + 0.4, pz));
  }
  pts.push(b);
  // Two cables, a little apart, so the cabins pass each other.
  const offset = 2.8;
  for (const side of [-1, 1]) {
    for (let i = 0; i < pts.length - 1; i++) {
      const p = pts[i]!;
      const q = pts[i + 1]!;
      beam(kit, p.x + side * offset, p.y, p.z, q.x + side * offset, q.y, q.z, 0.16, 0x3a4178, 4);
    }
  }
  // Cumulative lengths for moving the cabins.
  const lens = [0];
  for (let i = 1; i < pts.length; i++) lens.push(lens[i - 1]! + pts[i]!.distanceTo(pts[i - 1]!));
  const total = lens[lens.length - 1]!;
  const at = (s: number, out: THREE.Vector3): THREE.Vector3 => {
    const d = s * total;
    let i = 1;
    while (i < lens.length - 1 && lens[i]! < d) i++;
    const t = (d - lens[i - 1]!) / (lens[i]! - lens[i - 1]!);
    return out.lerpVectors(pts[i - 1]!, pts[i]!, Math.min(1, Math.max(0, t)));
  };
  cabinGeo ??= protoGeometry(cabin(), kit.spec.world, 6000);
  cabinGeo.userData.shared = true;
  const cabins = new THREE.InstancedMesh(cabinGeo, toon(), 2);
  cabins.name = 'cabins';
  cabins.frustumCulled = false;
  const v = new THREE.Vector3();
  const m = new THREE.Matrix4();
  const place = (time: number): void => {
    const s = (Math.sin(time * 0.06) + 1) / 2;
    for (let k = 0; k < 2; k++) {
      at(k === 0 ? s : 1 - s, v);
      m.makeRotationZ(Math.sin(time * 0.9 + k) * 0.05).setPosition(v.x + (k === 0 ? -offset : offset), v.y, v.z);
      m.scale(new THREE.Vector3(1.3, 1.3, 1.3));
      cabins.setMatrixAt(k, m);
    }
    cabins.instanceMatrix.needsUpdate = true;
  };
  place(0);
  kit.group.add(cabins);
  kit.anim((frame) => place(frame.time));
}
let cabinGeo: THREE.BufferGeometry | null = null;
