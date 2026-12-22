/**
 * The Tin Can: the starter rocket and the reference model for Upshot's style.
 * A chubby home-made rocket: red tin body with a cream band and nose, a round porthole,
 * four swept fins and a dark bell nozzle. Parts grow with the upgrade levels.
 *
 * Nose along +x, about 3 m long, centred on its middle. Everything that shares the house
 * material is merged into one mesh; only glowing parts are separate (see parts.ts).
 */
import * as THREE from 'three';
import type { Levels } from '../../../core/types';
import type { RocketModel } from '../../contracts';
import { ACCENT, BODY_PAINT, ball, lathe, place, shade, slab, softSlab } from '../../style';
import { tiersOf } from './common';
import { type Hot, Parts, TAU, bell, finish, porthole, pillLow, rivets, seam, tank, badge, bolt, cockpit, dent, patch, plaster, racingNumber, weld } from './parts';

const R = 0.5; // body radius

export function buildTinCan(levels: Levels): RocketModel {
  const t = tiersOf(levels);
  const paint = BODY_PAINT.tincan;
  const p = new Parts();

  /* ── Body: tail skirt, tin can, band, shoulder and nose ── */
  p.lit(lathe([[-1.38, 0.36], [-1.3, 0.44], [-1.16, R], [-1.06, R]], 32), shade(paint.main, -0.18));
  p.lit(lathe([[-1.06, R], [-0.3, R]], 32), paint.main);
  p.lit(lathe([[-0.3, R + 0.012], [0.02, R + 0.012]], 32), paint.second);
  p.lit(lathe([[0.02, R], [0.56, R], [0.7, 0.485]], 32), paint.main);
  const noseColor = t.hull >= 4 ? ACCENT.metal : paint.second;
  p.lit(lathe([[0.7, 0.485], [0.92, 0.42], [1.14, 0.31], [1.32, 0.18], [1.43, 0.08], [1.47, 0]], 32), noseColor);
  // Rolled seams of the can, rivets along the band.
  for (const x of [-1.06, 0.6]) seam(p, x, R + 0.012, paint.trim, 0.035, 18);
  rivets(p, -0.265, R + 0.016, 14, ACCENT.metal, 0.024);
  rivets(p, -0.015, R + 0.016, 14, ACCENT.metal, 0.024);

  /* ── Portholes on both sides ── */
  for (const side of [1, -1]) porthole(p, 0.34, 0.04, side * (R - 0.02), side, 0.145, paint.trim);

  /* ── Hull upgrades: nose cap, belly skid, ribs ── */
  if (t.hull >= 1) p.lit(lathe([[1.24, 0.25], [1.34, 0.17], [1.44, 0.09], [1.5, 0.02], [1.51, 0]], 28), ACCENT.metal);
  if (t.hull >= 2) {
    p.lit(place(slab([[-0.75, 0], [0.6, 0], [0.72, 0.06], [0.6, 0.1], [-0.75, 0.1]], 0.3, 0.035), { rot: [0, 0, 0], at: [-0.25, -R - 0.1, 0] }), ACCENT.metal);
    for (const x of [-0.8, 0.3]) p.lit(place(slab([[-0.05, 0], [0.05, 0], [0.05, 0.12], [-0.05, 0.12]], 0.2, 0.03), { at: [x, -R - 0.04, 0] }), ACCENT.metalDark);
  }
  if (t.hull >= 3) for (const x of [-0.72, 0.36]) seam(p, x, R + 0.02, ACCENT.metal, 0.045, 18);

  /* ── Fins: four swept fins, bigger and sharper with each tier ── */
  const finLen = 0.62 + t.fins * 0.09;
  const finH = 0.42 + t.fins * 0.085;
  const sweep = 0.2 + t.fins * 0.06;
  const finShape: [number, number][] = [
    [0, 0],
    [finLen, 0],
    [finLen * 0.5 - sweep * 0.2, finH * 0.72],
    [finLen * 0.16 - sweep, finH],
    [-0.12 - sweep, finH * 0.9],
    [-0.1, finH * 0.2],
  ];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU;
    p.lit(place(place(slab(finShape, 0.09), { at: [-1.3, R - 0.06, 0] }), { rot: [a, 0, 0] }), i % 2 === 0 ? paint.second : paint.main);
    if (t.fins >= 3) p.lit(place(place(pillLow(0.06, 0.34, 8), { at: [-1.3 + finLen * 0.1 - sweep * 0.8, R - 0.06 + finH * 0.97, 0] }), { rot: [a, 0, 0] }), paint.trim);
  }

  /* ── Wings: none at first; then stubs that grow, tilted up so they read from the side ── */
  if (t.wings >= 1) {
    const span = 0.5 + t.wings * 0.3;
    const chord = 0.62 + t.wings * 0.1;
    for (const side of [1, -1]) {
      const wing = softSlab([[0.3, 0], [0.05, span * 0.55], [-0.28, span], [-chord * 0.75, span * 0.96], [-chord, span * 0.35], [-chord * 0.9, 0]], 0.08, 0.028, 3);
      p.lit(place(wing, { rot: [side * (Math.PI / 2 - 0.3), 0, 0], at: [0.1, -0.1, side * (R - 0.08)] }), paint.second);
      if (t.wings >= 3) {
        const tipZ = side * (R - 0.08 + Math.cos(0.3) * span);
        const tipY = -0.1 + Math.sin(0.3) * span;
        p.lit(place(slab([[0, 0], [-0.34, 0], [-0.44, 0.3], [-0.22, 0.34]], 0.06), { at: [-0.12, tipY, tipZ] }), paint.main);
      }
    }
  }

  /* ── Tanks: strap-on pods ── */
  if (t.tank >= 1) {
    const podR = 0.15 + t.tank * 0.022;
    const podL = 0.95 + t.tank * 0.14;
    const spots: [number, number][] = t.tank >= 2 ? [[-0.32, 0.5], [-0.32, -0.5]] : [[-0.5, 0]];
    if (t.tank >= 4) spots.push([0.46, 0]);
    for (const [y, z] of spots) {
      const len = Math.hypot(y, z);
      const k = (R + podR * 0.75) / len;
      tank(p, -0.45, y * k, z * k, podR, podL, ACCENT.white, paint.main, t.tank >= 3 ? paint.trim : null);
    }
  }

  /* ── Engine: a dark bell that grows; side burners at higher tiers ── */
  const bellR = 0.3 + t.engine * 0.035;
  const bellL = 0.34 + t.engine * 0.045;
  const rim = t.engine >= 3 ? paint.trim : ACCENT.metalDark;
  const hot: Hot[] = [bell(p, -1.38, 0, 0, bellR, bellL, rim)];
  if (t.engine >= 2) {
    const s = 0.45 + (t.engine - 2) * 0.07;
    for (const side of [1, -1]) hot.push(bell(p, -1.3, -0.12, side * 0.5, bellR * s, bellL * s, rim));
  }
  if (t.engine >= 4) hot.push(bell(p, -1.3, 0.48, 0, bellR * 0.5, bellL * 0.5, rim));

  /* ── A tin with a past: welds, a patch, a dent, a plaster, its number, a wobbly aerial ── */
  for (const side of [1, -1]) {
    badge(p, -0.68, side * Math.PI / 2, R - 0.01, 0.2, paint.second, paint.trim);
    racingNumber(p, '7', -0.68, side * Math.PI / 2, R + 0.012, 0.25, 0x2b3050);
    dent(p, 0.05 + side * 0.02, side * 2.05, R, 0.09, side > 0 ? paint.main : paint.main);
    for (const x of [-0.98, -0.38, 0.08, 0.62]) bolt(p, x, side * 0.95, R);
  }
  weld(p, 0.7, 0.49, ACCENT.metalDark, 30, 0.026);
  patch(p, -0.88, 0.62, R, 0.26, 0.62, 0xffa35e);
  patch(p, -0.62, -0.7, R, 0.3, 0.5, ACCENT.metal, ACCENT.metalDark);
  plaster(p, 0.98, 1.25, 0.4, 0.1, 0.7);
  p.lit(place(new THREE.CylinderGeometry(0.012, 0.016, 0.42, 6), { rot: [0, 0, 0.4], at: [-0.33, R + 0.18, 0.1] }), ACCENT.metalDark);
  p.lit(place(ball(0.05, 10, 7), { at: [-0.41, R + 0.38, 0.1] }), paint.main);
  cockpit(p, 0.36, R - 0.015, 0.25, paint.main, 0xa8623a);

  return finish(p, { name: 'tincan', pilot: { kind: 'hamster', at: [0.35, R, 0], scarf: 0x2f9fe8 }, length: 3, nozzle: [-1.38 - bellL, 0, 0], hot, haloSize: bellR * 5.8 });
}
