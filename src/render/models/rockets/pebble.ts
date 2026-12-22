/**
 * The Pebble: round, smooth and fat like a skipping stone. Two pressed shells (orange on top,
 * cream below) joined by a brown rolled rim around the middle, a flattened belly riding on a
 * wooden sled skid, a big porthole, stubby round fins and a squat bell. It reads as "bounces".
 */
import * as THREE from 'three';
import type { Levels } from '../../../core/types';
import type { RocketModel } from '../../contracts';
import { ACCENT, BODY_PAINT, ball, donut, place, slab, softSlab, tube } from '../../style';
import { tiersOf } from './common';
import { type Hot, Parts, bell, finish, pillLow, porthole, reshape, shell, tank, cockpit, plaster } from './parts';

const A = 1.28; // half length
const B = 0.62; // radius before squashing
const SY = 0.8; // height squash
const SZ = 1.12; // width stretch
const BELLY = -0.33; // where the belly is flattened

/** Outline of the stone (tail to nose): a fat superellipse. */
function outline(n: number): [number, number][] {
  const pts: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const th = Math.PI - (i / n) * Math.PI;
    const c = Math.cos(th);
    const s = Math.sin(th);
    pts.push([A * Math.sign(c) * Math.pow(Math.abs(c), 0.8), B * Math.pow(s, 0.8)]);
  }
  return pts;
}
const OUT = outline(26);

function radiusAt(x: number): number {
  const c = Math.min(1, Math.abs(x) / A);
  return B * Math.pow(Math.max(0, 1 - Math.pow(c, 2.5)), 0.4);
}

/** A point on the (unflattened) surface at x, angle a around the axis (0 = top, + toward +z). */
function surface(x: number, a: number, lift = 0): [number, number, number] {
  const r = radiusAt(x);
  const cy = Math.cos(a) / (r * SY);
  const cz = Math.sin(a) / (r * SZ);
  const d = 1 / Math.hypot(cy, cz) + lift;
  return [x, Math.cos(a) * d, Math.sin(a) * d];
}

