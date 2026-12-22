/**
 * The Kite: a home-built glider with a rocket in its tail. A slim yellow fuselage with a bubble
 * canopy, very large shoulder wings of fabric panels stretched over a red spar and ribs (the
 * trailing edge sags between the ribs), a tall fabric tail fin and a small engine.
 * It should read as "floats" even as a tiny shape.
 */
import * as THREE from 'three';
import type { Levels } from '../../../core/types';
import type { RocketModel } from '../../contracts';
import { ACCENT, BODY_PAINT, ball, lathe, place, shade, slab, tube, type Hex } from '../../style';
import { tiersOf } from './common';
import { type Hot, Parts, bell, finish, pillLow, seam, tank, cockpit, patch, plaster, racingNumber, bolt, badge } from './parts';

type V3 = [number, number, number];

/** The fuselage radius along its length (tail to nose), used to seat parts on it. */
const PROFILE: [number, number][] = [[-1.22, 0.13], [-1.1, 0.17], [-0.5, 0.21], [0.0, 0.27], [0.55, 0.3], [0.95, 0.27], [1.2, 0.19], [1.36, 0.09], [1.41, 0]];

export function buildKite(levels: Levels): RocketModel {
  const t = tiersOf(levels);
  const paint = BODY_PAINT.kite;
  const p = new Parts();

  /* ── Fuselage: a tapering tail boom, a fat little pod and a red nose ── */
  p.lit(lathe(PROFILE.slice(0, 4), 32), shade(paint.main, -0.06));
  p.lit(lathe(PROFILE.slice(3, 6), 32), paint.main);
  p.lit(lathe(PROFILE.slice(5), 32), t.hull >= 4 ? ACCENT.metal : paint.trim);
  seam(p, 0.95, 0.275, paint.second, 0.03);
  seam(p, -0.5, 0.215, paint.trim, 0.03);
  // An open cockpit in front of the wing.
  cockpit(p, 0.7, 0.265, 0.22, paint.main, 0xa8623a);

  /* ── Wings: fabric bays over a spar and ribs, tilted up (dihedral) ── */
  const span = 1.55 + t.wings * 0.12;
  const c0 = 1.2 + t.wings * 0.05;
  const c1 = 0.4 + t.wings * 0.03;
  const bays = t.wings >= 2 ? 4 : 3;
  const dihedral = 0.6;
  const rootY = 0.2;
  const le = (s: number): number => 0.5 - 0.42 * (s / span);
  const te = (s: number): number => le(s) - (c0 + (c1 - c0) * (s / span));
  /** Wing-local (x along the chord, s along the span, h above the fabric) to rocket space. */
  const onWing = (x: number, s: number, h: number, side: number): V3 => [x, rootY + s * Math.sin(dihedral) + h * Math.cos(dihedral), side * (0.06 + s * Math.cos(dihedral) - h * Math.sin(dihedral))];
  const wingRot = (side: number): V3 => [side * (Math.PI / 2 - dihedral), 0, 0];
  for (const side of [1, -1]) {
    const local: [THREE.BufferGeometry, Hex][] = [];
    for (let b = 0; b < bays; b++) {
      const s0 = (b / bays) * span;
      const s1 = ((b + 1) / bays) * span;
      const pts: [number, number][] = [[le(s0), s0], [le(s1), s1]];
      if (b === bays - 1) pts.push([le(s1) - 0.08, s1 + 0.07], [(le(s1) + te(s1)) / 2, s1 + 0.1], [te(s1) + 0.08, s1 + 0.06]);
      pts.push([te(s1), s1]);
      // The fabric sags in between the ribs.
      for (const f of [0.25, 0.5, 0.75]) {
        const s = s1 + (s0 - s1) * f;
        pts.push([te(s) + 0.1 * Math.sin(Math.PI * f), s]);
      }
      pts.push([te(s0), s0]);
      local.push([slab(pts, b % 2 ? 0.05 : 0.056, 0.018), b % 2 ? paint.second : paint.main]);
    }
    // Ribs over every seam and a stout red leading-edge spar.
    for (let r = 0; r <= bays; r++) {
      const s = (r / bays) * span;
      const len = le(s) - te(s) + 0.04;
      local.push([place(tube(0.034, 0.034, len, 6), { at: [(le(s) + te(s)) / 2, s, 0] }), r === 0 ? paint.trim : paint.second]);
    }
    const sparLen = Math.hypot(span + 0.06, le(span) - le(0));
    local.push([place(pillLow(0.055, sparLen, 8), { rot: [0, 0, Math.atan2(span, le(span) - le(0))], at: [(le(0) + le(span)) / 2 - 0.01, span / 2 + 0.02, 0] }), paint.trim]);
    for (const [g, c] of local) p.lit(place(g, { rot: wingRot(side), at: [0, rootY, side * 0.06] }), c, undefined, 'cloth');
    // Sewn-on patches with big stitches, one on each wing.
    {
      const s0 = span * (side > 0 ? 0.68 : 0.42);
      const x0 = (le(s0) + te(s0)) / 2 + 0.05;
      const w = 0.17;
      const sew: [THREE.BufferGeometry, Hex][] = [[place(slab([[-w, -w * 0.8], [w, -w * 0.9], [w * 0.9, w * 0.8], [-w * 0.95, w * 0.85]], 0.08, 0.01), { at: [x0, s0, 0] }), side > 0 ? 0x4fb2ff : paint.trim]];
      for (let i = 0; i < 12; i++) {
        const e = i % 4;
        const f = (Math.floor(i / 4) - 1) * w * 0.62;
        const at: V3 = e === 0 ? [x0 + f, s0 + w * 0.82, 0] : e === 1 ? [x0 + f, s0 - w * 0.84, 0] : e === 2 ? [x0 + w * 0.95, s0 + f, 0] : [x0 - w * 0.97, s0 + f, 0];
        sew.push([place(slab(e < 2 ? [[-0.009, -0.03], [0.009, -0.03], [0.009, 0.03], [-0.009, 0.03]] : [[-0.03, -0.009], [0.03, -0.009], [0.03, 0.009], [-0.03, 0.009]], 0.092, 0.004), { at }), 0xffffff]);
      }
      for (const [g, c] of sew) p.lit(place(g, { rot: wingRot(side), at: [0, rootY, side * 0.06] }), c, 0.05, 'cloth');
    }

    // Upturned wingtips, then struts bracing the wing to the belly.
    if (t.wings >= 3) {
      const tip = onWing(le(span) - 0.06, span + 0.06, 0, side);
      const fin = slab([[0, 0], [-0.52, 0], [-0.6, 0.12], [-0.3, 0.36], [-0.12, 0.34]], 0.05, 0.018);
      p.lit(place(fin, { rot: [-side * dihedral * 1.6, 0, 0], at: tip }), paint.trim);
    }
    if (t.wings >= 4) {
      const a = onWing(le(span * 0.52) - 0.18, span * 0.52, -0.03, side);
      const b: V3 = [0.02, -0.18, side * 0.16];
      const d = new THREE.Vector3(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
      const strut = pillLow(0.035, d.length(), 6);
      strut.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), d.clone().normalize()));
      p.lit(place(strut, { at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2] }), paint.second);
    }
  }

  /* ── Tail: a tall fabric fin and a little tailplane, both growing with the fins track ── */
  const finH = 0.58 + t.fins * 0.09;
  const finL = 0.56 + t.fins * 0.05;
  const sw = 0.26 + t.fins * 0.05;
  const finX = -1.18;
  p.lit(place(slab([[0, 0], [finL, 0], [finL * 0.45 - sw * 0.3, finH * 0.55], [0.12 - sw, finH], [-0.06 - sw, finH * 0.96], [-0.04, finH * 0.3]], 0.06, 0.02), { at: [finX, 0.1, 0] }), paint.trim);
  p.lit(place(tube(0.03, 0.03, finL + 0.02, 6), { at: [finX + finL / 2, 0.12 + finH * 0.38, 0] }), paint.second);
  if (t.fins >= 3) p.lit(place(pillLow(0.05, 0.36, 8), { at: [finX + 0.08 - sw, 0.1 + finH * 0.99, 0] }), paint.second);
  const stab = 0.5 + t.fins * 0.07;
  for (const side of [1, -1]) {
    const tp = slab([[0, 0], [0.4, 0], [0.12, stab * 0.9], [-0.06, stab], [-0.16, stab * 0.85], [-0.12, 0]], 0.05, 0.018);
    p.lit(place(tp, { rot: [side * (Math.PI / 2 - 0.3), 0, 0], at: [-1.12, 0.02, side * 0.08] }), paint.second);
    if (t.fins >= 4) p.lit(place(slab([[0, 0], [0.3, 0], [0.18, 0.26], [-0.04, 0.3]], 0.05, 0.018), { at: [-1.24, 0.02 + Math.sin(0.08) * stab, side * (0.08 + stab * 0.98)] }), paint.trim);
  }

  /* ── Tanks: a belly tank, then pods hanging under the wings ── */
  if (t.tank >= 1) {
    const r = 0.11 + t.tank * 0.012;
    const l = 0.62 + t.tank * 0.07;
    const strap = t.tank >= 3 ? paint.trim : null;
    if (t.tank === 1 || t.tank >= 4) {
      tank(p, 0.05, -0.27 - r * 0.6, 0, r * 1.15, l * 1.2, ACCENT.white, paint.trim, strap);
    }
    if (t.tank >= 2) {
      for (const side of [1, -1]) {
        const s = span * 0.5;
        const at = onWing((le(s) + te(s)) / 2 + 0.08, s, -0.03 - r - 0.08, side);
        tank(p, at[0], at[1], at[2], r, l, ACCENT.white, paint.trim, strap);
        const top = onWing((le(s) + te(s)) / 2 + 0.08, s, -0.02, side);
        p.lit(place(slab([[-0.14, 0], [0.14, 0], [0.08, 0.1], [-0.08, 0.1]], 0.05, 0.018), { rot: [Math.PI, 0, 0], at: [top[0], top[1] + 0.02, top[2]] }), paint.second);
      }
    }
  }

  /* ── Hull: nose cap, a wooden landing skid, bands ── */
  if (t.hull >= 1) p.lit(lathe([[1.27, 0.15], [1.36, 0.1], [1.42, 0.04], [1.44, 0]], 22), ACCENT.metal);
  if (t.hull >= 2) {
    p.lit(place(slab([[-0.45, 0], [0.6, 0], [0.82, 0.08], [0.78, 0.13], [0.6, 0.08], [-0.45, 0.08]], 0.11, 0.035), { at: [0.1, -0.44, 0] }), ACCENT.wood);
    for (const x of [-0.2, 0.45]) p.lit(place(tube(0.04, 0.04, 0.2, 6), { rot: [0, 0, Math.PI / 2], at: [x, -0.33, 0] }), ACCENT.woodDark);
  }
  if (t.hull >= 3) for (const x of [-0.9, 0.3]) seam(p, x, x < 0 ? 0.185 : 0.295, ACCENT.metal, 0.04);

  /* ── Engine: a small bell in the tail; burner pods on the wing roots later ── */
  const bellR = 0.19 + t.engine * 0.025;
  const bellL = 0.26 + t.engine * 0.03;
  const rim = t.engine >= 3 ? paint.trim : ACCENT.metalDark;
  const hot: Hot[] = [bell(p, -1.2, 0, 0, bellR, bellL, rim)];
  if (t.engine >= 2) {
    const s = 0.5 + (t.engine - 2) * 0.1;
    for (const side of [1, -1]) {
      const at = onWing(-0.2, 0.42, 0.1, side);
      p.lit(place(pillLow(0.1 * (0.8 + s * 0.4), 0.62, 10), { at: [at[0], at[1], at[2]] }), paint.main);
      hot.push(bell(p, at[0] - 0.26, at[1], at[2], bellR * s * 1.1, bellL * s, rim));
    }
  }

  /* ── Marks: a number on the pod, a patch on the boom, a propeller that only helps when the engine sulks ── */
  for (const side of [1, -1]) {
    badge(p, 0.28, side * Math.PI / 2, 0.265, 0.13, paint.second, paint.trim);
    racingNumber(p, '3', 0.28, side * Math.PI / 2, 0.288, 0.16, 0x2b3050);
    for (const x of [-0.72, -0.34, 0.92]) bolt(p, x, side * 1.2, x > 0 ? 0.28 : 0.2 + (x + 0.72) * 0.05, 0.026);
  }
  patch(p, -0.62, 1.1, 0.2, 0.2, 1.0, ACCENT.metal, ACCENT.metalDark);
  plaster(p, 1.12, 1.35, 0.215, 0.07, 0.4);
  p.lit(place(ball(0.05, 10, 7), { at: [1.46, 0, 0] }), paint.second);

  return finish(p, { name: 'kite', pilot: { kind: 'duck', at: [0.69, 0.275, 0], scarf: 0xf2583e, scale: 0.92 }, length: 3, nozzle: [-1.2 - bellL, 0, 0], hot, haloSize: bellR * 6 });
}
