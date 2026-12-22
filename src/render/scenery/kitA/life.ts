/**
 * Animals and people. Each is a handful of soft toy shapes; heads, arms, wings, tails and flags
 * hang on joints and swing in the vertex shader (style/materials.ts, `life`), so a whole chunk's
 * crowd is one mesh and costs the processor nothing. When the rocket comes by, everyone gets
 * excited: arms go up, tails wag faster, some jump.
 */
import * as THREE from 'three';
import { SURF, ball, cone, mix, paintLit, place, post, roundedBox, shade, toon, weld, type Hex, type Surf } from '../../style';
import { block, plate } from './shapes';

/** A joint: where it is, the axis it swings about (its length is the calm swing in radians). */
export interface Joint {
  at: readonly [number, number, number];
  axis: readonly [number, number, number];
  /** How far (radians) it is raised when the rocket is near. */
  raise?: number;
  /** Swings per second × 2π, and where in the swing it starts. */
  speed?: number;
  phase?: number;
}

interface Piece {
  geo: THREE.BufferGeometry;
  joint: Joint | null;
}

export class Critter {
  readonly pieces: Piece[] = [];
  vertices = 0;
  add(geo: THREE.BufferGeometry, color: Hex, joint: Joint | null = null, surf: Surf = 'plain', lit = 0.1): this {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (g !== geo) geo.dispose();
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    paintLit(g, color, lit);
    g.userData.surf = SURF[surf];
    this.pieces.push({ geo: g, joint });
    this.vertices += g.getAttribute('position').count;
    return this;
  }
}

/** The same critter turned about y (a new one: use it inside another critter's recipe). */
export function turned(c: Critter, rotY: number, shift: readonly [number, number, number] = [0, 0, 0]): Critter {
  const out = new Critter();
  const m = new THREE.Matrix4().makeRotationY(rotY).setPosition(...shift);
  const at = (p: readonly [number, number, number], dir: boolean): [number, number, number] => {
    const w = new THREE.Vector3(...p);
    if (dir) w.transformDirection(m).multiplyScalar(Math.hypot(...p));
    else w.applyMatrix4(m);
    return [w.x, w.y, w.z];
  };
  for (const { geo, joint } of c.pieces) {
    const g = geo.clone().applyMatrix4(m);
    g.userData.surf = geo.userData.surf as number;
    out.pieces.push({ geo: g, joint: joint ? { ...joint, at: at(joint.at, false), axis: Math.hypot(...joint.axis) > 0 ? at(joint.axis, true) : [0, 0, 0] } : null });
    out.vertices += g.getAttribute('position').count;
  }
  return out;
}

export interface LifeOpts {
  scale?: number;
  /** 0..1 how much it cares about the rocket. */
  joy?: number;
  /** How high it jumps for joy (m). */
  jump?: number;
}

interface Item extends Required<LifeOpts> {
  c: Critter;
  m: THREE.Matrix4;
  phase: number;
}

const e = new THREE.Euler();
const q = new THREE.Quaternion();
const v = new THREE.Vector3();
const s3 = new THREE.Vector3();
const nm = new THREE.Matrix3();

/** Everybody in one chunk, built into one geometry. */
export class Life {
  private items: Item[] = [];
  private count = 0;

  add(c: Critter, x: number, y: number, z: number, rotY: number, phase: number, o: LifeOpts = {}): void {
    const scale = o.scale ?? 1;
    const m = new THREE.Matrix4().compose(v.set(x, y, z), q.setFromEuler(e.set(0, rotY, 0)), s3.setScalar(scale));
    this.items.push({ c, m, phase, scale, joy: o.joy ?? 1, jump: (o.jump ?? 0) * scale });
    this.count += c.vertices;
  }

  /** `originX`: where in the world the model stands that they belong to (they look out for the rocket). `few`: a thinner crowd. */
  build(originX = 0, few = false): THREE.Mesh | null {
    if (few) {
      // The lowest level: most of those near the flight path stay, of those farther off only some.
      this.items = this.items.filter((it, i) => (i * 0.618034) % 1 < (it.m.elements[14]! > -34 ? 0.72 : 0.3));
      this.count = this.items.reduce((n, it) => n + it.c.vertices, 0);
    }
    if (!this.count) return null;
    const n = this.count;
    const pos = new Float32Array(n * 3);
    const nor = new Float32Array(n * 3);
    const col = new Float32Array(n * 3);
    const srf = new Float32Array(n);
    const wigP = new Float32Array(n * 3);
    const wigA = new Float32Array(n * 4);
    const wigT = new Float32Array(n * 2);
    const life = new Float32Array(n * 4);
    let k = 0;
    const box = new THREE.Box3();
    for (const it of this.items) {
      nm.getNormalMatrix(it.m);
      const cx = it.m.elements[12]!;
      box.expandByPoint(v.set(cx - 6 * it.scale, it.m.elements[13]! - 1, it.m.elements[14]! - 6 * it.scale));
      box.expandByPoint(v.set(cx + 6 * it.scale, it.m.elements[13]! + 8 * it.scale + it.jump, it.m.elements[14]! + 6 * it.scale));
      for (const { geo, joint } of it.c.pieces) {
        const P = geo.getAttribute('position');
        const N = geo.getAttribute('normal');
        const C = geo.getAttribute('color');
        const jp = joint ? new THREE.Vector3(...joint.at).applyMatrix4(it.m) : null;
        const ja = joint ? new THREE.Vector3(...joint.axis) : null;
        const amp = ja ? ja.length() : 0;
        if (ja) ja.applyMatrix3(nm).setLength(Math.max(amp, 0.0001));
        for (let i = 0; i < P.count; i++, k++) {
          v.fromBufferAttribute(P, i).applyMatrix4(it.m).toArray(pos, k * 3);
          v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize().toArray(nor, k * 3);
          col[k * 3] = C.getX(i);
          col[k * 3 + 1] = C.getY(i);
          col[k * 3 + 2] = C.getZ(i);
          srf[k] = geo.userData.surf as number;
          if (jp && ja) {
            jp.toArray(wigP, k * 3);
            ja.toArray(wigA, k * 4);
            wigA[k * 4 + 3] = joint!.raise ?? 0;
            wigT[k * 2] = joint!.speed ?? 2;
            wigT[k * 2 + 1] = joint!.phase ?? 0;
          }
          life[k * 4] = it.phase;
          life[k * 4 + 1] = it.joy;
          life[k * 4 + 2] = it.jump;
          life[k * 4 + 3] = cx + originX;
        }
      }
    }
    const g = new THREE.BufferGeometry();
    const set = (name: string, a: Float32Array, size: number): void => void g.setAttribute(name, new THREE.BufferAttribute(a, size));
    set('position', pos, 3);
    set('normal', nor, 3);
    set('color', col, 3);
    set('surf', srf, 1);
    set('wigP', wigP, 3);
    set('wigA', wigA, 4);
    set('wigT', wigT, 2);
    set('aLife', life, 4);
    g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    const mesh = new THREE.Mesh(weld(g), toon({ life: true }));
    mesh.name = 'life';
    return mesh;
  }
}

/* ───────────── The cast ───────────── */

const cache = new Map<string, Critter>();
function once(key: string, make: (c: Critter) => void): Critter {
  let c = cache.get(key);
  if (!c) {
    c = new Critter();
    make(c);
    cache.set(key, c);
  }
  return c;
}

