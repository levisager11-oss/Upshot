/**
 * Upshot's effects: exhaust, trail, speed, pickups, skips, tumbles, launch, record, docking and
 * the motes in the air. Everything is pooled and drawn in at most seven draw calls:
 *   ink round the soft particles · trail ribbon · soft particles · rings · flame · glowing
 *   particles · a sound word.
 * Particle counts follow the quality level (core.quality.params.particles) and are capped.
 */
import * as THREE from 'three';
import type { Bus, World } from '../../core/contracts';
import { clamp, clamp01, damp, smoothstep } from '../../core/math';
import type { RegionId } from '../../core/types';
import type { FrameInfo, RenderCore, RocketPose, VfxSystem } from '../contracts';
import { ACCENT, PALETTES, paletteAt, type RegionPalette } from '../style';
import { Flame } from './flame';
import { Batch, FLAG, SHAPE, Spec } from './particles';
import { FACING, Rings } from './rings';
import { Trail } from './trail';
import { Words } from './words';

/** Slots per batch. The live total is capped lower by quality (see liveCap). */
const GLOW_SLOTS = 1100;
const SOFT_SLOTS = 900;

const rnd = (a: number, b: number): number => a + Math.random() * (b - a);
const pick = <T>(list: readonly T[]): T => list[(Math.random() * list.length) | 0];