export function buildPebble(levels: Levels): RocketModel {
  const t = tiersOf(levels);
  const paint = BODY_PAINT.pebble;
  const p = new Parts();
  const squash = { scale: [1, SY, SZ] as [number, number, number] };

  /* ── The two shells, the rim between them ── */
  p.lit(place(shell(OUT, -Math.PI / 2, Math.PI / 2, 20), squash), paint.main);
  const belly = reshape(place(shell(OUT, Math.PI / 2, Math.PI * 1.5, 20), squash), (v) => {
    if (v.y < BELLY) v.y = BELLY + (v.y - BELLY) * 0.25;
  });
  p.lit(belly, paint.second);
  const rimPts = OUT.slice(1, -1).map(([x, r]) => new THREE.Vector3(x, 0, r * SZ));
  const ring = [...rimPts, ...rimPts.slice().reverse().map((v) => new THREE.Vector3(v.x, 0, -v.z))];
  const rim = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ring, true, 'centripetal'), 72, 0.05, 7, true);
  p.lit(rim, paint.trim);

  /* ── A big porthole up front, a little hatch on top ── */
  for (const side of [1, -1]) {
    const [x, y, z] = surface(0.5, side * 1.15, -0.02);
    porthole(p, x, y, z, side, 0.17, paint.trim, 0.42);
  }

  /* ── Stubby round fins: one on top, two low at the sides ── */
  const fs = 1 + t.fins * 0.14;
  const finShape: [number, number][] = [[0.05, 0], [0.42 * fs, 0.02], [0.12 * fs, 0.24 * fs], [-0.22 * fs, 0.36 * fs], [-0.34 * fs, 0.24 * fs], [-0.16, 0.02]];
  for (const a of [0, 2.1, -2.1]) {
    const [x, y, z] = surface(-0.82, a, -0.05);
    p.lit(place(place(softSlab(finShape, 0.1 + t.fins * 0.008, 0.035, 3), { at: [0, 0, 0] }), { rot: [a, 0, 0], at: [x, y, z] }), a === 0 ? paint.main : paint.second);
    if (t.fins >= 3) {
      const tip = new THREE.Vector3(-0.27 * fs, 0.33 * fs, 0).applyEuler(new THREE.Euler(a, 0, 0));
      p.lit(place(ball(0.075, 6, 4), { at: [x + tip.x, y + tip.y, z + tip.z] }), paint.trim);
    }
  }

  /* ── Wings: round paddles at the rim that grow ── */
  if (t.wings >= 1) {
    const span = 0.34 + t.wings * 0.19;
    const chord = 0.6 + t.wings * 0.08;
    for (const side of [1, -1]) {
      const [x, , z] = surface(-0.3, side * Math.PI / 2, -0.12);
      const w = softSlab([[chord * 0.4, 0], [chord * 0.3, span * 0.7], [0, span], [-chord * 0.5, span * 0.85], [-chord * 0.6, 0]], 0.12, 0.04, 3);
      p.lit(place(w, { rot: [side * (Math.PI / 2 - 0.5), 0, 0], at: [x, 0.02, z] }), t.wings >= 3 ? paint.second : paint.main);
    }
  }

  /* ── Tanks: a round backpack tank, then two side tanks ── */
  if (t.tank >= 1) {
    const r = 0.17 + t.tank * 0.02;
    const l = 0.6 + t.tank * 0.08;
    const strap = t.tank >= 3 ? paint.trim : null;
    if (t.tank === 1 || t.tank >= 4) tank(p, t.tank >= 4 ? -0.62 : -0.3, (t.tank >= 4 ? 0.4 : 0.46) + r * 0.55, 0, r * 1.1, l, ACCENT.white, paint.main, strap);
    if (t.tank >= 2) {
      for (const side of [1, -1]) {
        const [x, y, z] = surface(-0.2, side * 0.98, r * 0.55);
        tank(p, x, y, z, r * 0.9, l * 1.15, ACCENT.white, paint.main, strap);
      }
    }
  }

  /* ── Hull: the sled skid from the start; a rubber bumper, springs, armour ── */
  const skidColor = t.hull >= 4 ? ACCENT.metal : ACCENT.wood;
  const skidL = 0.85 + t.hull * 0.06;
  p.lit(place(slab([[-skidL, 0], [skidL * 0.75, 0], [skidL * 0.98, 0.07], [skidL * 1.05, 0.2], [skidL * 0.95, 0.22], [skidL * 0.85, 0.11], [skidL * 0.72, 0.08], [-skidL, 0.08]], 0.22, 0.04), { at: [0, BELLY - 0.18, 0] }), skidColor);
  for (const x of [-0.5, 0.4]) {
    if (t.hull >= 2) {
      for (const k of [0, 1]) p.lit(place(donut(0.065, 0.026, 8, 4), { rot: [Math.PI / 2, 0, 0], at: [x, BELLY - 0.07 + k * 0.05, 0] }), ACCENT.metal);
    } else {
      p.lit(place(tube(0.05, 0.05, 0.14, 6), { rot: [0, 0, Math.PI / 2], at: [x, BELLY - 0.06, 0] }), ACCENT.woodDark);
    }
  }
  if (t.hull >= 1) p.lit(place(ball(0.24, 10, 6), { scale: [0.55, 0.85, 1], at: [A - 0.06, 0, 0] }), t.hull >= 4 ? ACCENT.metal : paint.trim);
  if (t.hull >= 3) {
    for (const side of [1, -1]) {
      const [x, y, z] = surface(-0.4, side * 1.95, -0.03);
      p.lit(place(softSlab([[-0.45, -0.12], [0.45, -0.12], [0.5, 0.1], [-0.5, 0.1]], 0.07, 0.025, 2), { rot: [side * (Math.PI / 2 - 0.4), 0, 0], at: [x, y, z] }), ACCENT.metal);
    }
  }

  /* ── Engine: a squat bell; burners low at the sides; one on top ── */
  const bellR = 0.29 + t.engine * 0.035;
  const bellL = 0.3 + t.engine * 0.04;
  const rimC = t.engine >= 3 ? ACCENT.coin : ACCENT.metalDark;
  const hot: Hot[] = [bell(p, -1.18, 0, 0, bellR, bellL, rimC)];
  if (t.engine >= 2) {
    const s = 0.5 + (t.engine - 2) * 0.08;
    const spots = t.engine >= 4 ? [2.3, -2.3, 0.75] : [2.3, -2.3];
    for (const a of spots) {
      const [x, y, z] = surface(-0.95, a, -0.04);
      p.lit(place(pillLow(bellR * s * 0.7, 0.5, 10), { at: [x + 0.1, y, z] }), paint.main);
      hot.push(bell(p, x - 0.12, y, z, bellR * s, bellL * s, rimC));
    }
  }

  /* ── Marks: spots like a ladybird, bolts round the rim, a plaster on the nose ── */
  const spot = (x: number, a: number, size: number): void => {
    const [, y, z] = surface(x, a, 0.004);
    p.lit(place(new THREE.CylinderGeometry(size, size, 0.02, 18).rotateX(Math.PI / 2), { rot: [a - Math.PI / 2, 0, 0], at: [x, y, z] }), paint.trim, 0.05);
  };
  for (const side of [1, -1]) {
    spot(-0.62, side * 0.72, 0.13);
    spot(-0.18, side * 1.02, 0.17);
    spot(-0.86, side * 1.28, 0.09);
    spot(0.12, side * 0.78, 0.08);
    for (let i = 0; i < 7; i++) {
      const x = -0.96 + i * 0.32;
      const [, , z] = surface(x, side * Math.PI / 2);
      p.lit(place(ball(0.032, 8, 5), { at: [x, 0, z + side * 0.045] }), ACCENT.coin, 0.2, 'metal');
    }
  }
  plaster(p, 0.86, 1.2, radiusAt(0.86) * 0.96, 0.1, 0.3);
  cockpit(p, 0.24, 0.478, 0.27, paint.main, paint.trim);

  return finish(p, { name: 'pebble', pilot: { kind: 'frog', at: [0.23, 0.49, 0], scarf: 0xff5a8a, scale: 1.05 }, length: 2.9, nozzle: [-1.18 - bellL, 0, 0], hot, haloSize: bellR * 5.8 });
}