const INK = 0x2a2440;
const b = (r: number, at: readonly [number, number, number], scale: readonly [number, number, number] = [1, 1, 1], w = 9, h = 7, rot: readonly [number, number, number] = [0, 0, 0]): THREE.BufferGeometry =>
  place(ball(r, Math.max(5, Math.round(w * 0.8)), Math.max(3, Math.round(h * 0.72))), { at: [...at], scale: [...scale], rot: [...rot] });
const leg = (x: number, z: number, h: number, r: number): THREE.BufferGeometry => place(post(r * 0.85, r, h, 6), { at: [x, 0, z] });

/** Two big cartoon eyes at the front of a head that looks along +x. */
function eyes(c: Critter, x: number, y: number, dz: number, r: number, joint: Joint | null): void {
  for (const s of [1, -1]) {
    c.add(b(r, [x, y, s * dz], [0.7, 1.15, 0.9], 7, 5), 0xffffff, joint, 'plain', 0);
    c.add(b(r * 0.55, [x + r * 0.52, y, s * dz], [0.6, 1.1, 0.9], 6, 4), INK, joint, 'plain', 0);
  }
}

/** A cow facing +x, about 2.4 m at the head: patches, a bell, a tail that swishes. */
export function cow(kind: number): Critter {
  return once(`cow${kind}`, (c) => {
    const coat = [0xfff6ea, 0xc9773e, 0xfff6ea][kind % 3]!;
    const patch = [0x3a3148, 0xfff0dc, 0x9a5a34][kind % 3]!;
    c.add(b(0.95, [0, 1.62, 0], [1.42, 0.92, 0.95], 12, 8), coat, null, 'fur');
    c.add(b(0.5, [0.5, 1.95, 0.52], [1.1, 0.8, 0.62], 9, 6), patch, null, 'fur');
    c.add(b(0.46, [-0.7, 1.8, 0.56], [1, 1.1, 0.6], 9, 6), patch, null, 'fur');
    c.add(b(0.5, [-0.1, 2.0, -0.5], [1.4, 0.8, 0.65], 9, 6), patch, null, 'fur');
    c.add(b(0.3, [-0.5, 0.86, 0], [1.1, 0.7, 1], 8, 5), 0xffa9a4);
    for (const [x, z] of [[-0.85, 0.42], [0.85, 0.42], [-0.85, -0.42], [0.85, -0.42]] as const) {
      c.add(leg(x, z, 1.15, 0.2), coat, null, 'fur');
      c.add(place(post(0.19, 0.23, 0.24, 6), { at: [x, 0, z] }), INK);
    }
    const head: Joint = { at: [1.2, 2.05, 0], axis: [0, 0, 0.16], raise: 0.42, speed: 1.3 };
    c.add(b(0.44, [1.62, 2.2, 0], [1.05, 1, 0.92], 10, 7), coat, head, 'fur');
    c.add(b(0.34, [1.98, 2.04, 0], [0.9, 0.78, 1.12], 9, 6), 0xffb9ac, head);
    for (const s of [1, -1]) {
      c.add(b(0.06, [2.24, 2.1, s * 0.15], [0.6, 1, 1], 5, 4), 0xa85a5a, head, 'plain', 0);
      c.add(b(0.24, [1.42, 2.4, s * 0.52], [0.55, 0.42, 1.15], 7, 5, [s * -0.35, 0, 0]), patch, { ...head, axis: [0.3 * s, 0, 0.16], phase: 1.4 });
      c.add(place(cone(0.09, 0.34, 6), { at: [1.52, 2.54, s * 0.25], rot: [s * 0.4, 0, 0.1] }), 0xf3dcae, head);
    }
    eyes(c, 1.92, 2.38, 0.2, 0.13, head);
    c.add(b(0.2, [1.18, 1.42, 0], [1, 1.1, 1], 7, 5), 0xffc533, { ...head, axis: [0, 0, 0.35], raise: 0, speed: 3 });
    const tail: Joint = { at: [-1.3, 2.05, 0], axis: [0.5, 0, 0], speed: 2.4 };
    c.add(place(post(0.05, 0.07, 1.15, 5), { at: [-1.5, 0.95, 0], rot: [0, 0, 0.16] }), coat, tail);
    c.add(b(0.16, [-1.55, 0.9, 0], [0.8, 1.3, 0.8], 6, 5), patch, tail);
  });
}

/** A woolly sheep facing +x: curls and a startled look. */
export function woolly(kind: number): Critter {
  return once(`woolly${kind}`, (c) => {
    const wool = kind % 5 === 4 ? 0x4a4258 : 0xfffaf0;
    const face = kind % 5 === 4 ? 0xe9d8c8 : 0x4a3f56;
    const spots: [number, number, number, number][] = [[0, 1.2, 0, 0.62], [0.55, 1.25, 0.18, 0.48], [0.5, 1.2, -0.22, 0.48], [-0.55, 1.22, 0.2, 0.5], [-0.55, 1.18, -0.2, 0.5], [0.1, 1.55, 0.05, 0.5], [-0.35, 1.48, 0, 0.46], [0.05, 1.12, 0.42, 0.42], [0.05, 1.12, -0.42, 0.42]];
    for (const [x, y, z, r] of spots) c.add(b(r, [x, y, z], [1, 0.95, 1], 8, 6), wool, null, 'fur', 0.08);
    for (const [x, z] of [[-0.45, 0.28], [0.45, 0.28], [-0.45, -0.28], [0.45, -0.28]] as const) c.add(leg(x, z, 0.8, 0.12), face);
    const head: Joint = { at: [0.8, 1.5, 0], axis: [0, 0, 0.2], raise: 0.5, speed: 1.7 };
    c.add(b(0.32, [1.12, 1.6, 0], [1.25, 1, 0.86], 9, 7), face, head);
    c.add(b(0.28, [0.95, 1.86, 0], [1, 0.75, 1], 7, 5), wool, head, 'fur', 0.08);
    for (const s of [1, -1]) c.add(b(0.19, [0.96, 1.66, s * 0.36], [0.6, 0.45, 1.3], 6, 4, [s * 0.5, 0, 0]), face, { ...head, axis: [0.35 * s, 0, 0.2], phase: 0.8 });
    eyes(c, 1.32, 1.74, 0.16, 0.11, head);
    c.add(b(0.17, [-1.02, 1.35, 0], [1, 1, 1], 6, 4), wool, { at: [-0.9, 1.35, 0], axis: [0, 0.5, 0], speed: 5 }, 'fur');
  });
}

