/**
 * 2.0's big models: the Sky Gate at the spaceport, the Orbit Station, the rocks and satellites of
 * space (instanced), and the parachute's canopy. House style: chunky rounded parts, vertex colours,
 * one toon mesh per model plus glowing parts.
 */
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GATE_RADIUS, STATION_RADIUS, STATION_X } from '../../core/constants';
import type { SpaceObject } from '../../sim/orbit';
import type { FrameInfo, RenderCore } from '../contracts';
import { astronaut, Life } from '../scenery/kitA/life';
import { ACCENT, HERO_SELF, addLight, ball, donut, glow, halo, lathe, merge, paint, paintLit, place, post, roundedBox, slab, surf, toon, tube, type Surf } from '../style';

const TAU = Math.PI * 2;
/** Rings face along x (the rocket flies through them) and are squeezed toward the camera so they never fill it. */
const RING_Z = 0.42;
const FACE_X: [number, number, number] = [0, Math.PI / 2, 0];

/* ───────────── The Sky Gate ───────────── */

export interface SkyGateModel {
  /** Stand it at (GATE_X, ground); the opening's middle is `centre` above that. */
  root: THREE.Object3D;
  /** 0 = shut (before the first docking), 1 = open and humming. */
  setOpen(t: number): void;
  /** A flash when a rocket goes through. */
  pulse(): void;
  update(dt: number, time: number): void;
}

/** A part with its paint and its surface. */
const lit = (g: THREE.BufferGeometry, color: number, kind: Surf = 'metal', amount?: number): THREE.BufferGeometry => surf(paintLit(g, color, amount), kind);

/** A striped hot-air balloon of radius r with its crown at the top; its mouth is at the origin. */
function gateBalloon(r: number, a: number, b: number): THREE.BufferGeometry[] {
  const pts = [[0.16, 0], [0.42, 0.42], [0.78, 0.95], [0.97, 1.5], [0.95, 1.95], [0.7, 2.42], [0.3, 2.68], [0, 2.74]].map(([x, y]) => new THREE.Vector2(x! * r, y! * r));
  const out: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 10; i++) out.push(lit(new THREE.LatheGeometry(pts, 3, (i / 10) * TAU, TAU / 10), i % 2 ? a : b, 'cloth'));
  out.push(lit(place(donut(r * 0.17, r * 0.05, 12, 5), { rot: [Math.PI / 2, 0, 0] }), 0xffc533, 'plain'));
  return out;
}

