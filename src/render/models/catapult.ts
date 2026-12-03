/**
 * The farmyard catapult: a home-made counterweight lever on a red-wheeled cart. The long arm
 * points back from the pivot and carries a tilting cradle for the rocket; a crate of stones hangs
 * from the short front end. A winch rope holds the arm down; winding it (tension) pulls the arm
 * back and bends it a little; on release the crate drops, the arm whips up against a padded
 * stop, bounces and wobbles, and the crate swings.
 *
 * Authored at life size, throwing toward +x, pivot above the origin. The cradle object is the
 * rocket's centre; its +x axis is where the nose points.
 */
import * as THREE from 'three';
import type { CatapultModel } from '../contracts';
import { ACCENT, HERO_SELF, ball, blobShadow, donut, glow, halo, merge, mix, paintLit, place, rock, shade, toon } from '../style';
import { arcOutline, beam, block, chamferBox, disc, plate, rod, ropeTube, springStep, type Spring, type V3 } from './catapult/kit';

/* ── Rig numbers (metres, radians) ── */
const P = 1.85; // pivot height
const L1 = 2.2; // pivot → bend joint
const L2 = 2.1; // joint → cradle hinge
const HX = 0.35; // rocket centre relative to the cradle hinge, along the rocket axis…
const HY = 1.0; // …and across it
const FIRE_Y = 3.33; // fired rocket centre height (the game starts flights 10 m up at 3× scale)
const PSI0 = 0.07; // arm at rest (tension 0)
const DPSI = 0.16; // extra wind-back at full tension
const BEND = 0.055; // the outer arm droops this much at full tension
const CLEAR = 0.2; // the rocket never comes closer to the ground than this
const HOOK_X = -1.55; // where the winch rope grabs the arm
const DRUM: V3 = [-1.55, 0.47, 0];

/** Points on the rocket's outline (rocket coordinates) used to keep its tail off the ground. */
const ROCKET_PTS: readonly (readonly [number, number])[] = [
  [-1.62, 0.92], [-1.62, -0.92], [-1.3, 1.0], [-1.3, -1.0], [-1.95, 0.36], [-1.95, -0.36], [1.5, 0], [0, -0.55], [0, 0.55],
];

const C = {
  wood: ACCENT.wood,
  woodDark: ACCENT.woodDark,
  woodLight: shade(ACCENT.wood, 0.12),
  iron: ACCENT.dark,
  steel: ACCENT.metalDark,
  bright: ACCENT.metal,
  red: ACCENT.fuel,
  cream: ACCENT.white,
  gold: ACCENT.coin,
  hay: mix(ACCENT.coin, ACCENT.rope, 0.5),
  rope: ACCENT.rope,
  twine: shade(ACCENT.woodDark, -0.05),
  stone: mix(ACCENT.metalDark, ACCENT.wood, 0.25),
};

function hingeY(psi: number, beta: number): number {
  return P - L1 * Math.sin(psi) - L2 * Math.sin(psi + beta);
}

/** Lowest point of the rocket above the hinge for launch angle a. */
function rocketLow(a: number): number {
  const s = Math.sin(a);
  const c = Math.cos(a);
  let m = Infinity;
  for (const [px, py] of ROCKET_PTS) m = Math.min(m, (HX + px) * s + (HY + py) * c);
  return m;
}