/** A round pink pig facing +x. */
export function pig(): Critter {
  return once('pig', (c) => {
    const pink = 0xffa9b4;
    c.add(b(0.72, [0, 0.95, 0], [1.35, 0.92, 0.95], 11, 8), pink);
    for (const [x, z] of [[-0.55, 0.32], [0.55, 0.32], [-0.55, -0.32], [0.55, -0.32]] as const) c.add(leg(x, z, 0.5, 0.15), shade(pink, -0.12));
    const head: Joint = { at: [0.75, 1.1, 0], axis: [0, 0, 0.18], raise: 0.4, speed: 2.1 };
    c.add(b(0.45, [1.02, 1.15, 0], [0.95, 1, 0.98], 10, 7), pink, head);
    c.add(place(new THREE.CylinderGeometry(0.2, 0.22, 0.2, 9), { at: [1.5, 1.08, 0], rot: [0, 0, Math.PI / 2] }), 0xff8b9a, head);
    for (const s of [1, -1]) {
      c.add(b(0.05, [1.61, 1.1, s * 0.08], [0.5, 1.2, 1], 5, 4), 0x9a4a5a, head, 'plain', 0);
      c.add(place(cone(0.17, 0.34, 5), { at: [1.0, 1.5, s * 0.27], rot: [s * 0.55, 0, -0.5] }), 0xff8b9a, { ...head, axis: [0.2 * s, 0, 0.18] });
    }
    eyes(c, 1.36, 1.32, 0.18, 0.1, head);
    c.add(place(new THREE.TorusGeometry(0.12, 0.04, 4, 9), { at: [-1.02, 1.12, 0] }), pink, { at: [-0.95, 1.1, 0], axis: [0, 0.6, 0], speed: 6 });
  });
}

/** A hen (or, with `kind` 1, a duck) facing +x. */
export function bird(kind: number): Critter {
  return once(`bird${kind}`, (c) => {
    const coat = [0xfff3e0, 0xffffff, 0xc7692f][kind % 3]!;
    const duck = kind % 3 === 1;
    c.add(b(0.38, [0, 0.52, 0], [1.25, 0.95, 0.9], 9, 7), coat, null, 'fur');
    c.add(place(cone(0.24, 0.5, 5), { at: [-0.45, 0.62, 0], rot: [0, 0, 0.9] }), shade(coat, -0.08));
    const head: Joint = { at: [0.3, 0.7, 0], axis: [0, 0, 0.32], raise: 0.2, speed: duck ? 1.6 : 4.2 };
    c.add(b(0.22, [0.42, 1.0, 0], [1, 1.1, 1], 8, 6), duck ? 0x2f9a5a : coat, head);
    c.add(place(post(0.12, 0.2, 0.36, 6), { at: [0.36, 0.66, 0] }), duck ? 0x2f9a5a : coat, head);
    c.add(place(cone(0.1, 0.26, 5), { at: [0.58, 0.98, 0], rot: [0, 0, -Math.PI / 2], scale: duck ? [0.6, 1.2, 1.5] : [1, 1, 1] }), 0xffa21f, head);
    if (!duck) for (const [x, y] of [[0.36, 1.24], [0.46, 1.26]] as const) c.add(b(0.08, [x, y, 0], [1, 1.2, 0.7], 5, 4), 0xf0343c, head);
    eyes(c, 0.55, 1.06, 0.13, 0.06, head);
    for (const s of [1, -1]) {
      c.add(b(0.26, [-0.05, 0.6, s * 0.32], [1.2, 0.7, 0.4], 7, 5), shade(coat, -0.1), { at: [0.05, 0.75, s * 0.28], axis: [0.16 * s, 0, 0], raise: -0.9, speed: 9 });
      c.add(place(post(0.03, 0.03, 0.24, 4), { at: [0.02, 0, s * 0.13] }), 0xffa21f);
    }
  });
}

/** A dog facing +x, sitting up, tail thumping. */
export function dog(kind: number): Critter {
  return once(`dog${kind}`, (c) => {
    const coat = [0xd98a3d, 0xfff3e0, 0x5a4a5e][kind % 3]!;
    const ear = [0x8a4a24, 0x4a3f56, 0x2f2840][kind % 3]!;
    c.add(b(0.42, [0, 0.62, 0], [1.05, 1.3, 0.9], 9, 7, [0, 0, -0.35]), coat, null, 'fur');
    c.add(b(0.36, [-0.3, 0.34, 0], [1.2, 0.9, 1.2], 8, 6), coat, null, 'fur');
    c.add(b(0.24, [0.2, 0.68, 0], [0.9, 1.4, 0.8], 7, 6), 0xfff6e8);
    for (const s of [1, -1]) c.add(leg(0.3, s * 0.18, 0.6, 0.1), coat);
    const head: Joint = { at: [0.2, 1.1, 0], axis: [0, 0, 0.14], raise: 0.5, speed: 2 };
    c.add(b(0.33, [0.3, 1.34, 0], [1.05, 1, 0.98], 10, 7), coat, head);
    c.add(b(0.19, [0.62, 1.24, 0], [1.2, 0.8, 0.95], 8, 6), 0xfff6e8, head);
    c.add(b(0.08, [0.82, 1.31, 0], [0.8, 0.8, 1.2], 6, 4), INK, head, 'plain', 0);
    c.add(b(0.09, [0.72, 1.08, 0], [1.1, 0.5, 0.9], 6, 4), 0xff7a86, head);
    for (const s of [1, -1]) c.add(b(0.17, [0.18, 1.32, s * 0.34], [0.7, 1.5, 0.45], 7, 5), ear, { ...head, axis: [0.25 * s, 0, 0.14], raise: -0.7, speed: 3 });
    eyes(c, 0.52, 1.46, 0.13, 0.08, head);
    c.add(place(post(0.05, 0.1, 0.55, 5), { at: [-0.62, 0.36, 0], rot: [0, 0, 0.8] }), coat, { at: [-0.6, 0.4, 0], axis: [0.6, 0.4, 0], speed: 8 });
  });
}

/** A camel with two humps and a very superior look, facing +x. */
export function camel(kind: number): Critter {
  return once(`camel${kind}`, (c) => {
    const coat = kind % 2 ? 0xe0a35a : 0xd08a44;
    c.add(b(0.9, [0, 2.25, 0], [1.45, 0.78, 0.85], 11, 8), coat, null, 'fur');
    for (const x of [-0.5, 0.48]) c.add(b(0.48, [x, 2.95, 0], [0.9, 1.15, 0.85], 9, 7), shade(coat, -0.06), null, 'fur');
    for (const [x, z] of [[-0.85, 0.4], [0.85, 0.4], [-0.85, -0.4], [0.85, -0.4]] as const) {
      c.add(leg(x, z, 1.85, 0.16), coat);
      c.add(b(0.23, [x + 0.06, 0.12, z], [1.2, 0.6, 1], 7, 5), shade(coat, -0.2));
      c.add(b(0.21, [x, 0.98, z], [1, 1, 1], 7, 5), shade(coat, -0.08));
    }
    const neck: Joint = { at: [1.0, 2.2, 0], axis: [0, 0, 0.12], raise: 0.12, speed: 1.1 };
    c.add(place(post(0.22, 0.34, 1.9, 8), { at: [1.0, 2.1, 0], rot: [0, 0, -0.55] }), coat, neck, 'fur');
    c.add(b(0.36, [2.12, 3.78, 0], [1.35, 0.9, 0.85], 9, 7), coat, neck);
    c.add(b(0.24, [2.52, 3.64, 0], [1, 0.85, 1.05], 8, 6), 0xf3d0a0, neck);
    c.add(b(0.2, [1.95, 4.1, 0], [1, 0.8, 1], 7, 5), shade(coat, -0.25), neck, 'fur');
    for (const s of [1, -1]) c.add(b(0.12, [1.85, 4.02, s * 0.28], [0.7, 1.3, 0.5], 6, 5), coat, { ...neck, axis: [0.4 * s, 0, 0.12], speed: 3 });
    eyes(c, 2.35, 3.98, 0.19, 0.12, neck);
    for (const s of [1, -1]) c.add(b(0.14, [2.36, 4.08, s * 0.19], [0.8, 0.5, 1], 6, 4), coat, neck);
    // A striped blanket with tassels.
    c.add(b(0.72, [0, 2.5, 0], [0.62, 0.86, 1.12], 10, 6), 0xf0343c, null, 'cloth');
    c.add(b(0.73, [0, 2.48, 0], [0.32, 0.88, 1.14], 10, 6), 0xffc533, null, 'cloth');
    c.add(place(post(0.05, 0.09, 0.8, 5), { at: [-1.35, 1.7, 0], rot: [0, 0, 0.2] }), coat, { at: [-1.25, 2.4, 0], axis: [0.4, 0, 0], speed: 2.2 });
  });
}