export function createVfx(core: RenderCore, bus: Bus): VfxSystem {
  const root = new THREE.Group();
  root.name = 'vfx';
  const glowB = new Batch(GLOW_SLOTS, true);
  const softB = new Batch(SOFT_SLOTS, false);
  const rings = new Rings(24);
  const flame = new Flame();
  const trail = new Trail(220);
  const words = new Words();
  root.add(softB.ink!, trail.mesh, softB.mesh, rings.mesh, flame.mesh, glowB.mesh, words.root);
  /** A sound word above and ahead of the rocket. */
  const say = (word: Parameters<Words['say']>[0], size: number, up = 7, gap?: number, ground = false): void => {
    // On the ground the rocket has just lost most of its speed, and does not go any lower.
    words.say(word, pose.x + (ground ? 15 * sc : fwd.x * 3 * sc), pose.y + up * sc, size * sc, pose.vx * (reduce ? 1 : ground ? 0.55 : 0.82), ground ? 0 : pose.vy * 0.7, time, gap);
  };
  const S = new Spec();

  /* ── colours (linear) ── */
  const col = (hex: number): THREE.Color => new THREE.Color(hex);
  const C = {
    coin: col(ACCENT.coin), coinLight: col(ACCENT.coinLight), coinDark: col(ACCENT.coinDark),
    fuel: col(ACCENT.fuel), fuelLight: col(ACCENT.fuelLight), fuelBand: col(ACCENT.fuelBand),
    ring: col(ACCENT.ring), ringGlow: col(ACCENT.ringGlow),
    flame: col(ACCENT.flame), flameCore: col(ACCENT.flameCore), ember: col(0xff6a2e),
    white: col(0xffffff), warmWhite: col(ACCENT.white), smoke: col(0xf1edf4), smokeDark: col(0x8e8aa2),
    metal: col(ACCENT.metal), metalDark: col(ACCENT.metalDark), glass: col(ACCENT.glass), drop: col(0xb4eeff),
  };
  const FESTIVE = [C.coin, C.fuel, C.ring, C.glass, col(0x7fe07a), col(0xc98aff), C.fuelLight, col(0x4fb2ff)];
  const DEBRIS = [C.metal, C.metalDark, C.fuel, C.coinDark, C.warmWhite];
  const cA = new THREE.Color();
  const cB = new THREE.Color();
  const cC = new THREE.Color();
  const pal: RegionPalette = { ...PALETTES.meadows };

  /* ── state ── */
  let world: World | null = null;
  const pose: RocketPose = { x: 0, y: 0, angle: 0, vx: 0, vy: 0, speed: 0, boosting: false, thrust: 0, grounded: false, tumbling: false, fuel: 1, flying: false };
  const nozzle = new THREE.Vector3();
  const nozzleDir = new THREE.Vector3(-1, 0, 0);
  /** Unit vector of the rocket's motion (or its nose when slow). */
  const fwd = new THREE.Vector3(1, 0, 0);
  let time = 0;
  /** Effects grow with the camera's distance so they read on a phone. */
  let sc = 1;
  let reduce = false;
  let flameI = 0;
  let flameKick = 0;
  let sparkAcc = 0;
  let puffAcc = 0;
  let streakAcc = 0;
  let slideAcc = 0;
  const v3 = new THREE.Vector3();
  const camPos = new THREE.Vector3();

  const quality = (): number => core.quality.params.particles;
  /** Most particles alive at once: about 1500 on High, 1000 on Medium, 500 on Low. */
  const liveCap = (): number => Math.round(500 + 1000 * clamp01((quality() - 0.4) / 0.6));
  const live = (): number => glowB.n + softB.n;
  const count = (base: number): number => Math.max(1, Math.round(base * (0.35 + 0.65 * quality())));
  /** Spawns S into a batch if the budget allows; low-priority effects leave room for bursts. */
  const put = (b: Batch, lowPriority = false): boolean => {
    const cap = liveCap();
    if (live() >= (lowPriority ? cap * 0.6 : cap)) return false;
    return b.spawn(S);
  };

  /* ── scheduled bursts (fireworks) ── */
  const SCHED = 16;
  const schedAt = new Float32Array(SCHED);
  const schedX = new Float32Array(SCHED);
  const schedY = new Float32Array(SCHED);
  let schedN = 0;
  const schedule = (delay: number, x: number, y: number): void => {
    if (schedN >= SCHED) return;
    schedAt[schedN] = time + delay; schedX[schedN] = x; schedY[schedN] = y;
    schedN++;
  };

  /* ── helpers ── */
  /** A random direction: on the unit sphere, squashed in z so bursts stay near the play plane. */
  const randDir = (zScale = 0.6): THREE.Vector3 => {
    let x, y, z, l;
    do { x = rnd(-1, 1); y = rnd(-1, 1); z = rnd(-1, 1); l = x * x + y * y + z * z; } while (l > 1 || l < 0.01);
    l = Math.sqrt(l);
    return v3.set(x / l, y / l, (z / l) * zScale);
  };

  const flash = (x: number, y: number, c: THREE.Color, size: number, life = 0.16, alpha = 0.9): void => {
    if (reduce) return;
    S.reset().color(c);
    S.x = x; S.y = y; S.z = 0.5;
    S.size0 = size * 0.6; S.size1 = size;
    S.life = life; S.alpha = alpha; S.fadeIn = 0.15; S.fadeOut = 1.5;
    S.vx = pose.vx * 0.6; S.vy = pose.vy * 0.6;
    S.shape = SHAPE.dot;
    put(glowB);
  };

  const dustColor = (x: number, out: THREE.Color): THREE.Color => {
    if (!world) return out.copy(C.smoke);
    paletteAt(world, x, pal);
    out.setHex(pal.ground).lerp(cC.setHex(0xf2dfc0), 0.62).lerp(C.white, 0.18);
    return out;
  };

  /* ───────── event effects ───────── */

  const coinBurst = (x: number, y: number, big: boolean): void => {
    flash(x, y, C.coinLight, (big ? 11 : 6) * sc, big ? 0.22 : 0.15);
    const n = count(big ? 24 : 12);
    for (let i = 0; i < n; i++) {
      const d = randDir(0.4);
      const sp = rnd(18, big ? 55 : 40) * sc;
      S.reset().color(C.coin, C.coinLight);
      S.x = x; S.y = y; S.z = 0.5;
      S.vx = d.x * sp + pose.vx * 0.35; S.vy = d.y * sp + pose.vy * 0.35 + 4; S.vz = d.z * sp;
      S.size0 = rnd(3, 4.4) * sc * (big ? 1.2 : 1); S.size1 = 0.8 * sc;
      S.life = rnd(0.35, big ? 0.85 : 0.55); S.drag = 3.2; S.grav = -14;
      S.shape = SHAPE.spark; S.rot = rnd(0, 1.5); S.spin = rnd(-6, 6); S.occl = 0.85;
      put(glowB);
    }
    if (big) {
      rings.add(x, y, 0.5, 2 * sc, 11 * sc, 0.4, C.coin, reduce ? 0.3 : 0.85, 0.2, 0.08, FACING.camera);
      const m = count(6);
      for (let i = 0; i < m; i++) {
        const d = randDir(0.3);
        S.reset().color(C.coinLight, C.coin);
        S.x = x + d.x * 2; S.y = y + d.y * 2; S.z = 1;
        S.vx = d.x * 16 * sc + pose.vx * 0.4; S.vy = d.y * 16 * sc + pose.vy * 0.4 + 8; S.vz = d.z * 10;
        S.size0 = 1.8 * sc; S.size1 = 1.1 * sc; S.life = rnd(0.7, 1); S.drag = 2.5; S.grav = -18;
        S.shape = SHAPE.star; S.spin = rnd(-5, 5); S.occl = 0.85; S.fadeOut = 2;
        put(glowB);
      }
    }
  };

  const fuelSplash = (x: number, y: number): void => {
    flash(x, y, C.fuelLight, 8 * sc, 0.16, 0.7);
    const n = count(16);
    for (let i = 0; i < n; i++) {
      const d = randDir(0.5);
      const sp = rnd(18, 38) * sc;
      S.reset().color(C.fuel, C.fuelLight);
      S.x = x + d.x; S.y = y + d.y; S.z = 0.5;
      S.vx = d.x * sp + pose.vx * 0.35; S.vy = Math.abs(d.y) * sp * 0.8 + pose.vy * 0.35 + 8 * sc; S.vz = d.z * sp;
      S.size0 = rnd(1.3, 2.1) * sc; S.size1 = 0.6 * sc;
      S.life = rnd(0.5, 0.85); S.drag = 2; S.grav = -38; S.stretch = 0.025; S.maxStretch = 2 * sc;
      S.shape = SHAPE.drop;
      put(softB);
    }
    // The "+": one big, two small, rising with the rocket.
    for (let i = 0; i < 3; i++) {
      const big = i === 0;
      S.reset().color(C.fuel);
      S.x = x + (big ? 0 : rnd(-4, 4) * sc); S.y = y + (big ? 3 * sc : rnd(0, 5) * sc); S.z = 2;
      S.vx = pose.vx * 0.85; S.vy = pose.vy * 0.85 + (big ? 9 : 14) * sc;
      S.size0 = (big ? 3.2 : 1.6) * sc; S.size1 = (big ? 4.6 : 2.2) * sc;
      S.life = big ? 0.8 : 0.6; S.fadeIn = 0.04; S.fadeOut = 2.2; S.drag = 2;
      S.shape = SHAPE.plus; S.occl = 1; S.delay = big ? 0 : 0.05 + i * 0.06;
      put(glowB);
    }
  };

  const ringPass = (x: number, y: number, chain: number): void => {
    const c = Math.min(chain, 10);
    const k = 1 + c * 0.12;
    rings.add(x, y, 0, 9, 13 + c * 1.2, 0.5, C.ringGlow, (reduce ? 0.3 : 0.95) * Math.min(1.3, k), 0.22, 0.04, FACING.side);
    rings.add(x, y, 0, 5, (11 + c * 0.8) * sc, 0.4, C.ringGlow, reduce ? 0.12 : 0.6, 0.16, 0, FACING.camera);
    // Forward streaks racing ahead from the rim.
    const n = count(10 + 3 * c);
    const sp = pose.speed * 1.2 + 50;
    for (let i = 0; i < n; i++) {
      const a = rnd(0, Math.PI * 2);
      S.reset().color(i % 3 === 0 ? C.ring : C.ringGlow, C.ringGlow);
      S.x = x + rnd(-2, 2); S.y = y + Math.cos(a) * 9 * rnd(0.5, 1); S.z = Math.sin(a) * 9 * rnd(0.5, 1);
      S.vx = fwd.x * sp * rnd(0.85, 1.15); S.vy = fwd.y * sp * rnd(0.85, 1.15); S.vz = 0;
      S.size0 = 0.6 * sc * k; S.size1 = 0.2 * sc;
      S.life = rnd(0.3, 0.45); S.drag = 2.5; S.stretch = 0.06; S.maxStretch = (10 + c * 1.5) * sc;
      S.shape = SHAPE.line; S.occl = 0.85; S.alpha = 0.95;
      put(glowB);
    }
    vapourCone();
  };

  /** A soft cone of vapour around the nose (ring push). */
  const vapourCone = (): void => {
    const n = count(26);
    const nx = pose.x + fwd.x * 4.5, ny = pose.y + fwd.y * 4.5;
    const px = -fwd.y, py = fwd.x; // perpendicular in the plane
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rnd(-0.1, 0.1);
      const ca = Math.cos(a), sa = Math.sin(a);
      const rx = px * ca, ry = py * ca, rz = sa;
      const r = 2.2 * sc;
      const out = rnd(10, 16) * sc;
      S.reset().color(C.white, C.smoke);
      S.x = nx + rx * r; S.y = ny + ry * r; S.z = rz * r;
      S.vx = pose.vx * 0.9 + rx * out - fwd.x * 8; S.vy = pose.vy * 0.9 + ry * out - fwd.y * 8; S.vz = rz * out;
      S.size0 = 1.2 * sc; S.size1 = 3.4 * sc; S.life = rnd(0.4, 0.55); S.alpha = 0.8; S.fadeIn = 0.1; S.fadeOut = 1.4; S.drag = 3;
      S.shape = SHAPE.puff;
      put(softB);
    }
  };

  const splash = (x: number, speed: number, strength: number): void => {
    const gs = sc * 1.45;
    if (!world) return;
    paletteAt(world, x, pal);
    cA.setHex(pal.foam);
    cB.setHex(pal.water).lerp(C.white, 0.45);
    const s = clamp(speed / 140, 0.45, 1.6) * strength;
    // Crown of droplets.
    const n = count(34 * Math.min(1.3, s));
    for (let i = 0; i < n; i++) {
      const a = rnd(0, Math.PI * 2);
      const out = rnd(5, 15) * gs;
      S.reset().color(C.drop, C.white);
      S.x = x + rnd(-3, 3); S.y = 0.4; S.z = Math.sin(a) * 1.5;
      S.vx = Math.cos(a) * out + pose.vx * rnd(0.15, 0.5); S.vy = rnd(22, 46) * s * Math.sqrt(gs); S.vz = Math.sin(a) * out;
      S.size0 = rnd(1.1, 2.3) * gs; S.size1 = 0.8 * gs;
      S.life = rnd(0.9, 1.4); S.grav = -46; S.drag = 0.4; S.stretch = 0.03; S.maxStretch = 2.5 * gs;
      S.shape = SHAPE.drop; S.flags = FLAG.sink;
      put(softB);
    }
    // White column of spray.
    const m = count(10 * Math.min(1.3, s));
    for (let i = 0; i < m; i++) {
      S.reset().color(C.white, cA);
      S.x = x + rnd(-3, 3) * gs; S.y = rnd(0.5, 2) * gs; S.z = rnd(-2, 2);
      S.vx = pose.vx * rnd(0.1, 0.3); S.vy = rnd(8, 20) * s * Math.sqrt(gs); S.vz = rnd(-3, 3);
      S.size0 = 2 * gs; S.size1 = rnd(4.5, 6.5) * gs * Math.min(1.2, s); S.life = rnd(0.6, 0.95);
      S.alpha = 0.7; S.drag = 2.4; S.grav = -8; S.fadeOut = 1.4;
      S.shape = SHAPE.puff;
      put(softB);
    }
    // Ripples spreading on the surface.
    const rr = Math.min(1.3, s) * Math.min(gs, 1.8);
    rings.add(x, 0.2, 0, 2 * gs, 15 * rr, 1.3, cA, reduce ? 0.3 : 0.6, 0.09, 0, FACING.flat);
    rings.add(x - 3, 0.2, 0, 1 * gs, 9 * rr, 1.1, cA, reduce ? 0.2 : 0.45, 0.12, 0, FACING.flat, 0.22);
  };

  const dustKick = (x: number, gy: number, speed: number, strength: number, pebbles: boolean): void => {
    const gs = sc * 1.45;
    if (!world) return;
    dustColor(x, cA);
    cB.copy(cA).lerp(C.white, 0.35);
    const s = clamp(speed / 140, 0.45, 1.6) * strength;
    const n = count(18 * Math.min(1.4, s));
    for (let i = 0; i < n; i++) {
      S.reset().color(cA, cB);
      // Most of it behind the rocket, so that the rocket stays in sight; a few small puffs low in front.
      const front = i % 5 === 4;
      S.x = x + rnd(-2, 3) * gs; S.y = gy + rnd(0.3, 1.5); S.z = front ? 3 : rnd(-7, -2);
      S.vx = pose.vx * rnd(0.15, 0.45) + rnd(-4, 4); S.vy = front ? rnd(0, 2) : rnd(3, 13) * s; S.vz = front ? 2 : rnd(-8, 0);
      S.size0 = (front ? 1.2 : rnd(2, 3)) * gs; S.size1 = (front ? 2.4 : rnd(5.5, 8)) * gs * Math.min(1.3, s);
      S.life = rnd(0.8, 1.3); S.drag = 1.8; S.grav = 1.5; S.alpha = 0.92; S.fadeIn = 0.06; S.fadeOut = 1.3;
      S.shape = SHAPE.puff; S.rot = rnd(0, 6);
      put(softB);
    }
    if (!pebbles) return;
    paletteAt(world, x, pal);
    cB.setHex(pal.groundDark).lerp(cC.setHex(0x5a3a2a), 0.45);
    cC.setHex(pal.groundAccent);
    const m = count(10 * Math.min(1.4, s));
    for (let i = 0; i < m; i++) {
      S.reset().color(i % 3 === 0 ? cC : cB);
      S.x = x + rnd(-1, 2); S.y = gy + 0.6; S.z = rnd(-2, 2);
      S.vx = pose.vx * rnd(0.35, 0.75); S.vy = rnd(10, 24) * s; S.vz = rnd(-5, 5);
      S.size0 = S.size1 = rnd(0.7, 1.2) * gs;
      S.life = rnd(1.1, 1.6); S.grav = -48; S.drag = 0.3; S.fadeIn = 0.01; S.fadeOut = 3;
      S.shape = SHAPE.chunk; S.rot = rnd(0, 6); S.spin = rnd(-12, 12); S.flags = FLAG.bounce;
      put(softB);
    }
  };

  const tumble = (x: number, y: number, speed: number, water: boolean): void => {
    const gs = sc * 1.45;
    if (!world) return;
    const gy = water ? 0 : world.groundHeight(x);
    if (water) splash(x, Math.max(speed, 120), 1.3);
    else {
      dustKick(x, gy, Math.max(speed, 120), 1.4, true);
      // A big round puff.
      dustColor(x, cA);
      const n = count(10);
      for (let i = 0; i < n; i++) {
        const d = randDir(0.5);
        S.reset().color(cA, cB.copy(cA).lerp(C.white, 0.4));
        S.x = x + d.x * 3 * gs; S.y = gy + 2 * gs + Math.abs(d.y) * 3 * gs; S.z = -4 - Math.abs(d.z) * 3; // Behind the rocket: the crash itself stays in sight.
        S.vx = d.x * 10 + pose.vx * 0.2; S.vy = Math.abs(d.y) * 9 + 2; S.vz = -Math.abs(d.z) * 8;
        S.size0 = 2.6 * gs; S.size1 = rnd(5, 7.5) * gs; S.life = rnd(1.1, 1.6); S.drag = 2; S.alpha = 0.9; S.fadeOut = 1.6;
        S.shape = SHAPE.puff;
        put(softB);
      }
    }
    // Bits of rocket bouncing away.
    const m = count(12);
    for (let i = 0; i < m; i++) {
      S.reset().color(pick(DEBRIS));
      S.x = x; S.y = Math.max(gy + 1, y); S.z = rnd(-2, 2);
      S.vx = pose.vx * rnd(0.2, 0.6) + rnd(-8, 8); S.vy = rnd(14, 30); S.vz = rnd(-6, 6);
      S.size0 = S.size1 = rnd(0.6, 1.2) * gs; S.aspect = rnd(0.5, 1);
      S.life = rnd(1.3, 1.9); S.grav = -45; S.fadeIn = 0.01; S.fadeOut = 3;
      S.shape = SHAPE.chunk; S.rot = rnd(0, 6); S.spin = rnd(-14, 14); S.flags = FLAG.bounce;
      put(softB);
    }
    // Cartoon stars.
    const k = count(6);
    for (let i = 0; i < k; i++) {
      const a = (i / k) * Math.PI * 2;
      S.reset().color(C.coin, C.coinLight);
      S.x = x; S.y = Math.max(gy + 3 * gs, y + 2 * gs); S.z = 2;
      S.vx = Math.cos(a) * 12 * gs + pose.vx * 0.15; S.vy = 14 * gs + Math.sin(a) * 8 * gs; S.vz = Math.sin(a) * 6;
      S.size0 = 2.4 * gs; S.size1 = 1.6 * gs; S.life = rnd(1, 1.3); S.drag = 1.6; S.grav = -14; S.fadeOut = 2.5;
      S.shape = SHAPE.star; S.spin = rnd(-6, 6); S.occl = 0.9;
      put(glowB);
    }
  };

  const fireworkBurst = (x: number, y: number): void => {
    const c = pick(FESTIVE);
    flash(x, y, c, 16 * sc, 0.2, 0.7);
    const n = count(36);
    for (let i = 0; i < n; i++) {
      const d = randDir(0.5);
      const sp = rnd(26, 34) * sc;
      S.reset().color(C.white, c);
      S.x = x; S.y = y; S.z = 0;
      S.vx = d.x * sp + pose.vx * 0.5; S.vy = d.y * sp + pose.vy * 0.5; S.vz = d.z * sp;
      S.size0 = 1 * sc; S.size1 = 0.4 * sc; S.life = rnd(1, 1.5); S.drag = 1.6; S.grav = -10;
      S.stretch = 0.05; S.maxStretch = 3 * sc; S.fadeOut = 1.6; S.occl = 0.35;
      S.shape = SHAPE.dot;
      put(glowB);
    }
    rings.add(x, y, 0, 2 * sc, 13 * sc, 0.6, c, reduce ? 0.2 : 0.55, 0.1, 0, FACING.camera);
  };

  /* ───────── listeners ───────── */

  bus.on('pickup', (e) => {
    if (e.kind === 'coin') coinBurst(e.x, e.y, e.coins >= 5);
    else if (e.kind === 'fuel') fuelSplash(e.x, e.y);
    else {
      ringPass(e.x, e.y, Math.max(1, e.chain));
      if (e.chain >= 3 && e.chain % 2 === 1) say('chain', 17, 8);
    }
  });

  bus.on('skip', (e) => {
    if (e.surface === 'water') splash(e.x, e.speed, 1);
    else if (world) dustKick(e.x, world.groundHeight(e.x), e.speed, 1, true);
    if (e.speed > 45) say(e.surface === 'water' ? 'splash' : 'skip', 18, 8.5, 1.6);
  });

  bus.on('touch', (e) => {
    if (e.surface === 'water') splash(e.x, e.speed, 0.6);
    else if (world) dustKick(e.x, world.groundHeight(e.x), e.speed, 0.7, true);
  });

  bus.on('tumble', (e) => {
    tumble(e.x, e.y, e.speed, e.surface === 'water');
    say(e.surface === 'water' ? 'splash' : 'crash', 21, 9, 0.4, true);
  });

  bus.on('boost', (e) => {
    if (e.on) flameKick = 0.45;
  });

  bus.on('fuel:empty', () => {
    const n = count(9);
    for (let i = 0; i < n; i++) {
      const d = randDir(0.6);
      S.reset().color(C.smokeDark, C.smoke);
      S.x = nozzle.x + nozzleDir.x * 2; S.y = nozzle.y + nozzleDir.y * 2; S.z = d.z;
      S.vx = pose.vx * 0.45 + nozzleDir.x * 8 + d.x * 6; S.vy = pose.vy * 0.45 + nozzleDir.y * 8 + d.y * 6; S.vz = d.z * 4;
      S.size0 = 1.2 * sc; S.size1 = rnd(3.5, 5) * sc; S.life = rnd(0.7, 1); S.drag = 2.5; S.alpha = 0.8; S.fadeOut = 1.4;
      S.shape = SHAPE.puff;
      put(softB);
    }
    for (let i = 0; i < count(5); i++) {
      const d = randDir(0.5);
      S.reset().color(C.flameCore, C.ember);
      S.x = nozzle.x; S.y = nozzle.y; S.z = 0.5;
      S.vx = pose.vx * 0.5 + d.x * 15 + nozzleDir.x * 10; S.vy = pose.vy * 0.5 + d.y * 15 + nozzleDir.y * 10; S.vz = d.z * 8;
      S.size0 = 0.6 * sc; S.size1 = 0.2 * sc; S.life = rnd(0.3, 0.5); S.drag = 2; S.grav = -20; S.stretch = 0.03; S.maxStretch = 2 * sc;
      S.shape = SHAPE.dot; S.occl = 0.3;
      put(glowB);
    }
  });

  bus.on('launch:fire', (e) => {
    const x = pose.x, y = pose.y;
    const dx = Math.cos(e.angle), dy = Math.sin(e.angle);
    flash(x, y, C.white, 12 * sc, 0.14, 0.8);
    words.say('launch', x - 2, y + 9 * sc, 20 * sc, 9, 6, time, 0);
    // Snap puff around the cradle.
    const n = count(16);
    for (let i = 0; i < n; i++) {
      const d = randDir(0.8);
      S.reset().color(C.warmWhite, C.smoke);
      S.x = x + d.x * 2; S.y = y + d.y * 2; S.z = d.z * 2;
      S.vx = d.x * rnd(8, 22) - dx * 6; S.vy = d.y * rnd(8, 18) - dy * 6; S.vz = d.z * 12;
      S.size0 = 1.5 * sc; S.size1 = rnd(4, 6) * sc; S.life = rnd(0.6, 0.95); S.drag = 3; S.alpha = 0.85; S.fadeOut = 1.4;
      S.shape = SHAPE.puff;
      put(softB);
    }
    // Dust kicked up under the catapult.
    if (world) dustKick(x - 6, world.groundHeight(x - 6), 60, 0.8, false);
    // Whoosh lines along the launch direction.
    if (!reduce) {
      const m = count(9);
      for (let i = 0; i < m; i++) {
        const along = rnd(-4, 24), side = rnd(-7, 7);
        const sp = e.speed * rnd(0.9, 1.3);
        S.reset().color(C.white);
        S.x = x + dx * along - dy * side; S.y = y + dy * along + dx * side; S.z = rnd(-3, 3);
        S.vx = dx * sp; S.vy = dy * sp;
        S.size0 = 0.45 * sc; S.size1 = 0.2 * sc; S.life = rnd(0.3, 0.45); S.alpha = 0.6; S.drag = 3;
        S.stretch = 0.14; S.maxStretch = 18 * sc; S.shape = SHAPE.line; S.occl = 0.6; S.delay = rnd(0, 0.06);
        put(glowB);
      }
    }
  });

  bus.on('record', () => {
    const x = pose.x, y = pose.y;
    rings.add(x, y, 0.5, 3 * sc, 17 * sc, 0.7, C.coin, reduce ? 0.25 : 0.8, 0.14, 0, FACING.camera);
    flash(x, y, C.coinLight, 12 * sc, 0.22, 0.7);
    const n = count(46);
    const cols = [C.coin, C.coinLight, C.fuel, C.glass, C.ringGlow, C.coin];
    for (let i = 0; i < n; i++) {
      const d = randDir(0.5);
      const sp = rnd(14, 42) * sc;
      S.reset().color(cols[i % cols.length], C.coinLight);
      S.x = x; S.y = y; S.z = 1;
      S.vx = d.x * sp + pose.vx * 0.6; S.vy = d.y * sp + pose.vy * 0.6 + 6; S.vz = d.z * sp;
      S.size0 = rnd(1.4, 2.4) * sc; S.size1 = 0.3 * sc; S.life = rnd(0.8, 1.4); S.drag = 2.2; S.grav = -8;
      S.shape = i % 3 === 0 ? SHAPE.star : SHAPE.spark; S.spin = rnd(-5, 5); S.occl = 0.85;
      put(glowB);
    }
  });

  bus.on('dock:caught', () => {
    const x = pose.x, y = pose.y;
    const n = count(130);
    for (let i = 0; i < n; i++) {
      S.reset().color(FESTIVE[i % FESTIVE.length]);
      S.x = x + rnd(-4, 4); S.y = y + rnd(0, 6); S.z = rnd(-4, 4);
      S.vx = rnd(-30, 30) * sc; S.vy = rnd(12, 42) * sc; S.vz = rnd(-18, 18);
      S.size0 = S.size1 = rnd(0.8, 1.2) * sc; S.aspect = 0.45;
      S.life = rnd(3, 4.5); S.drag = 1.7; S.grav = -7; S.fadeIn = 0.02; S.fadeOut = 3;
      S.shape = SHAPE.chunk; S.rot = rnd(0, 6); S.spin = rnd(-7, 7); S.flags = FLAG.flutter;
      put(softB);
    }
    say('gate', 26, 12, 0);
    const times = [0.15, 0.6, 1.05, 1.45, 1.9, 2.5, 3.1];
    for (const t of times) schedule(t, x + rnd(-35, 35) * sc, y + rnd(8, 30) * sc);
  });

  bus.on('region', (e) => {
    if (!e.first || !world) return;
    paletteAt(world, pose.x, pal);
    cA.setHex(pal.rim).lerp(C.white, 0.2);
    rings.add(pose.x, pose.y, 0, 5 * sc, 26 * sc, 1.6, cA, reduce ? 0.18 : 0.42, 0.06, 0.05, FACING.camera);
    rings.add(pose.x, pose.y, 0, 3 * sc, 18 * sc, 1.4, cA, reduce ? 0.1 : 0.25, 0.08, 0, FACING.camera, 0.25);
  });

  /* ───────── 2.0: gate, space, station, parts ───────── */

  const SPACE_C = { gate: col(0x8fe6ff), green: col(0x7be07f), rock: col(0x8a7f8f), rockLight: col(0xb7aab8), heat: col(0xff6a2e) };

  bus.on('gate', (e) => {
    const x = pose.x, y = pose.y;
    flash(x, y, SPACE_C.gate, 22 * sc, 0.3, 0.9);
    say('gate', 22, 9, 0);
    rings.add(e.x, e.y, 0, 30, 95, 0.9, SPACE_C.gate, reduce ? 0.3 : 0.9, 0.12, 0.04, FACING.side);
    rings.add(x, y, 0.5, 4 * sc, 30 * sc, 0.8, SPACE_C.gate, reduce ? 0.2 : 0.6, 0.1, 0, FACING.camera);
    const n = count(40);
    for (let i = 0; i < n; i++) {
      const a = rnd(0, Math.PI * 2);
      S.reset().color(C.white, SPACE_C.gate);
      S.x = x + rnd(-6, 6); S.y = y + Math.cos(a) * 10; S.z = Math.sin(a) * 10;
      S.vx = pose.vx * 0.6 + rnd(-20, 20); S.vy = rnd(60, 160); S.vz = rnd(-10, 10);
      S.size0 = 0.8 * sc; S.size1 = 0.2 * sc; S.life = rnd(0.5, 0.9); S.drag = 1.5;
      S.stretch = 0.08; S.maxStretch = 14 * sc; S.shape = SHAPE.line; S.occl = 0.7; S.alpha = 0.95;
      put(glowB);
    }
  });

  bus.on('rock', (e) => {
    const x = pose.x, y = pose.y;
    flash(x, y, e.shield ? SPACE_C.gate : C.white, (e.shield ? 14 : 10) * sc, 0.2, 0.8);
    say('rock', 20, 8, 0.6);
    if (e.shield) rings.add(x, y, 0.5, 3 * sc, 14 * sc, 0.5, SPACE_C.gate, reduce ? 0.3 : 0.85, 0.2, 0.05, FACING.camera);
    const n = count(22);
    for (let i = 0; i < n; i++) {
      const d = randDir(0.6);
      const sp = rnd(15, 45);
      S.reset().color(i % 3 === 0 ? SPACE_C.rockLight : SPACE_C.rock);
      S.x = e.x + d.x * 4; S.y = e.y + d.y * 4; S.z = d.z * 4;
      S.vx = d.x * sp + pose.vx * 0.2; S.vy = d.y * sp + pose.vy * 0.2; S.vz = d.z * sp;
      S.size0 = S.size1 = rnd(0.7, 1.6) * sc; S.aspect = rnd(0.5, 1);
      S.life = rnd(1.2, 2); S.fadeIn = 0.01; S.fadeOut = 3; S.drag = 0.3;
      S.shape = SHAPE.chunk; S.rot = rnd(0, 6); S.spin = rnd(-10, 10);
      put(softB);
    }
    const m = count(10);
    for (let i = 0; i < m; i++) {
      const d = randDir(0.5);
      S.reset().color(C.coin, C.coinLight);
      S.x = x; S.y = y + 2 * sc; S.z = 2;
      S.vx = d.x * 14 * sc + pose.vx * 0.5; S.vy = d.y * 14 * sc + pose.vy * 0.5; S.vz = d.z * 6;
      S.size0 = 1.8 * sc; S.size1 = 1 * sc; S.life = rnd(0.6, 0.9); S.drag = 2; S.fadeOut = 2;
      S.shape = SHAPE.star; S.spin = rnd(-6, 6); S.occl = 0.9;
      put(glowB);
    }
  });

  bus.on('satellite', (e) => {
    say('snap', 17, 8, 0.6);
    rings.add(e.x, e.y, 0, 4 * sc, 22 * sc, 0.7, SPACE_C.green, reduce ? 0.3 : 0.8, 0.14, 0.05, FACING.camera);
    rings.add(e.x, e.y, 0, 2 * sc, 14 * sc, 0.5, SPACE_C.green, reduce ? 0.2 : 0.55, 0.12, 0, FACING.camera, 0.2);
    coinBurst(e.x, e.y, true);
  });

  bus.on('station', (e) => {
    if (e.first) return;
    const x = pose.x, y = pose.y;
    flash(x, y, SPACE_C.green, 18 * sc, 0.25, 0.8);
    rings.add(x, y, 0, 20, 60, 0.8, SPACE_C.green, reduce ? 0.3 : 0.85, 0.12, 0.04, FACING.side);
    fuelSplash(x, y);
  });

  bus.on('chute', (e) => {
    words.say('chute', pose.x + 13 * sc, pose.y + 9 * sc, 17 * sc, pose.vx * (reduce ? 1 : 0.9), pose.vy * 0.7, time, 0.4); // Beside the canopy, not on it.
    const n = count(14);
    for (let i = 0; i < n; i++) {
      const d = randDir(0.6);
      S.reset().color(C.white, C.smoke);
      S.x = e.x + d.x * 2; S.y = e.y + 2 + Math.abs(d.y) * 3; S.z = d.z * 2;
      S.vx = pose.vx * 0.3 + d.x * 10; S.vy = Math.abs(d.y) * 12 + 4; S.vz = d.z * 8;
      S.size0 = 1.5 * sc; S.size1 = rnd(4, 6) * sc; S.life = rnd(0.7, 1); S.drag = 2.5; S.alpha = 0.8; S.fadeOut = 1.4;
      S.shape = SHAPE.puff;
      put(softB);
    }
  });

  bus.on('part:drop', (e) => {
    // The part tumbles away, trailing a puff.
    S.reset().color(e.part === 'booster' ? C.warmWhite : C.fuelBand, C.metal);
    S.x = pose.x; S.y = pose.y - 1.5 * sc; S.z = 1;
    S.vx = pose.vx * 0.7; S.vy = pose.vy * 0.7 - 6; S.vz = 3;
    S.size0 = S.size1 = 2.2 * sc; S.aspect = 0.4;
    S.life = 1.6; S.grav = -20; S.fadeIn = 0.01; S.fadeOut = 3;
    S.shape = SHAPE.chunk; S.rot = rnd(0, 6); S.spin = rnd(-6, 6);
    put(softB);
    for (let i = 0; i < count(6); i++) {
      const d = randDir(0.6);
      S.reset().color(C.white, C.smoke);
      S.x = pose.x + d.x; S.y = pose.y - sc + d.y; S.z = d.z;
      S.vx = pose.vx * 0.6 + d.x * 5; S.vy = pose.vy * 0.6 + d.y * 5; S.vz = d.z * 4;
      S.size0 = 1 * sc; S.size1 = 3 * sc; S.life = rnd(0.5, 0.8); S.drag = 3; S.alpha = 0.7; S.fadeOut = 1.4;
      S.shape = SHAPE.puff;
      put(softB);
    }
  });

  /** Falling back into the air fast: the nose glows and sheds sparks (re-entry). */
  let heatAcc = 0;
  const heat = (frame: FrameInfo, dt: number): void => {
    if (frame.space <= 0 && pose.y > 1300) return;
    const falling = smoothstep(-40, -120, pose.vy) * smoothstep(110, 220, pose.speed);
    const band = smoothstep(300, 700, pose.y) * (1 - smoothstep(1500, 1700, pose.y));
    const k = falling * band;
    if (k < 0.05 || reduce) return;
    heatAcc += dt * 70 * k * (0.35 + 0.65 * quality());
    while (heatAcc >= 1) {
      heatAcc -= 1;
      const d = randDir(0.6);
      S.reset().color(i2c(k), SPACE_C.heat);
      S.x = pose.x + fwd.x * 4 * sc + d.x * 1.5; S.y = pose.y + fwd.y * 4 * sc + d.y * 1.5; S.z = d.z * 1.5;
      S.vx = pose.vx * 0.55 + d.x * 8; S.vy = pose.vy * 0.55 + d.y * 8; S.vz = d.z * 6;
      S.size0 = rnd(1.4, 2.4) * sc * (0.6 + k); S.size1 = 0.4 * sc; S.life = rnd(0.25, 0.45); S.drag = 1.5;
      S.stretch = 0.04; S.maxStretch = 5 * sc; S.shape = SHAPE.dot; S.occl = 0.5;
      put(glowB, true);
    }
  };
  const i2c = (k: number): THREE.Color => (k > 0.6 ? C.flameCore : C.flame);

  /* ───────── per-frame emitters ───────── */

  const exhaust = (dt: number): void => {
    const p = pose;
    const target = p.boosting ? Math.max(p.thrust, 0.1) : p.thrust;
    flameI = damp(flameI, target, target > flameI ? 22 : 12, dt);
    flameKick = Math.max(0, flameKick - dt * 2.2);
    const sputter = p.boosting && p.thrust < 0.98 ? 1 - p.thrust : 0;
    // Sputter: the flame chokes in irregular beats, more often as the air thins.
    const beat = 0.5 + 0.5 * Math.sin(time * 27) * Math.sin(time * 15.7 + 1.3);
    let flick = 1 - sputter * smoothstep(0.55 - sputter * 0.4, 0.85, beat) * 0.9;
    flick *= 0.9 + 0.1 * Math.sin(time * 61) * Math.sin(time * 37);
    const I = flameI * (1 + flameKick * 0.5);
    const len = (4.2 + 9 * I) * (0.92 + 0.08 * Math.sin(time * 43)) * (1 - sputter * 0.35) * Math.max(1, sc * 0.75);
    const rad = (1.25 + 0.75 * Math.min(1.2, I)) * (1 - sputter * 0.25) * Math.max(1, sc * 0.75);
    flame.set(nozzle, nozzleDir, Math.min(1, I * 1.6), flick, len, rad, 0.6 + sputter * 0.8, time);

    if (flameI < 0.03 || dt <= 0) return;
    // Sparks.
    sparkAcc += dt * (12 + 42 * flameI) * quality() * (1 + sputter * 0.6);
    while (sparkAcc >= 1) {
      sparkAcc -= 1;
      const back = rnd(0, 1) * dt;
      const sp = rnd(25, 60) * (0.5 + flameI);
      const d = randDir(0.6);
      S.reset().color(C.flameCore, C.ember);
      S.x = nozzle.x + nozzleDir.x * len * rnd(0.2, 0.6) - p.vx * back;
      S.y = nozzle.y + nozzleDir.y * len * rnd(0.2, 0.6) - p.vy * back;
      S.z = rnd(-0.5, 0.5);
      S.vx = p.vx * 0.55 + nozzleDir.x * sp + d.x * 9; S.vy = p.vy * 0.55 + nozzleDir.y * sp + d.y * 9; S.vz = d.z * 6;
      S.size0 = rnd(0.35, 0.65) * Math.max(1, sc * 0.8); S.size1 = 0.12;
      S.life = rnd(0.2, 0.45); S.drag = 2.2; S.grav = -12; S.stretch = 0.02; S.maxStretch = 1.6 * sc;
      S.shape = SHAPE.dot; S.occl = 0.35;
      put(glowB, true);
    }
    // Smoke puffs that bridge the flame and the trail.
    puffAcc += dt * (6 + 14 * flameI) * quality();
    while (puffAcc >= 1) {
      puffAcc -= 1;
      const back = rnd(0, 1) * dt;
      S.reset().color(C.warmWhite, C.smoke);
      S.x = nozzle.x + nozzleDir.x * len * rnd(0.7, 1.0) - p.vx * back;
      S.y = nozzle.y + nozzleDir.y * len * rnd(0.7, 1.0) - p.vy * back;
      S.z = rnd(-1, 0);
      S.vx = p.vx * 0.3 + nozzleDir.x * 8 + rnd(-2, 2); S.vy = p.vy * 0.3 + nozzleDir.y * 8 + rnd(-2, 2); S.vz = rnd(-1, 1);
      S.size0 = (1.4 + flameI) * sc; S.size1 = (3 + 2.4 * flameI) * sc * rnd(0.8, 1.25);
      S.life = rnd(0.55, 1); S.alpha = 0.9; S.fadeIn = 0.1; S.fadeOut = 1.3; S.drag = 2;
      S.shape = SHAPE.puff; S.rot = rnd(0, 6);
      put(softB, true);
    }
  };

  const speedStreaks = (dt: number): void => {
    const p = pose;
    if (reduce || p.speed < 120 || p.grounded) return;
    const k = smoothstep(120, 380, p.speed);
    streakAcc += dt * (8 + 40 * k) * quality();
    while (streakAcc >= 1) {
      streakAcc -= 1;
      const ahead = rnd(8, 60) * sc;
      let side = rnd(5, 26) * sc;
      if (Math.random() < 0.5) side = -side;
      S.reset().color(C.white);
      S.x = p.x + fwd.x * ahead - fwd.y * side;
      S.y = p.y + fwd.y * ahead + fwd.x * side;
      S.z = rnd(-12, 16) * sc;
      S.vx = p.vx * 0.15; S.vy = p.vy * 0.15;
      S.size0 = S.size1 = rnd(0.2, 0.35) * sc;
      S.life = rnd(0.22, 0.38); S.alpha = 0.35 + 0.4 * k; S.fadeIn = 0.3; S.fadeOut = 1;
      S.stretch = 0.6 + 0.4 * k; S.maxStretch = 26 * sc;
      S.shape = SHAPE.line; S.occl = 0.6;
      put(glowB, true);
    }
  };

  const slide = (dt: number): void => {
    const p = pose;
    if (!p.grounded || p.speed < 4 || !world) return;
    const water = world.surfaceAt(p.x) === 'water';
    const gy = water ? 0 : world.groundHeight(p.x);
    slideAcc += dt * (10 + p.speed * 0.35) * quality() * (p.tumbling ? 0.6 : 1);
    if (water) {
      paletteAt(world, p.x, pal);
      cA.setHex(pal.foam);
    } else dustColor(p.x, cA);
    cB.copy(cA).lerp(C.white, 0.35);
    const s = clamp(p.speed / 80, 0.3, 1.4);
    while (slideAcc >= 1) {
      slideAcc -= 1;
      const back = rnd(0, 1) * dt;
      S.reset().color(cA, cB);
      S.x = p.x - p.vx * back - rnd(0, 3) * sc; S.y = gy + 0.4; S.z = water ? rnd(-2, 2) : rnd(-4, -1.5);
      if (water) {
        S.vx = p.vx * rnd(0.1, 0.4); S.vy = rnd(5, 14) * s; S.vz = rnd(-5, 5);
        S.size0 = rnd(0.6, 1.1) * sc; S.size1 = 0.4 * sc; S.life = rnd(0.5, 0.8); S.grav = -35;
        S.shape = SHAPE.drop; S.flags = FLAG.sink; S.stretch = 0.03; S.maxStretch = 2 * sc;
      } else {
        S.vx = p.vx * rnd(0.05, 0.3); S.vy = rnd(2, 7) * s; S.vz = rnd(-5, 0);
        S.size0 = 1.2 * sc; S.size1 = rnd(3, 5) * sc * s; S.life = rnd(0.6, 1); S.drag = 2; S.alpha = 0.75; S.fadeOut = 1.3;
        S.shape = SHAPE.puff; S.rot = rnd(0, 6);
      }
      put(softB, true);
    }
  };

  /* Ambient motes near the camera. */
  const ndc = new THREE.Vector3();
  const isOff = (x: number, y: number, z: number): boolean => {
    ndc.set(x, y, z).project(core.camera);
    return ndc.z > 1 || ndc.x < -1.25 || ndc.x > 1.25 || ndc.y < -1.25 || ndc.y > 1.25;
  };
  const moteStyle = (id: RegionId): void => {
    // Fills S with the region's look (colour, shape, batch flags, drift).
    switch (id) {
      case 'meadows': // pollen
        S.color(cA.setHex(pal.lamp).lerp(C.white, 0.5)); S.shape = SHAPE.dot; S.alpha = 0.9; S.size0 *= 1.5; S.size1 *= 1.5;
        S.vx = rnd(1, 3); S.vy = rnd(0.3, 1.5); break;
      case 'coast': // sea spray
        S.color(cA.setHex(pal.foam)); S.shape = SHAPE.dot; S.alpha = 0.7;
        S.vx = rnd(-4, -1); S.vy = rnd(-0.5, 1); break;
      case 'desert': // dust
        S.color(cA.setHex(pal.groundAccent)); S.shape = SHAPE.dot; S.alpha = 0.45;
        S.vx = rnd(3, 7); S.vy = rnd(-0.5, 0.5); S.size0 *= 1.6; S.size1 *= 1.6; break;
      case 'mountains': // snow
        S.color(C.white); S.shape = SHAPE.dot; S.alpha = 0.95; S.size0 *= 1.7; S.size1 *= 1.7;
        S.vx = rnd(-3, -1); S.vy = rnd(-6, -3); break;
      case 'city': // fireflies
        S.color(cA.setHex(pal.lamp)); S.shape = SHAPE.dot; S.alpha = 1; S.flags |= FLAG.flicker;
        S.vx = rnd(-1, 1); S.vy = rnd(-0.6, 0.6); S.size0 *= 2.2; S.size1 *= 2.2; break;
      default: // spaceport: star dust
        S.color(cA.setHex(pal.rim).lerp(C.white, 0.4)); S.shape = SHAPE.spark; S.alpha = 1; S.flags |= FLAG.flicker;
        S.vx = rnd(-0.5, 0.5); S.vy = rnd(-0.3, 0.3); S.size0 *= 2.6; S.size1 *= 2.6; break;
    }
  };
  const motes = (frame: FrameInfo): void => {
    if (!world) return;
    const id = frame.region.id;
    // In space the motes are faint star dust.
    const spacey = frame.space > 0.5;
    const glowy = id === 'city' || id === 'spaceport' || spacey;
    const target = Math.round(6 + 18 * quality());
    let have = glowB.motes + softB.motes;
    const p = pose;
    const camDist = camPos.distanceTo(v3.set(p.x, p.y, 0));
    const moving = smoothstep(20, 140, p.speed);
    paletteAt(world, p.x, pal);
    let tries = 4;
    while (have < target && tries-- > 0) {
      const nx = Math.random() < 0.75 * moving ? rnd(0.9, 1.15) * Math.sign(p.vx || 1) : rnd(-1, 1);
      const ny = rnd(-1, 1);
      const d = rnd(0.22, 0.85) * camDist;
      v3.set(nx, ny, 0.5).unproject(core.camera).sub(camPos).normalize().multiplyScalar(d).add(camPos);
      S.reset();
      S.x = v3.x; S.y = v3.y; S.z = v3.z;
      S.size0 = S.size1 = d * 0.006;
      S.life = rnd(3, 6); S.fadeIn = 0.15; S.fadeOut = 1;
      S.flags = FLAG.mote | FLAG.relStretch;
      moteStyle(id);
      if (spacey) {
        S.color(C.white, C.glass);
        S.shape = SHAPE.dot;
        S.size0 = S.size1 = d * 0.0028;
        S.alpha = 0.75;
      }
      if (!reduce) { S.stretch = 0.008; S.maxStretch = d * 0.03; }
      if (!glowy && S.y < world.groundHeight(S.x) + 1) S.y = world.groundHeight(S.x) + rnd(1, 6);
      if (spacey) S.y = Math.max(S.y, 1100);
      if (!put(glowy ? glowB : softB, true)) break;
      have++;
    }
  };

  /* ───────── system ───────── */

  const clear = (): void => {
    glowB.clear();
    softB.clear();
    rings.clear();
    trail.clear();
    flame.hide();
    words.clear();
    schedN = 0;
    flameI = flameKick = sparkAcc = puffAcc = streakAcc = slideAcc = 0;
  };

  const stats = { live: 0, glow: 0, soft: 0, rings: 0, cap: 0, drawCalls: 0 };
  root.userData.stats = (): typeof stats => {
    stats.glow = glowB.n; stats.soft = softB.n; stats.live = glowB.n + softB.n; stats.rings = rings.n; stats.cap = liveCap();
    stats.drawCalls = [softB.ink!, trail.mesh, softB.mesh, rings.mesh, flame.mesh, glowB.mesh, ...words.root.children].filter((m) => m.visible).length;
    return stats;
  };

  // The words' typeface has to be there before they are drawn.
  if (typeof document !== 'undefined' && document.fonts) void document.fonts.load('40px Bangers').then(() => window.setTimeout(() => words.warm(), 1500), () => {});

  return {
    root,
    setNozzle(position, direction) {
      nozzle.copy(position);
      nozzleDir.copy(direction).normalize();
    },
    update(frame) {
      world = frame.world;
      reduce = frame.reduceMotion;
      const dt = frame.dt;
      time = frame.time;
      Object.assign(pose, frame.rocket);
      core.camera.getWorldPosition(camPos);
      const camDist = camPos.distanceTo(v3.set(pose.x, pose.y, 0));
      sc = clamp(Math.pow(camDist / 90, 0.7), 0.85, 2.6);
      if (pose.speed > 5) fwd.set(pose.vx, pose.vy, 0).normalize();
      else fwd.set(Math.cos(pose.angle), Math.sin(pose.angle), 0);

      const inFlight = pose.flying && (frame.phase === 'flight' || frame.phase === 'results' || frame.phase === 'ending');
      if (inFlight || pose.thrust > 0) exhaust(dt);
      else {
        flameI = 0;
        flame.hide();
      }
      if (inFlight && dt > 0) {
        // Trail: smoke while burning, a thin vapour line while gliding fast.
        const burn = flameI;
        const vapour = 0.24 * smoothstep(50, 180, pose.speed);
        const strength = pose.grounded ? 0 : Math.max(burn * 0.5 + (burn > 0.05 ? 0.5 : 0), vapour);
        const width = (burn > 0.05 ? 1.7 + 1.5 * burn : 0.8) * Math.max(1, sc * 0.8);
        const back = 2 + 7 * burn;
        const tx = nozzle.x + nozzleDir.x * back, ty = nozzle.y + nozzleDir.y * back;
        trail.feed(tx, ty, width, strength, Math.max(1.5, (pose.speed * trail.life) / 200));
        speedStreaks(dt);
        slide(dt);
      }
      if (dt > 0) motes(frame);
      if (inFlight && dt > 0) heat(frame, dt);

      // Scheduled bursts.
      for (let i = 0; i < schedN; ) {
        if (time >= schedAt[i]) {
          fireworkBurst(schedX[i], schedY[i]);
          schedN--;
          schedAt[i] = schedAt[schedN]; schedX[i] = schedX[schedN]; schedY[i] = schedY[schedN];
        } else i++;
      }

      if (world) {
        paletteAt(world, pose.x, pal);
        trail.uniforms.uSmoke.value.setHex(pal.cloud).lerp(C.white, 0.6);
        trail.uniforms.uShade.value.setHex(pal.cloudShade).lerp(cA.setHex(pal.haze), 0.2);
        const low = core.quality.params.level === 'low';
        const line = 1.35 * core.renderer.getPixelRatio();
        softB.lines = !low;
        softB.uInk.value = glowB.uInk.value = flame.uInk.value = trail.uniforms.uInk.value = Math.max(1.1, line);
      }
      if (dt > 0) {
        glowB.update(dt, time, frame.world, pose.vx, pose.vy, isOff);
        softB.update(dt, time, frame.world, pose.vx, pose.vy, isOff);
        rings.update(dt, core.camera);
        trail.update(dt);
        words.update(dt, core.camera, reduce);
      } else {
        rings.update(0, core.camera);
      }
    },
    clear,
  };
}