export function buildCatapult(): CatapultModel {
  const root = new THREE.Group();
  root.name = 'catapult';
  const mat = toon({ self: HERO_SELF, noFog: true });
  const meshes: THREE.Mesh[] = [];
  const mesh = (parts: THREE.BufferGeometry[], parent: THREE.Object3D, name: string): THREE.Mesh => {
    const m = new THREE.Mesh(merge(parts), mat);
    m.name = name;
    parent.add(m);
    meshes.push(m);
    return m;
  };
  const bolt = (at: V3, axis: "x" | "y" | "z", r = 0.045, color: number = C.bright): THREE.BufferGeometry => {
    const g = new THREE.CylinderGeometry(r, r * 1.15, r * 0.9, 4).rotateY(Math.PI / 4);
    if (axis === 'z') g.rotateX(Math.PI / 2);
    if (axis === 'x') g.rotateZ(Math.PI / 2);
    return paintLit(place(g, { at: [at[0], at[1], at[2]] }), color, 0.25);
  };

  /* ───────────── The cart: wheels, axles, frame, A-frames, stop, dressing ───────────── */
  const S: THREE.BufferGeometry[] = [];
  const WHEEL_X = [-2.55, 1.35];
  for (const wx of WHEEL_X) {
    S.push(paintLit(rod([wx, 0.5, -1.18], [wx, 0.5, 1.18], 0.085, 8), C.steel));
    for (const sz of [-1, 1]) {
      const z = sz * 1.03;
      S.push(paintLit(place(disc(0.47, 0.18, 10), { at: [wx, 0.5, z] }), C.red));
      S.push(paintLit(place(donut(0.47, 0.07, 10, 3), { at: [wx, 0.5, z] }), C.iron, 0.3));
      S.push(paintLit(place(disc(0.17, 0.3, 8), { at: [wx, 0.5, z] }), C.cream));
    }
    // Axle blocks under the side beams.
    for (const sz of [-1, 1]) S.push(paintLit(place(block(0.34, 0.3, 0.3), { at: [wx, 0.62, sz * 0.78] }), C.woodDark));
  }
  // Side beams and cross beams.
  for (const sz of [-1, 1]) {
    S.push(paintLit(beam([-3.25, 0.86, sz * 0.78], [2.45, 0.86, sz * 0.78], 0.3, 0.28), C.wood));
    for (const x of [-2.9, -0.2, 2.1]) {
      S.push(paintLit(place(block(0.1, 0.34, 0.32), { at: [x, 0.86, sz * 0.78] }), C.iron, 0.3));
    }
  }
  for (const x of [-3.05, 2.25]) S.push(paintLit(beam([x, 0.86, -0.92], [x, 0.86, 0.92], 0.28, 0.28), C.woodDark));
  // Floor planks between the beams at the front, where the crate drops.
  for (let i = 0; i < 3; i++) S.push(paintLit(place(block(0.26, 0.08, 1.3), { at: [1.3 + i * 0.3, 0.75, 0] }), i % 2 ? C.woodLight : C.wood));
  // A-frames: two legs per side meeting in a bearing block at the pivot, with a brace.
  for (const sz of [-1, 1]) {
    const z = sz * 0.78;
    S.push(paintLit(beam([-1.1, 0.95, z], [-0.08, P - 0.05, z], 0.3, 0.26, 0.06, 0.1), C.woodDark));
    S.push(paintLit(beam([1.1, 0.95, z], [0.08, P - 0.05, z], 0.3, 0.26, 0.06, 0.1), C.woodDark));
    S.push(paintLit(beam([-0.72, 1.33, z], [0.72, 1.33, z], 0.2, 0.22), C.wood));
    S.push(paintLit(place(chamferBox(0.56, 0.46, 0.36, 0.09), { at: [0, P, z] }), C.wood));
    S.push(paintLit(place(block(0.6, 0.14, 0.4), { at: [0, P + 0.24, z] }), C.iron, 0.3));
    for (const bx of [-0.2, 0.2]) S.push(bolt([bx, P + 0.32, z], 'y'));
    S.push(paintLit(place(disc(0.17, 0.12, 8), { at: [0, P, sz * 1.0] }), C.steel));
    S.push(paintLit(place(disc(0.08, 0.06, 6), { at: [0, P, sz * 1.07] }), C.gold));
  }
  S.push(paintLit(rod([0, P, -1.02], [0, P, 1.02], 0.1, 10), C.steel));
  // The stop: a crossbar between the front legs with a fat sack on top for the arm to hit.
  S.push(paintLit(beam([0.53, 1.42, -0.78], [0.53, 1.42, 0.78], 0.22, 0.24), C.wood));
  S.push(paintLit(place(ball(0.3, 8, 5), { scale: [0.9, 0.42, 1.25], at: [0.55, 1.6, 0] }), mix(C.hay, C.cream, 0.4)));
  // Winch posts hanging from the side beams.
  for (const sz of [-1, 1]) {
    S.push(paintLit(place(block(0.32, 0.42, 0.2), { at: [DRUM[0], 0.56, sz * 0.66] }), C.woodDark));
    S.push(paintLit(place(disc(0.1, 0.08, 8), { at: [DRUM[0], DRUM[1], sz * 0.78] }), C.steel));
  }
  // Ratchet pawl on the back side.
  S.push(paintLit(beam([DRUM[0] - 0.42, 0.66, -0.88], [DRUM[0] - 0.12, 0.62, -0.88], 0.09, 0.07), C.iron, 0.3));
  // Front flag pole with a lantern hook.
  const POLE: V3 = [2.3, 1.0, -0.78];
  S.push(paintLit(rod(POLE, [POLE[0], 3.75, POLE[2]], 0.075, 8, 0.06), C.cream));
  S.push(paintLit(place(ball(0.1, 6, 4), { at: [POLE[0], 3.8, POLE[2]] }), C.gold));
  S.push(paintLit(beam([POLE[0], 2.55, POLE[2]], [POLE[0] + 0.45, 2.55, POLE[2]], 0.07, 0.07), C.iron));
  // Lantern body (the flame inside is a glow part).
  const LANTERN: V3 = [POLE[0] + 0.42, 2.27, POLE[2]];
  S.push(paintLit(place(block(0.26, 0.05, 0.26), { at: [LANTERN[0], LANTERN[1] - 0.18, LANTERN[2]] }), C.iron));
  S.push(paintLit(place(new THREE.ConeGeometry(0.19, 0.14, 4).rotateY(Math.PI / 4), { at: [LANTERN[0], LANTERN[1] + 0.2, LANTERN[2]] }), C.red));
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const)
    S.push(paintLit(rod([LANTERN[0] + dx * 0.1, LANTERN[1] - 0.16, LANTERN[2] + dz * 0.1], [LANTERN[0] + dx * 0.1, LANTERN[1] + 0.14, LANTERN[2] + dz * 0.1], 0.02, 4), C.iron));
  S.push(paintLit(rod([LANTERN[0], LANTERN[1] + 0.26, LANTERN[2]], [LANTERN[0], 2.52, LANTERN[2]], 0.02, 4), C.iron));

  /* ── Farmyard dressing (within ~8 m): hay bales, a ladder, a bunting pole, a toolbox ── */
  const bale = (x: number, y: number, z: number, ry: number): void => {
    S.push(paintLit(place(chamferBox(1.3, 0.68, 0.82, 0.16), { rot: [0, ry, 0], at: [x, y + 0.34, z] }), C.hay, 0.2));
    for (const off of [-0.32, 0.32]) {
      const band = block(0.07, 0.7, 0.84);
      S.push(paintLit(place(band, { at: [off, 0, 0] }).rotateY(ry).translate(x, y + 0.34, z), C.twine));
    }
  };
  bale(-7.3, 0, -3.1, 0.08);
  bale(-5.95, 0, -3.25, -0.06);
  bale(-6.65, 0.68, -3.18, 0.18);
  // Straw tufts on the ground.
  for (const [x, z, s] of [[-5.0, -2.4, 1], [5.6, -2.3, 0.9]] as const) {
    for (let i = 0; i < 3; i++) {
      const g = new THREE.ConeGeometry(0.06 * s, 0.4 * s, 4).translate(0, 0.2 * s, 0);
      S.push(paintLit(place(g, { rot: [0.3 * (i - 1), 0, 0.35 * (i - 1)], at: [x + i * 0.08, 0, z] }), shade(C.hay, -0.05)));
    }
  }
  // Ladder leaning on the bales.
  const lb: V3 = [-4.7, 0, -3.45];
  const lt: V3 = [-5.45, 2.0, -3.45];
  for (const dz of [-0.28, 0.28]) S.push(paintLit(beam([lb[0], lb[1], lb[2] + dz], [lt[0], lt[1], lt[2] + dz], 0.12, 0.09, 0.03, 0.06), C.woodLight));
  for (let i = 1; i <= 5; i++) {
    const t = i / 6.2;
    const x = lb[0] + (lt[0] - lb[0]) * t;
    const y = lb[1] + (lt[1] - lb[1]) * t;
    S.push(paintLit(rod([x, y, lb[2] - 0.3], [x, y, lb[2] + 0.3], 0.045, 4), C.wood));
  }
  // Bunting pole stuck in the top bale.
  const BPOLE: V3 = [6.4, 0, -2.6];
  S.push(paintLit(rod(BPOLE, [BPOLE[0], 3.05, BPOLE[2]], 0.065, 7, 0.055), C.woodDark));
  S.push(paintLit(place(ball(0.09, 6, 4), { at: [BPOLE[0], 3.1, BPOLE[2]] }), C.gold));
  // Toolbox with a hammer and a spanner, in front of the cart.
  const TB: V3 = [3.4, 0, 1.25];
  S.push(paintLit(place(block(0.8, 0.36, 0.42), { rot: [0, 0.3, 0], at: [TB[0], 0.18, TB[2]] }), C.red));
  S.push(paintLit(place(block(0.84, 0.08, 0.46), { rot: [0, 0.3, 0], at: [TB[0], 0.38, TB[2]] }), shade(C.red, -0.15)));
  {
    const h = new THREE.TorusGeometry(0.17, 0.035, 3, 6, Math.PI);
    S.push(paintLit(place(h, { rot: [0, 0.3, 0], at: [TB[0], 0.41, TB[2]] }), C.iron));
    S.push(paintLit(place(block(0.1, 0.06, 0.04), { rot: [0, 0.3, 0], at: [TB[0] + 0.2, 0.26, TB[2] + 0.26] }), C.gold));
  }
  S.push(paintLit(beam([2.6, 0.05, 1.75], [3.15, 0.05, 1.95], 0.08, 0.08), C.woodLight));
  S.push(paintLit(place(block(0.12, 0.13, 0.3), { rot: [0, -0.35, 0], at: [3.18, 0.08, 1.95] }), C.steel));
  S.push(paintLit(beam([3.8, 0.04, 1.85], [4.3, 0.04, 1.62], 0.06, 0.07), C.bright));
  // A few round stones.
  for (const [x, z, r, s] of [[-2.0, -1.7, 0.22, 1], [4.4, -0.8, 0.28, 2], [-8.2, -2.2, 0.2, 3]] as const) S.push(paintLit(place(rock(r, s, 0), { at: [x, r * 0.5, z] }), C.stone));
  mesh(S, root, 'cart');

  // Soft shadow under the cart.
  const shadow = blobShadow(0.3);
  shadow.scale.set(5.2, 1, 2.2);
  shadow.position.set(-0.4, 0.02, 0);
  root.add(shadow);

  /* ───────────── The arm: inner part (pivot to joint, with the crate end) ───────────── */
  const arm = new THREE.Group();
  arm.name = 'arm';
  arm.position.set(0, P, 0);
  root.add(arm);
  const A: THREE.BufferGeometry[] = [];
  A.push(paintLit(beam([1.8, 0, 0], [-L1 - 0.05, 0, 0], 0.4, 0.32, 0.08), C.wood));
  A.push(paintLit(place(disc(0.25, 0.42, 12), {}), C.steel));
  A.push(paintLit(place(disc(0.12, 0.5, 8), {}), C.gold));
  for (const x of [-0.42, 0.42, 1.55, -L1 + 0.12]) {
    A.push(paintLit(place(block(0.13, 0.46, 0.38), { at: [x, 0, 0] }), C.iron, 0.3));
    if (Math.abs(x) < 1) for (const sz of [-1, 1]) A.push(bolt([x, 0.1, sz * 0.2], 'z', 0.04));
  }
  // Painted stripe and a little star medallion (somebody loves this catapult).
  A.push(paintLit(place(chamferBox(0.9, 0.42, 0.34, 0.06), { at: [-1.0, 0, 0] }), C.red));
  A.push(paintLit(place(plate(starOutline(0.15, 0.07), 0.04, 0), { at: [-1.0, 0.0, 0.17] }), C.gold));
  A.push(paintLit(place(plate(starOutline(0.15, 0.07), 0.04, 0), { at: [-1.0, 0.0, -0.17] }), C.gold));
  // Rope hook under the arm.
  A.push(paintLit(place(block(0.18, 0.1, 0.22), { at: [HOOK_X, -0.22, 0] }), C.iron));
  A.push(paintLit(place(donut(0.08, 0.028, 10, 4), { at: [HOOK_X, -0.3, 0] }), C.steel));
  // Crate pin at the front end.
  A.push(paintLit(rod([1.62, 0, -0.26], [1.62, 0, 0.26], 0.06, 8), C.steel));
  mesh(A, arm, 'arm-inner');

  /* ── Outer part (joint to hinge) ── */
  const outer = new THREE.Group();
  outer.position.set(-L1, 0, 0);
  arm.add(outer);
  const O: THREE.BufferGeometry[] = [];
  O.push(paintLit(beam([0.1, 0, 0], [-L2, 0, 0], 0.34, 0.29, 0.08), C.wood));
  O.push(paintLit(place(chamferBox(0.6, 0.4, 0.35, 0.06), { at: [0.05, 0, 0] }), C.iron, 0.25)); // splint over the joint
  for (const x of [-0.12, 0.22]) for (const sz of [-1, 1]) O.push(bolt([x, 0.06, sz * 0.17], 'z', 0.04));
  O.push(paintLit(place(block(0.13, 0.38, 0.33), { at: [-1.1, 0, 0] }), C.iron, 0.3));
  // Hinge fork at the tip.
  for (const sz of [-1, 1]) O.push(paintLit(place(block(0.42, 0.3, 0.07), { at: [-L2 + 0.05, 0, sz * 0.2] }), C.iron, 0.3));
  O.push(paintLit(rod([-L2, 0, -0.42], [-L2, 0, 0.42], 0.075, 8), C.steel));
  for (const sz of [-1, 1]) O.push(paintLit(place(disc(0.1, 0.05, 8), { at: [-L2, 0, sz * 0.44] }), C.gold));
  mesh(O, outer, 'arm-outer');

  /* ───────────── The cradle head: a tilting fork with two padded saddles ───────────── */
  const head = new THREE.Group();
  head.name = 'cradle-head';
  head.position.set(-L2, 0, 0);
  outer.add(head);
  const H: THREE.BufferGeometry[] = [];
  const RAIL_Y = HY - 0.62;
  for (const sz of [-1, 1]) {
    const z = sz * 0.32;
    // Cheek: from the hinge up to the rail.
    H.push(paintLit(place(plate([[-0.24, -0.16], [0.24, -0.16], [0.75, RAIL_Y], [-0.55, RAIL_Y]], 0.09, 0), { at: [0, 0, z] }), C.woodDark));
    H.push(paintLit(place(disc(0.13, 0.12, 8), { at: [0, 0, z] }), C.iron));
    // Rail under the rocket.
    H.push(paintLit(beam([-0.98, RAIL_Y + 0.02, z], [1.08, RAIL_Y + 0.02, z], 0.15, 0.15, 0.04), C.wood));
    H.push(paintLit(place(block(0.1, 0.17, 0.17), { at: [0.95, RAIL_Y + 0.02, z] }), C.iron));
    // Rear hook so the rocket can't slide off backwards.
    H.push(paintLit(beam([-1.0, RAIL_Y - 0.04, z], [-1.08, RAIL_Y + 0.22, z], 0.1, 0.13, 0.03), C.iron, 0.3));
    // Saddle pads, curved to the rocket's belly (red cushions on wooden blocks).
    for (const sx of [-0.25, 0.72]) {
      const a0 = -Math.PI / 2 + sz * 0.3;
      const a1 = -Math.PI / 2 + sz * 0.78;
      const pad = plate(arcOutline(0.515, 0.62, Math.min(a0, a1), Math.max(a0, a1), 4), 0.2, 0);
      // Outline is in the (z, y) plane around the rocket axis; turn it so the extrusion runs along x.
      pad.rotateY(Math.PI / 2);
      H.push(paintLit(place(pad, { at: [sx, HY, 0] }), C.red));
      H.push(paintLit(place(block(0.24, 0.16, 0.16), { at: [sx, RAIL_Y + 0.13, z * 1.02] }), C.woodLight));
    }
  }
  // Cross ties (front only: the bottom fin passes between the rails at the back).
  H.push(paintLit(beam([0.95, RAIL_Y - 0.06, -0.38], [0.95, RAIL_Y - 0.06, 0.38], 0.12, 0.12), C.woodDark));
  H.push(paintLit(beam([0.2, RAIL_Y - 0.2, -0.38], [0.2, RAIL_Y - 0.2, 0.38], 0.12, 0.12), C.woodDark));
  // Angle quadrant: a toothed iron arc on the head that the arm's pawl bites into.
  for (const sz of [-1, 1]) {
    const q = plate(arcOutline(0.3, 0.4, -1.75, -0.35, 6), 0.05, 0);
    H.push(paintLit(place(q, { at: [0, 0, sz * 0.43] }), C.steel, 0.25));
  }
  mesh(H, head, 'cradle');
  const cradle = new THREE.Object3D();
  cradle.name = 'cradle';
  cradle.position.set(HX, HY, 0);
  head.add(cradle);

  /* ───────────── Counterweight crate (hangs from the front pin) ───────────── */
  const crate = new THREE.Group();
  crate.position.set(1.62, 0, 0);
  arm.add(crate);
  const K: THREE.BufferGeometry[] = [];
  K.push(paintLit(place(chamferBox(0.78, 0.66, 0.74, 0.07), { at: [0, -0.72, 0] }), C.wood));
  for (const y of [-0.5, -0.94]) K.push(paintLit(place(block(0.8, 0.07, 0.76), { at: [0, y, 0] }), C.woodDark));
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const)
    K.push(paintLit(place(block(0.09, 0.68, 0.09), { at: [dx * 0.37, -0.72, dz * 0.35] }), C.iron, 0.3));
  for (const sz of [-1, 1]) K.push(paintLit(beam([0, 0, sz * 0.1], [0, -0.4, sz * 0.3], 0.06, 0.05), C.iron, 0.3));
  for (const [x, z, r, s] of [[-0.18, -0.12, 0.2, 4], [0.16, 0.1, 0.22, 5], [0.08, -0.2, 0.16, 6], [-0.12, 0.18, 0.15, 7]] as const)
    K.push(paintLit(place(rock(r, s, 0), { at: [x, -0.36 + r * 0.4, z] }), C.stone));
  mesh(K, crate, 'crate');

  /* ───────────── Winch: drum with rope coils, crank, ratchet wheel ───────────── */
  const drum = new THREE.Group();
  drum.position.set(DRUM[0], DRUM[1], 0);
  root.add(drum);
  const D: THREE.BufferGeometry[] = [];
  D.push(paintLit(disc(0.16, 1.1, 10), C.woodLight));
  for (const z of [-0.5, 0.5]) D.push(paintLit(place(disc(0.24, 0.06, 8), { at: [0, 0, z] }), C.iron));
  D.push(paintLit(disc(0.21, 0.5, 10), C.rope));
  for (const z of [0]) D.push(paintLit(place(donut(0.215, 0.03, 10, 3), { at: [0, 0, z] }), shade(C.rope, -0.15)));
  D.push(paintLit(rod([0, 0, -0.95], [0, 0, 1.12], 0.06, 8), C.steel));
  // Crank on the near side.
  D.push(paintLit(beam([0, 0, 1.05], [0, 0.48, 1.05], 0.09, 0.07), C.iron, 0.3));
  D.push(paintLit(rod([0, 0.48, 1.05], [0, 0.48, 1.38], 0.055, 8), C.red));
  D.push(paintLit(place(ball(0.075, 6, 4), { at: [0, 0.48, 1.4] }), C.red));
  // Ratchet wheel on the far side.
  const teeth: [number, number][] = [];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    teeth.push([Math.cos(a) * 0.27, Math.sin(a) * 0.27], [Math.cos(a + 0.45) * 0.19, Math.sin(a + 0.45) * 0.19]);
  }
  D.push(paintLit(place(plate(teeth, 0.06, 0), { at: [0, 0, -0.88] }), C.steel, 0.25));
  mesh(D, drum, 'winch');

  /* ───────────── Ropes ───────────── */
  const ropeGeo = paintLit(rod([0, -0.5, 0], [0, 0.5, 0], 0.055, 6), C.rope);
  const taut = new THREE.Mesh(merge([ropeGeo]), mat);
  taut.name = 'rope';
  root.add(taut);
  meshes.push(taut);
  const slack = new THREE.Mesh(
    merge([
      paintLit(ropeTube([[DRUM[0], DRUM[1] + 0.2, 0], [DRUM[0] + 0.12, DRUM[1] + 0.28, 0.05], [DRUM[0] + 0.3, DRUM[1] + 0.08, 0.15], [DRUM[0] + 0.45, 0.12, 0.3], [DRUM[0] + 0.85, 0.05, 0.45], [DRUM[0] + 1.1, 0.06, 0.3]], 0.05, 10, 4), C.rope),
    ]),
    mat,
  );
  slack.visible = false;
  root.add(slack);
  meshes.push(slack);

  /* ───────────── Flag and bunting (they sway) ───────────── */
  const flag = new THREE.Group();
  flag.position.set(POLE[0], 3.45, POLE[2]);
  root.add(flag);
  {
    const F: THREE.BufferGeometry[] = [];
    const flagShape: [number, number][] = [[0, 0.28], [0.55, 0.22], [1.05, 0.02], [0.55, -0.16], [0, -0.26]];
    F.push(paintLit(place(plate(flagShape, 0.05, 0), { at: [0.06, 0, 0] }), C.red));
    F.push(paintLit(place(plate(starOutline(0.1, 0.045), 0.06, 0), { at: [0.36, 0.03, 0] }), C.cream));
    mesh(F, flag, 'flag');
  }
  const BA: V3 = [POLE[0], 3.2, POLE[2]];
  const BB: V3 = [BPOLE[0], 2.85, BPOLE[2]];
  const bunting = new THREE.Group();
  bunting.position.set(BA[0], BA[1], BA[2]);
  bunting.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), new THREE.Vector3(BB[0] - BA[0], BB[1] - BA[1], BB[2] - BA[2]).normalize());
  root.add(bunting);
  const swing = new THREE.Group();
  bunting.add(swing);
  {
    const len = Math.hypot(BB[0] - BA[0], BB[1] - BA[1], BB[2] - BA[2]);
    const B: THREE.BufferGeometry[] = [];
    const pts: V3[] = [];
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      pts.push([len * t, -Math.sin(t * Math.PI) * 0.55, 0]);
    }
    B.push(paintLit(ropeTube(pts, 0.025, 16, 4), C.cream));
    const colors = [C.red, C.gold, C.cream, ACCENT.glass, C.red, C.gold, C.cream, ACCENT.glass, C.red];
    const n = 8;
    for (let i = 1; i < n; i++) {
      const t = i / n;
      const y = -Math.sin(t * Math.PI) * 0.55;
      const tri = plate([[-0.22, 0], [0.22, 0], [0, -0.42]], 0.04, 0);
      // Hang each pennant straight down even though the line slopes.
      tri.applyQuaternion(bunting.quaternion.clone().invert());
      B.push(paintLit(place(tri, { at: [len * t, y, 0] }), colors[i % colors.length]!));
    }
    mesh(B, swing, 'bunting');
  }

  /* ── Lantern glow (warm, helps at night) ── */
  const flame = new THREE.Mesh(new THREE.SphereGeometry(0.075, 6, 4).scale(1, 1.4, 1), glow(ACCENT.flame, 1.6));
  flame.position.set(LANTERN[0], LANTERN[1] - 0.04, LANTERN[2]);
  root.add(flame);
  const lanternHalo = halo(ACCENT.flame, 1.1, 0.5);
  lanternHalo.position.copy(flame.position);
  root.add(lanternHalo);

  /* ───────────── Pose and animation ───────────── */
  const BEND0 = 0;
  const psiFire = (() => {
    const off = HX * Math.sin(0.8) + HY * Math.cos(0.8);
    const h = FIRE_Y - off;
    // P - (L1 + L2) sin(psi) = h  (straight arm when settled)
    return Math.asin((P - h) / (L1 + L2));
  })();

  let tension = 0;
  let angle = 0.8;
  let mode: 'loaded' | 'firing' = 'loaded';
  let time = 0;
  let sinceFire = 0;
  let hit = false;
  const psi: Spring = { x: PSI0, v: 0 };
  const beta: Spring = { x: BEND0, v: 0 };
  const sway: Spring = { x: 0, v: 0 };
  let psiMax = 0.4;

  /** The furthest the arm may be wound back at this launch angle without the rocket touching the ground. */
  const computePsiMax = (a: number, bend: number): number => {
    const need = CLEAR - rocketLow(a);
    let lo = psiFire;
    let hi = 0.6;
    for (let i = 0; i < 16; i++) {
      const m = (lo + hi) / 2;
      if (hingeY(m, bend) >= need) lo = m;
      else hi = m;
    }
    return lo;
  };
  const loadedPsi = (): number => Math.min(PSI0 + tension * DPSI, psiMax);
  const loadedBeta = (): number => BEND * tension;

  const ropeA = new THREE.Vector3();
  const ropeB = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const apply = (): void => {
    const shiver = mode === 'loaded' ? Math.sin(time * 53) * 0.0025 * tension : 0;
    arm.rotation.z = psi.x + shiver;
    outer.rotation.z = beta.x;
    head.rotation.z = angle - psi.x - beta.x - shiver + (mode === 'firing' ? (beta.x - BEND0) * 0.5 : (beta.x - loadedBeta()) * 0.4);
    crate.rotation.z = -psi.x - shiver + sway.x;
    drum.rotation.z = mode === 'loaded' ? -tension * 3.2 : -tension * 3.2 + Math.min(sinceFire * 30, 2.5);
    taut.visible = mode === 'loaded';
    slack.visible = mode === 'firing';
    if (taut.visible) {
      const c = Math.cos(arm.rotation.z);
      const s = Math.sin(arm.rotation.z);
      const hx = HOOK_X;
      const hy = -0.32;
      ropeB.set(hx * c - hy * s, P + hx * s + hy * c, 0);
      ropeA.set(DRUM[0] + 0.12, DRUM[1] + 0.12, 0);
      taut.position.copy(ropeA).add(ropeB).multiplyScalar(0.5);
      ropeB.sub(ropeA);
      const len = ropeB.length();
      taut.quaternion.setFromUnitVectors(up, ropeB.normalize());
      const thin = 1 - tension * 0.18;
      taut.scale.set(thin, len, thin);
    }
  };

  const settleLoaded = (): void => {
    psiMax = computePsiMax(angle, loadedBeta());
    psi.x = loadedPsi();
    psi.v = 0;
    beta.x = loadedBeta();
    beta.v = 0;
    sway.x = sway.v = 0;
  };
  settleLoaded();
  apply();

  return {
    root,
    cradle,
    setTension(t) {
      tension = Math.min(1, Math.max(0, t));
      psiMax = computePsiMax(angle, loadedBeta());
    },
    setAngle(a) {
      angle = a;
      psiMax = computePsiMax(angle, loadedBeta());
      if (mode === 'firing') apply();
    },
    fire() {
      // Readers that look right away (the view places the catapult with this) see the settled
      // fired pose; update() then plays the swing from the loaded pose.
      const fromPsi = psi.x;
      const fromBeta = beta.x;
      mode = 'firing';
      psi.x = psiFire;
      beta.x = BEND0;
      apply();
      root.updateMatrixWorld(true);
      psi.x = fromPsi;
      beta.x = fromBeta;
      psi.v = 0;
      beta.v = 0;
      hit = false;
      sinceFire = 0;
    },
    reset() {
      mode = 'loaded';
      tension = 0;
      sinceFire = 0;
      settleLoaded();
      apply();
    },
    update(dt) {
      time += dt;
      if (mode === 'loaded') {
        // Follow the power bar with a little springy lag; the bent arm settles a beat later.
        springStep(psi, loadedPsi(), 220, 0.5, dt);
        springStep(beta, loadedBeta(), 160, 0.35, dt);
        springStep(sway, 0, 30, 0.2, dt);
      } else {
        sinceFire += dt;
        if (!hit) {
          // The crate drops and drives the arm up until it slams into the padded stop.
          let left = dt;
          while (left > 1e-6 && !hit) {
            const h = Math.min(left, 1 / 480);
            psi.v -= 1500 * Math.max(psi.x - psiFire, 0.02) * h + 40 * h;
            psi.x += psi.v * h;
            left -= h;
            if (psi.x <= psiFire) {
              hit = true;
              const impact = psi.v;
              psi.x = psiFire;
              psi.v = -impact * 0.16;
              beta.v += impact * 0.75;
              sway.v += -impact * 0.55;
            }
          }
          beta.x += (BEND0 - beta.x) * Math.min(1, dt * 30);
        } else {
          springStep(psi, psiFire, 700, 0.45, dt);
          if (psi.x < psiFire) {
            psi.x = psiFire;
            psi.v = Math.abs(psi.v) * 0.3;
          }
          springStep(beta, BEND0, 260, 0.09, dt);
        }
        springStep(sway, 0, 22, 0.1, dt);
      }
      // Flag and bunting: slow wind, plus a flutter after the release.
      const gust = mode === 'firing' ? Math.max(0, 1 - sinceFire * 0.7) : 0;
      flag.rotation.y = Math.sin(time * 1.7) * 0.22 + Math.sin(time * 4.3) * 0.06 + Math.sin(time * 17) * 0.12 * gust;
      flag.rotation.z = Math.sin(time * 1.3 + 1) * 0.05;
      swing.rotation.x = Math.sin(time * 1.1) * 0.16 + Math.sin(time * 2.9 + 0.7) * 0.05 + Math.sin(time * 9) * 0.1 * gust;
      (lanternHalo.material as THREE.SpriteMaterial).opacity = 0.42 + Math.sin(time * 7.3) * 0.04 + Math.sin(time * 13.1) * 0.03;
      apply();
    },
    dispose() {
      for (const m of meshes) m.geometry.dispose();
      ropeGeo.dispose();
      flame.geometry.dispose();
      (lanternHalo.material as THREE.SpriteMaterial).dispose();
      (shadow.material as THREE.Material).dispose(); // blobShadow(0.3) made its own copy
    },
  };
}

/** A five-pointed star outline. */
function starOutline(r: number, inner: number): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? inner : r;
    out.push([Math.cos(a) * rr, Math.sin(a) * rr]);
  }
  return out;
}
