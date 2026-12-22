/**
 * The Dart: a long pink needle with a navy nose, twin yellow racing stripes, small swept fins far
 * back and an oversized engine bell. It should read as "fast" even as a tiny shape.
 */
import type { Levels } from '../../../core/types';
import type { RocketModel } from '../../contracts';
import { ACCENT, BODY_PAINT, lathe, place, shade, slab, softSlab, type Hex } from '../../style';
import { tiersOf } from './common';
import { type Hot, Parts, TAU, bell, finish, seam, shell, radiusOn, badge, bolt, cockpit, dent, patch, racingNumber, weld, onHull } from './parts';

const R = 0.26;
/** Tail to nose: a straight tube, then a long ogive nose. */
const BODY: [number, number][] = [[-1.24, 0.21], [-1.14, R], [0.4, R], [0.72, 0.245], [1.0, 0.2], [1.25, 0.14], [1.44, 0.08], [1.57, 0.03], [1.61, 0]];

const radiusAt = (x: number): number => radiusOn(BODY, x);

/** A slim tank with a pointed nose (drop tanks on a racer). */
function needleTank(p: Parts, x: number, y: number, z: number, r: number, l: number, color: Hex, band: Hex | null): void {
  p.lit(place(lathe([[-l / 2, r * 0.55], [-l / 2 + 0.06, r], [l / 2 - 0.3, r], [l / 2 - 0.12, r * 0.62], [l / 2, 0]], 20), { at: [x, y, z] }), color);
  if (band !== null) for (const dx of [-l * 0.22, l * 0.08]) p.lit(place(lathe([[-0.05, r + 0.01], [0.05, r + 0.01]], 20), { at: [x + dx, y, z] }), band);
}

export function buildDart(levels: Levels): RocketModel {
  const t = tiersOf(levels);
  const paint = BODY_PAINT.dart;
  const p = new Parts();

  /* ── Body: pink tube, navy nose, yellow racing stripes on top ── */
  const split = 4; // BODY index where the navy nose starts
  p.lit(lathe(BODY.slice(0, split), 32), paint.main);
  p.lit(lathe(BODY.slice(split - 1), 32), t.hull >= 4 ? ACCENT.metal : paint.second);
  const stripeProfile = BODY.slice(1, split + 1).map(([x, r]) => [x, r + 0.006] as [number, number]);
  stripeProfile[stripeProfile.length - 1] = [1.0, radiusAt(1.0) + 0.006];
  for (const [a, b] of [[0.1, 0.36], [-0.36, -0.1]]) p.lit(shell(stripeProfile, a, b, 3), paint.trim);
  // A navy flash down each side, ending in a point near the nose.
  for (const side of [1, -1]) {
    const flash = slab([[-1.05, -0.05], [0.55, -0.05], [0.95, 0.0], [0.55, 0.05], [-1.05, 0.05]], 0.03, 0.01);
    p.lit(place(flash, { at: [0, -0.02, side * (R - 0.004)] }), paint.second);
  }
  seam(p, -1.14, R + 0.008, paint.trim, 0.026);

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
    const span = 0.3 + t.wings * 0.17;
    const chord = 0.9 + t.wings * 0.1;
    for (const side of [1, -1]) {
      const w = slab([[0.2, 0], [0.2 - chord * 0.75, span], [-chord + 0.12, span * 1.04], [-chord, span * 0.92], [-chord + 0.05, 0]], 0.06, 0.022);
      p.lit(place(w, { rot: [side * (Math.PI / 2 - 0.42), 0, 0], at: [0.05, -0.06, side * (R - 0.06)] }), t.wings >= 3 ? paint.trim : paint.main);
      if (t.wings >= 3) {
        const tip: [number, number, number] = [0.25 - chord * 0.75 - 0.12, -0.06 + Math.sin(0.42) * span, side * (R - 0.06 + Math.cos(0.42) * span)];
        p.lit(place(lathe([[-0.28, 0.02], [-0.22, 0.05], [0.1, 0.05], [0.22, 0]], 6), { at: tip }), paint.second);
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
  if (t.hull >= 1) p.lit(lathe([[1.38, 0.1], [1.52, 0.05], [1.63, 0.016], [1.68, 0]], 20), ACCENT.metal);
  if (t.hull >= 2) p.lit(place(slab([[-0.7, 0], [0.5, 0], [0.75, 0.1], [-0.7, 0.1]], 0.08, 0.025), { at: [0, -R - 0.07, 0] }), ACCENT.metalDark);
  if (t.hull >= 3) for (const x of [-0.6, 0.35]) seam(p, x, R + 0.01, ACCENT.metal, 0.03);

  /* ── Engine: an oversized bell; side burners, then four ── */
  const bellR = 0.37 + t.engine * 0.03;
  const bellL = 0.48 + t.engine * 0.03;
  const rim = t.engine >= 3 ? paint.trim : shade(paint.second, 0.25);
  p.lit(lathe([[-1.32, 0.19], [-1.24, 0.22]], 22), paint.second);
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

  /* ── Racing marks: a big number, flames licking back from the nose, bolts ── */
  for (const side of [1, -1]) {
    badge(p, -0.32, side * Math.PI / 2, R + 0.01, 0.175, 0xfffaf2, paint.trim);
    racingNumber(p, '1', -0.32, side * Math.PI / 2, R + 0.04, 0.22, paint.second);
    for (let i = 0; i < 4; i++) {
      const y = (i - 1.5) * 0.105;
      const l = [0.26, 0.4, 0.34, 0.2][i]!;
      const x0 = 0.86;
      const r = radiusAt(x0 - l * 0.4);
      p.lit(onHull(softSlab([[0.12, 0.06], [-l * 0.5, 0.045], [-l, 0.0], [-l * 0.55, -0.035], [0.12, -0.05]], 0.03, 0.01, 3), x0, side * (Math.PI / 2 - y / r), r + 0.004), i % 2 ? 0xffa21f : paint.trim, 0.05);
    }
    for (const x of [-0.95, -0.72, 0.1]) bolt(p, x, side * 1.15, R, 0.024);
    dent(p, 0.12, side * 2.15, R, 0.065, paint.main);
  }
  weld(p, 0.4, R + 0.004, ACCENT.metalDark, 22, 0.018);
  patch(p, -0.72, 0.75, R, 0.22, 0.9, ACCENT.metal, ACCENT.metalDark);
  cockpit(p, 0.36, R - 0.02, 0.19, paint.main, 0x2b3050);

  return finish(p, { name: 'dart', pilot: { kind: 'rabbit', at: [0.35, R - 0.01, 0], scarf: 0xffd166, cap: 0x5a4a8a, scale: 0.84 }, length: 3.4, nozzle: [-1.28 - bellL, 0, 0], hot, haloSize: bellR * 5.4 });
}