/** A mountain goat with curved horns, facing +x. */
export function goat(): Critter {
  return once('goat', (c) => {
    const coat = 0xf0e6e0;
    c.add(b(0.62, [0, 1.35, 0], [1.35, 0.95, 0.85], 10, 7), coat, null, 'fur');
    for (const [x, z] of [[-0.55, 0.3], [0.55, 0.3], [-0.55, -0.3], [0.55, -0.3]] as const) {
      c.add(leg(x, z, 1, 0.13), coat, null, 'fur');
      c.add(place(post(0.12, 0.15, 0.18, 6), { at: [x, 0, z] }), INK);
    }
    const head: Joint = { at: [0.7, 1.7, 0], axis: [0, 0, 0.16], raise: 0.35, speed: 1.6 };
    c.add(place(post(0.2, 0.28, 0.7, 7), { at: [0.6, 1.5, 0], rot: [0, 0, -0.6] }), coat, head, 'fur');
    c.add(b(0.28, [1.12, 2.18, 0], [1.35, 0.95, 0.85], 9, 7), coat, head);
    c.add(place(cone(0.1, 0.36, 5), { at: [1.3, 1.98, 0], rot: [Math.PI, 0, 0] }), 0xfffaf4, head);
    for (const s of [1, -1]) {
      c.add(place(new THREE.TorusGeometry(0.42, 0.07, 5, 9, 2.4), { at: [0.72, 2.3, s * 0.14], rot: [0, s * 0.25, 0.2] }), 0x8a6a4e, head, 'bark');
      c.add(b(0.13, [0.95, 2.2, s * 0.3], [0.6, 0.5, 1.4], 6, 4), coat, head);
    }
    eyes(c, 1.32, 2.3, 0.14, 0.09, head);
    c.add(b(0.12, [-0.88, 1.62, 0], [1, 1.4, 0.8], 6, 4), coat, { at: [-0.8, 1.5, 0], axis: [0.5, 0, 0], speed: 6 }, 'fur');
  });
}

/** A seal facing +x, clapping. */
export function seal(): Critter {
  return once('seal', (c) => {
    const coat = 0x6f7fa6;
    c.add(b(0.6, [-0.3, 0.45, 0], [1.9, 0.75, 0.95], 11, 7), coat);
    c.add(b(0.5, [0.55, 0.85, 0], [0.9, 1.35, 0.85], 9, 7, [0, 0, -0.35]), coat);
    c.add(b(0.36, [0.72, 0.8, 0], [0.75, 1.5, 0.85], 8, 6, [0, 0, -0.35]), 0xd9e4f2);
    const head: Joint = { at: [0.8, 1.3, 0], axis: [0, 0, 0.2], raise: 0.3, speed: 2.2 };
    c.add(b(0.36, [0.98, 1.62, 0], [1.05, 0.95, 0.95], 9, 7), coat, head);
    c.add(b(0.19, [1.3, 1.52, 0], [0.9, 0.7, 1.3], 7, 5), 0xd9e4f2, head);
    c.add(b(0.07, [1.46, 1.6, 0], [0.8, 0.8, 1.2], 5, 4), INK, head, 'plain', 0);
    eyes(c, 1.2, 1.76, 0.17, 0.1, head);
    for (const s of [1, -1]) c.add(b(0.3, [0.45, 0.42, s * 0.55], [0.6, 0.25, 1.25], 7, 5, [s * -0.3, 0, 0]), shade(coat, -0.12), { at: [0.45, 0.55, s * 0.35], axis: [0.35 * s, 0, 0], raise: -0.5, speed: 6 });
    for (const s of [1, -1]) c.add(b(0.26, [-1.45, 0.3, s * 0.2], [1.3, 0.3, 0.7], 6, 4, [0, s * 0.5, 0]), shade(coat, -0.12));
  });
}

/** A flying bird seen from anywhere: wings beat, faces +x. `kind` 0 gull, 1 bluebird, 2 vulture. */
export function flyer(kind: number): Critter {
  return once(`flyer${kind}`, (c) => {
    const coat = [0xffffff, 0x4aa0f0, 0x8a5a44][kind % 3]!;
    const tip = [0x5a6278, 0x2f6fd0, 0x4a3228][kind % 3]!;
    c.add(b(0.3, [0, 0, 0], [2, 0.8, 0.85], 8, 6), coat);
    if (kind === 1) c.add(b(0.26, [0.12, -0.08, 0], [1.7, 0.7, 0.8], 7, 5), 0xfff3dd);
    c.add(b(0.2, [0.62, 0.12, 0], [1.1, 1, 0.95], 7, 5), kind === 2 ? 0xe58a76 : coat);
    c.add(place(cone(0.08, 0.3, 5), { at: [0.8, 0.1, 0], rot: [0, 0, -Math.PI / 2] }), 0xffa21f);
    c.add(plate([[-0.5, -0.05], [-1.15, -0.28], [-1.15, 0.28], [-0.5, 0.05]], 0.06, 0).rotateX(Math.PI / 2), tip);
    for (const s of [1, -1]) {
      const inner: [number, number][] = [[0.25, 0], [0.32, 1.1], [-0.2, 1.1], [-0.35, 0]];
      const outer: [number, number][] = [[0.32, 1.1], [0.02, 2.15], [-0.25, 2.0], [-0.2, 1.1]];
      const j: Joint = { at: [0, 0.08, s * 0.12], axis: [0.55 * s, 0, 0], speed: kind === 2 ? 2.2 : 7 };
      const wing = (o: [number, number][]): THREE.BufferGeometry => plate(o.map(([x, z]) => [x, z * -s] as [number, number]), 0.07, 0).rotateX(Math.PI / 2).translate(0, 0.08, s * 0.1);
      c.add(wing(inner), coat, j);
      c.add(wing(outer), tip, j);
    }
  });
}

const SKIN = [0xffd2ac, 0xf0b184, 0xc98454, 0x8f5636, 0x6a3f2c];
const HAIR = [0x4a2f24, 0x2a2230, 0xe0a23a, 0xc0512a, 0x8f8a98];
const TOPS = [0xf0343c, 0xffc533, 0x2f8fe8, 0x3cbc5a, 0xff7ab0, 0x8a5ae0, 0xff8a2a, 0xffffff];
const LEGS = [0x3a5a9a, 0x5a4a3e, 0x2f3a5a, 0xc9a66a, 0x7a3f5e];

