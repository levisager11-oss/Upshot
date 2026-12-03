/**
 * The Dart: a long pink needle with a navy nose, twin yellow racing stripes, small swept fins far
 * back and an oversized engine bell. It should read as "fast" even as a tiny shape.
 */
import type { Levels } from '../../../core/types';
import type { RocketModel } from '../../contracts';
import { ACCENT, BODY_PAINT, lathe, place, shade, slab, softSlab, type Hex } from '../../style';
import { tiersOf } from './common';
import { type Hot, Parts, TAU, bell, finish, porthole, seam, shell } from './parts';

const R = 0.23;
/** Tail to nose: a straight tube, then a long ogive nose. */
const BODY: [number, number][] = [[-1.24, 0.19], [-1.14, R], [0.4, R], [0.72, 0.218], [1.0, 0.185], [1.25, 0.135], [1.46, 0.08], [1.6, 0.03], [1.65, 0]];

/** Body radius at x (follows BODY). */
function radiusAt(x: number): number {
  for (let i = 1; i < BODY.length; i++) {
    const [x0, r0] = BODY[i - 1]!;
    const [x1, r1] = BODY[i]!;
    if (x <= x1) return r0 + ((r1 - r0) * (x - x0)) / (x1 - x0);
  }
  return 0;
}

/** A slim tank with a pointed nose (drop tanks on a racer). */
function needleTank(p: Parts, x: number, y: number, z: number, r: number, l: number, color: Hex, band: Hex | null): void {
  p.lit(place(lathe([[-l / 2, r * 0.55], [-l / 2 + 0.06, r], [l / 2 - 0.3, r], [l / 2 - 0.12, r * 0.62], [l / 2, 0]], 10), { at: [x, y, z] }), color);
  if (band !== null) for (const dx of [-l * 0.22, l * 0.08]) p.lit(place(lathe([[-0.05, r + 0.01], [0.05, r + 0.01]], 10), { at: [x + dx, y, z] }), band);
}