export function buildSkyGate(centre: number): SkyGateModel {
  const root = new THREE.Group();
  root.name = 'sky-gate';
  const R = GATE_RADIUS + 6;
  const parts: THREE.BufferGeometry[] = [];
  const CORAL = 0xff6a4a;
  const TEAL = 0x2fb8b4;
  const GOLD = 0xffc533;
  const onRing = (a: number, r: number): [number, number, number] => [0, centre + Math.cos(a) * r, Math.sin(a) * r * RING_Z];
  // The ring: candy stripes all the way round, a gold inner rim, stars and a string of bulbs.
  const N = 24;
  for (let i = 0; i < N; i++) {
    const arc = new THREE.TorusGeometry(R, 6.4, 12, 3, TAU / N);
    arc.rotateZ((i / N) * TAU);
    parts.push(lit(place(arc, { rot: FACE_X, scale: [RING_Z, 1, 1], at: [0, centre, 0] }), i % 2 ? 0xfffaf2 : CORAL, 'paint'));
  }
  parts.push(lit(place(donut(R - 6, 2.4, 56, 7), { rot: FACE_X, scale: [RING_Z, 1, 1], at: [1.5, centre, 0] }), GOLD, 'metal'));
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * TAU;
    parts.push(lit(place(roundedBox(10, 9, 11, 2.6, 2), { at: onRing(a, R), rot: [-a, 0, 0] }), i % 2 ? TEAL : 0x3f86ee, 'metal'));
    for (const s of [1, -1]) {
      const star = slab(Array.from({ length: 10 }, (_, k) => [Math.cos(Math.PI / 2 + (k * Math.PI) / 5) * (k % 2 ? 1.5 : 3.4), Math.sin(Math.PI / 2 + (k * Math.PI) / 5) * (k % 2 ? 1.5 : 3.4)] as [number, number]), 1, 0.3);
      const [x, y, z] = onRing(a, R);
      parts.push(surf(paint(place(star, { rot: [0, (s * Math.PI) / 2, 0], at: [x + s * 5.2, y, z] }), 0xffe98a), 'lamp'));
    }
  }
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * TAU;
    for (const s of [1, -1]) {
      const [x, y, z] = onRing(a, R + 1.5);
      parts.push(surf(paint(place(ball(1.05, 6, 4), { at: [x + s * 6.3, y, z] }), i % 2 ? 0xfff2b0 : 0x9df2ff), 'lamp'));
    }
  }
  // One slim striped mast behind the way, with stays; the balloons carry the rest.
  const mz = -R * RING_Z - 3;
  const M = 14;
  for (let i = 0; i < M; i++) {
    const y0 = (centre * i) / M;
    const w = (y: number): number => 5.2 - 2.2 * Math.min(1, (y / centre) * 1.6);
    const y1 = (centre * (i + 1)) / M;
    parts.push(lit(place(new THREE.CylinderGeometry(w(y1), w(y0), y1 - y0, 14, 1, true), { at: [0, (y0 + y1) / 2, mz] }), i % 2 ? 0xfffaf2 : CORAL, 'paint'));
  }
  parts.push(lit(place(new THREE.CylinderGeometry(8, 11, 5, 14), { at: [0, 2, mz] }), 0xc4cdf0, 'stone'));
  parts.push(lit(place(roundedBox(12, 12, 9, 2.4), { at: [0, centre, mz + 2] }), TEAL, 'metal'));
  const rope = (a: THREE.Vector3, b: THREE.Vector3, r: number, color: number): void => {
    const d = b.clone().sub(a);
    const g = new THREE.CylinderGeometry(r, r, d.length(), 5, 1, true).translate(0, d.length() / 2, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    parts.push(lit(g.translate(a.x, a.y, a.z), color, 'plain'));
  };
  for (const [x, z] of [[-46, -30], [46, -30], [0, -78]] as const) {
    rope(new THREE.Vector3(x, 0, mz + z + 30), new THREE.Vector3(0, centre * 0.62, mz), 0.35, 0x5a64b0);
    parts.push(lit(place(roundedBox(4, 3, 4, 0.8, 1), { at: [x, 1.2, mz + z + 30] }), GOLD, 'metal'));
  }
  // Balloons: the ring hangs from five of them.
  const balloons = new THREE.Group();
  root.add(balloons);
  const floats: { g: THREE.Mesh; y: number; phase: number }[] = [];
  for (const [ang, dx, lift, r, c1, c2] of [[0.02, 0, 40, 19, CORAL, 0xfffaf2], [0.62, 7, 34, 14, GOLD, 0x3f86ee], [-0.62, -7, 34, 14, TEAL, 0xfffaf2], [1.15, -5, 28, 11, 0xff8fb4, 0xfffaf2], [-1.15, 6, 28, 11, 0x9a62dc, GOLD]] as const) {
    const [, y, z] = onRing(ang, R + 6);
    const out = Math.sign(ang) * 10;
    for (const s of [-3, 3]) rope(new THREE.Vector3(s, y - 2, z), new THREE.Vector3(dx + s * 0.4, y + lift, z + out), 0.3, 0xfff2d8);
    const mesh = new THREE.Mesh(merge(gateBalloon(r, c1, c2)), toon({ self: 0.35, big: true }));
    mesh.position.set(dx, y + lift, z + out);
    balloons.add(mesh);
    floats.push({ g: mesh, y: y + lift, phase: ang * 3 });
  }
  const body = new THREE.Mesh(merge(parts), toon({ self: 0.35, big: true }));
  root.add(body);

  // Light: a glowing inner rim, a faint sheet of light filling the opening, a beacon.
  const rimMat = glow(0x8fe6ff, 1.6, { transparent: true, opacity: 0.2 });
  const rim = new THREE.Mesh(place(donut(R - 9, 2.2, 48, 6), { rot: FACE_X, scale: [RING_Z, 1, 1], at: [2, centre, 0] }), rimMat.clone());
  root.add(rim);
  const sheetMat = addLight(new THREE.MeshBasicMaterial({ color: 0x8fe6ff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false }));
  const sheet = new THREE.Mesh(place(new THREE.CircleGeometry(R - 10, 40), { rot: FACE_X, scale: [RING_Z, 1, 1], at: [0, centre, 0] }), sheetMat);
  root.add(sheet);
  const beacon = halo(0xff7a4d, 26, 0.8);
  beacon.position.set(0, centre + R + 12, 0);
  root.add(beacon);
  const glowHalo = halo(0x8fe6ff, R * 2.6, 0);
  glowHalo.position.set(0, centre, 0);
  root.add(glowHalo);

  let open = 0;
  let pulse = 0;
  return {
    root,
    setOpen(t) {
      open = t;
    },
    pulse() {
      pulse = 1;
    },
    update(dt, time) {
      pulse = Math.max(0, pulse - dt * 1.2);
      const hum = 0.5 + 0.5 * Math.sin(time * 2.4);
      for (const f of floats) {
        f.g.position.y = f.y + Math.sin(time * 0.9 + f.phase) * 0.8;
        f.g.rotation.z = Math.sin(time * 0.7 + f.phase) * 0.04;
      }
      (rim.material as THREE.MeshBasicMaterial).opacity = 0.18 + open * (0.65 + hum * 0.2) + pulse * 0.3;
      sheetMat.opacity = open * (0.07 + hum * 0.05) + pulse * 0.35;
      (glowHalo.material as THREE.SpriteMaterial).opacity = open * 0.22 + pulse * 0.5;
      (beacon.material as THREE.SpriteMaterial).opacity = 0.35 + 0.55 * (Math.sin(time * 3.1) > 0.3 ? 1 : 0.2);
    },
  };
}