export type Pose = 'wave' | 'cheer' | 'sit' | 'point' | 'camera';

/**
 * A person, about 2.3 m (everyone here is a bit of a cartoon), facing +z. Forty kinds: skin,
 * hair, hat and clothes follow from `kind`. Arms wave; when the rocket passes both go up.
 */
export function person(kind: number, pose: Pose = 'wave', outfit: 'summer' | 'winter' | 'crew' | 'robe' = 'summer'): Critter {
  return once(`person${kind}${pose}${outfit}`, (c) => {
    const skin = SKIN[(kind * 7 + 2) % SKIN.length]!;
    const hair = HAIR[(kind * 3 + 1) % HAIR.length]!;
    const top = outfit === 'crew' ? 0xff8a2a : TOPS[(kind * 5 + 3) % TOPS.length]!;
    const legs = outfit === 'crew' ? 0x3a4a7a : LEGS[(kind * 2 + 1) % LEGS.length]!;
    const sit = pose === 'sit';
    const y0 = sit ? -0.45 : 0;
    const Y = (y: number): number => y + y0;
    if (outfit === 'robe') {
      c.add(place(post(0.3, 0.52, 1.5, 9), { at: [0, Y(0), 0] }), mix(top, 0xfff3dd, 0.55), null, 'cloth');
    } else if (sit) {
      for (const s of [1, -1]) {
        c.add(place(post(0.13, 0.14, 0.6, 6), { at: [s * 0.16, 0.24, 0.02], rot: [Math.PI / 2, 0, 0] }), legs);
        c.add(b(0.15, [s * 0.16, 0.2, 0.68], [0.9, 1.1, 1.1], 7, 5), 0xfff3dd);
      }
    } else {
      for (const s of [1, -1]) {
        c.add(place(post(0.14, 0.13, 0.72, 6), { at: [s * 0.17, 0.08, 0] }), legs);
        c.add(b(0.17, [s * 0.18, 0.1, 0.07], [0.9, 0.62, 1.35], 7, 5), outfit === 'winter' ? 0xf0343c : 0x4a3a44);
      }
    }
    if (outfit !== 'robe') c.add(place(roundedBox(0.72, 0.78, 0.46, 0.24, 1), { at: [0, Y(1.08), 0] }), top, null, 'cloth');
    if (outfit === 'crew') c.add(place(roundedBox(0.74, 0.12, 0.48, 0.05, 1), { at: [0, Y(1.05), 0] }), 0xfff2a0);
    if (outfit === 'winter') c.add(place(new THREE.TorusGeometry(0.24, 0.1, 4, 8), { at: [0, Y(1.5), 0], rot: [Math.PI / 2, 0, 0] }), TOPS[(kind * 3) % 8]!);
    // Arms: hang on the shoulders; the right one waves, both fly up for the rocket.
    for (const s of [1, -1]) {
      const waves = pose === 'cheer' || (pose === 'wave' && s === 1);
      const up = pose === 'camera' ? 1.9 : waves ? 2.35 : pose === 'point' && s === 1 ? 1.9 : 0.35;
      const j: Joint = { at: [s * 0.36, Y(1.36), 0], axis: [0, 0, s * (waves ? 0.32 : 0.06)], raise: waves ? 0.25 : pose === 'camera' ? 0 : 2.1, speed: waves ? 5.5 : 1.6, phase: s };
      const arm = place(post(0.1, 0.12, 0.62, 6), { at: [0, 0, 0] });
      const hand = place(ball(0.13, 7, 5), { at: [0, 0.68, 0] });
      const turn: [number, number, number] = pose === 'camera' ? [1.25, 0, s * -0.55] : [0.1, 0, s * -(Math.PI - up)];
      c.add(place(arm, { rot: turn, at: [s * 0.36, Y(1.36), 0] }), top, j, 'cloth');
      c.add(place(hand, { rot: turn, at: [s * 0.36, Y(1.36), 0] }), outfit === 'winter' ? 0xffc533 : skin, j);
    }
    if (pose === 'camera') {
      c.add(place(roundedBox(0.34, 0.24, 0.2, 0.04, 1), { at: [0, Y(1.72), 0.62] }), 0x3a3f5a);
      c.add(place(new THREE.CylinderGeometry(0.09, 0.1, 0.16, 8), { at: [0, Y(1.72), 0.78], rot: [Math.PI / 2, 0, 0] }), 0x8fe6ff);
    }
    const head: Joint = { at: [0, Y(1.5), 0], axis: [0.1, 0, 0.1], raise: -0.3, speed: 1.5, phase: kind };
    c.add(b(0.37, [0, Y(1.84), 0], [1, 1.02, 0.96], 11, 8), skin, head);
    c.add(b(0.07, [0, Y(1.8), 0.36], [1, 0.9, 1], 6, 4), shade(skin, -0.12), head);
    for (const s of [1, -1]) c.add(b(0.055, [s * 0.14, Y(1.9), 0.33], [0.9, 1.35, 0.6], 6, 4), INK, head, 'plain', 0);
    c.add(b(0.1, [0, Y(1.67), 0.31], [1.2, 0.6, 0.6], 7, 4), 0xb8323e, head, 'plain', 0);
    const hat = outfit === 'crew' ? 9 : outfit === 'winter' ? 8 : outfit === 'robe' ? 7 : kind % 6;
    if (hat === 0) {
      // A straw hat.
      c.add(place(new THREE.CylinderGeometry(0.62, 0.66, 0.07, 10), { at: [0, Y(2.06), 0] }), 0xffd77a, head, 'hay');
      c.add(place(post(0.28, 0.36, 0.28, 8), { at: [0, Y(2.06), 0] }), 0xffd77a, head, 'hay');
      c.add(place(post(0.36, 0.37, 0.09, 8), { at: [0, Y(2.08), 0] }), top, head);
    } else if (hat === 1) {
      // A cap.
      c.add(b(0.4, [0, Y(1.96), -0.01], [1, 0.82, 1], 10, 6), TOPS[(kind + 2) % 8]!, head);
      c.add(b(0.26, [0, Y(2.0), 0.4], [1.1, 0.22, 1], 8, 4), TOPS[(kind + 2) % 8]!, head);
    } else if (hat === 7) {
      c.add(b(0.44, [0, Y(2.02), -0.02], [1, 0.72, 1], 10, 6), 0xffffff, head, 'cloth');
      c.add(place(new THREE.TorusGeometry(0.36, 0.09, 4, 9), { at: [0, Y(2.0), 0], rot: [Math.PI / 2, 0, 0] }), top, head);
      c.add(b(0.4, [0, Y(1.6), -0.2], [1, 1.1, 0.6], 8, 6), 0xffffff, head, 'cloth');
    } else if (hat === 8) {
      c.add(b(0.41, [0, Y(1.98), -0.02], [1, 0.86, 1], 10, 6), TOPS[(kind * 3) % 8]!, head, 'fur');
      c.add(b(0.14, [0, Y(2.4), 0], [1, 1, 1], 7, 5), 0xffffff, head, 'fur');
    } else if (hat === 9) {
      c.add(b(0.42, [0, Y(1.97), 0], [1, 0.82, 1.05], 11, 6), kind % 2 ? 0xffc533 : 0xffffff, head);
      c.add(place(new THREE.CylinderGeometry(0.48, 0.5, 0.05, 12), { at: [0, Y(1.96), 0.03] }), kind % 2 ? 0xffc533 : 0xffffff, head);
    } else {
      // Hair: a mop, a bun or two bunches.
      c.add(b(0.4, [0, Y(1.96), -0.06], [1.02, 0.9, 1], 10, 6), hair, head, 'fur');
      if (hat === 3) c.add(b(0.17, [0, Y(2.34), -0.1], [1, 1, 1], 7, 5), hair, head, 'fur');
      if (hat === 4) for (const s of [1, -1]) c.add(b(0.16, [s * 0.44, Y(1.86), -0.08], [0.9, 1.3, 0.9], 7, 5), hair, { ...head, axis: [0, 0, 0.3 * s], speed: 4 }, 'fur');
      if (hat === 5) c.add(b(0.34, [0, Y(1.62), -0.22], [1, 1.3, 0.6], 8, 6), hair, head, 'fur');
    }
  });
}

