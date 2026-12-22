/**
 * The Comet (2.0): a sleek sky-blue teardrop with a cream nose, an orange streak down its flank,
 * three tall swept fins and canards that grow with the wings. Built for thin air: slim and smooth.
 */
import type { Levels } from '../../../core/types';
import type { RocketModel } from '../../contracts';
import { ACCENT, BODY_PAINT, lathe, place, shade, slab } from '../../style';
import { tiersOf } from './common';
import { type Hot, Parts, TAU, bell, finish, seam, tank, badge, bolt, cockpit, onHull, radiusOn, starShape, weld } from './parts';

const R = 0.34;
const BODY: [number, number][] = [[-1.22, 0.24], [-1.12, 0.31], [-0.9, R], [0.25, 0.355], [0.7, 0.31], [1.05, 0.21], [1.3, 0.1], [1.42, 0.03], [1.45, 0]];

export function buildComet(levels: Levels): RocketModel {
  const t = tiersOf(levels);
  const paint = BODY_PAINT.comet;
  const p = new Parts();

  /* ── Body: blue teardrop, cream nose, an orange streak on each side ── */
  p.lit(lathe(BODY.slice(0, 5), 32), paint.main);
  p.lit(lathe(BODY.slice(4), 32), t.hull >= 4 ? ACCENT.metal : paint.second);
  for (const side of [1, -1]) {
    const streak = slab([[-1.0, -0.03], [0.1, -0.06], [0.62, 0], [0.1, 0.06], [-1.0, 0.03]], 0.03, 0.01);
    p.lit(place(streak, { at: [0, 0.02, side * 0.348] }), paint.trim);
  }
  seam(p, -1.1, 0.315, shade(paint.main, -0.2), 0.028);
  seam(p, 0.7, 0.315, paint.trim, 0.026);

  /* ── Fins: three tall swept fins, a Y seen from behind ── */
  const finH = 0.46 + t.fins * 0.08;
  const finL = 0.55 + t.fins * 0.05;
  const sweep = 0.34 + t.fins * 0.05;
  const fin: [number, number][] = [[0, 0], [finL, 0], [finL * 0.25 - sweep * 0.3, finH * 0.75], [-sweep, finH], [-sweep - 0.08, finH * 0.9], [-0.1, 0.05]];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU;
    p.lit(place(place(slab(fin, 0.075, 0.025), { at: [-1.05, R - 0.06, 0] }), { rot: [a, 0, 0] }), i === 0 ? paint.trim : paint.second);
  }

  /* ── Wings: canards near the nose that grow ── */
  if (t.wings >= 1) {
    const span = 0.22 + t.wings * 0.12;
    const chord = 0.4 + t.wings * 0.05;
    for (const side of [1, -1]) {
      const w = slab([[0.1, 0], [-chord * 0.4, span], [-chord, span * 0.95], [-chord, 0]], 0.05, 0.018);
      p.lit(place(w, { rot: [side * (Math.PI / 2 - 0.25), 0, 0], at: [0.55, -0.04, side * 0.26] }), paint.trim);
    }
  }

  /* ── Tanks: a slim belly tank, then side pods ── */
  if (t.tank >= 1) tank(p, -0.25, -R - 0.08, 0, 0.12 + t.tank * 0.012, 1.0 + t.tank * 0.1, ACCENT.white, paint.trim, t.tank >= 3 ? paint.main : null);
  if (t.tank >= 2) for (const side of [1, -1]) tank(p, -0.45, 0.02, side * (R + 0.08), 0.1, 0.9, ACCENT.white, paint.main, null);

  /* ── Hull: a metal tip and a belly strake ── */
  if (t.hull >= 1) p.lit(lathe([[1.28, 0.11], [1.4, 0.05], [1.48, 0.012], [1.5, 0]], 20), ACCENT.metal);
  if (t.hull >= 2) p.lit(place(slab([[-0.8, 0], [0.4, 0], [0.6, 0.08], [-0.8, 0.08]], 0.07, 0.02), { at: [0, -R - 0.04, 0] }), ACCENT.metalDark);

  /* ── Engine: a slim bell with a ring; small burners later ── */
  const bellR = 0.3 + t.engine * 0.03;
  const bellL = 0.42 + t.engine * 0.035;
  const rim = t.engine >= 3 ? paint.trim : ACCENT.metalDark;
  const hot: Hot[] = [bell(p, -1.2, 0, 0, bellR, bellL, rim)];
  if (t.engine >= 2) {
    for (const i of t.engine >= 4 ? [0, 1, 2] : [1, 2]) {
      const a = (i / 3) * TAU + Math.PI / 3;
      hot.push(bell(p, -1.1, Math.cos(a) * 0.3, Math.sin(a) * 0.3, bellR * 0.4, bellL * 0.5, rim));
    }
  }
  /* ── Marks: stars with tails along the flank, a badge, fine bolts ── */
  for (const side of [1, -1]) {
    for (const [x, a, k] of [[-0.42, 1.12, 0.1], [-0.12, 0.92, 0.07], [0.62, 1.2, 0.08], [-0.72, 1.85, 0.08], [0.2, 2.0, 0.06]] as const) p.lit(onHull(slab(starShape(k), 0.03, 0.008), x, side * a, radiusOn(BODY, x) + 0.006, 0.3), 0xffe25c, 0.05);
    badge(p, -0.86, side * 1.45, R - 0.005, 0.12, paint.second, paint.trim);
    p.lit(onHull(slab(starShape(0.075), 0.03, 0.008), -0.86, side * 1.45, R + 0.024), paint.trim, 0.05);
    for (const x of [-0.56, -0.2, 0.52]) bolt(p, x, side * 0.75, radiusOn(BODY, x), 0.022);
  }
  weld(p, 0.71, 0.312, ACCENT.metal, 24, 0.018);
  cockpit(p, 0.26, 0.335, 0.215, paint.main, 0x3a5a9a);

  return finish(p, { name: 'comet', pilot: { kind: 'cat', at: [0.25, 0.345, 0], scarf: 0xff7a4d, scale: 0.92 }, length: 3, nozzle: [-1.2 - bellL, 0, 0], hot, haloSize: bellR * 5.6 });
}