/* ───────────── The Orbit Station ───────────── */

export interface StationModel {
  /** Place at (STATION_X, STATION_Y): its docking ring's middle is the origin. */
  root: THREE.Object3D;
  /** Where a docked rocket rests (local). */
  bay: THREE.Vector3;
  pulse(): void;
  update(dt: number, time: number): void;
}

export function buildStation(): StationModel {
  const root = new THREE.Group();
  root.name = 'orbit-station';
  const R = STATION_RADIUS + 5;
  const parts: THREE.BufferGeometry[] = [];
  const WHITE = 0xfffaf2;
  const CORAL = 0xff6a4a;
  const BLUE = 0x3f9af4;
  const GOLD = 0xffc533;
  const TEAL = 0x2fb8b4;
  const window = (x: number, y: number, z: number, r: number, rot: [number, number, number] = [0, 0, 0]): void => {
    parts.push(lit(place(donut(r, r * 0.28, 14, 5), { rot, at: [x, y, z] }), GOLD, 'metal'));
    parts.push(surf(paint(place(new THREE.CircleGeometry(r, 14).translate(0, 0, r * 0.1), { rot, at: [x, y, z] }), 0xffe9a0), 'lamp'));
  };
  // The docking ring, facing along x, in the play plane: striped, with a string of bulbs.
  const N = 20;
  for (let i = 0; i < N; i++) {
    const arc = new THREE.TorusGeometry(R, 5.4, 12, 3, TAU / N);
    arc.rotateZ((i / N) * TAU);
    parts.push(lit(place(arc, { rot: FACE_X, scale: [RING_Z, 1, 1] }), i % 2 ? WHITE : TEAL, 'metal'));
  }
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * TAU;
    for (const s of [1, -1]) parts.push(surf(paint(place(ball(0.9, 6, 4), { at: [s * 5.4, Math.cos(a) * (R + 1), Math.sin(a) * (R + 1) * RING_Z] }), i % 2 ? 0xfff2b0 : 0x9dffc4), 'lamp'));
  }
  // A tunnel from the ring back into the station, which hangs behind the play plane.
  const back = -120;
  const cy = -R * 0.9;
  parts.push(lit(place(post(9, 9, 92, 16), { rot: [-Math.PI / 2, 0, 0], at: [30, cy, -6] }), WHITE));
  for (let i = 0; i < 6; i++) parts.push(lit(place(donut(9.4, 1.3, 16, 5), { at: [30, cy, -14 - i * 15] }), i % 2 ? CORAL : GOLD, 'plain'));
  // Core: a long module along x, in painted bands, with big round windows and people behind them.
  const core: [number, number, number][] = [[-90, -60, WHITE], [-60, -30, CORAL], [-30, 60, WHITE], [60, 88, TEAL]];
  const rad = (x: number): number => (x < -60 ? 18 + ((x + 90) / 30) * 4 : x > 60 ? 22 - ((x - 60) / 28) * 4 : 22);
  for (const [x0, x1, c] of core) parts.push(lit(place(lathe([[x0, rad(x0)], [(x0 + x1) / 2, rad((x0 + x1) / 2)], [x1, rad(x1)]], 24), { at: [40, cy, back] }), c));
  parts.push(lit(place(lathe([[-93, 0], [-90, 18]], 24), { at: [40, cy, back] }), GOLD), lit(place(lathe([[88, 18], [92, 0]], 24), { at: [40, cy, back] }), GOLD));
  for (const x of [-60, -30, 60]) parts.push(lit(place(donut(22.4, 1.6, 24, 5), { rot: FACE_X, at: [40 + x, cy, back] }), GOLD, 'metal'));
  for (let i = 0; i < 4; i++) window(24 + i * 20, cy + 3, back + 22, 5.4);
  // A habitat wheel around the core (turns): white and coral carriages with lit windows.
  const W: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 16; i++) {
    const arc = new THREE.TorusGeometry(70, 7, 10, 3, TAU / 16);
    arc.rotateZ((i / 16) * TAU);
    W.push(lit(place(arc, { rot: FACE_X }), i % 4 === 0 ? CORAL : WHITE));
    const a = ((i + 0.5) / 16) * TAU;
    for (const s of [1, -1]) W.push(surf(paint(place(ball(2.6, 10, 6), { scale: [0.4, 1, 1], at: [s * 6.6, Math.cos(a) * 70, Math.sin(a) * 70] }), 0xffe9a0), 'lamp'));
  }
  for (let k = 0; k < 4; k++) W.push(lit(place(tube(2.2, 2.2, 134, 8), { rot: [0, 0, Math.PI / 2] }).rotateX((k * Math.PI) / 4), 0xc4cdf0));
  W.push(lit(lathe([[-11, 10], [-10, 26], [10, 26], [11, 10]], 20), TEAL));
  const wheelMesh = new THREE.Mesh(merge(W), toon({ self: 0.3, big: true }));
  wheelMesh.position.set(70, cy, back);
  root.add(wheelMesh);
  // Solar wings: big blue panels up and down with golden frames.
  for (const side of [1, -1]) {
    const y = cy + side * 92;
    parts.push(lit(place(tube(2, 2, 150, 8), { rot: [0, 0, Math.PI / 2], at: [-20, y, back - 10] }), 0xc4cdf0));
    for (const dx of [-55, 0, 55]) {
      parts.push(lit(place(roundedBox(48, 112, 3, 1.2, 1), { at: [-20 + dx, y, back - 11] }), GOLD));
      for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) parts.push(lit(place(roundedBox(20.5, 25, 1, 0.3, 1), { at: [-20 + dx - 11 + j * 22, y - 40.5 + i * 27, back - 9.2] }), (i + j) % 2 ? 0x2f6fd0 : 0x3f8cf0, 'metal'));
    }
  }
  // A garden under glass, a big dish, a workshop in a crate, a round lounge.
  parts.push(lit(place(new THREE.CylinderGeometry(20, 15, 8, 20), { at: [-18, cy + 26, back] }), CORAL));
  parts.push(lit(place(new THREE.CylinderGeometry(19, 19, 2, 20), { at: [-18, cy + 31, back] }), 0x5cc45a, 'grass'));
  for (const [x, z, h, c] of [[-26, 4, 9, 0x4cba5a], [-14, -5, 12, 0x7cd05a], [-8, 6, 7, 0xff9ab8], [-20, 9, 6, 0xffc533]] as const) {
    parts.push(lit(place(post(0.9, 1.3, h * 0.6, 6), { at: [x, cy + 31, back + z] }), 0x9a6a44, 'bark'));
    parts.push(lit(place(ball(h * 0.45, 10, 8), { at: [x, cy + 32 + h * 0.8, back + z] }), c, 'leaf'));
  }
  const glass = new THREE.Mesh(place(new THREE.SphereGeometry(19.5, 24, 10, 0, TAU, 0, Math.PI / 2), { at: [-18, cy + 31, back] }), new THREE.MeshBasicMaterial({ color: 0xbfeaff, transparent: true, opacity: 0.2, depthWrite: false, fog: false, toneMapped: false }));
  root.add(glass);
  for (let k = 0; k < 4; k++) parts.push(lit(place(new THREE.TorusGeometry(19.6, 0.5, 4, 20, Math.PI), { rot: [0, (k * Math.PI) / 4, 0], at: [-18, cy + 31, back] }), WHITE, 'plain'));
  parts.push(lit(place(lathe([[0, 0], [1.6, 8], [4.5, 15], [8, 19]], 20), { rot: [0, -0.7, 0.9], at: [118, cy + 32, back] }), WHITE));
  parts.push(lit(place(post(2, 3, 14, 10), { at: [118, cy + 18, back] }), 0xc4cdf0));
  parts.push(lit(place(ball(2.2, 8, 6), { at: [124, cy + 45, back + 9] }), CORAL, 'plain'));
  parts.push(lit(place(roundedBox(34, 26, 26, 5, 2), { at: [-66, cy - 24, back + 12] }), GOLD, 'planks'));
  window(-72, cy - 23, back + 25.6, 4);
  window(-59, cy - 23, back + 25.6, 4);
  parts.push(lit(place(ball(17, 18, 13), { at: [140, cy, back] }), BLUE));
  parts.push(lit(place(donut(17.4, 1.6, 22, 5), { rot: [Math.PI / 2, 0, 0], at: [140, cy, back] }), GOLD, 'metal'));
  window(140, cy + 5, back + 16.6, 4.6);
  // Astronauts out for a float on their lines.
  const life = new Life();
  for (const [i, x, y, z, turn, s] of [[0, -28, -20, -26, 0.4, 5], [1, 66, 26, -34, -0.3, 5.5], [2, 104, -14, -44, -0.5, 5], [3, -58, 44, -60, 0.5, 6]] as const) {
    life.add(astronaut(i, i % 2 ? 'cheer' : 'wave'), x, y, z, turn, i * 0.27, { scale: s });
    const line: THREE.Vector3[] = [new THREE.Vector3(x, y + s * 1.2, z - s * 0.5), new THREE.Vector3((x + 30) / 2, y - 14, (z + back) / 2), new THREE.Vector3(30 + (x - 30) * 0.4, cy + 18, back + 14)];
    parts.push(lit(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(line), 14, 0.35, 4), WHITE, 'plain'));
  }
  const crew = life.build(STATION_X);
  if (crew) root.add(crew);
  const body = new THREE.Mesh(merge(parts), toon({ self: 0.4, big: true }));
  root.add(body);

  // Lights: the ring's inner glow, blinking marker lamps, the bay.
  const ringGlow = new THREE.Mesh(place(donut(R - 6.5, 1.8, 44, 6), { rot: FACE_X, scale: [RING_Z, 1, 1], at: [1.5, 0, 0] }), glow(0x7be07f, 1.8, { transparent: true, opacity: 0.85 }).clone());
  root.add(ringGlow);
  const lamps: THREE.Sprite[] = [];
  for (const [x, y, z, c] of [[0, R + 6, 0, 0x7be07f], [0, -R - 6, 0, 0xff5a4a], [130, -R * 0.9 + 16, back, 0xffc533], [-60, -R * 0.9 + 4, back + 24, 0x8fe6ff]] as const) {
    const s = halo(c, 18, 0.8);
    s.position.set(x, y, z);
    root.add(s);
    lamps.push(s);
  }
  const bigHalo = halo(0x7be07f, R * 2.4, 0.12);
  root.add(bigHalo);

  let pulse = 0;
  return {
    root,
    bay: new THREE.Vector3(26, 0, 0),
    pulse() {
      pulse = 1;
    },
    update(dt, time) {
      pulse = Math.max(0, pulse - dt);
      wheelMesh.rotation.x = time * 0.12;
      (ringGlow.material as THREE.MeshBasicMaterial).opacity = 0.6 + 0.3 * Math.sin(time * 2) + pulse * 0.4;
      (bigHalo.material as THREE.SpriteMaterial).opacity = 0.1 + pulse * 0.4;
      lamps.forEach((l, i) => {
        (l.material as THREE.SpriteMaterial).opacity = Math.sin(time * (1.7 + i * 0.4) + i) > 0.2 ? 0.95 : 0.15;
      });
    },
  };
}