/** A string of pennants along x, `n` metres long, sagging, flapping. */
export function bunting(n: number): Critter {
  return once(`bunting${n}`, (c) => {
    const k = Math.round(n / 1.1);
    const y = (x: number): number => -Math.sin((x / n) * Math.PI) * n * 0.07;
    for (let i = 0; i < k; i++) {
      const x = ((i + 0.5) / k) * n;
      const j: Joint = { at: [x, y(x), 0], axis: [0.4, 0, 0], speed: 3.4, phase: i * 0.7 };
      c.add(plate([[x - 0.4, y(x)], [x + 0.4, y(x)], [x, y(x) - 0.95]], 0.06, 0), [0xf0343c, 0xffc533, 0x2f8fe8, 0xffffff, 0x3cbc5a][i % 5]!, j, 'cloth', 0.02);
    }
    const pts = Array.from({ length: 9 }, (_, i) => new THREE.Vector3((i / 8) * n, y((i / 8) * n), 0));
    c.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.05, 4), 0xfff3dd);
  });
}

/** A flag on a pole, `h` high; the cloth ripples (three stiff strips on joints). */
export function flag(color: Hex, second: Hex, h: number): Critter {
  return once(`flag${color}${second}${h}`, (c) => {
    c.add(place(post(0.1, 0.13, h, 7), { at: [0, 0, 0] }), 0xfff3dd, null, 'planks');
    c.add(b(0.22, [0, h + 0.1, 0], [1, 1, 1], 8, 6), 0xffc533);
    for (let i = 0; i < 4; i++) {
      const x = 0.12 + i * 0.75;
      c.add(block(0.8, 1.9 - i * 0.1, 0.09, [x + 0.38, h - 2.05 + i * 0.05, 0]), i % 2 ? second : color, { at: [0, h - 1, 0], axis: [0, 0.1 + i * 0.09, 0], speed: 3.6, phase: -i * 0.7 }, 'cloth', 0.03);
    }
  });
}

/** A critter as a geometry of its own, for instanced sets that fly or swim (shared: never dispose it). */
export function critterGeometry(c: Critter): THREE.BufferGeometry {
  const l = new Life();
  l.add(c, 0, 0, 0, 0, 0, { joy: 0 });
  return l.build()!.geometry;
}

/** A dolphin along +x, for leaping out of the water. */
export function dolphin(): Critter {
  return once('dolphin', (c) => {
    const back = 0x4d86c4;
    c.add(b(0.6, [0, 0, 0], [2.3, 0.85, 0.8], 12, 8), back);
    c.add(b(0.52, [0.1, -0.14, 0], [2.1, 0.72, 0.76], 11, 7), 0xf4f8ff);
    c.add(b(0.24, [1.38, -0.04, 0], [1.7, 0.6, 0.75], 8, 6), back);
    c.add(place(cone(0.3, 0.75, 5), { at: [-0.1, 0.42, 0], rot: [0, 0, 0.55], scale: [1.2, 1, 0.35] }), back);
    for (const s of [1, -1]) c.add(b(0.3, [0.5, -0.32, s * 0.45], [1, 0.22, 1.1], 6, 4, [s * 0.5, -s * 0.5, 0]), back);
    const tail: Joint = { at: [-1.1, 0, 0], axis: [0, 0, 0.35], speed: 6 };
    c.add(place(cone(0.32, 1.0, 7), { at: [-1.0, 0, 0], rot: [0, 0, Math.PI / 2] }), back, tail);
    for (const s of [1, -1]) c.add(b(0.34, [-1.85, 0, s * 0.3], [0.7, 0.2, 1.2], 6, 4, [0, s * 0.6, 0]), back, tail);
    eyes(c, 1.0, 0.12, 0.4, 0.09, null);
  });
}

/** A big friendly whale: belly grooves, a grin, a spout of water. Faces +x, ~8 m. */
export function whale(): Critter {
  return once('whale', (c) => {
    const back = 0x3f62b8;
    c.add(b(2.1, [0, 0, 0], [1.75, 0.9, 1], 16, 11), back);
    c.add(b(1.98, [0.35, -0.42, 0], [1.6, 0.72, 0.96], 14, 9), 0xe8f0ff);
    for (let i = -3; i <= 3; i++) c.add(b(0.09, [1.7, -1.12 + Math.abs(i) * 0.1, i * 0.34], [16, 0.7, 0.7], 6, 4), 0xb4c6ee);
    const tail: Joint = { at: [-2.8, 0.2, 0], axis: [0, 0, 0.25], speed: 1.6 };
    c.add(place(cone(1.15, 3.2, 9), { at: [-2.6, 0.1, 0], rot: [0, 0, 1.25] }), back, tail);
    for (const s of [1, -1]) c.add(b(1.0, [-5.6, 1.15, s * 1.0], [0.75, 0.22, 1.35], 8, 5, [0, s * 0.55, 0]), back, tail);
    for (const s of [1, -1]) c.add(b(0.95, [0.9, -0.9, s * 1.9], [0.7, 0.2, 1.3], 8, 5, [s * 0.4, -s * 0.4, 0]), back, { at: [0.9, -0.7, s * 1.4], axis: [0.35 * s, 0, 0], speed: 1.8 });
    eyes(c, 2.55, 0.35, 1.5, 0.26, null);
    for (let i = 0; i < 6; i++) c.add(b(0.34 + i * 0.07, [1.0 + (i % 2 ? 0.2 : -0.2) * i * 0.35, 2.0 + i * 0.5, (i % 3 - 1) * 0.2 * i * 0.5], [1, 1, 1], 7, 5), 0xe6f7ff, { at: [1, 2, 0], axis: [0, 0, 0.12], speed: 5, phase: i });
  });
}

/* ───────────── In the snow ───────────── */

/** A copy of `from` with more added to it. */
function onTopOf(key: string, from: () => Critter, more: (c: Critter) => void): Critter {
  return once(key, (c) => {
    const f = from();
    c.pieces.push(...f.pieces);
    c.vertices += f.vertices;
    more(c);
  });
}

