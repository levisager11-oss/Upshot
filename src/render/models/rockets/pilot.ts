/**
 * The pilots: every rocket has its own animal in the open cockpit, with a leather cap, goggles and
 * a scarf that flutters behind. It looks about, blinks, pulls the goggles down when it gets fast,
 * throws its paws up for joy and reels when the rocket tumbles.
 *
 * Local axes: the neck at the origin, looking along +x, y up. The head is about half a metre.
 */
import * as THREE from 'three';
import type { RocketMood } from '../../contracts';
import { HERO_SELF, ball, cone, donut, merge, paintLit, pill, place, post, slab, surf, toon, type Hex, type Surf } from '../../style';

export type PilotKind = 'hamster' | 'duck' | 'rabbit' | 'frog' | 'bear' | 'cat' | 'penguin';

export interface PilotSpec {
  kind: PilotKind;
  /** The middle of the cockpit's opening. */
  at: [number, number, number];
  scarf: Hex;
  cap?: Hex;
  scale?: number;
}

export interface Pilot {
  group: THREE.Group;
  update(dt: number, mood: RocketMood): void;
  dispose(): void;
}

const INK = 0x2a2440;
const lit = (g: THREE.BufferGeometry, c: Hex, kind: Surf = 'plain', amount = 0.12): THREE.BufferGeometry => surf(paintLit(g, c, amount), kind);
const HEAD_Y = 0.27;

interface Face {
  fur: Hex;
  /** Where the eyes sit relative to the head's middle: forward, up, apart; and how big. */
  eye: [number, number, number, number];
  cap: boolean;
  build(add: (g: THREE.BufferGeometry, c: Hex, kind?: Surf) => void): void;
}

const b = (r: number, at: [number, number, number], scale: [number, number, number] = [1, 1, 1], w = 14, h = 10): THREE.BufferGeometry => place(ball(r, w, h), { at, scale });

