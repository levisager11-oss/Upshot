/**
 * Snowy mountains (5 to 7 km, pink sunset). Snowfields at the play plane, valley slopes rising
 * behind, two layers of big faceted peaks catching pink light on one side and blue-violet shade
 * on the other, snowy pine forests, a chalet village with warm windows and a chapel, a cable car
 * up a mountain, a frozen pond (a lake where the world has water) and drifting snow.
 *
 * Each chunk is one "scene" (forest, village, pond, cable car, crags) in a fixed order along the
 * region, so the stretch tells a little story instead of repeating one tile.
 */
import * as THREE from 'three';
import { noise1, smoothstep } from '../../core/math';
import type { ChunkSpec, SceneryProvider } from '../contracts';
import { colorAt, mix, shade, water as waterMat } from '../style';
import { alpineColors, beam, rockShape, boulder, cabinGeometry, chalet, chapel, fence, lantern, pineGeoFar, pineGeoNear, pineMaterial, type AlpineColors } from './kitB/alpine';
import { Kit, disposeChunk, instances, runAnims, trs } from './kitB/kit';
import { kitUniforms, snowMaterial } from './kitB/lights';
import { SUN_DIR, peak, type PeakColors } from './kitB/peaks';
import { WATER_BED, borderFade, buildGround, buildWater, groundAt, isWet, waterDistance, wetRuns, type GroundStyle } from './kitB/terrain';

type Scene = 'forest' | 'village' | 'pond' | 'cable' | 'crags';
const ORDER: Scene[] = ['forest', 'village', 'pond', 'cable', 'forest', 'crags', 'village', 'forest'];

const c1 = new THREE.Color();
const c2 = new THREE.Color();
const c3 = new THREE.Color();