/** A skier heading for +x, arms out, poles flying. */
export function skier(kind: number): Critter {
  return onTopOf(`skier${kind}`, () => turned(person(kind, kind % 3 ? 'point' : 'cheer', 'winter'), Math.PI / 2, [0, 0.1, 0]), (c) => {
    const col = [0xf0343c, 0xffc533, 0x2f8fe8, 0x3cbc5a][kind % 4]!;
    for (const s of [1, -1]) {
      c.add(place(roundedBox(2.7, 0.09, 0.22, 0.04, 1), { at: [0.1, 0.07, s * 0.2] }), col);
      c.add(place(roundedBox(0.5, 0.09, 0.22, 0.04, 1), { at: [1.55, 0.2, s * 0.2], rot: [0, 0, 0.6] }), col);
      c.add(place(post(0.03, 0.03, 1.5, 4), { at: [0.15, 0.95, s * 0.75], rot: [s * 0.35, 0, 1.25] }), 0x3a3f5a);
    }
    c.add(b(0.16, [0.36, 2.03, 0], [0.7, 0.6, 1.7], 8, 5), 0x4fc3f0);
  });
}

/** Someone gliding on skates toward +x. */
export function skater(kind: number): Critter {
  return onTopOf(`skater${kind}`, () => turned(person(kind, kind % 2 ? 'wave' : 'point', 'winter'), Math.PI / 2, [0, 0.12, 0]), (c) => {
    for (const s of [1, -1]) c.add(place(roundedBox(0.62, 0.12, 0.07, 0.02, 1), { at: [0.05, 0.07, s * 0.18] }), 0xc9d3e6);
  });
}

/** A wooden sledge with two children on it, racing toward +x. */
export function sledge(kind: number): Critter {
  return once(`sledge${kind}`, (c) => {
    for (const [i, dx] of [[0, 0.35], [1, -0.45]] as const) {
      const p = turned(person(kind + i * 7, 'sit', 'winter'), Math.PI / 2, [dx, 0.35, 0]);
      c.pieces.push(...p.pieces);
      c.vertices += p.vertices;
    }
    for (let i = -1; i <= 1; i++) c.add(place(roundedBox(2.2, 0.1, 0.24, 0.03, 1), { at: [0, 0.45, i * 0.27] }), 0xc98a4e, null, 'planks');
    for (const s of [1, -1]) {
      c.add(place(roundedBox(2.5, 0.09, 0.1, 0.03, 1), { at: [0, 0.06, s * 0.36] }), 0xf0343c);
      c.add(place(new THREE.TorusGeometry(0.28, 0.05, 5, 8, 2.2), { at: [1.22, 0.32, s * 0.36], rot: [0, 0, -1.5] }), 0xf0343c);
      for (const x of [-0.7, 0.7]) c.add(place(post(0.05, 0.05, 0.36, 5), { at: [x, 0.08, s * 0.36] }), 0x8a5a34);
    }
  });
}

/** A penguin facing +x, flapping. */
export function penguin(): Critter {
  return once('penguin', (c) => {
    const coat = 0x343a5e;
    c.add(b(0.46, [0, 0.72, 0], [0.9, 1.4, 0.95], 11, 8), coat);
    c.add(b(0.4, [0.13, 0.66, 0], [0.82, 1.38, 0.86], 10, 7), 0xffffff);
    const head: Joint = { at: [0, 1.25, 0], axis: [0.16, 0, 0], raise: 0, speed: 2.4 };
    c.add(b(0.33, [0.03, 1.5, 0], [1, 0.98, 1], 10, 7), coat, head);
    c.add(b(0.25, [0.16, 1.46, 0], [0.8, 0.9, 0.95], 8, 6), 0xffffff, head);
    c.add(place(cone(0.09, 0.3, 6), { at: [0.46, 1.44, 0], rot: [0, 0, -Math.PI / 2] }), 0xffa21f, head);
    eyes(c, 0.31, 1.58, 0.12, 0.075, head);
    c.add(b(0.36, [0, 1.2, 0], [1.05, 0.28, 1.05], 9, 5), 0xf0343c, null, 'cloth');
    for (const s of [1, -1]) {
      c.add(b(0.34, [-0.02, 0.82, s * 0.45], [0.5, 1.2, 0.26], 7, 5, [s * -0.3, 0, 0]), coat, { at: [0, 1.12, s * 0.38], axis: [0.18 * s, 0, 0], raise: -1.1, speed: 7 });
      c.add(b(0.18, [0.16, 0.06, s * 0.2], [1.5, 0.5, 1], 7, 4), 0xffa21f);
    }
  });
}

/** The yeti: enormous, white, very glad to see you. Faces +z, ~7 m. */
export function yeti(): Critter {
  return once('yeti', (c) => {
    const fur = 0xf2f8ff;
    const skin = 0x8fbdf0;
    for (const [x, y, z, r] of [[0, 2.7, 0, 1.75], [0, 4.0, 0, 1.45], [0.8, 3.3, 0.2, 1.1], [-0.8, 3.3, 0.2, 1.1], [0, 1.8, 0.2, 1.4]] as const) c.add(b(r, [x, y, z], [1, 0.95, 0.85], 12, 8), fur, null, 'fur');
    c.add(b(1.0, [0, 2.7, 1.0], [0.95, 1.1, 0.7], 10, 8), skin);
    for (const s of [1, -1]) {
      c.add(b(0.8, [s * 0.95, 0.8, 0.1], [0.9, 1.2, 0.95], 9, 7), fur, null, 'fur');
      c.add(b(0.62, [s * 1.0, 0.25, 0.5], [1, 0.5, 1.5], 9, 6), skin);
      const j: Joint = { at: [s * 1.4, 4.3, 0], axis: [0, 0, s * 0.4], raise: s * 0.3, speed: 4, phase: s };
      c.add(b(0.62, [s * 2.0, 5.2, 0], [0.9, 1.6, 0.9], 10, 7, [0, 0, s * -0.5]), fur, j, 'fur');
      c.add(b(0.5, [s * 2.6, 6.3, 0], [1, 1.1, 0.6], 9, 6, [0, 0, s * -0.4]), skin, j);
    }
    const head: Joint = { at: [0, 5.0, 0], axis: [0, 0, 0.1], speed: 2 };
    c.add(b(1.15, [0, 5.75, 0.1], [1.05, 1.05, 0.95], 13, 9), fur, head, 'fur');
    c.add(b(0.88, [0, 5.62, 0.5], [1, 0.95, 0.75], 11, 8), skin, head);
    for (const s of [1, -1]) {
      c.add(b(0.25, [s * 0.33, 5.95, 1.05], [0.9, 1.15, 0.6], 8, 6), 0xffffff, head, 'plain', 0);
      c.add(b(0.13, [s * 0.3, 5.92, 1.2], [0.9, 1.15, 0.6], 6, 5), INK, head, 'plain', 0);
      c.add(b(0.24, [s * 0.36, 6.3, 0.95], [1.4, 0.5, 0.7], 7, 5, [0, 0, s * 0.25]), fur, head, 'fur');
      c.add(place(cone(0.13, 0.32, 5), { at: [s * 0.24, 5.32, 1.14] }), 0xffffff, head);
    }
    c.add(b(0.38, [0, 5.22, 1.02], [1.35, 0.7, 0.5], 9, 6), 0x7a2f4a, head, 'plain', 0);
    c.add(b(0.16, [0, 5.66, 1.2], [1.3, 0.8, 0.8], 7, 5), shade(skin, -0.25), head);
    // A little knitted hat it must have found somewhere.
    c.add(b(0.55, [0.25, 6.85, 0.05], [1, 0.8, 1], 10, 6), 0xf0343c, head, 'fur');
    c.add(b(0.2, [0.3, 7.35, 0.05], [1, 1, 1], 7, 5), 0xffffff, head, 'fur');
  });
}