export function buildDart(levels: Levels): RocketModel {
  const t = tiersOf(levels);
  const paint = BODY_PAINT.dart;
  const p = new Parts();

  /* ── Body: pink tube, navy nose, yellow racing stripes on top ── */
  const split = 4; // BODY index where the navy nose starts
  p.lit(lathe(BODY.slice(0, split), 16), paint.main);
  p.lit(lathe(BODY.slice(split - 1), 16), t.hull >= 4 ? ACCENT.metal : paint.second);
  const stripeProfile = BODY.slice(1, split + 1).map(([x, r]) => [x, r + 0.006] as [number, number]);
  stripeProfile[stripeProfile.length - 1] = [1.0, radiusAt(1.0) + 0.006];
  for (const [a, b] of [[0.1, 0.36], [-0.36, -0.1]]) p.lit(shell(stripeProfile, a, b, 3), paint.trim);
  // A navy flash down each side, ending in a point near the nose.
  for (const side of [1, -1]) {
    const flash = slab([[-1.05, -0.05], [0.55, -0.05], [0.95, 0.0], [0.55, 0.05], [-1.05, 0.05]], 0.03, 0.01);
    p.lit(place(flash, { at: [0, -0.02, side * (R - 0.004)] }), paint.second);
  }
  seam(p, -1.14, R + 0.008, paint.trim, 0.026);
  porthole(p, 0.25, 0.04, 0, 1, 0.1, paint.trim);
  porthole(p, 0.25, 0.04, 0, -1, 0.1, paint.trim);

  /* ── Fins: four small swept fins far back (X shape), larger and sharper per tier ── */
  const finH = 0.34 + t.fins * 0.075;
  const finL = 0.5 + t.fins * 0.05;
  const sweep = 0.26 + t.fins * 0.05;
  const fin: [number, number][] = [[0, 0], [finL, 0], [finL * 0.2 - sweep * 0.3, finH * 0.7], [-sweep, finH], [-sweep - 0.1, finH * 0.92], [-0.12, 0.04]];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + Math.PI / 4;
    p.lit(place(place(slab(fin, 0.07, 0.025), { at: [-1.08, R - 0.04, 0] }), { rot: [a, 0, 0] }), i % 2 ? paint.second : paint.main);
    if (t.fins >= 3) p.lit(place(place(lathe([[-0.2, 0.0], [-0.17, 0.035], [0.12, 0.04], [0.2, 0]], 6), { at: [-1.08 - sweep - 0.03, R - 0.04 + finH * 0.97, 0] }), { rot: [a, 0, 0] }), paint.trim);
  }

  /* ── Wings: swept delta wings mid-body that grow ── */
  if (t.wings >= 1) {
    const span = 0.28 + t.wings * 0.15;
    const chord = 0.9 + t.wings * 0.1;
    for (const side of [1, -1]) {
      const w = slab([[0.2, 0], [0.2 - chord * 0.75, span], [-chord + 0.12, span * 1.04], [-chord, span * 0.92], [-chord + 0.05, 0]], 0.06, 0.022);
      p.lit(place(w, { rot: [side * (Math.PI / 2 - 0.25), 0, 0], at: [0.05, -0.06, side * (R - 0.06)] }), t.wings >= 3 ? paint.second : paint.main);
      if (t.wings >= 3) {
        const tip: [number, number, number] = [0.25 - chord * 0.75 - 0.12, -0.06 + Math.sin(0.25) * span, side * (R - 0.06 + Math.cos(0.25) * span)];
        p.lit(place(lathe([[-0.28, 0.02], [-0.22, 0.05], [0.1, 0.05], [0.22, 0]], 6), { at: tip }), paint.trim);
      }
    }
  }

  /* ── Tanks: slim pointed drop tanks ── */
  if (t.tank >= 1) {
    const r = 0.09 + t.tank * 0.012;
    const l = 1.05 + t.tank * 0.12;
    const band = t.tank >= 3 ? paint.trim : null;
    if (t.tank === 1 || t.tank >= 4) needleTank(p, -0.1, -R - r * 0.8, 0, r * 1.1, l * 1.1, ACCENT.white, band);
    if (t.tank >= 2) for (const side of [1, -1]) needleTank(p, -0.2, -0.06, side * (R + r * 0.85), r, l, ACCENT.white, band);
  }

  /* ── Hull: metal needle tip, a keel, bands ── */
  if (t.hull >= 1) p.lit(lathe([[1.42, 0.09], [1.55, 0.05], [1.66, 0.016], [1.72, 0]], 10), ACCENT.metal);
  if (t.hull >= 2) p.lit(place(slab([[-0.7, 0], [0.5, 0], [0.75, 0.1], [-0.7, 0.1]], 0.08, 0.025), { at: [0, -R - 0.07, 0] }), ACCENT.metalDark);
  if (t.hull >= 3) for (const x of [-0.6, 0.35]) seam(p, x, R + 0.01, ACCENT.metal, 0.03);

  /* ── Engine: an oversized bell; side burners, then four ── */
  const bellR = 0.37 + t.engine * 0.03;
  const bellL = 0.5 + t.engine * 0.04;
  const rim = t.engine >= 3 ? paint.trim : shade(paint.second, 0.25);
  p.lit(lathe([[-1.32, 0.17], [-1.24, 0.2]], 12), paint.second);
  const hot: Hot[] = [bell(p, -1.28, 0, 0, bellR, bellL, rim)];
  if (t.engine >= 2) {
    const s = 0.38 + (t.engine - 2) * 0.06;
    const spots = t.engine >= 4 ? [0, 1, 2, 3] : [1, 3];
    for (const i of spots) {
      const a = (i / 4) * TAU;
      const y = Math.cos(a) * (R + 0.08);
      const z = Math.sin(a) * (R + 0.08);
      p.lit(place(softSlab([[-0.2, 0], [0.3, 0], [0.1, 0.1], [-0.2, 0.1]], 0.12, 0.04, 2), { rot: [-a, 0, 0], at: [-1.05, Math.cos(a) * (R - 0.05), Math.sin(a) * (R - 0.05)] }), paint.main);
      hot.push(bell(p, -1.16, y, z, bellR * s, bellL * s * 1.2, rim));
    }
  }

  return finish(p, { name: 'dart', length: 3.4, nozzle: [-1.28 - bellL, 0, 0], hot, haloSize: bellR * 5.4 });
}