/* ───────────── Rocks and satellites ───────────── */

/** An instanced mesh that grows when needed. */
class Instances {
  mesh: THREE.InstancedMesh;
  private cap = 16;
  constructor(private readonly parent: THREE.Object3D, private readonly geo: THREE.BufferGeometry, private readonly mat: THREE.Material) {
    this.mesh = this.make();
  }
  private make(): THREE.InstancedMesh {
    const m = new THREE.InstancedMesh(this.geo, this.mat, this.cap);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.frustumCulled = false;
    m.count = 0;
    this.parent.add(m);
    return m;
  }
  ensure(n: number): void {
    if (n <= this.cap) return;
    while (this.cap < n) this.cap *= 2;
    this.parent.remove(this.mesh);
    this.mesh.dispose();
    this.mesh = this.make();
  }
  finish(n: number): void {
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

export interface SpaceView {
  root: THREE.Object3D;
  sync(objects: readonly SpaceObject[], frame: FrameInfo): void;
}

export function createSpaceView(core: RenderCore): SpaceView {
  void core;
  const root = new THREE.Group();
  root.name = 'space-objects';
  const mat = toon({ noFog: true, self: 0.4, big: true });
  // Three rocks of radius 1 with craters and crystals, scaled per rock.
  const rockShapes = [0, 1, 2].map((k) => new Instances(root, asteroid(k), mat));
  // A satellite: a golden box with a big round eye, two blue panels, a dish and an antenna. About 2 units across.
  const sat = merge([
    lit(roundedBox(0.72, 0.72, 0.72, 0.16, 2), 0xffc533),
    lit(place(roundedBox(0.76, 0.12, 0.76, 0.04), { at: [0, 0.26, 0] }), 0xff6a4a, 'paint'),
    lit(place(donut(0.2, 0.06, 14, 5), { at: [0, -0.03, 0.37] }), 0xfffaf2, 'plain'),
    surf(paint(place(ball(0.18, 10, 7), { scale: [1, 1, 0.5], at: [0, -0.03, 0.37] }), 0x9df2ff), 'lamp'),
    paint(place(ball(0.08, 7, 5), { scale: [1, 1, 0.5], at: [0.03, -0.03, 0.46] }), 0x2a2f5a),
    ...[1, -1].flatMap((s) => [
      lit(place(roundedBox(1.3, 0.6, 0.06, 0.02, 1), { at: [s * 1.1, 0, 0], rot: [0.35, 0, 0] }), 0xffc533, 'plain'),
      // Cells on both faces: the satellite turns.
      ...[0, 1, 2].flatMap((i) => [-1, 1].map((j) => lit(place(roundedBox(0.36, 0.24, 0.16, 0.01, 1), { at: [s * (0.7 + i * 0.4), j * 0.13, j * 0.048], rot: [0.35, 0, 0] }), (i + (j > 0 ? 1 : 0)) % 2 ? 0x2f6fd0 : 0x4a9cf8, 'plain'))),
      lit(place(tube(0.05, 0.05, 0.35, 6), { at: [s * 0.45, 0, 0] }), ACCENT.metal),
    ]),
    lit(place(lathe([[0, 0], [0.1, 0.22], [0.2, 0.34], [0.24, 0.38]], 14), { rot: [0, 0, Math.PI / 2], at: [0, 0.38, 0] }), 0xfffaf2),
    lit(place(tube(0.03, 0.03, 0.5, 5), { rot: [0, 0, Math.PI / 2], at: [0.2, -0.55, 0.1] }), ACCENT.metalDark, 'plain'),
    lit(place(ball(0.07, 6, 5), { at: [0.2, -0.82, 0.1] }), 0xff6a4a, 'plain'),
  ]);
  const sats = new Instances(root, sat, toon({ noFog: true, self: HERO_SELF }));
  // Satellite beacons: little glows (green once tagged).
  const beaconGeo = new THREE.SphereGeometry(0.16, 8, 6);
  const beaconsOff = new Instances(root, beaconGeo, glow(0xff5a4a, 2));
  const beaconsOn = new Instances(root, beaconGeo, glow(0x7be07f, 2));
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  const counts = [0, 0, 0];

  return {
    root,
    sync(objects, frame) {
      counts[0] = counts[1] = counts[2] = 0;
      let nSat = 0;
      let nOn = 0;
      let nOff = 0;
      for (const o of objects) if (o.kind === 'rock') counts[Math.floor(o.seed * 3) % 3]!++;
      rockShapes.forEach((r, k) => r.ensure(counts[k]!));
      counts[0] = counts[1] = counts[2] = 0;
      const satCount = objects.reduce((n, o) => n + (o.kind === 'sat' ? 1 : 0), 0);
      sats.ensure(satCount);
      beaconsOff.ensure(satCount);
      beaconsOn.ensure(satCount);
      const t = frame.time;
      for (const o of objects) {
        if (o.kind === 'rock') {
          const k = Math.floor(o.seed * 3) % 3;
          const spin = (o.seed - 0.5) * 0.8;
          e.set(t * spin + o.seed * 9, t * spin * 0.7 + o.seed * 4, o.seed * 7);
          q.setFromEuler(e);
          p.set(o.x, o.y, 0);
          s.setScalar(o.r);
          rockShapes[k]!.mesh.setMatrixAt(counts[k]!++, m.compose(p, q, s));
        } else {
          e.set(Math.sin(t * 0.4 + o.seed * 6) * 0.3, t * 0.5 + o.seed * 6, Math.sin(t * 0.3 + o.seed) * 0.2);
          q.setFromEuler(e);
          p.set(o.x, o.y, 0);
          s.setScalar(o.r * 1.35);
          sats.mesh.setMatrixAt(nSat++, m.compose(p, q, s));
          // The beacon on the dish: blinks red, steady green once tagged.
          p.set(o.x, o.y + o.r * 1.1, 0);
          s.setScalar(o.r * 1.4 * (o.done ? 1 : Math.sin(t * 6 + o.seed * 9) > 0 ? 1 : 0.4));
          if (o.done) beaconsOn.mesh.setMatrixAt(nOn++, m.compose(p, q.identity(), s));
          else beaconsOff.mesh.setMatrixAt(nOff++, m.compose(p, q.identity(), s));
        }
      }
      rockShapes.forEach((r, k) => r.finish(counts[k]!));
      sats.finish(nSat);
      beaconsOn.finish(nOn);
      beaconsOff.finish(nOff);
    },
  };
}

/* ───────────── The parachute's canopy ───────────── */

/** A striped dome on lines, about 4 m across; its origin is where the lines meet (on the rocket). */
export function buildCanopy(): THREE.Object3D {
  const parts: THREE.BufferGeometry[] = [];
  const colors = [0xff5a4a, 0xfffaf2, 0xffc533, 0xfffaf2, 0x3f9af4, 0xfffaf2];
  const N = 12;
  for (let i = 0; i < N; i++) {
    // Every gore bulges between its seams and ends in a scallop.
    const g = new THREE.SphereGeometry(2, 4, 7, (i / N) * TAU, TAU / N, 0, Math.PI / 2.2);
    const pos = g.getAttribute('position');
    for (let k = 0; k < pos.count; k++) {
      const x = pos.getX(k);
      const z = pos.getZ(k);
      const a = ((((Math.atan2(z, -x) / TAU) * N) % 1) + 1) % 1;
      const low = 1 - pos.getY(k) / 2;
      const belly = Math.sin(a * Math.PI) * low;
      pos.setXYZ(k, x * (1 + belly * 0.07), pos.getY(k) * 0.92 + belly * 0.16, z * (1 + belly * 0.07));
    }
    g.computeVertexNormals();
    parts.push(lit(g.translate(0, 3.2, 0), colors[i % colors.length]!, 'cloth', 0.2));
  }
  parts.push(lit(place(ball(0.16, 8, 6), { at: [0, 5.08, 0] }), 0xff5a4a, 'plain'));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.26;
    const top = new THREE.Vector3(-Math.cos(a) * 1.94, 3.5, Math.sin(a) * 1.94);
    const g = new THREE.CylinderGeometry(0.028, 0.028, top.length(), 4).translate(0, top.length() / 2, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), top.normalize()));
    parts.push(lit(g, 0xfffaf2, 'plain'));
  }
  const mesh = new THREE.Mesh(merge(parts), toon({ noFog: true, self: HERO_SELF, side: THREE.DoubleSide }));
  const root = new THREE.Group();
  root.name = 'canopy';
  root.add(mesh);
  return root;
}

