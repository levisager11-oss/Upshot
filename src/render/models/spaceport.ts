/**
 * The spaceport at the end of the route: a big white rocket on its pad, an orange launch tower
 * with crew arms, a telescoping docking arm that reaches out over the play plane, fuel tanks, a
 * control building, floodlights with soft beams, blinking beacons and chasing pad lights.
 *
 * Life size, standing on the ground at its origin. The big structures stand behind the play
 * plane (z < 0); only the docking arm reaches out over it. The arm's claw waits around
 * `dockPoint` (above the origin, 120 m up). setDock(t): the claw closes (t 0 → 0.35), then the
 * arm swings and pulls in to the big rocket (0.35 → 1). `hold` follows the claw's centre.
 */
import * as THREE from 'three';
import { DOCK_X } from '../../core/constants';
import type { SpaceportModel } from '../contracts';
import { checks } from '../scenery/kitB/port';
import { astronaut, bunting, flag, Life, person, type Pose } from '../scenery/kitA/life';
import { addLight, ball, donut, glow, lathe, merge, mix, paint, paintBy, paintLit, place, shade, softDotTexture, surf, toon, type Surf } from '../style';
import { beam, block, chamferBox, disc, plate, prism, rod, ropeTube, type V3 } from './catapult/kit';

const C = {
  white: 0xfffaf2,
  cream: 0xfff0d8,
  orange: 0xff6a4a,
  orangeDark: 0xd84a48,
  steel: 0xc4cdf0,
  dark: 0x3a437e,
  concrete: 0xd6d0f0,
  concreteDark: 0x9a98cc,
  stripe: 0xffc533,
  teal: 0x2fb8b4,
  blue: 0x3f86ee,
};
const KIND: Partial<Record<number, Surf>> = { [C.concrete]: 'stone', [C.concreteDark]: 'stone', [C.orange]: 'paint', [C.stripe]: 'paint', [C.dark]: 'metal', [C.steel]: 'metal', [C.white]: 'metal', [C.cream]: 'metal', [C.teal]: 'metal', [C.blue]: 'metal' };
/** A painted part with the surface that goes with its colour. */
const lit = (g: THREE.BufferGeometry, color: number, amount?: number): THREE.BufferGeometry => surf(paintLit(g, color, amount), KIND[color] ?? 'paint');
const WARM = 0xffd58a; // floodlights, windows, pad lights
const BEACON = 0xff5a3c;

/* Layout (metres). */
const ROCKET: V3 = [0, 0, -62];
const TOWER = { x: -36, z: -62, w: 16, h: 160, level: 10 };
const ROOT: V3 = [-36, 127, -51.5]; // docking arm turntable on the tower's front face
const DOCK = new THREE.Vector3(0, 120, 0);
const DOCKED = new THREE.Vector3(-8.6, 118, -58.5); // beside the big rocket's upper stage
const CLAW = 3.2; // claw centre beyond the inner section's end
const SEC = [24, 22, 20]; // telescoping sections, outer to inner
const RS = 1.3; // the big rocket is drawn a little fatter than life: a toy

