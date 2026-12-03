/**
 * The Tin Can: the starter rocket and the reference model for Upshot's style.
 * A chubby home-made rocket: red tin body with a cream band and nose, a round porthole,
 * four swept fins and a dark bell nozzle. Parts grow with the upgrade levels.
 *
 * Nose along +x, about 3 m long, centred on its middle. Everything that shares the house
 * material is merged into one mesh; only glowing parts are separate.
 */
import * as THREE from 'three';
import type { Levels } from '../../../core/types';
import type { RocketModel } from '../../contracts';
import { ACCENT, BODY_PAINT, HERO_SELF, ball, donut, glow, halo, lathe, merge, paintLit, pill, place, roundedBox, shade, slab, softSlab, toon, tube } from '../../style';
import { tiersOf } from './common';

const R = 0.5; // body radius
const TAU = Math.PI * 2;

export function buildTinCan(levels: Levels): RocketModel {
  const t = tiersOf(levels);
  const paint = BODY_PAINT.tincan;
  const parts: THREE.BufferGeometry[] = [];
  const add = (g: THREE.BufferGeometry): void => void parts.push(g);

  /* ── Body: tail skirt, tin can, band, shoulder and nose ── */
  add(paintLit(lathe([[-1.38, 0.36], [-1.3, 0.44], [-1.16, R], [-1.06, R]], 18), shade(paint.main, -0.18)));
  add(paintLit(lathe([[-1.06, R], [-0.3, R]], 18), paint.main));
  add(paintLit(lathe([[-0.3, R + 0.012], [0.02, R + 0.012]], 18), paint.second));
  add(paintLit(lathe([[0.02, R], [0.56, R], [0.7, 0.485]], 18), paint.main));
  const noseColor = t.hull >= 4 ? ACCENT.metal : paint.second;
  add(paintLit(lathe([[0.7, 0.485], [0.92, 0.42], [1.14, 0.31], [1.32, 0.18], [1.43, 0.08], [1.47, 0]], 18), noseColor));
  // Rolled seams of the can.
  for (const x of [-1.06, 0.6]) add(paintLit(place(donut(R + 0.012, 0.035, 18, 5), { rot: [0, Math.PI / 2, 0], at: [x, 0, 0] }), paint.trim));
  // Rivets along the band.
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + 0.3;
    add(paintLit(place(ball(0.035, 6, 5), { at: [-0.14, Math.sin(a) * (R + 0.02), Math.cos(a) * (R + 0.02)] }), paint.trim));
  }

  /* ── Portholes on both sides ── */
  for (const side of [1, -1]) {
    add(paintLit(place(donut(0.17, 0.045, 16, 6), { at: [0.3, 0.06, side * (R - 0.02)] }), paint.trim));
    add(paintLit(place(ball(0.155, 12, 8), { scale: [1, 1, 0.35], at: [0.3, 0.06, side * (R - 0.05)] }), ACCENT.glass, 0.3));
    add(paintLit(place(ball(0.045, 6, 5), { scale: [1, 1, 0.3], at: [0.25, 0.12, side * (R + 0.012)] }), 0xffffff, 0));
  }

  /* ── Hull upgrades: nose cap, belly skid, ribs ── */
  if (t.hull >= 1) add(paintLit(lathe([[1.24, 0.25], [1.34, 0.17], [1.44, 0.09], [1.5, 0.02], [1.51, 0]], 16), ACCENT.metal));
  if (t.hull >= 2) {
    add(paintLit(place(roundedBox(1.5, 0.09, 0.3, 0.04), { at: [-0.25, -R - 0.05, 0] }), ACCENT.metal));
    for (const x of [-0.8, 0.3]) add(paintLit(place(roundedBox(0.1, 0.14, 0.22, 0.03), { at: [x, -R + 0.02, 0] }), ACCENT.metalDark));
  }
  if (t.hull >= 3) for (const x of [-0.72, 0.36]) add(paintLit(place(donut(R + 0.02, 0.045, 18, 5), { rot: [0, Math.PI / 2, 0], at: [x, 0, 0] }), ACCENT.metal));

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
    const fin = paintLit(slab(finShape, 0.09), i % 2 === 0 ? paint.second : paint.main);
    add(place(place(fin, { at: [-1.3, R - 0.06, 0] }), { rot: [a, 0, 0] }));
    if (t.fins >= 3) {
      const tip = paintLit(place(pill(0.06, 0.34), { at: [-1.3 + finLen * 0.1 - sweep * 0.8, R - 0.06 + finH * 0.97, 0] }), paint.trim);
      add(place(tip, { rot: [a, 0, 0] }));
    }
  }

  /* ── Wings: none at first; then stubs that grow, tilted up so they read from the side ── */
  if (t.wings >= 1) {
    const span = 0.5 + t.wings * 0.3;
    const chord = 0.62 + t.wings * 0.1;
    for (const side of [1, -1]) {
      const wing = softSlab([[0.3, 0], [0.05, span * 0.55], [-0.28, span], [-chord * 0.75, span * 0.96], [-chord, span * 0.35], [-chord * 0.9, 0]], 0.08);
      paintLit(wing, paint.second);
      place(wing, { rot: [side * (Math.PI / 2 - 0.3), 0, 0], at: [0.1, -0.1, side * (R - 0.08)] });
      add(wing);
      if (t.wings >= 3) {
        const tipZ = side * (R - 0.08 + Math.cos(0.3) * span);
        const tipY = -0.1 + Math.sin(0.3) * span;
        add(paintLit(place(slab([[0, 0], [-0.34, 0], [-0.44, 0.3], [-0.22, 0.34]], 0.06), { at: [-0.12, tipY, tipZ] }), paint.main));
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
      const len = Math.hypot(y, z) || 1;
      const k = (R + podR * 0.75) / len;
      const py = y === 0 && z === 0 ? -(R + podR * 0.75) : y * k;
      const pz = y === 0 && z === 0 ? 0 : z * k;
      add(paintLit(place(pill(podR, podL), { at: [-0.45, py, pz] }), ACCENT.white));
      add(paintLit(place(tube(podR + 0.012, podR + 0.012, 0.16, 12), { at: [-0.45, py, pz] }), paint.main));
      if (t.tank >= 3) for (const x of [-0.78, -0.12]) add(paintLit(place(donut(podR + 0.01, 0.022, 12, 5), { rot: [0, Math.PI / 2, 0], at: [x, py, pz] }), paint.trim));
    }
  }

  /* ── Engine: a dark bell that grows; side burners at higher tiers ── */
  const bellR = 0.3 + t.engine * 0.035;
  const bellL = 0.34 + t.engine * 0.045;
  const bell = (x: number, y: number, z: number, s: number): void => {
    add(paintLit(place(lathe([[-bellL, bellR], [-bellL + 0.05, bellR * 0.97], [-bellL * 0.45, bellR * 0.7], [-0.02, bellR * 0.5], [0.06, bellR * 0.62]], 16), { scale: s, at: [x, y, z] }), ACCENT.dark, 0.3));
    add(paintLit(place(donut(bellR, 0.03, 16, 5), { rot: [0, Math.PI / 2, 0], scale: s, at: [x - bellL * s, y, z] }), t.engine >= 3 ? paint.trim : ACCENT.metalDark));
  };
  bell(-1.38, 0, 0, 1);
  if (t.engine >= 2) for (const side of [1, -1]) bell(-1.3, -0.12, side * 0.5, 0.45 + (t.engine - 2) * 0.07);
  if (t.engine >= 4) bell(-1.3, 0.48, 0, 0.5);

  const root = new THREE.Group();
  root.name = 'rocket-tincan';
  const body = new THREE.Mesh(merge(parts), toon({ noFog: true, self: HERO_SELF }));
  body.name = 'body';
  root.add(body);

  /* ── Glowing parts: the hot inside of the bell and a soft halo ── */
  const nozzle = new THREE.Object3D();
  nozzle.name = 'nozzle';
  nozzle.position.set(-1.38 - bellL, 0, 0);
  root.add(nozzle);
  const hot = new THREE.Mesh(new THREE.CircleGeometry(bellR * 0.9, 16).rotateY(-Math.PI / 2), glow(ACCENT.flame, 1.4));
  hot.position.set(-1.38 - bellL * 0.6, 0, 0);
  hot.scale.setScalar(0.72);
  root.add(hot);
  const ember = halo(ACCENT.flame, bellR * 3.2, 0.35);
  ember.position.copy(nozzle.position);
  root.add(ember);

  return {
    root,
    nozzle,
    length: 3,
    update(_dt, pose) {
      const k = 0.25 + pose.thrust * 0.75;
      hot.scale.setScalar(0.62 + pose.thrust * 0.4 + Math.sin(pose.time * 31) * 0.03 * pose.thrust);
      (ember.material as THREE.SpriteMaterial).opacity = 0.18 + k * 0.6;
      ember.scale.setScalar(bellR * (2.6 + pose.thrust * 3.2));
    },
    dispose() {
      body.geometry.dispose();
      hot.geometry.dispose();
      (ember.material as THREE.SpriteMaterial).dispose();
    },
  };
}