const FACES: Record<PilotKind, Face> = {
  hamster: {
    fur: 0xf2a65a,
    eye: [0.2, 0.05, 0.105, 0.066],
    cap: true,
    build(add) {
      add(b(0.26, [0, 0, 0], [1, 0.94, 1.1], 20, 14), 0xf2a65a, 'fur');
      for (const s of [1, -1]) {
        add(b(0.13, [0.12, -0.09, s * 0.13]), 0xfff1da, 'fur');
        add(b(0.095, [-0.04, 0.23, s * 0.19], [0.5, 1, 1]), 0xd9823c, 'fur');
        add(b(0.06, [0.0, 0.23, s * 0.195], [0.5, 1, 1]), 0xffb0a8);
      }
      add(b(0.1, [0.21, -0.07, 0], [0.9, 0.8, 1.1]), 0xfff1da, 'fur');
      add(b(0.036, [0.3, -0.03, 0]), 0xff7a88);
      add(place(slab([[-0.03, 0], [0.03, 0], [0.03, -0.06], [-0.03, -0.06]], 0.03, 0.008), { rot: [0, Math.PI / 2, 0], at: [0.27, -0.12, 0] }), 0xffffff);
    },
  },
  duck: {
    fur: 0xfffaf0,
    eye: [0.17, 0.08, 0.11, 0.062],
    cap: true,
    build(add) {
      add(b(0.25, [0, 0, 0], [1, 1, 1], 20, 14), 0xfffaf0, 'fur');
      add(b(0.15, [0.28, -0.03, 0], [1.25, 0.34, 1]), 0xff9a2e);
      add(b(0.13, [0.24, -0.085, 0], [1.1, 0.26, 0.9]), 0xe87a1c);
      for (const s of [1, -1]) add(b(0.07, [0.13, -0.05, s * 0.18]), 0xffc4b0);
    },
  },
  rabbit: {
    fur: 0xe8e2f4,
    eye: [0.19, 0.06, 0.105, 0.068],
    cap: true,
    build(add) {
      add(b(0.24, [0, 0, 0], [1, 1, 1.02], 20, 14), 0xe8e2f4, 'fur');
      for (const s of [1, -1]) {
        add(place(pill(0.065, 0.5, 10), { rot: [s * 0.2, 0, Math.PI * 0.78], at: [-0.2, 0.33, s * 0.12] }), 0xe8e2f4, 'fur');
        add(place(pill(0.036, 0.36, 8), { rot: [s * 0.2, 0, Math.PI * 0.78], at: [-0.175, 0.365, s * 0.135] }), 0xffb4c4);
        add(b(0.085, [0.17, -0.08, s * 0.06]), 0xffffff, 'fur');
      }
      add(b(0.034, [0.255, -0.02, 0]), 0xff7a98);
      add(place(slab([[-0.045, 0], [0.045, 0], [0.04, -0.09], [-0.04, -0.09]], 0.03, 0.008), { rot: [0, Math.PI / 2, 0], at: [0.23, -0.13, 0] }), 0xffffff);
    },
  },
  frog: {
    fur: 0x5cc850,
    eye: [0.13, 0.22, 0.14, 0.082],
    cap: false,
    build(add) {
      add(b(0.27, [0, -0.02, 0], [1.02, 0.78, 1.15], 20, 14), 0x5cc850);
      add(b(0.25, [0.04, -0.09, 0], [1, 0.62, 1.1], 18, 10), 0xd8f29a);
      for (const s of [1, -1]) {
        add(b(0.11, [0.06, 0.19, s * 0.14]), 0x5cc850);
        add(b(0.022, [0.27, 0.04, s * 0.04]), 0x2f7a38);
        add(b(0.05, [0.15, -0.05, s * 0.24], [1, 0.8, 0.5]), 0xffa4a4);
      }
      add(place(new THREE.TorusGeometry(0.23, 0.014, 5, 18, 2.0), { rot: [Math.PI / 2, 0, 1.0], scale: [1, 1.12, 1], at: [0.045, -0.055, 0] }), 0x2f7a38);
    },
  },
  bear: {
    fur: 0x9a5f3a,
    eye: [0.232, 0.066, 0.1, 0.06],
    cap: true,
    build(add) {
      add(b(0.28, [0, 0, 0], [1, 0.95, 1.08], 20, 14), 0x9a5f3a, 'fur');
      add(b(0.13, [0.22, -0.07, 0], [0.95, 0.8, 1.1]), 0xe8bf90, 'fur');
      add(b(0.05, [0.335, -0.025, 0], [0.7, 0.8, 1.2]), INK);
      for (const s of [1, -1]) {
        add(b(0.1, [-0.05, 0.235, s * 0.2], [0.55, 1, 1]), 0x9a5f3a, 'fur');
        add(b(0.06, [-0.01, 0.235, s * 0.205], [0.5, 1, 1]), 0xe8bf90, 'fur');
      }
      add(place(new THREE.TorusGeometry(0.05, 0.012, 4, 10, 2.4).rotateZ(-Math.PI / 2 - 1.2), { rot: [0, Math.PI / 2, 0], at: [0.33, -0.055, 0] }), INK);
    },
  },
  cat: {
    fur: 0xffb46a,
    eye: [0.2, 0.05, 0.1, 0.066],
    cap: false,
    build(add) {
      add(b(0.25, [0, 0, 0], [0.98, 0.92, 1.1], 20, 14), 0xffb46a, 'fur');
      for (const s of [1, -1]) {
        add(place(cone(0.1, 0.2, 4), { rot: [s * 0.3, 0, 0.1], at: [-0.02, 0.16, s * 0.15] }), 0xffb46a, 'fur');
        add(place(cone(0.055, 0.13, 4), { rot: [s * 0.3, 0, 0.05], at: [0.03, 0.17, s * 0.155] }), 0xffc4c0);
        add(b(0.075, [0.19, -0.075, s * 0.05]), 0xfff4e4, 'fur');
        for (const k of [-1, 0, 1]) add(place(post(0.006, 0.006, 0.2, 4), { rot: [s * (Math.PI / 2 + k * 0.22), 0, 0.15], at: [0.2, -0.07 + k * 0.018, s * 0.08] }), 0xffffff);
      }
      for (const k of [-0.06, 0, 0.06]) add(b(0.02, [0.12, 0.22 - Math.abs(k) * 0.4, k], [3.2, 0.7, 0.8], 8, 5), 0xd8782e);
      add(b(0.03, [0.265, -0.03, 0]), 0xff7a88);
    },
  },
  penguin: {
    fur: 0x34406e,
    eye: [0.18, 0.06, 0.1, 0.056],
    cap: true,
    build(add) {
      add(b(0.255, [0, 0, 0], [1, 1, 1.02], 20, 14), 0x34406e, 'fur');
      for (const s of [1, -1]) add(b(0.16, [0.12, 0.015, s * 0.08], [0.85, 1, 0.85]), 0xffffff, 'fur');
      add(b(0.12, [0.13, -0.1, 0], [0.9, 0.9, 1.3]), 0xffffff, 'fur');
      add(place(cone(0.055, 0.2, 10), { rot: [0, 0, -Math.PI / 2 - 0.1], at: [0.22, -0.04, 0] }), 0xffa21f);
      for (const s of [1, -1]) add(b(0.045, [0.17, -0.09, s * 0.17], [0.6, 0.8, 1]), 0xffb4b0);
    },
  },
};

