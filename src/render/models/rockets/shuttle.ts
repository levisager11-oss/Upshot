/**
 * The Shuttle (2.0): a cream space plane with a dark heat-tiled belly and nose, broad delta wings,
 * a tall tail fin and three engines. Wings and fin grow with the upgrades.
 */
import type { Levels } from '../../../core/types';
import type { RocketModel } from '../../contracts';
import { ACCENT, BODY_PAINT, lathe, place, slab, softSlab } from '../../style';
import { tiersOf } from './common';
import { type Hot, Parts, bell, finish, seam, shell, tank } from './parts';

const R = 0.42;
const BODY: [number, number][] = [[-1.3, 0.34], [-1.2, 0.4], [-1.0, R], [0.55, R], [0.95, 0.37], [1.25, 0.26], [1.45, 0.12], [1.52, 0.03], [1.54, 0]];

export function buildShuttle(levels: Levels): RocketModel {
  const t = tiersOf(levels);
  const paint = BODY_PAINT.shuttle;
  const p = new Parts();

  /* ── Body: cream on top, dark tiles underneath and on the nose ── */
  p.lit(lathe(BODY.slice(0, 5), 18), paint.main);
  p.lit(lathe(BODY.slice(4), 18), paint.second);
  const belly = BODY.slice(0, 5).map(([x, r]) => [x, r + 0.006] as [number, number]);
  p.lit(shell(belly, Math.PI * 0.62, Math.PI * 1.38, 8), paint.second);
  // Cockpit windows on top, just behind the nose.
  for (const side of [1, -1]) p.lit(place(slab([[0, 0], [0.22, 0], [0.18, 0.1], [0.02, 0.1]], 0.04, 0.012), { rot: [side * 0.55, 0, 0], at: [0.78, 0.3, side * 0.1] }), ACCENT.glass, 0.3);
  // Bay door lines and a red stripe.
  seam(p, -0.2, R + 0.006, paint.trim, 0.022);
  p.lit(place(slab([[-1.0, -0.025], [0.5, -0.025], [0.5, 0.025], [-1.0, 0.025]], 0.03, 0.01), { at: [0, 0.1, 0.415] }), paint.trim);
  p.lit(place(slab([[-1.0, -0.025], [0.5, -0.025], [0.5, 0.025], [-1.0, 0.025]], 0.03, 0.01), { at: [0, 0.1, -0.415] }), paint.trim);

  /* ── Wings: broad deltas low on the body ── */
  const span = 0.55 + t.wings * 0.12;
  const chord = 1.3 + t.wings * 0.08;
  for (const side of [1, -1]) {
    const w = softSlab([[0.3, 0], [-chord * 0.55, span * 0.7], [-chord * 0.95, span], [-chord, span * 0.6], [-chord, 0]], 0.07, 0.025, 3);
    p.lit(place(w, { rot: [side * (Math.PI / 2 - 0.08), 0, 0], at: [0.1, -0.2, side * 0.3] }), paint.main);
    // Dark leading edge.
    p.lit(place(slab([[0.3, 0], [-chord * 0.55, span * 0.7], [-chord * 0.55 - 0.08, span * 0.66], [0.15, 0]], 0.075, 0.02), { rot: [side * (Math.PI / 2 - 0.08), 0, 0], at: [0.1, -0.2, side * 0.3] }), paint.second);
  }

  /* ── Tail: a tall fin, bigger with the fins track ── */
  const finH = 0.6 + t.fins * 0.08;
  p.lit(place(slab([[0, 0], [0.55, 0], [-0.1 + 0.05 * t.fins, finH * 0.8], [-0.35, finH], [-0.45, finH * 0.92], [-0.3, 0.1]], 0.08, 0.025), { at: [-0.9, R - 0.06, 0] }), paint.main);
  p.lit(place(slab([[-0.3, finH * 0.85], [-0.35, finH], [-0.45, finH * 0.92], [-0.38, finH * 0.82]], 0.09, 0.02), { at: [-0.9, R - 0.06, 0] }), paint.trim);

  /* ── Tank: an orange tank on the back once the tank is upgraded ── */
  if (t.tank >= 1) tank(p, -0.1, R + 0.12 + t.tank * 0.01, 0, 0.13 + t.tank * 0.015, 1.2 + t.tank * 0.1, 0xff9a4d, paint.second, t.tank >= 3 ? ACCENT.white : null);

  /* ── Hull ── */
  if (t.hull >= 2) p.lit(place(slab([[-0.9, 0], [0.6, 0], [0.8, 0.08], [-0.9, 0.08]], 0.08, 0.02), { at: [0, -R - 0.05, 0] }), ACCENT.metalDark);

  /* ── Engines: three bells in a triangle ── */
  const bellR = 0.22 + t.engine * 0.025;
  const bellL = 0.34 + t.engine * 0.03;
  const rim = t.engine >= 3 ? paint.trim : ACCENT.metalDark;
  const hot: Hot[] = [bell(p, -1.28, 0.16, 0, bellR, bellL, rim), bell(p, -1.28, -0.12, 0.16, bellR * 0.85, bellL * 0.9, rim), bell(p, -1.28, -0.12, -0.16, bellR * 0.85, bellL * 0.9, rim)];
  return finish(p, { name: 'shuttle', length: 3.1, nozzle: [-1.28 - bellL, 0, 0], hot, haloSize: bellR * 7 });
}