/** A space rock of radius 1: lumpy, with rimmed craters and a clutch of crystals. */
function asteroid(k: number): THREE.BufferGeometry {
  const base = [0xa88cc8, 0xd09a78, 0x86a0dc][k]!;
  const gem = [0x6ff0e0, 0xffd23c, 0xff8fd0][k]!;
  let g: THREE.BufferGeometry = new THREE.IcosahedronGeometry(1, 9);
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  g = mergeVertices(g, 1e-4);
  const craters = Array.from({ length: 7 }, (_, i) => {
    const a = i * 2.399 + k * 1.7;
    const y = 1 - ((i + 0.5) / 7) * 2;
    const r = Math.sqrt(1 - y * y);
    return { n: new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r), size: 0.26 + ((i * 37 + k * 11) % 10) * 0.03 };
  });
  const pos = g.getAttribute('position');
  const p = new THREE.Vector3();
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  const dark = new THREE.Color(base).lerp(new THREE.Color(0x3a2f78), 0.55);
  const light = new THREE.Color(base).lerp(new THREE.Color(0xffffff), 0.5);
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i).normalize();
    let r = 1 + Math.sin(p.x * 2.6 + k * 2) * 0.1 + Math.sin(p.y * 3.4 + k) * 0.09 + Math.sin(p.z * 3 + p.x * 2 + k * 3) * 0.09 + Math.sin(p.x * 7 + p.y * 6 + p.z * 8) * 0.025;
    c.setHex(base);
    for (const cr of craters) {
      const d = Math.acos(Math.min(1, p.dot(cr.n))) / cr.size;
      if (d < 1) {
        r -= 0.19 * cr.size * 2.4 * (1 - d * d * d * d);
        c.lerp(dark, Math.min(1, (1 - d) * 6));
      } else if (d < 1.45) {
        const w = 1 - (d - 1) / 0.45;
        r += 0.075 * cr.size * 2.4 * w * w;
        c.lerp(light, Math.min(1, w * 1.6) * 0.85);
      }
    }
    p.multiplyScalar(r);
    pos.setXYZ(i, p.x * 1.1, p.y * 0.95, p.z);
    colors.set([c.r, c.g, c.b], i * 3);
  }
  g.computeVertexNormals();
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const parts = [surf(g, 'rock', k * 0.3)];
  const up = new THREE.Vector3(0, 1, 0);
  for (const [i, h] of [[0, 0.42], [1, 0.3], [2, 0.26], [3, 0.2]] as const) {
    const n = new THREE.Vector3(0.55 + i * 0.16 - 0.2, 0.75 - i * 0.13, 0.42 + (i % 2) * 0.28).normalize();
    const cr = new THREE.CylinderGeometry(h * 0.2, h * 0.34, h, 6).toNonIndexed();
    cr.computeVertexNormals();
    const tip = new THREE.ConeGeometry(h * 0.2, h * 0.36, 6).translate(0, h * 0.68, 0).toNonIndexed();
    tip.computeVertexNormals();
    for (const q of [cr, tip]) {
      q.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, n)).translate(n.x * 1.08, n.y * 1.0, n.z * 1.0);
      parts.push(surf(paint(q, gem), i % 2 ? 'plain' : 'lamp'));
    }
  }
  return merge(parts);
}
