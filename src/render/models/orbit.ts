/**
 * 2.0's big models: the Sky Gate at the spaceport, the Orbit Station, the rocks and satellites of
 * space (instanced), and the parachute's canopy. House style: chunky rounded parts, vertex colours,
 * one toon mesh per model plus glowing parts.
 */
import * as THREE from 'three';
import { GATE_RADIUS, STATION_RADIUS } from '../../core/constants';
import type { SpaceObject } from '../../sim/orbit';
import type { FrameInfo, RenderCore } from '../contracts';
import { ACCENT, HERO_SELF, ball, donut, glow, halo, lathe, merge, paintLit, place, post, rock, roundedBox, toon, tube } from '../style';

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

export function buildSkyGate(centre: number): SkyGateModel {
  const root = new THREE.Group();
  root.name = 'sky-gate';
  const R = GATE_RADIUS + 6;
  const parts: THREE.BufferGeometry[] = [];
  // The ring: a fat white torus with a dark inner rim and coloured bands.
  parts.push(paintLit(place(donut(R, 7, 48, 10), { rot: FACE_X, scale: [1, 1, RING_Z], at: [0, centre, 0] }), ACCENT.white));
  parts.push(paintLit(place(donut(R - 6, 3, 48, 6), { rot: FACE_X, scale: [1, 1, RING_Z], at: [1.5, centre, 0] }), ACCENT.dark, 0.3));
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    const y = centre + Math.cos(a) * R;
    const z = Math.sin(a) * R * RING_Z;
    parts.push(paintLit(place(roundedBox(9, 10, 12, 2.5), { at: [0, y, z], rot: [-a, 0, 0] }), i % 2 ? 0xff7a4d : 0x4fb2ff));
  }
  // Two legs: from the ground up to the ring's sides, splayed a little.
  for (const side of [1, -1]) {
    const z = side * R * RING_Z * 0.95;
    const h = centre;
    parts.push(paintLit(place(post(4.5, 8, h, 10), { at: [0, 0, z] }), ACCENT.metal));
    parts.push(paintLit(place(roundedBox(30, 8, 22, 3), { at: [0, 4, z] }), ACCENT.metalDark));
    for (let k = 1; k < 5; k++) parts.push(paintLit(place(donut(6.2, 1.4, 12, 4), { rot: [Math.PI / 2, 0, 0], at: [0, (h * k) / 5, z] }), 0xff7a4d));
  }
  // A crown on top: a little beacon mast.
  parts.push(paintLit(place(post(1.6, 2.4, 22, 8), { at: [0, centre + R + 4, 0] }), ACCENT.metal));
  const body = new THREE.Mesh(merge(parts), toon({ self: 0.3 }));
  root.add(body);

  // Light: a glowing inner rim, a faint sheet of light filling the opening, a beacon.
  const rimMat = glow(0x8fe6ff, 1.6, { transparent: true, opacity: 0.2 });
  const rim = new THREE.Mesh(place(donut(R - 9, 2.2, 48, 6), { rot: FACE_X, scale: [1, 1, RING_Z], at: [2, centre, 0] }), rimMat.clone());
  root.add(rim);
  const sheetMat = new THREE.MeshBasicMaterial({ color: 0x8fe6ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false });
  const sheet = new THREE.Mesh(place(new THREE.CircleGeometry(R - 10, 40), { rot: FACE_X, scale: [1, 1, RING_Z], at: [0, centre, 0] }), sheetMat);
  root.add(sheet);
  const beacon = halo(0xff7a4d, 26, 0.8);
  beacon.position.set(0, centre + R + 28, 0);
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
  const white = ACCENT.white;
  const cream = 0xffe9c7;
  const coral = 0xff7a4d;
  const blue = 0x4fb2ff;
  // The docking ring, facing along x, in the play plane.
  parts.push(paintLit(place(donut(R, 5.5, 44, 10), { rot: FACE_X, scale: [1, 1, RING_Z], at: [0, 0, 0] }), white));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    parts.push(paintLit(place(roundedBox(7, 8, 10, 2), { at: [0, Math.cos(a) * R, Math.sin(a) * R * RING_Z], rot: [-a, 0, 0] }), i % 2 ? coral : blue));
  }
  // A tunnel from the ring back into the station, which hangs behind the play plane.
  const back = -120;
  parts.push(paintLit(place(post(9, 9, 92, 14), { rot: [-Math.PI / 2, 0, 0], at: [30, -R * 0.9, -6] }), cream));
  // Core: a long module along x, behind the plane.
  parts.push(paintLit(place(lathe([[-90, 0], [-88, 18], [-60, 22], [60, 22], [88, 18], [90, 0]], 18), { at: [40, -R * 0.9, back] }), white));
  for (const x of [-30, 10, 50, 90]) parts.push(paintLit(place(donut(22.6, 1.8, 18, 4), { rot: FACE_X, at: [40 + x - 40, -R * 0.9, back] }), coral));
  // A habitat wheel around the core (turns).
  const wheel = merge([
    paintLit(place(donut(70, 6, 40, 8), { rot: FACE_X }), cream),
    ...[0, 1, 2, 3].map((k) => paintLit(place(tube(2.4, 2.4, 128, 8), { rot: [0, 0, Math.PI / 2], at: [0, 0, 0] }).rotateX((k * Math.PI) / 4), ACCENT.metal)),
    paintLit(place(lathe([[-10, 12], [10, 12]], 16), {}), ACCENT.metalDark),
  ]);
  const wheelMesh = new THREE.Mesh(wheel, toon({ self: 0.25 }));
  wheelMesh.position.set(70, -R * 0.9, back);
  root.add(wheelMesh);
  // Solar wings: big blue panels up and down, a truss between.
  for (const side of [1, -1]) {
    parts.push(paintLit(place(tube(2, 2, 150, 8), { rot: [0, 0, Math.PI / 2], at: [-20, -R * 0.9 + side * 90, back - 10] }), ACCENT.metal));
    for (const dx of [-55, 0, 55]) {
      parts.push(paintLit(place(roundedBox(46, 110, 3, 1.2), { at: [-20 + dx, -R * 0.9 + side * 90, back - 10] }), 0x2f6fbf, 0.25));
      parts.push(paintLit(place(roundedBox(48, 4, 4, 1.2), { at: [-20 + dx, -R * 0.9 + side * 90, back - 8] }), ACCENT.metal));
    }
  }
  // Dishes and small modules.
  parts.push(paintLit(place(lathe([[0, 0], [3, 10], [6, 16], [7, 17]], 14), { rot: [0, 0, -0.6], at: [120, -R * 0.9 + 30, back] }), white));
  parts.push(paintLit(place(roundedBox(30, 26, 26, 6), { at: [-60, -R * 0.9 - 14, back + 10] }), coral));
  parts.push(paintLit(place(ball(14, 14, 10), { at: [130, -R * 0.9, back] }), cream));
  const body = new THREE.Mesh(merge(parts), toon({ self: 0.35 }));
  root.add(body);

  // Lights: the ring's inner glow, blinking marker lamps, the bay.
  const ringGlow = new THREE.Mesh(place(donut(R - 6.5, 1.8, 44, 6), { rot: FACE_X, scale: [1, 1, RING_Z], at: [1.5, 0, 0] }), glow(0x7be07f, 1.8, { transparent: true, opacity: 0.85 }).clone());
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
  const mat = toon({ noFog: true, self: 0.45 });
  // Three rock shapes of radius 1, scaled per rock.
  const rockShapes = [0, 1, 2].map((k) =>
    new Instances(root, merge([paintLit(place(rock(1, 11 + k * 7, 1), { scale: [1.15, 0.9, 1] }), [0x8a7f8f, 0x9a8670, 0x7d8698][k]!, 0.3), paintLit(place(rock(0.32, 5 + k, 0), { at: [0.55, 0.5, 0.3] }), 0x6b6270, 0.2)]), mat),
  );
  // A satellite: gold body, two blue panels, a dish and an antenna. About 2 units across.
  const sat = merge([
    paintLit(roundedBox(0.7, 0.7, 0.7, 0.12), 0xffc533),
    paintLit(place(roundedBox(0.72, 0.12, 0.72, 0.04), { at: [0, 0.3, 0] }), 0xe08a12),
    ...[1, -1].map((s) => paintLit(place(roundedBox(1.25, 0.05, 0.55, 0.02), { at: [s * 1.05, 0, 0] }), 0x2f6fbf, 0.25)),
    ...[1, -1].map((s) => paintLit(place(tube(0.04, 0.04, 0.35, 6), { at: [s * 0.45, 0, 0] }), ACCENT.metal)),
    paintLit(place(lathe([[0, 0], [0.12, 0.22], [0.2, 0.34], [0.22, 0.36]], 12), { rot: [0, 0, Math.PI / 2], at: [0, 0.36, 0] }), ACCENT.white),
    paintLit(place(tube(0.025, 0.025, 0.5, 5), { rot: [0, 0, Math.PI / 2], at: [0.2, -0.55, 0.1] }), ACCENT.metalDark),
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
  const dome = new THREE.SphereGeometry(2, 16, 6, 0, TAU, 0, Math.PI / 2.3);
  dome.translate(0, 3.2, 0);
  parts.push(paintLit(dome, 0xff5a4a, 0.2));
  for (let i = 0; i < 8; i += 2) {
    const stripe = new THREE.SphereGeometry(2.02, 4, 6, (i / 8) * TAU, TAU / 8, 0, Math.PI / 2.3);
    stripe.translate(0, 3.2, 0);
    parts.push(paintLit(stripe, ACCENT.white, 0.2));
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + 0.4;
    parts.push(paintLit(place(new THREE.CylinderGeometry(0.05, 0.05, 3.6, 4).translate(0, 1.8, 0), { rot: [Math.sin(a) * 0.45, 0, -Math.cos(a) * 0.45] }), ACCENT.white));
  }
  const mesh = new THREE.Mesh(merge(parts), toon({ noFog: true, self: HERO_SELF, side: THREE.DoubleSide }));
  const root = new THREE.Group();
  root.name = 'canopy';
  root.add(mesh);
  return root;
}