export function buildSpaceport(): SpaceportModel {
  const root = new THREE.Group();
  root.name = 'spaceport';
  // Scenery colours, but holding a little of their own paint so the white rocket and orange tower stay crisp at night.
  const mat = toon({ self: 0.32, big: true });
  const meshes: THREE.Mesh[] = [];
  const mesh = (parts: THREE.BufferGeometry[], parent: THREE.Object3D, name: string, material: THREE.Material = mat): THREE.Mesh => {
    const m = new THREE.Mesh(merge(parts), material);
    m.name = name;
    parent.add(m);
    meshes.push(m);
    return m;
  };
  const S: THREE.BufferGeometry[] = []; // everything that stands still
  const L: THREE.BufferGeometry[] = []; // glowing parts that stand still (windows, lamps)
  const beacons: { p: V3; phase: number; rate: number; big?: boolean }[] = [];

  /* ───────────── Ground: launch pad, flame trench, apron, road ───────────── */
  S.push(lit(place(chamferBox(150, 1.6, 104, 1.2), { at: [-6, 0.3, -58] }), C.concrete, 0.1));
  S.push(lit(place(lathe([[-1, 0], [-1, 22], [1.2, 20], [1.2, 0]], 8), { rot: [0, 0, Math.PI / 2], at: [ROCKET[0], 1.1, ROCKET[2]] }), C.concreteDark, 0.1));
  // Hazard stripes around the pad edge (front only; it is what the camera sees).
  for (let i = 0; i < 14; i++) S.push(paint(place(block(4, 0.2, 1.6), { at: [-76 + i * 10.6, 1.15, -6.8] }), i % 2 ? C.stripe : C.dark));
  // Launch mount: a dark table on four legs under the rocket.
  S.push(lit(place(chamferBox(20, 2.4, 20, 0.8), { at: [ROCKET[0], 5.4, ROCKET[2]] }), C.dark, 0.2));
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) S.push(lit(place(chamferBox(3, 5, 3, 0.6), { at: [ROCKET[0] + dx * 8, 3.2, ROCKET[2] + dz * 8] }), C.steel));
  // Fuel and water pipes along the ground from the tanks to the pad.
  for (const dz of [-3, 0]) S.push(lit(rod([22, 2.2, -40 + dz], [70, 2.2, -40 + dz], 0.9, 8), dz ? C.white : C.orange));
  S.push(lit(rod([22, 2.2, -43], [10, 6, -55], 0.9, 8), C.white));
  S.push(lit(rod([22, 2.2, -40], [10, 6, -52], 0.9, 8), C.orange));

  /* ───────────── The big rocket ───────────── */
  {
    const up = (g: THREE.BufferGeometry): THREE.BufferGeometry => g.rotateZ(Math.PI / 2);
    const prof: [number, number][] = [
      [8, 5.8], [11, 6.2], [14, 5.2], [16, 5], [62, 5], [64, 5.1], [66, 4.4], [70, 4.2], [100, 4.2], [103, 4.45], [110, 4.45], [116, 3.4], [122, 1.9], [124, 0.6],
    ];
    // Extra rows at every paint band edge so the bands stay crisp instead of fading over 40 m.
    const edges = [14.5, 40, 46, 52, 58, 62, 65.5, 70.5, 99, 101, 110.5];
    const rows: [number, number][] = [];
    const radiusAt = (y: number): number => {
      for (let i = 1; i < prof.length; i++) {
        const [y0, r0] = prof[i - 1]!;
        const [y1, r1] = prof[i]!;
        if (y <= y1) return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0);
      }
      return 0;
    };
    const ys = new Set(prof.map(([y]) => y));
    for (const e of edges) for (const d of [-0.15, 0.15]) ys.add(e + d);
    for (const y of [...ys].sort((m, n) => m - n)) rows.push([y, radiusAt(y) * RS]);
    const body = surf(up(lathe(rows, 32)), 'metal');
    const red = 0xf0403a;
    paintBy(body, (p, n, out) => {
      const y = p.y;
      let col: number = C.white;
      if (y < 14.5) col = C.dark;
      else if (y > 40 && y < 52) col = C.white;
      else if (y > 58 && y < 62) col = red;
      else if (y > 65.5 && y < 70.5) col = C.dark;
      else if (y > 99 && y < 101) col = red;
      else if (y > 110.5) col = red;
      out.setHex(col);
      const k = 0.88 + n.y * 0.1 + Math.max(0, n.x) * 0.06;
      out.multiplyScalar(k);
    });
    S.push(place(body, { at: [ROCKET[0], 0, ROCKET[2]] }));
    // Escape tower on the nose.
    S.push(lit(rod([ROCKET[0], 123, ROCKET[2]], [ROCKET[0], 134, ROCKET[2]], 0.5, 6, 0.3), red));
    S.push(lit(place(up(lathe([[0, 0.9], [2.4, 0.9], [3.4, 0]], 8)), { at: [ROCKET[0], 132, ROCKET[2]] }), red));
    beacons.push({ p: [ROCKET[0], 136.2, ROCKET[2]], phase: 0.3, rate: 1.1 });
    for (const g of checks(5.03 * RS, 41, 51, 16, 2, red)) S.push(surf(paintLit(place(g.geo, { at: [ROCKET[0], 0, ROCKET[2]] }), red), 'metal'));
    // Vapour rolls off the cold tanks and lies round its foot.
    for (let i = 0; i < 17; i++) {
      const va = i * 2.399;
      const vr = 11 + (i % 5) * 2.6;
      const vs = 2.6 + ((i * 7) % 5) * 0.7;
      S.push(surf(paintLit(place(ball(vs, 12, 8), { scale: [1.35, 0.8, 1.1], at: [ROCKET[0] + Math.cos(va) * vr, 5.6 + vs * 0.35, ROCKET[2] + Math.sin(va) * vr * 0.8 + 3] }), 0xfffaf6, 0.2), 'plain'));
    }
    // A star on the body, portholes up the side (somebody is looking out), a ribbon round the shoulder.
    const front = (y: number): number => ROCKET[2] + radiusAt(y) * RS;
    S.push(lit(place(disc(5, 1, 26), { at: [ROCKET[0], 28, front(28) + 0.1] }), C.dark));
    S.push(lit(place(donut(5, 0.6, 26, 5), { at: [ROCKET[0], 28, front(28) + 0.5] }), C.stripe));
    S.push(surf(paint(place(plate(star(4, 1.7), 0.8, 0.2), { at: [ROCKET[0], 28, front(28) + 0.9] }), 0xffe25c), 'lamp'));
    for (const y of [76, 84, 92]) {
      S.push(lit(place(donut(1.9, 0.55, 18, 6), { at: [ROCKET[0], y, front(y)] }), C.stripe));
      S.push(surf(paint(place(new THREE.CircleGeometry(1.9, 18), { at: [ROCKET[0], y, front(y) + 0.3] }), 0x9df2ff), 'lamp'));
      S.push(paint(place(new THREE.CircleGeometry(1.1, 14), { at: [ROCKET[0] + 0.3, y - 0.8, front(y) + 0.42], scale: [1, 1, 1] }), y === 84 ? 0xffd2ac : 0xe8a878));
    }
    for (const y of [15, 63.5, 71]) S.push(lit(place(donut(radiusAt(y) * RS + 0.1, 0.45, 30, 5), { rot: [Math.PI / 2, 0, 0], at: [ROCKET[0], y, ROCKET[2]] }), C.stripe));
    // Window band on the capsule.
    for (let i = 0; i < 3; i++) {
      const a = Math.PI / 2 + (i - 1) * 0.35;
      L.push(place(chamferBox(0.6, 1.2, 1.2, 0.2), { rot: [0, -a, 0], at: [ROCKET[0] + Math.cos(a) * 3.3 * RS, 116.5, ROCKET[2] + Math.sin(a) * 3.3 * RS] }));
    }
    // Four big fins and engine bells.
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const fin = plate([[0, 0], [7, 0], [9.5, 6], [6.5, 14], [0, 18]], 1.1, 0.3);
      fin.rotateY(-a);
      S.push(lit(place(fin, { at: [ROCKET[0] + Math.cos(a) * 5.2 * RS, 6, ROCKET[2] + Math.sin(a) * 5.2 * RS] }), red));
    }
    for (const [dx, dz] of [[0, 0], [3.4, 0], [-3.4, 0], [0, 3.4], [0, -3.4]] as const) S.push(lit(place(up(lathe([[0, 1.8], [2, 1.4], [4.2, 0.9]], 10)), { at: [ROCKET[0] + dx, 4.2, ROCKET[2] + dz] }), C.dark, 0.2));
    // Two strap-on boosters, left and right as the camera sees them.
    for (const side of [-1, 1]) {
      const bx = ROCKET[0] + side * 9.4;
      const b = up(lathe([[6, 2.5], [9, 2.3], [48, 2.3], [53, 1.8], [57, 0.9], [58.5, 0]], 12));
      paintBy(b, (p, n, out) => {
        out.setHex(p.y > 44 && p.y < 47 ? red : p.y > 53 ? C.cream : p.y < 10 ? C.dark : C.white);
        out.multiplyScalar(0.88 + n.y * 0.1);
      });
      S.push(place(b, { at: [bx, 0, ROCKET[2]] }));
      S.push(lit(place(up(lathe([[0, 1.5], [3, 1.1], [6, 0.7]], 8)), { at: [bx, 0.8, ROCKET[2]] }), C.dark, 0.2));
      for (const y of [16, 40]) S.push(lit(beam([bx - side * 1.8, y, ROCKET[2]], [ROCKET[0] + side * 6, y, ROCKET[2]], 0.8, 0.8), C.steel));
    }
  }

  /* ───────────── Launch tower (lattice) with crew arms ───────────── */
  {
    const { x, z, w, h, level } = TOWER;
    const hw = w / 2;
    const corners: [number, number][] = [[x - hw, z - hw], [x + hw, z - hw], [x + hw, z + hw], [x - hw, z + hw]];
    const tColor = C.orange;
    // Inner core: makes the silhouette solid from afar, with a lift shaft.
    for (let i = 0; i < 13; i++) S.push(lit(place(block(w * 0.5, 12, w * 0.5), { at: [x, 6 + i * 12, z] }), i % 2 ? C.steel : 0x6f86e0, 0.1));
    for (const [cx, cz] of corners) S.push(lit(beam([cx, 0, cz], [cx, h, cz], 1.5, 1.5, 0.35), tColor));
    const levels = Math.round(h / level);
    for (let i = 1; i <= levels; i++) {
      const y = i * level;
      for (let k = 0; k < 4; k++) {
        const [ax, az] = corners[k]!;
        const [bx, bz] = corners[(k + 1) % 4]!;
        S.push(lit(alongBox([ax, y, az], [bx, y, bz], 0.9), i % 4 === 0 ? C.white : tColor));
        // One diagonal per face per level, zig-zagging.
        const flip = (i + k) % 2 === 0;
        S.push(lit(alongBox([flip ? ax : bx, y - level, flip ? az : bz], [flip ? bx : ax, y, flip ? bz : az], 0.55), shade(tColor, -0.12)));
      }
    }
    // Service decks.
    for (const y of [40, 80, 100, 118]) S.push(lit(place(chamferBox(w + 3, 1, w + 3, 0.4), { at: [x, y, z] }), C.steel));
    // Lift cage on the front face.
    S.push(lit(place(chamferBox(3, 4, 2, 0.4), { at: [x + 3, 64, z + hw + 1.2] }), C.stripe));
    // Roof, hammerhead crane and lightning mast.
    S.push(lit(place(chamferBox(w + 4, 2.4, w + 4, 0.6), { at: [x, h + 1.2, z] }), C.white));
    S.push(lit(beam([x - 12, h + 6, z], [x + 20, h + 6, z], 1.6, 1.6), tColor));
    S.push(lit(beam([x, h + 2, z], [x, h + 8, z], 2.2, 2.2), C.steel));
    S.push(lit(rod([x + 19, h + 5, z], [x + 19, h - 12, z], 0.2, 4), C.steel));
    S.push(lit(rod([x - 5, h + 2.4, z - 5], [x - 5, h + 22, z - 5], 0.7, 6, 0.35), C.steel));
    beacons.push({ p: [x - 5, h + 23, z - 5], phase: 0, rate: 0.9, big: true });
    beacons.push({ p: [x + 20.5, h + 6, z], phase: 0.5, rate: 0.9 });
    beacons.push({ p: [x - 12.5, h + 6, z], phase: 0.25, rate: 0.9 });
    // Crew access arms to the rocket (white tunnels), with lit doors.
    for (const y of [100, 108]) {
      S.push(lit(beam([x + hw, y, z], [ROCKET[0] - 5.6, y, ROCKET[2]], 2.6, 2.6, 0.6), C.white));
      S.push(lit(beam([x + hw, y - 1.6, z], [ROCKET[0] - 5.6, y - 1.6, ROCKET[2]], 0.8, 3.2), tColor));
      for (let i = 0; i < 4; i++) L.push(place(block(1.4, 0.8, 0.3), { at: [x + hw + 3 + i * 4, y + 0.2, z + 1.35] }));
    }
    // Umbilical swing arms (lower).
    for (const y of [30, 55]) S.push(lit(beam([x + hw, y, z], [ROCKET[0] - 6.4, y + 2, ROCKET[2]], 1.6, 1.6), C.steel));
    // Lamps up the front corners.
    for (let i = 1; i <= levels; i += 2) for (const cx of [x - hw, x + hw]) L.push(place(block(0.9, 0.9, 0.5), { at: [cx, i * level - 0.6, z + hw + 0.9] }));
  }

  /* ───────────── Docking arm: turntable, three sliding sections, claw ───────────── */
  // A bracket and turntable on the tower's front face.
  S.push(lit(place(chamferBox(8, 6, 4, 1), { at: [ROOT[0], ROOT[1] - 4, ROOT[2] - 1] }), C.steel));
  S.push(lit(beam([ROOT[0] - 6, ROOT[1] - 9, ROOT[2] - 1], [ROOT[0], ROOT[1] - 2, ROOT[2] + 0.5], 1.4, 1.4), C.orange));
  S.push(lit(beam([ROOT[0] + 6, ROOT[1] - 9, ROOT[2] - 1], [ROOT[0], ROOT[1] - 2, ROOT[2] + 0.5], 1.4, 1.4), C.orange));
  const yaw = new THREE.Group();
  yaw.position.set(ROOT[0], ROOT[1], ROOT[2]);
  root.add(yaw);
  const pitch = new THREE.Group();
  yaw.add(pitch);
  {
    const T: THREE.BufferGeometry[] = [];
    T.push(lit(place(disc(3.4, 1.6, 14), { rot: [Math.PI / 2, 0, 0], at: [0, -0.6, 0] }), C.white));
    T.push(lit(place(chamferBox(5, 5, 4.6, 1), { at: [1, 0.8, 0] }), C.orange));
    T.push(lit(rod([0, 0.8, -2.6], [0, 0.8, 2.6], 1.2, 10), C.dark));
    mesh(T, yaw, 'arm-turntable');
  }
  const secMeshes: THREE.Mesh[] = [];
  const secParents: THREE.Object3D[] = [];
  {
    const sizes = [3.4, 2.6, 1.9];
    let parent: THREE.Object3D = pitch;
    for (let i = 0; i < 3; i++) {
      const len = SEC[i]!;
      const s = sizes[i]!;
      const g = new THREE.Group();
      parent.add(g);
      const P: THREE.BufferGeometry[] = [];
      P.push(lit(place(prism(len, s, s, s * 0.22), { at: [len / 2, 0, 0] }), i === 1 ? C.white : C.orange));
      // Stripes and a collar at the open end.
      for (let k = 1; k < 4; k++) P.push(paint(place(block(1, s + 0.06, s + 0.06), { at: [(len * k) / 4, 0, 0] }), i === 1 ? C.orange : C.white));
      P.push(lit(place(chamferBox(1.6, s + 0.7, s + 0.7, 0.3), { at: [len - 0.8, 0, 0] }), C.steel));
      secMeshes.push(mesh(P, g, `arm-section-${i}`));
      secParents.push(g);
      parent = g;
    }
  }
  // Claw head at the end of the inner section; two curved fingers that close around the rocket.
  const head = new THREE.Group();
  secParents[2]!.add(head);
  {
    const H: THREE.BufferGeometry[] = [];
    H.push(lit(place(chamferBox(3, 3.2, 3.6, 0.7), { at: [0.6, 0, 0] }), C.white));
    H.push(lit(place(chamferBox(1, 3.6, 4.2, 0.3), { at: [1.8, 0, 0] }), C.orange));
    H.push(lit(place(disc(0.7, 4.8, 8), { at: [1.9, 0, 0] }), C.dark));
    mesh(H, head, 'claw-head');
  }
  const fingers: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const f = new THREE.Group();
    f.position.set(CLAW - 2.5, 0, 0);
    head.add(f);
    const pts: V3[] = [];
    const r = 2.5;
    for (let i = 0; i <= 8; i++) {
      const a = Math.PI - (i / 8) * (Math.PI * 0.92);
      // Arc around the claw centre (CLAW, 0, 0), from the head side round to the far side.
      pts.push([r + Math.cos(a) * r, 0, side * Math.sin(a) * r]);
    }
    const F: THREE.BufferGeometry[] = [];
    F.push(lit(ropeTube(pts, 0.55, 12, 6), C.orange));
    for (const y of [-1, 1]) F.push(lit(ropeTube(pts.slice(1, 8).map(([a, , c]) => [a, y * 0.75, c] as V3), 0.22, 8, 4), C.white));
    F.push(lit(place(chamferBox(1.2, 2.2, 1.2, 0.3), { at: [pts[8]![0], 0, pts[8]![2]] }), C.dark));
    mesh(F, f, `claw-finger-${side}`);
    fingers.push(f);
  }
  const hold = new THREE.Object3D();
  hold.name = 'hold';
  head.add(hold);
  hold.position.set(CLAW, 0, 0);
  const tipBeacon = new THREE.Object3D();
  head.add(tipBeacon);
  tipBeacon.position.set(1.8, 2.4, 0);

  /* ───────────── Fuel tanks, control building, floodlights ───────────── */
  for (const [tx, tz, r] of [[48, -78, 9], [70, -84, 8], [90, -72, 7]] as const) {
    const sphere = surf(new THREE.SphereGeometry(r, 20, 14), 'metal');
    paintBy(sphere, (p, n, out) => {
      out.setHex(Math.abs(p.y) < r * 0.2 ? (tx < 60 ? C.teal : tx < 80 ? C.orange : C.stripe) : C.white);
      out.multiplyScalar(0.86 + n.y * 0.12);
    });
    S.push(place(sphere, { at: [tx, r + 5, tz] }));
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      S.push(lit(beam([tx + Math.cos(a) * r * 0.8, 0, tz + Math.sin(a) * r * 0.8], [tx + Math.cos(a) * r * 0.7, r + 4, tz + Math.sin(a) * r * 0.7], 1, 1), C.steel));
    }
    S.push(lit(rod([tx, 2.2, tz + r * 0.5], [tx, 2.2, -40], 0.7, 6), C.steel));
    beacons.push({ p: [tx, 2 * r + 6, tz], phase: tx * 0.01, rate: 0.7 });
  }
  // Control building with a long window band and a dish.
  {
    const bx = -88;
    const bz = -34;
    S.push(lit(place(chamferBox(40, 14, 22, 1.4), { at: [bx, 7, bz] }), C.white));
    S.push(lit(place(chamferBox(24, 9, 16, 1.2), { at: [bx + 4, 18, bz - 2] }), C.cream));
    S.push(lit(place(chamferBox(41, 1.6, 23, 0.6), { at: [bx, 14.2, bz] }), C.orange));
    for (let i = 0; i < 6; i++) L.push(place(block(5, 3.2, 0.4), { at: [bx - 15 + i * 6, 8, bz + 11.1] }));
    for (let i = 0; i < 4; i++) L.push(place(block(4, 2.6, 0.4), { at: [bx - 5 + i * 6, 19, bz + 6.1] }));
    L.push(place(block(4, 6, 0.4), { at: [bx + 15, 3.2, bz + 11.1] }));
    // Dish on the roof.
    const dish = lathe([[0, 0], [0.5, 2], [1.4, 4], [2.4, 5.6]], 12).rotateZ(-0.7);
    S.push(lit(place(dish, { at: [bx - 4, 25.5, bz - 3] }), C.white));
    S.push(lit(beam([bx - 4, 22.5, bz - 3], [bx - 4, 26, bz - 3], 1, 1), C.steel));
    beacons.push({ p: [bx + 12, 23.5, bz - 2], phase: 0.6, rate: 1.3 });
  }
  // Floodlight masts, aimed at the rocket, with soft beams (one additive mesh for all beams).
  const beams: THREE.BufferGeometry[] = [];
  for (const [fx, fz] of [[-70, -10], [52, -12], [-60, -104], [40, -106]] as const) {
    const top: V3 = [fx, 48, fz];
    S.push(lit(beam([fx, 0, fz], [fx, 46, fz], 1.4, 1.4, 0.3), C.steel));
    for (const d of [-1, 1]) S.push(lit(beam([fx + d * 3, 0, fz], [fx, 20, fz], 0.7, 0.7), C.steel));
    const aim = new THREE.Vector3(ROCKET[0] - fx, 70 - 48, ROCKET[2] - fz).normalize();
    const yawA = Math.atan2(aim.x, aim.z);
    S.push(lit(place(chamferBox(9, 6, 1.6, 0.5), { rot: [-0.35, yawA, 0], at: [top[0], top[1], top[2]] }), C.dark));
    for (const [lx, ly] of [[-2.6, -1.4], [0, -1.4], [2.6, -1.4], [-2.6, 1.4], [0, 1.4], [2.6, 1.4]] as const) {
      const lamp = new THREE.BoxGeometry(2, 2, 0.4).translate(lx, ly, 0.9).rotateX(-0.35).rotateY(yawA).translate(...top);
      L.push(lamp);
    }
    // Beam: a long soft cone from the lamp head toward the rocket.
    const len = 80;
    const cone = new THREE.CylinderGeometry(2.5, 12, len, 10, 1, true).translate(0, -len / 2, 0);
    const colors = new Float32Array(cone.getAttribute('position').count * 3);
    const pos = cone.getAttribute('position');
    const c = new THREE.Color(WARM);
    for (let i = 0; i < pos.count; i++) {
      const k = 0.06 * Math.pow(1 + pos.getY(i) / len, 2.2);
      colors.set([c.r * k, c.g * k, c.b * k], i * 3);
    }
    cone.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    cone.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), aim));
    cone.translate(...top);
    beams.push(cone);
    beacons.push({ p: [fx, 52, fz], phase: fx * 0.013, rate: 0.8 });
  }

  /* ───────────── The welcome party: crews, astronauts, families, flags and bunting along the pad ───────────── */
  const party = new Life();
  for (let i = 0; i < 46; i++) {
    const x = -74 + i * 3 + ((i * 7) % 5) * 0.4;
    const z = -9 - ((i * 13) % 7) * 0.9;
    const pose = (['cheer', 'wave', 'cheer', 'camera', 'wave'] as Pose[])[i % 5]!;
    if (i % 6 === 2) party.add(astronaut(i, i % 4 ? 'cheer' : 'wave'), x, 1.1, z, ((i * 5) % 7) * 0.08 - 0.24, (i * 0.37) % 1, { scale: 1.8, jump: 0.9 });
    else party.add(person(i * 7, pose, i % 3 ? 'crew' : 'summer'), x, 1.1, z, ((i * 5) % 7) * 0.08 - 0.24, (i * 0.37) % 1, { scale: 1.6, jump: i % 2 ? 0.8 : 0 });
  }
  const flags = [0xff6a4a, 0x2fb8b4, 0xffc533, 0x3f86ee, 0xff8fb4];
  for (let i = 0; i < 9; i++) party.add(flag(flags[i % 5]!, 0xffffff, 11), -72 + i * 16.5, 1.1, -7.4, 0, i * 0.2, {});
  for (let i = 0; i < 4; i++) party.add(bunting(20), -46 + i * 20, 9.5 + (i % 2), -20, 0, i * 0.3, {});
  const crowd = party.build(DOCK_X);
  if (crowd) {
    root.add(crowd);
    meshes.push(crowd);
  }

  mesh(S, root, 'spaceport');
  mesh(L, root, 'spaceport-lights', glow(WARM, 1.5));
  const beamMat = addLight(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false }));
  const beamMesh = new THREE.Mesh(merge(beams), beamMat);
  beamMesh.name = 'flood-beams';
  beamMesh.renderOrder = 3;
  root.add(beamMesh);
  meshes.push(beamMesh);

  /* ── Pad lights: a row along the front of the pad and the road, chasing toward the dock ── */
  const PAD_N = 34;
  const padPts: V3[] = [];
  for (let i = 0; i < PAD_N; i++) padPts.push([-200 + i * 12, 1.6, -4.5]);
  for (let i = 0; i < PAD_N; i++) padPts.push([-200 + i * 12, 1.6, -112]);

  // Halos as two point clouds (one draw call each): blinking beacons and the pad lights.
  const makePoints = (pts: readonly V3[], size: number): { points: THREE.Points; color: THREE.BufferAttribute } => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts.flat(), 3));
    const color = new THREE.Float32BufferAttribute(new Float32Array(pts.length * 3), 3);
    color.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('color', color);
    const m = new THREE.PointsMaterial({ size, map: softDotTexture(), vertexColors: true, transparent: true, depthWrite: false, sizeAttenuation: true, fog: false, toneMapped: false });
    addLight(m);
    const points = new THREE.Points(geo, m);
    points.frustumCulled = false;
    points.renderOrder = 6;
    root.add(points);
    return { points, color };
  };
  const beaconPts = beacons.map((b) => b.p);
  beaconPts.push([0, 0, 0]); // the claw's beacon, moved every frame
  const beaconCloud = makePoints(beaconPts, 14);
  const padCloud = makePoints(padPts, 6);
  // Little lamp bodies under each pad light.
  {
    const P: THREE.BufferGeometry[] = [];
    for (const p of padPts) P.push(place(block(0.8, 0.6, 0.8), { at: [p[0], 1.2, p[2]] }));
    for (const b of beacons) P.push(place(new THREE.OctahedronGeometry(b.big ? 1.2 : 0.8, 0), { at: [b.p[0], b.p[1], b.p[2]] }));
    mesh(P, root, 'lamp-bodies', glow(mix(WARM, BEACON, 0.5), 1.4));
  }
  const beaconColor = new THREE.Color(BEACON);
  const padColor = new THREE.Color(WARM);
  const tmp = new THREE.Vector3();

  /* ───────────── Docking pose ───────────── */
  const rootV = new THREE.Vector3(...ROOT);
  const toDock = new THREE.Vector3().subVectors(DOCK, rootV);
  const toDocked = new THREE.Vector3().subVectors(DOCKED, rootV);
  const yaw0 = Math.atan2(-toDock.z, toDock.x);
  const yaw1 = Math.atan2(-toDocked.z, toDocked.x);
  const flat0 = Math.hypot(toDock.x, toDock.z);
  const flat1 = Math.hypot(toDocked.x, toDocked.z);
  const ease = (t: number): number => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
  let dock = 0;
  const applyDock = (): void => {
    const grip = ease(Math.min(1, dock / 0.35));
    const swing = ease(Math.max(0, (dock - 0.35) / 0.65));
    // Point the arm at the claw target and extend it so the claw centre lands there.
    const flat = flat0 + (flat1 - flat0) * swing;
    const dy = toDock.y + (toDocked.y - toDock.y) * swing;
    yaw.rotation.y = yaw0 + (yaw1 - yaw0) * swing;
    pitch.rotation.z = Math.atan2(dy, flat);
    const len = Math.hypot(flat, dy) - 0.8; // the turntable's axle sits 0.8 m above the root
    const ext = Math.max(0, len - SEC[0]! - CLAW);
    const each = Math.min(ext / 2, SEC[1]! - 3);
    secParents[0]!.position.x = 0;
    secParents[1]!.position.x = 2 + each;
    secParents[2]!.position.x = 2 + (ext - each);
    head.position.x = SEC[2]!;
    // Fingers: wide open while waiting, shut around the rocket.
    const open = (1 - grip) * 1.15;
    fingers[0]!.rotation.y = open;
    fingers[1]!.rotation.y = -open;
  };
  pitch.position.y = 0.8;
  applyDock();

  const self = {
    root,
    dockPoint: DOCK.clone(),
    /** Follows the claw's centre: where a docked rocket is held while the arm swings in. */
    hold,
    setDock(t: number) {
      dock = Math.min(1, Math.max(0, t));
      applyDock();
    },
    update(_dt: number, time: number) {
      // Beacons: slow red blinks, out of step; the claw's beacon follows the arm.
      for (let i = 0; i < beacons.length; i++) {
        const b = beacons[i]!;
        const ph = (time * b.rate + b.phase) % 1;
        const k = ph < 0.18 ? 1 : ph < 0.3 ? 1 - (ph - 0.18) / 0.12 : 0.08;
        beaconCloud.color.setXYZ(i, beaconColor.r * k, beaconColor.g * k, beaconColor.b * k);
      }
      tipBeacon.getWorldPosition(tmp);
      root.worldToLocal(tmp);
      const bi = beacons.length;
      (beaconCloud.points.geometry.getAttribute('position') as THREE.BufferAttribute).setXYZ(bi, tmp.x, tmp.y, tmp.z);
      beaconCloud.points.geometry.getAttribute('position').needsUpdate = true;
      const kb = (time * 1.6) % 1 < 0.15 ? 1 : 0.1;
      beaconCloud.color.setXYZ(bi, beaconColor.r * kb, beaconColor.g * kb, beaconColor.b * kb);
      beaconCloud.color.needsUpdate = true;
      // Pad lights: a soft wave running toward the dock.
      for (let i = 0; i < padPts.length; i++) {
        const x = padPts[i]![0];
        const w = 0.35 + 0.65 * Math.pow(Math.max(0, Math.sin(x * 0.03 - time * 3)), 6);
        padCloud.color.setXYZ(i, padColor.r * w, padColor.g * w, padColor.b * w);
      }
      padCloud.color.needsUpdate = true;
    },
    dispose() {
      for (const m of meshes) m.geometry.dispose();
      beamMat.dispose();
      for (const c of [beaconCloud, padCloud]) {
        c.points.geometry.dispose();
        (c.points.material as THREE.Material).dispose();
      }
    },
  };
  return self;
}

function star(r: number, inner: number): [number, number][] {
  return Array.from({ length: 10 }, (_, i) => {
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const k = i % 2 ? inner : r;
    return [Math.cos(a) * k, Math.sin(a) * k];
  });
}

/** A plain box beam between two points (12 triangles): lattice members. */
function alongBox(a: V3, b: V3, size: number): THREE.BufferGeometry {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const g = block(len, size, size);
  const dir = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir));
  g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  return g;
}
