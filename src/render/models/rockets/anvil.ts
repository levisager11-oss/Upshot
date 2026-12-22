/**
 * The Anvil: a heavy riveted boiler. A fat red drum of thick overlapping plates with rows of
 * rivets, a blunt steel dome for a nose, a brass steam dome on top, two big strapped tanks on
 * its flanks, short thick fins and a cluster of three bells. It reads as "heavy and powerful".
 */
import type { Levels } from '../../../core/types';
import type { RocketModel } from '../../contracts';
import { ACCENT, BODY_PAINT, ball, lathe, place, shade, slab } from '../../style';
import { tiersOf } from './common';
import { type Hot, Parts, TAU, bell, finish, porthole, rivets, seam, shell, tank, bolt, cockpit, dent, patch, racingNumber, weld } from './parts';

const R = 0.56;

export function buildAnvil(levels: Levels): RocketModel {
  const t = tiersOf(levels);
  const paint = BODY_PAINT.anvil;
  const p = new Parts();

  /* ── The boiler: drum, thick plate bands with rivets, blunt steel dome ── */
  p.lit(lathe([[-1.12, 0.46], [-1.06, R], [0.86, R]], 28), paint.main);
  const nose = t.hull >= 4 ? ACCENT.metalDark : paint.second;
  p.lit(lathe([[0.86, R], [1.0, 0.545], [1.12, 0.48], [1.2, 0.36], [1.25, 0.2], [1.27, 0]], 28), nose);
  for (const x of [-0.78, 0.66]) {
    p.lit(lathe([[x - 0.12, R], [x - 0.11, R + 0.04], [x + 0.11, R + 0.04], [x + 0.12, R]], 28), shade(paint.main, -0.12));
    rivets(p, x, R + 0.045, 18, paint.trim, 0.036, 0.2);
  }
  seam(p, 0.88, R + 0.012, paint.trim, 0.04, 16);
  // Back plate the bells are bolted to.
  p.lit(lathe([[-1.2, 0], [-1.2, 0.4], [-1.13, 0.47]], 22), ACCENT.metalDark);
  // Steam dome with a brass cap, and a thick porthole up front.
  p.lit(place(lathe([[-0.12, 0.17], [0.1, 0.17], [0.16, 0.12], [0.2, 0]], 20), { rot: [0, 0, Math.PI / 2], at: [-0.12, R + 0.06, 0] }), paint.trim);
  p.lit(place(lathe([[-0.06, 0.2], [0.06, 0.2]], 20), { rot: [0, 0, Math.PI / 2], at: [-0.12, R - 0.02, 0] }), shade(paint.trim, -0.2));
  for (const side of [1, -1]) porthole(p, 0.42, 0.18, side * (R - 0.04), side, 0.14, paint.trim, 0.3);

  /* ── Tanks: two big strapped tanks from the start; then one on top, then one below ── */
  const tr = 0.22 + t.tank * 0.025;
  const tl = 1.4 + t.tank * 0.1;
  const strapC = t.tank >= 3 ? paint.trim : ACCENT.metalDark;
  const spots: [number, number][] = [[-0.14, 1], [-0.14, -1]];
  if (t.tank >= 2) spots.push([1, 0]);
  if (t.tank >= 4) spots.push([-1, 0]);
  for (const [y, z] of spots) {
    const len = Math.hypot(y, z);
    const k = (R + tr * 0.8) / len;
    const tx = y > 0.5 ? -0.55 : -0.22;
    const l = y > 0.5 ? tl * 0.6 : tl;
    tank(p, tx, y * k, z * k, tr, l, ACCENT.white, paint.main, strapC);
    if (t.tank >= 3) p.lit(place(ball(tr * 0.55, 8, 5), { scale: [0.5, 1, 1], at: [tx + l / 2 - 0.02, y * k, z * k] }), ACCENT.metal);
  }

  /* ── Fins: four short, thick, clipped fins in an X ── */
  const fh = 0.34 + t.fins * 0.07;
  const fl = 0.66 + t.fins * 0.06;
  const fsw = 0.12 + t.fins * 0.05;
  const fin: [number, number][] = [[0, 0], [fl, 0], [fl * 0.5 - fsw * 0.2, fh], [-fsw, fh], [-fsw - 0.06, fh * 0.8], [-0.1, 0.05]];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + Math.PI / 4;
    p.lit(place(place(slab(fin, 0.13, 0.045), { at: [-1.08, R - 0.05, 0] }), { rot: [a, 0, 0] }), paint.second);
    if (t.fins >= 3) p.lit(place(place(slab([[-0.04, 0], [fl * 0.5, 0], [fl * 0.5 - fsw * 0.2, 0.1], [-fsw - 0.06, 0.1]], 0.17, 0.05), { at: [-1.08, R - 0.05 + fh - 0.06, 0] }), { rot: [a, 0, 0] }), paint.trim);
  }

  /* ── Wings: thick stubby plates that grow ── */
  if (t.wings >= 1) {
    const span = 0.32 + t.wings * 0.15;
    const chord = 0.72 + t.wings * 0.08;
    for (const side of [1, -1]) {
      const w = slab([[0.3, 0], [0.12, span], [-chord + 0.22, span], [-chord + 0.08, 0]], 0.14, 0.05);
      p.lit(place(w, { rot: [side * (Math.PI / 2 - 0.35), 0, 0], at: [0.3, 0.3, side * 0.42] }), t.wings >= 3 ? paint.trim : paint.second);
    }
  }

  /* ── Hull: riveted nose ring, a heavy skid, armour plates, an anvil horn ── */
  if (t.hull >= 1) seam(p, 1.08, 0.5, ACCENT.metalDark, 0.05, 16);
  if (t.hull >= 2) {
    p.lit(place(slab([[-0.95, 0], [0.8, 0], [1.0, 0.1], [0.85, 0.16], [-0.95, 0.16]], 0.3, 0.05), { at: [0, -R - 0.12, 0] }), ACCENT.metalDark);
  }
  if (t.hull >= 3) {
    // A curved armour plate on the belly, bolted at the corners.
    for (const [a0, a1] of [[Math.PI - 0.85, Math.PI + 0.85]] as const) {
      p.lit(shell([[-0.62, R + 0.05], [-0.6, R + 0.065], [0.3, R + 0.065], [0.32, R + 0.05]], a0, a1, 3), ACCENT.metal);
      for (const x of [-0.52, 0.22]) for (const a of [a0 + 0.1, a1 - 0.1]) p.lit(place(ball(0.04, 5, 3), { at: [x, Math.cos(a) * (R + 0.07), Math.sin(a) * (R + 0.07)] }), ACCENT.metalDark);
    }
  }
  if (t.hull >= 4) p.lit(lathe([[1.2, 0.3], [1.3, 0.26], [1.5, 0.14], [1.62, 0.07], [1.66, 0]], 22), ACCENT.metalDark);

  /* ── Engine: a cluster of three bells; the side tanks become boosters; then bigger ── */
  const bR = 0.24 + t.engine * 0.025;
  const bL = 0.34 + t.engine * 0.035;
  const rim = t.engine >= 3 ? paint.trim : ACCENT.metal;
  const hot: Hot[] = [];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU;
    hot.push(bell(p, -1.18, Math.cos(a) * 0.27, Math.sin(a) * 0.27, bR, bL, rim));
  }
  if (t.engine >= 2) {
    const s = 0.62 + (t.engine - 2) * 0.1;
    for (const side of [1, -1]) {
      const k = (R + tr * 0.8) / Math.hypot(0.14, 1);
      hot.push(bell(p, -0.22 - tl / 2 + 0.06, -0.14 * k, side * k, tr * s * 1.15, bL * s, rim));
    }
  }

  /* ── Marks: a stencilled number, rows of bolts, dents that did not matter, a patch or two ── */
  for (const side of [1, -1]) {
    racingNumber(p, '8', -0.02, side * 1.18, R + 0.004, 0.32, 0xfff3dd);
    dent(p, 0.5, side * 2.1, R, 0.11, paint.main);
    dent(p, -0.42, side * 1.95, R, 0.08, paint.main);
    for (const x of [-0.56, -0.38, 0.3, 0.48]) bolt(p, x, side * 0.7, R, 0.04, ACCENT.metal);
  }
  weld(p, -0.94, R + 0.004, ACCENT.metalDark, 32, 0.03);
  patch(p, -0.4, 0.45, R, 0.3, 0.5, ACCENT.metal, ACCENT.metalDark);
  // A crooked stove pipe behind the steam dome.
  p.lit(place(lathe([[0, 0.06], [0.24, 0.06], [0.26, 0.085], [0.32, 0.085], [0.33, 0.05]], 14), { rot: [0, 0, Math.PI / 2 + 0.18], at: [-0.42, R - 0.02, -0.12] }), ACCENT.metalDark);
  cockpit(p, 0.36, R - 0.015, 0.27, paint.main, 0x6a4030);

  return finish(p, { name: 'anvil', pilot: { kind: 'bear', at: [0.35, R, 0], scarf: 0xffc533, cap: 0x6a4030, scale: 1.06 }, length: 3.1, nozzle: [-1.18 - bL, 0, 0], hot, haloSize: bR * 7.5 });
}