function groundStyle(spec: ChunkSpec): GroundStyle {
  const world = spec.world;
  return {
    shape(x, z, base) {
      const fade = borderFade(world, x);
      let h: number;
      if (z > 0) {
        // In front: soft drifts that fall away toward the camera (never hide the rocket).
        const drift = noise1(x / 38 + z / 61, 3) * 1.6 + noise1(x / 13 - z / 21, 4) * 0.5;
        h = base - (z - 15) * 0.018 + drift;
      } else {
        const d = -z - 15;
        const hills = noise1(x / 170 + z / 420, 21);
        const ridge = noise1(x / 62 - z / 140, 22);
        h = base + d * 0.075 + Math.max(0, d - 220) * 0.07 + hills * (2.5 + d * 0.065) + ridge * (0.8 + d * 0.02);
        h = Math.max(h, base + d * 0.02);
      }
      h = base + (h - base) * fade;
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
      const lit = smoothstep(-0.05, 0.5, n.dot(SUN_DIR));
      const ground = c2.setHex(colAt(spec, x, 'ground'));
      const dark = c3.setHex(colAt(spec, x, 'groundDark'));
      out.copy(dark).lerp(ground, 0.35 + lit * 0.65);
      // Pink sunset on the slopes facing the sun.
      out.lerp(c1.setHex(colAt(spec, x, 'light')), lit * 0.1 * smoothstep(0.5, 1, n.y));
      // Wind-blown patches and blue hollows.
      const patch = noise1(x / 23 + z / 37, 9) * 0.5 + noise1(x / 7 - z / 11, 10) * 0.2;
      out.lerp(dark, Math.max(0, patch) * 0.45);
      // Rock where it is steep.
      if (n.y < 0.86) out.lerp(c1.setHex(shade(colAt(spec, x, 'groundAccent'), -0.1)), smoothstep(0.86, 0.7, n.y));
      // The groomed track the rocket slides along.
      const az = Math.abs(z);
      if (az < 12) out.lerp(dark, 0.18);
      // Under the ice (seen at the shore).
      if (y < -0.3 && waterDistance(spec.world, x, 96) < 96) out.copy(c1.setHex(colAt(spec, x, 'waterDeep')));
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
  const far = kit.col(x, 'far');
  const mid = kit.col(x, 'mid');
  const light = kit.col(x, 'light');
  const ground = kit.col(x, 'ground');
  const dark = kit.col(x, 'groundDark');
  const haze = kit.col(x, 'haze');
  if (layer === 'far') {
    return {
      rockLit: new THREE.Color(mix(mid, light, 0.3)),
      rockShade: new THREE.Color(shade(mix(mid, kit.col(x, 'near'), 0.5), -0.1)),
      snowLit: new THREE.Color(mix(ground, light, 0.3)),
      snowShade: new THREE.Color(mix(dark, mid, 0.3)),
      foot: new THREE.Color(mix(haze, far, 0.4)),
    };
  }
  if (layer === 'mid') {
    return {
      rockLit: new THREE.Color(mix(mid, light, 0.22)),
      rockShade: new THREE.Color(shade(kit.col(x, 'near'), -0.12)),
      snowLit: new THREE.Color(mix(ground, light, 0.22)),
      snowShade: new THREE.Color(mix(dark, mid, 0.35)),
      foot: new THREE.Color(shade(kit.col(x, 'propA'), -0.1)),
    };
  }
  const near = kit.col(x, 'near');
  return {
    rockLit: new THREE.Color(mix(near, light, 0.3)),
    rockShade: new THREE.Color(shade(near, -0.15)),
    snowLit: new THREE.Color(mix(ground, light, 0.2)),
    snowShade: new THREE.Color(dark),
    foot: new THREE.Color(shade(kit.col(x, 'propA'), -0.05)),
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
    const local = Math.floor((spec.x0 + 120 - span.start) / 240);
    const scene = ORDER[(local + span.lap * 3) % ORDER.length]!;
    const wet = wetRuns(world, spec.x0, spec.x1);

    buildGround(kit, style);
    // Water: frozen-looking lakes where the world has water.
    const areas = wet
      .map((r) => ({ x0: Math.max(spec.x0, r.x0 - 70), x1: Math.min(spec.x1, r.x1 + 70), zNear: 430, zFar: -210 }))
      .filter((a) => a.x1 > a.x0);
    const iceCol = (x: number, z: number, out: THREE.Color): void => {
      out.setHex(mix(kit.col(x, 'water'), kit.col(x, 'foam'), 0.68));
      const wd = waterDistance(world, x, 64);
      out.lerp(c1.setHex(kit.col(x, 'waterDeep')), smoothstep(30, -10, wd) * smoothstep(240, 20, Math.abs(z)) * 0.35);
    };
    buildWater(kit, areas, iceCol);

    /* ── Far range: big peaks sinking into the haze ── */
    const nFar = 3;
    for (let i = 0; i < nFar; i++) {
      const x = spec.x0 + (240 * (i + rng.range(0.1, 0.9))) / nFar;
      const z = -rng.range(1050, 1550);
      const f = 0.45 + 0.55 * fadeAt(x);
      const h = rng.range(360, 680) * f;
      peak(kit.solid, rng, x, gy(x, z) - 10, z, h * rng.range(0.6, 0.85), h, peakColors(kit, x, 'far'), { snow: 0.42, segments: 10, depth: 0.7 });
    }
    // The Horn: one great peak you remember, a third of the way in (every lap).
    const hornX = span.start + 640;
    if (hornX >= spec.x0 && hornX < spec.x1) {
      peak(kit.solid, rng.fork(77), hornX, gy(hornX, -1250) - 20, -1250, 430, 980, peakColors(kit, hornX, 'far'), { snow: 0.35, segments: 11, depth: 0.6 });
    }

    /* ── Middle range: closer peaks with forest at their feet ── */
    const nMid = scene === 'cable' ? 1 : 2;
    for (let i = 0; i < nMid; i++) {
      const x = spec.x0 + (240 * (i + rng.range(0.15, 0.85))) / nMid;
      const z = -rng.range(540, 820);
      const f = 0.35 + 0.65 * fadeAt(x);
      const h = rng.range(130, 260) * f;
      peak(kit.solid, rng, x, gy(x, z) - 8, z, h * rng.range(0.85, 1.15), h, peakColors(kit, x, 'mid'), { snow: 0.5, depth: 0.8 });
    }

    /* ── Forests: far pines on the slopes, near pines in groves ── */
    const farPines: THREE.Matrix4[] = [];
    const farCols: THREE.Color[] = [];
    const nearPines: THREE.Matrix4[] = [];
    const nearCols: THREE.Color[] = [];
    const tint = (k: number): THREE.Color => new THREE.Color().setScalar(k);
    const nFarPines = kit.count(scene === 'forest' ? 120 : 80);
    for (let i = 0; i < nFarPines; i++) {
      const x = rng.range(spec.x0, spec.x1);
      // Clustered: pines grow in bands along the slopes.
      const z = -rng.range(170, 470);
      if (noise1(x / 45 + z / 70, 31) < -0.15) continue;
      if (rng.next() > fadeAt(x) + 0.1) continue;
      const s = rng.range(1.0, 2.0);
      farPines.push(trs(x, gy(x, z) - 0.5, z, rng.range(0, 6), s, s * rng.range(0.9, 1.25), s));
      farCols.push(tint(rng.range(0.82, 1.05)));
    }
    const grove = (cx: number, cz: number, n: number, spread: number, smin: number, smax: number): void => {
      for (let i = 0; i < n; i++) {
        const x = cx + rng.range(-spread, spread);
        const z = cz + rng.range(-spread, spread) * 0.6;
        if (x < spec.x0 || x >= spec.x1) continue;
        if (z > -18 && z < 16) continue;
        if (rng.next() > fadeAt(x) + 0.05) continue;
        if (isWet(world, x) && z > -200) continue;
        const front = z > 0;
        const s = front ? rng.range(0.38, 0.6) : rng.range(smin, smax);
        nearPines.push(trs(x, gy(x, z) - 0.3, z, rng.range(0, 6), s, s * rng.range(0.9, 1.2), s));
        nearCols.push(tint(rng.range(0.85, 1.08)));
      }
    };

    const ac = alpineColors(kit, (spec.x0 + spec.x1) / 2);
    const rockCol = shade(kit.col(spec.x0 + 120, 'groundAccent'), -0.1);

    /* ── The scene of this chunk ── */
    if (scene === 'forest') {
      const groves = kit.count(5, 2);
      for (let g = 0; g < groves; g++) grove(rng.range(spec.x0, spec.x1), -rng.range(35, 140), kit.count(14, 5), 26, 0.8, 1.7);
      for (let i = 0; i < kit.count(6, 2); i++) {
        const x = rng.range(spec.x0, spec.x1);
        const z = -rng.range(22, 120);
        boulder(kit, rng, x, gy(x, z), z, rng.range(1.5, 4), ac, rockCol);
      }
      // A woodcutter's hut with a lantern.
      const hx = rng.range(spec.x0 + 50, spec.x1 - 50);
      if (fadeAt(hx) > 0.6) {
        chalet(kit, rng, hx, gy(hx, -58), -58, 6, 6, 3.2, ac);
        lantern(kit, hx + 6, gy(hx + 6, -50), -50, ac);
      }
    } else if (scene === 'village') {
      const n = kit.count(7, 4);
      const used: number[] = [];
      for (let i = 0; i < n; i++) {
        const x = spec.x0 + 22 + ((spec.x1 - spec.x0 - 44) * (i + rng.range(0.2, 0.8))) / n;
        if (fadeAt(x) < 0.5) continue;
        const z = -rng.range(34, 105);
        const w = rng.range(8, 12);
        chalet(kit, rng, x, gy(x, z) - 0.4, z, w, rng.range(8, 11), rng.range(3.6, 6.5), ac);
        used.push(x);
      }
      const cx = spec.x0 + rng.range(80, 160);
      if (fadeAt(cx) > 0.5) chapel(kit, rng, cx, gy(cx, -135) - 0.4, -135, ac);
      // Lanterns along the lane between the houses and the track.
      for (let x = spec.x0 + 12; x < spec.x1; x += 26) if (fadeAt(x) > 0.4) lantern(kit, x, gy(x, -24), -24, ac);
      fence(kit, spec.x0 + 4, spec.x1 - 4, -20, (x) => gy(x, -20), ac);
      grove(spec.x0 + 60, -150, kit.count(10, 4), 40, 0.9, 1.6);
      grove(spec.x1 - 50, -160, kit.count(10, 4), 40, 0.9, 1.6);
      void used;
    } else if (scene === 'pond') {
      // A frozen pond behind the play plane (the lake does this job where the world has water).
      if (!wet.length) {
        const px = (spec.x0 + spec.x1) / 2 + rng.range(-20, 20);
        const pz = -105;
        const pw = 130;
        const pd = 80;
        const py = gy(px, pz) + 0.05;
        // The pond lies in a hollow: a ring of snowbanks around a flat sheet of ice.
        const ice = new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2);
        ice.scale(pw / 2, 1, pd / 2);
        ice.translate(px, py + 0.35, pz);
        const cols: number[] = [];
        const pa = ice.getAttribute('position');
        for (let i = 0; i < pa.count; i++) {
          iceCol(pa.getX(i), pa.getZ(i), c1);
          const r = Math.hypot((pa.getX(i) - px) / (pw / 2), (pa.getZ(i) - pz) / (pd / 2));
          c1.lerp(c2.setHex(kit.col(px, 'foam')), smoothstep(0.7, 1, r) * 0.5);
          cols.push(c1.r, c1.g, c1.b);
        }
        ice.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
        ice.deleteAttribute('uv');
        const iceMesh = new THREE.Mesh(ice, waterMat());
        iceMesh.name = 'pond';
        kit.group.add(iceMesh);
        // Snowbank rim.
        for (let i = 0; i < 22; i++) {
          const a = (i / 22) * Math.PI * 2;
          const bx = px + Math.cos(a) * (pw / 2 + 2);
          const bz = pz + Math.sin(a) * (pd / 2 + 2);
          if (bz > -18) continue;
          boulder(kit, rng, bx, py - 0.5, bz, rng.range(2.5, 4.5), ac, kit.col(px, 'groundDark'));
        }
        // Lanterns around the ice and a little skating hut.
        for (let i = 0; i < 7; i++) {
          const a = Math.PI * (1.1 + (i / 6) * 0.8);
          const lx = px + Math.cos(a) * (pw / 2 + 6);
          const lz = pz + Math.sin(a) * (pd / 2 + 6);
          lantern(kit, lx, gy(lx, lz), lz, ac, 3.8);
        }
        for (let i = 0; i < 6; i++) {
          const a = Math.PI * (0.2 + (i / 5) * 0.6);
          const lx = px + Math.cos(a) * (pw / 2 + 5);
          const lz = pz + Math.sin(a) * (pd / 2 + 4) * 0.2 - 8;
          if (lz > -20) continue;
          kit.light(lx, py + 3.5, lz, 3.5, kit.col(px, 'lamp'), -5, -1, 0.6);
        }
        chalet(kit, rng, px + pw / 2 + 14, gy(px + pw / 2 + 14, pz - 20) - 0.3, pz - 20, 7, 6, 3.2, ac);
        grove(px - pw / 2 - 20, pz - 40, kit.count(12, 5), 24, 0.9, 1.6);
        grove(px + 20, pz - 75, kit.count(14, 6), 40, 0.9, 1.8);
      } else {
        // Lakeshore: a boat hut on the near bank, pines on the far side.
        const r = wet[0]!;
        const sx = Math.min(spec.x1 - 20, Math.max(spec.x0 + 20, r.x1 + 30));
        chalet(kit, rng, sx, gy(sx, -45), -45, 7, 6, 3.4, ac);
        lantern(kit, sx - 8, gy(sx - 8, -30), -30, ac);
        grove((spec.x0 + spec.x1) / 2, -250, kit.count(18, 6), 60, 1, 1.8);
      }
      for (let g = 0; g < 2; g++) grove(rng.range(spec.x0, spec.x1), -rng.range(30, 60), kit.count(6, 2), 18, 0.7, 1.3);
    } else if (scene === 'cable') {
      buildCableCar(kit, gy, ac, peakColors(kit, spec.x0 + 160, 'mid'));
      grove(spec.x0 + 40, -90, kit.count(16, 6), 35, 0.9, 1.7);
      grove(spec.x0 + 190, -70, kit.count(12, 5), 30, 0.8, 1.5);
    } else {
      // Crags: rocky spurs close behind the plane, a mountain hut with a flag on the highest.
      const n = kit.count(4, 2);
      let best = { x: 0, z: 0, y: -1e9 };
      for (let i = 0; i < n; i++) {
        const x = spec.x0 + (240 * (i + rng.range(0.2, 0.8))) / n;
        if (fadeAt(x) < 0.4) continue;
        const z = -rng.range(150, 260);
        const h = rng.range(45, 95) * fadeAt(x);
        const top = peak(kit.solid, rng, x, gy(x, z) - 4, z, h * 0.9, h, peakColors(kit, x, 'near'), { snow: 0.62, segments: 8, depth: 0.85, flatTop: i === 0 ? 0.82 : 0 });
        if (i === 0) best = { x, z, y: top };
      }
      if (best.y > -1e8) {
        chalet(kit, rng, best.x, best.y - 0.6, best.z, 6, 5, 3, ac);
        kit.solid.box(best.x + 6, best.y - 0.5, best.z + 2, 0.35, 9, 0.35, c1.setHex(ac.timber));
        kit.solid.box(best.x + 7.4, best.y + 6.9, best.z + 2, 2.6, 1.6, 0.3, c1.setHex(kit.col(best.x, 'propA')));
        kit.light(best.x, best.y + 2, best.z + 4, 9, kit.col(best.x, 'lamp'), -7, -1, 0.6);
      }
      for (let g = 0; g < 3; g++) grove(rng.range(spec.x0, spec.x1), -rng.range(30, 120), kit.count(10, 4), 24, 0.8, 1.6);
      for (let i = 0; i < kit.count(5, 2); i++) {
        const x = rng.range(spec.x0, spec.x1);
        const z = -rng.range(25, 90);
        boulder(kit, rng, x, gy(x, z), z, rng.range(2, 5), ac, rockCol);
      }
    }

    /* ── In front of the plane: a few low saplings and snowy stones, sparse ── */
    for (let i = 0; i < kit.count(6, 2); i++) grove(rng.range(spec.x0, spec.x1), rng.range(40, 260), kit.count(5, 2), 16, 0.4, 0.55);
    // Soft snow drifts: rounded mounds with blue shadow sides.
    const driftHi = new THREE.Color();
    const driftLo = new THREE.Color();
    for (let i = 0; i < kit.count(10, 4); i++) {
      const x = rng.range(spec.x0, spec.x1);
      const z = rng.range(22, 300);
      if (waterDistance(world, x, 60) < 60) continue;
      const r = rng.range(3, 8);
      driftHi.setHex(kit.col(x, 'ground'));
      driftLo.setHex(kit.col(x, 'groundDark'));
      kit.solid.xform(rockShape(i), x, gy(x, z) - r * 0.45, z, r * 2.2, r * 0.42, r * 1.1, rng.range(-0.4, 0.4), (ny, out) => out.copy(driftLo).lerp(driftHi, Math.max(0, ny) * 0.9 + 0.1));
    }
    for (let i = 0; i < kit.count(5, 2); i++) {
      const x = rng.range(spec.x0, spec.x1);
      const z = rng.range(24, 260);
      if (isWet(world, x) || waterDistance(world, x, 40) < 40) continue;
      boulder(kit, rng, x, gy(x, z) - 0.3, z, rng.range(0.7, 1.6), ac, rockCol);
    }

    if (farPines.length) kit.group.add(named(instances(pineGeoFar(), pineMaterial(), farPines, farCols), 'pines-far'));
    if (nearPines.length) kit.group.add(named(instances(pineGeoNear(), pineMaterial(), nearPines, nearCols), 'pines'));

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

/**
 * The cable car: a valley station by the track, pylons up the slope and a top station on the
 * shoulder of a mountain, two cabins passing each other (animated).
 */
function buildCableCar(kit: Kit, gy: (x: number, z: number) => number, ac: AlpineColors, pc: PeakColors): void {
  const { rng } = kit;
  const x0 = kit.x0;
  // Top station on a mountain shoulder.
  const tx = x0 + 165;
  const tz = -430;
  const topY = peak(kit.solid, rng, tx, gy(tx, tz) - 6, tz, 170, 190, pc, { snow: 0.5, depth: 0.8, flatTop: 0.66, segments: 10 });
  // A second, taller peak behind it.
  peak(kit.solid, rng, tx + 120, gy(tx + 120, tz - 200) - 6, tz - 200, 260, 390, pc, { snow: 0.45, depth: 0.75 });
  const vx = x0 + 45;
  const vz = -44;
  const vy = gy(vx, vz);
  // Valley station: a chalet-like hall with a big opening.
  chalet(kit, rng, vx, vy - 0.4, vz, 12, 10, 6.5, ac);
  chalet(kit, rng, tx, topY - 0.5, tz + 6, 12, 9, 5, ac);
  const a = new THREE.Vector3(vx + 2, vy + 11, vz - 3);
  const b = new THREE.Vector3(tx - 4, topY + 9, tz + 6);
  // Pylons along the line, standing on the ground below it.
  const pts: THREE.Vector3[] = [a];
  const n = 3;
  for (let i = 1; i <= n; i++) {
    const t = i / (n + 1);
    const px = a.x + (b.x - a.x) * t;
    const pz = a.z + (b.z - a.z) * t;
    const g = gy(px, pz);
    const lineY = a.y + (b.y - a.y) * t;
    const top = Math.max(g + 18, lineY + (Math.sin(t * Math.PI) * 10));
    // Tapered steel pylon with a cross arm.
    const spread = 2 + (top - g) * 0.06;
    beam(kit, px - spread, g - 1, pz, px - 0.5, top, pz, 0.75, 0x4a4f7a);
    beam(kit, px + spread, g - 1, pz, px + 0.5, top, pz, 0.75, 0x4a4f7a);
    for (const k of [0.3, 0.6]) beam(kit, px - spread * (1 - k), g + (top - g) * k, pz, px + spread * (1 - k), g + (top - g) * k, pz, 0.4, 0x4a4f7a);
    kit.solid.box(px, top, pz, 7, 0.8, 1.2, c1.setHex(0x5a5f8f), c2.setHex(ac.snow));
    kit.light(px + 3.2, top + 1.2, pz, 3, 0xff6a5a, 2.2, i * 0.1, 0.9);
    pts.push(new THREE.Vector3(px, top + 0.4, pz));
  }
  pts.push(b);
  // Two cables, a little apart, so the cabins pass each other.
  const offset = 2.4;
  for (const side of [-1, 1]) {
    for (let i = 0; i < pts.length - 1; i++) {
      const p = pts[i]!;
      const q = pts[i + 1]!;
      beam(kit, p.x + side * offset, p.y, p.z, q.x + side * offset, q.y, q.z, 0.18, 0x2f3560, 4);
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
  const cabins = new THREE.InstancedMesh(cabinGeometry(), pineMaterial(), 2);
  cabins.name = 'cabins';
  cabins.frustumCulled = false;
  const v = new THREE.Vector3();
  const m = new THREE.Matrix4();
  const place = (time: number): void => {
    const s = (Math.sin(time * 0.045) + 1) / 2;
    for (let k = 0; k < 2; k++) {
      at(k === 0 ? s : 1 - s, v);
      m.makeTranslation(v.x + (k === 0 ? -offset : offset), v.y, v.z);
      cabins.setMatrixAt(k, m);
    }
    cabins.instanceMatrix.needsUpdate = true;
  };
  place(0);
  kit.group.add(cabins);
  kit.anim((frame) => place(frame.time));
}