/** A snowman with a carrot nose, a scarf and a hat that never sits straight. Faces +z. */
export function snowman(kind: number): Critter {
  return once(`snowman${kind}`, (c) => {
    c.add(b(0.85, [0, 0.7, 0], [1, 0.95, 1], 12, 8), 0xffffff);
    c.add(b(0.62, [0, 1.75, 0], [1, 0.95, 1], 11, 8), 0xffffff);
    const head: Joint = { at: [0, 2.1, 0], axis: [0, 0, 0.09], raise: 0.15, speed: 1.6 };
    c.add(b(0.44, [0, 2.55, 0], [1, 1, 1], 10, 7), 0xffffff, head);
    c.add(place(cone(0.09, 0.62, 6), { at: [0, 2.53, 0.65], rot: [Math.PI / 2, 0, 0] }), 0xff8a2a, head);
    for (const s of [1, -1]) {
      c.add(b(0.07, [s * 0.17, 2.7, 0.38], [1, 1.2, 0.7], 6, 4), INK, head, 'plain', 0);
      c.add(place(post(0.04, 0.06, 1.0, 5), { at: [s * 0.5, 1.95, 0], rot: [0, 0, s * -0.95] }), 0x7a4a34, { at: [s * 0.5, 1.95, 0], axis: [0, 0, 0.12 * s], raise: 0.5 * s, speed: 3 }, 'bark');
    }
    for (let i = 0; i < 3; i++) c.add(b(0.07, [0, 1.45 + i * 0.27, 0.6 - Math.abs(i - 1) * 0.05], [1, 1, 0.6], 6, 4), INK);
    c.add(place(new THREE.TorusGeometry(0.42, 0.13, 4, 9), { at: [0, 2.17, 0], rot: [Math.PI / 2, 0, 0] }), [0xf0343c, 0x2f8fe8, 0x3cbc5a][kind % 3]!, null, 'cloth');
    c.add(b(0.16, [0.28, 1.85, 0.52], [0.9, 2.2, 0.5], 6, 5, [0, 0, 0.15]), [0xf0343c, 0x2f8fe8, 0x3cbc5a][kind % 3]!, { at: [0.25, 2.15, 0.5], axis: [0.2, 0, 0.1], speed: 3 }, 'cloth');
    if (kind % 2) {
      c.add(place(post(0.36, 0.36, 0.6, 10), { at: [0.05, 2.85, 0], rot: [0, 0, -0.18] }), 0x3a3f6a, head);
      c.add(place(post(0.6, 0.6, 0.08, 12), { at: [0.03, 2.85, 0], rot: [0, 0, -0.18] }), 0x3a3f6a, head);
      c.add(place(post(0.37, 0.37, 0.14, 10), { at: [0.06, 2.92, 0], rot: [0, 0, -0.18] }), 0xffc533, head);
    } else {
      c.add(b(0.4, [0.02, 2.82, -0.02], [1.05, 0.75, 1.05], 10, 6), 0x9b8fb0, head, 'metal');
    }
  });
}

/** Comic smoke from a chimney: a few round puffs that sway. */
export function smoke(kind: number): Critter {
  return once(`smoke${kind}`, (c) => {
    for (let i = 0; i < 5; i++) {
      const r = 0.42 + i * 0.24;
      const y = 0.4 + i * (1.05 + i * 0.09);
      c.add(b(r, [(kind ? 1 : 0.8) * i * i * 0.13, y, 0], [1, 0.92, 1], 9, 7), 0xffffff, { at: [0, -1.5, 0], axis: [0.02, 0, 0.09], speed: 1.3, phase: -i * 0.75 }, 'plain', 0.02);
    }
  });
}

/** An astronaut in a chunky white suit with a mirrored visor, 2.5 m, facing +z. */
export function astronaut(kind: number, pose: Pose = 'wave'): Critter {
  return once(`astronaut${kind % 4}${pose}`, (c) => {
    const trim = [0xff7a4a, 0x2f9fe8, 0xffc533, 0x3cbc7a][kind % 4]!;
    const suit = 0xfffaf2;
    for (const s of [1, -1]) {
      c.add(place(post(0.2, 0.18, 0.75, 7), { at: [s * 0.22, 0.12, 0] }), suit, null, 'cloth');
      c.add(b(0.24, [s * 0.23, 0.14, 0.06], [0.95, 0.65, 1.35], 8, 6), trim);
    }
    c.add(place(roundedBox(0.95, 0.95, 0.66, 0.3, 1), { at: [0, 1.2, 0] }), suit, null, 'cloth');
    c.add(place(roundedBox(0.97, 0.13, 0.68, 0.05, 1), { at: [0, 0.92, 0] }), trim);
    c.add(place(roundedBox(0.44, 0.3, 0.12, 0.05, 1), { at: [0, 1.3, 0.34] }), 0x4a5694);
    c.add(b(0.06, [-0.1, 1.34, 0.42], [1, 1, 1], 5, 3), 0xff5a4a);
    c.add(b(0.06, [0.1, 1.34, 0.42], [1, 1, 1], 5, 3), 0x5fe0a0);
    c.add(place(roundedBox(0.8, 1.0, 0.36, 0.14, 1), { at: [0, 1.35, -0.46] }), 0xd8def4, null, 'metal');
    for (const s of [1, -1]) {
      const waves = pose === 'cheer' || (pose === 'wave' && s === 1);
      const j: Joint = { at: [s * 0.48, 1.55, 0], axis: [0, 0, s * (waves ? 0.3 : 0.06)], raise: waves ? 0.25 : 2.0, speed: waves ? 4 : 1.4, phase: s };
      const turn: [number, number, number] = [0.1, 0, s * -(Math.PI - (waves ? 2.3 : 0.4))];
      c.add(place(post(0.15, 0.18, 0.66, 7), { rot: turn, at: [s * 0.48, 1.55, 0] }), suit, j, 'cloth');
      c.add(place(ball(0.18, 7, 5).translate(0, 0.74, 0), { rot: turn, at: [s * 0.48, 1.55, 0] }), trim, j);
    }
    const head: Joint = { at: [0, 1.65, 0], axis: [0.06, 0, 0.09], raise: -0.35, speed: 1.3, phase: kind };
    c.add(b(0.52, [0, 2.08, 0], [1, 1, 0.98], 14, 11), suit, head);
    c.add(b(0.42, [0, 2.08, 0.17], [1, 0.86, 0.95], 13, 10), 0xffb74a, head, 'metal', 0.35);
    c.add(b(0.1, [-0.16, 2.2, 0.53], [1.3, 0.8, 0.4], 6, 4), 0xfff6d8, head, 'plain', 0);
    c.add(place(new THREE.TorusGeometry(0.4, 0.08, 5, 14), { at: [0, 1.68, 0], rot: [Math.PI / 2, 0, 0] }), trim, head);
  });
}