export function buildPilot(spec: PilotSpec): Pilot {
  const face = FACES[spec.kind];
  const mat = toon({ noFog: true, self: HERO_SELF });
  const group = new THREE.Group();
  group.name = 'pilot';
  group.name = 'pilot';
  group.position.set(...spec.at);
  group.scale.setScalar(spec.scale ?? 1);
  const geos: THREE.BufferGeometry[] = [];
  const mesh = (parts: THREE.BufferGeometry[], parent: THREE.Object3D, material: THREE.Material = mat): THREE.Mesh => {
    const g = merge(parts);
    geos.push(g);
    const m = new THREE.Mesh(g, material);
    parent.add(m);
    return m;
  };
  const cap = spec.cap ?? 0xa8623a;

  /* Shoulders in a flying jacket, the scarf round the neck. */
  mesh([
    lit(b(0.2, [0, -0.06, 0], [0.9, 0.8, 1.1]), cap, 'cloth'),
    lit(place(donut(0.13, 0.062, 18, 8), { rot: [Math.PI / 2, 0.15, 0], at: [0, 0.055, 0] }), spec.scarf, 'cloth'),
    lit(b(0.07, [-0.14, 0.06, 0.03], [1, 1, 1]), spec.scarf, 'cloth'),
  ], group);

  /* Head */
  const head = new THREE.Group();
  head.position.y = 0.05;
  group.add(head);
  const H: THREE.BufferGeometry[] = [];
  face.build((g, c, kind = 'plain') => H.push(lit(g, c, kind)));
  if (face.cap) {
    // A leather cap over the crown and the back of the head, with flaps and a seam.
    const dome = new THREE.SphereGeometry(0.283, 20, 9, 0, Math.PI * 2, 0, Math.PI * 0.5);
    H.push(lit(place(dome, { rot: [0, 0, 0.62], scale: [1, 1, 1.06] }), cap, 'cloth'));
    H.push(lit(place(donut(0.285, 0.022, 26, 6), { rot: [Math.PI / 2, 0, 0], scale: [1, 1, 1.06] }).rotateZ(0.62), 0xffe2b8, 'cloth'));
    for (const s of [1, -1]) {
      H.push(lit(b(0.1, [-0.03, -0.09, s * 0.25], [0.9, 1.3, 0.4]), cap, 'cloth'));
      H.push(lit(b(0.026, [-0.02, -0.15, s * 0.295], [1, 1, 0.6], 8, 5), 0xffc533, 'metal'));
    }
  }
  const headMesh = mesh(H.map((g) => g.translate(0, HEAD_Y - 0.05, 0)), head);
  headMesh.name = 'pilot-head';

  /* Eyes: they blink and grow. */
  const [ex, ey, ez, er] = face.eye;
  const eyes = new THREE.Group();
  eyes.position.set(ex, HEAD_Y - 0.05 + ey, 0);
  head.add(eyes);
  const E: THREE.BufferGeometry[] = [];
  for (const s of [1, -1]) {
    E.push(lit(b(er, [0, 0, s * ez], [0.6, 1.2, 1], 12, 9), 0xffffff, 'plain', 0));
    E.push(lit(b(er * 0.6, [er * 0.36, -er * 0.05, s * ez * 0.96], [0.6, 1.2, 1], 10, 7), INK, 'plain', 0));
    E.push(lit(b(er * 0.2, [er * 0.7, er * 0.34, s * ez * 0.96 + er * 0.18], [0.6, 1, 1], 6, 4), 0xffffff, 'plain', 0));
  }
  mesh(E, eyes);

  /* Goggles: pushed up on the forehead, over the eyes when it gets fast. */
  const goggles = new THREE.Group();
  goggles.position.y = HEAD_Y - 0.05;
  head.add(goggles);
  const G: THREE.BufferGeometry[] = [];
  const gz = Math.max(0.105, ez * 0.98);
  for (const s of [1, -1]) {
    G.push(lit(place(donut(0.082, 0.026, 18, 6), { rot: [0, Math.PI / 2 - s * 0.24, 0], at: [0.26, 0.05, s * gz] }), 0xffc533, 'metal'));
    G.push(lit(place(ball(0.08, 12, 8), { scale: [0.36, 1, 1], rot: [0, -s * 0.24, 0], at: [0.255, 0.05, s * gz] }), 0x8fe6ff, 'plain', 0.25));
    G.push(lit(place(ball(0.022, 6, 4), { scale: [0.5, 1.6, 0.8], rot: [0.6, 0, 0], at: [0.288, 0.08, s * gz - 0.025] }), 0xffffff, 'plain', 0));
  }
  G.push(lit(place(donut(0.287, 0.024, 28, 5), { rot: [Math.PI / 2, 0, 0], scale: [0.98, 1, 1.05], at: [0, 0.05, 0] }), 0x5a3a34, 'cloth'));
  mesh(G, goggles);

  /* Paws on the rim; they fly up for joy. */
  const paws = new THREE.Group();
  paws.position.set(0, 0.0, 0);
  group.add(paws);
  const A: THREE.BufferGeometry[] = [];
  const paw = spec.kind === 'duck' || spec.kind === 'penguin' ? face.fur : spec.kind === 'frog' ? 0x5cc850 : 0xfff1da;
  for (const s of [1, -1]) {
    A.push(lit(place(pill(0.055, 0.3, 10), { rot: [0, s * 0.25, 0], at: [0.11, 0.02, s * 0.2] }), cap, 'cloth'));
    A.push(lit(b(0.068, [0.25, 0.03, s * 0.17]), paw, 'fur'));
  }
  mesh(A, paws);

  /* The scarf's two tails: a ribbon moved point by point. */
  const N = 11;
  const ribbon = new THREE.BufferGeometry();
  const pos = new Float32Array(N * 2 * 2 * 3);
  const nor = new Float32Array(pos.length);
  const col = new Float32Array(pos.length);
  const idx: number[] = [];
  const main = new THREE.Color(spec.scarf);
  const light = new THREE.Color(0xfff6e8);
  for (let k = 0; k < 2; k++) for (let i = 0; i < N; i++) for (let e = 0; e < 2; e++) {
    const v = (k * N + i) * 2 + e;
    nor.set([0, 0.25, 0.97], v * 3);
    const c = i === N - 2 || i === N - 4 ? light : main;
    col.set([c.r, c.g, c.b], v * 3);
    if (i < N - 1 && e === 0) idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
  }
  ribbon.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  ribbon.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  ribbon.setAttribute('color', new THREE.BufferAttribute(col, 3));
  ribbon.setIndex(idx);
  surf(ribbon, 'cloth');
  geos.push(ribbon);
  const scarf = new THREE.Mesh(ribbon, toon({ noFog: true, self: HERO_SELF, side: THREE.DoubleSide }));
  scarf.name = 'scarf';
  scarf.frustumCulled = false;
  group.add(scarf);

  let wind = 0;
  let down = 0;
  let joy = 0;
  let dizzy = 0;
  let turn = -0.5;
  let tilt = 0;
  const seed = spec.kind.length * 1.7;
  const flow = (t: number): void => {
    const L = 0.62 + wind * 0.3;
    for (let k = 0; k < 2; k++) {
      const len = L * (k ? 0.78 : 1);
      for (let i = 0; i < N; i++) {
        const s = i / (N - 1);
        const w = t * (3 + wind * 11) - s * 5.2 + k * 1.3 + seed;
        const amp = s * (0.05 + wind * 0.06);
        const hang = (1 - wind) * s;
        const x = -0.15 - len * s * (0.35 + wind * 0.65) + Math.cos(w) * amp * 0.3;
        const y = 0.06 - k * 0.03 - hang * len * 0.55 + Math.sin(w) * amp * 1.4 + wind * s * 0.06;
        const z = 0.03 + k * 0.03 + Math.sin(w * 0.8 + 1) * amp + (1 - wind) * s * 0.26;
        const half = 0.055 + s * 0.02;
        const v = (k * N + i) * 2 * 3;
        const lean = Math.cos(w) * 0.3 * s;
        pos[v] = x + lean * half;
        pos[v + 1] = y + half;
        pos[v + 2] = z;
        pos[v + 3] = x - lean * half;
        pos[v + 4] = y - half;
        pos[v + 5] = z;
      }
    }
    ribbon.getAttribute('position').needsUpdate = true;
  };
  flow(0);

  return {
    group,
    update(dt, m) {
      const t = m.time;
      const near = (now: number, goal: number, rate: number): number => now + (goal - now) * Math.min(1, dt * rate);
      wind = near(wind, m.waiting ? 0.06 : Math.min(1, m.speed / 55), 4);
      down = near(down, !m.waiting && !m.tumbling && m.speed > 45 ? 1 : 0, 9);
      dizzy = near(dizzy, m.tumbling ? 1 : 0, m.tumbling ? 12 : 1.4);
      const hello = m.waiting && (t + seed) % 7 < 1.8 ? 0.8 : 0;
      joy = near(joy, Math.max(m.joy ?? 0, hello), 12);
      // Look about: mostly ahead, now and then at the player.
      const glance = m.waiting ? Math.sin(t * 0.5 + seed) * 0.35 - 0.95 : -0.45 + Math.sin(t * 0.8 + seed) * 0.22 - joy * 0.45;
      turn = near(turn, glance, 5);
      tilt = near(tilt, m.thrust * -0.12, 6);
      const rattle = Math.min(1, m.speed / 90) * 0.012;
      head.rotation.set(Math.sin(t * 9) * 0.35 * dizzy + Math.sin(t * 1.1 + seed) * 0.05, turn + Math.sin(t * 7.3) * 0.6 * dizzy, tilt + Math.cos(t * 9) * 0.25 * dizzy + joy * 0.14);
      head.position.y = 0.05 + Math.sin(t * 34) * rattle + Math.abs(Math.sin(t * 9)) * 0.05 * joy;
      const blink = (t * 0.9 + seed) % 3.4 < 0.13 ? 0.12 : 1;
      const wide = 1 + dizzy * 0.35 + joy * 0.12;
      eyes.scale.set(1, wide * (dizzy > 0.4 ? 1 : blink), wide);
      eyes.visible = down < 0.75 || !face.cap && ey > 0.15;
      const up = face.eye[1] > 0.15 ? 0.28 : 0.72;
      goggles.rotation.z = up * (1 - down);
      paws.rotation.z = joy * (1.15 + Math.sin(t * 16) * 0.2) + dizzy * (0.8 + Math.sin(t * 13) * 0.5);
      paws.position.y = joy * 0.1;
      paws.scale.z = 1 + joy * 0.95 + dizzy * 0.6; // clear of the cheeks when they go up
      flow(t);
    },
    dispose() {
      for (const g of geos) g.dispose();
    },
  };
}
