/**
 * Assembling a kit A chunk: ground, water, one merged mesh of props, soft blob shadows (one
 * mesh), and a few instanced sets of things that move (sails, boats, buoys). Knows what the chunk
 * owns, so dispose() frees exactly that and nothing shared.
 */
import * as THREE from 'three';
import type { ChunkSpec, FrameInfo } from '../../contracts';
import { addLight, glow, softDotTexture, toon, water, weld } from '../../style';
import { Batch } from './batch';
import { makeField, type Field } from './field';
import { Life } from './life';
import { buildGround } from './terrain';

let haloMat: THREE.SpriteMaterial | null = null;
/** One shared halo material (tinted by the sprite's own colour is not possible, so keep one warm tone). */
export function haloMaterial(color: number): THREE.SpriteMaterial {
  haloMat ??= addLight(new THREE.SpriteMaterial({ map: softDotTexture(), color, transparent: true, opacity: 0.85, depthWrite: false, fog: false, toneMapped: false }));
  return haloMat;
}

/** Something instanced that moves each frame. */
export interface Mover {
  x: number;
  y: number;
  z: number;
  rotY: number;
  scale: number;
  phase: number;
  /**
   * 'bob' (boats, buoys), 'spin' (windmill sails around z), 'roll' (tumbleweed), 'drive' (tractors:
   * there and back along x), 'fly' (birds in a wide circle), 'leap' (dolphins), 'float' (balloons),
   * 'path' (skiers, skaters, trucks: along `path`, nose first).
   */
  kind: 'bob' | 'spin' | 'roll' | 'drive' | 'fly' | 'leap' | 'float' | 'path';
  speed: number;
  /** For 'roll' and 'drive': how far it travels before looping; for 'fly': the circle's radius. */
  range?: number;
  /** For 'path': points x, y, z in even steps. `speed` is in rounds per second. */
  path?: Float32Array;
  /** For 'path': the end does not meet the start (it slips out of sight there and starts over). */
  open?: boolean;
}

export interface MoverSet {
  mesh: THREE.InstancedMesh;
  items: Mover[];
}

interface ChunkData {
  owned: THREE.BufferGeometry[];
  sets: MoverSet[];
  pulses: THREE.Sprite[];
}

const m4 = new THREE.Matrix4();
const q4 = new THREE.Quaternion();
const e4 = new THREE.Euler();
const p4 = new THREE.Vector3();
const s4 = new THREE.Vector3();

export class ChunkBuilder {
  readonly field: Field;
  readonly props: Batch;
  readonly group = new THREE.Group();
  readonly density: number;
  /** Animals and people of this chunk. */
  readonly life = new Life();
  private data: ChunkData = { owned: [], sets: [], pulses: [] };
  constructor(readonly spec: ChunkSpec) {
    this.field = makeField(spec.world, spec.x0, spec.x1);
    this.props = new Batch(spec.world);
    this.density = spec.quality.density;
  }

  /** Builds ground and water. */
  ground(): void {
    const g = buildGround(this.field, this.spec.x0, this.spec.x1);
    this.own(g.ground);
    const mesh = new THREE.Mesh(weld(g.ground), toon({ rim: 0.35, land: true }));
    mesh.name = 'ground';
    mesh.renderOrder = 1; // After what stands on it.
    this.group.add(mesh);
    if (g.water) {
      this.own(g.water);
      const w = new THREE.Mesh(weld(g.water), water());
      w.name = 'water';
      w.renderOrder = 2;
      this.group.add(w);
    }
  }

  own(g: THREE.BufferGeometry): THREE.BufferGeometry {
    this.data.owned.push(g);
    return g;
  }

  /** Count scaled by the quality's density. */
  n(count: number): number {
    return Math.round(count * this.density);
  }

  set(geo: THREE.BufferGeometry, items: Mover[], alive = false): void {
    if (items.length === 0) return;
    const set = moverSet(geo, items, alive);
    this.data.sets.push(set);
    this.group.add(set.mesh);
  }

  /** A glowing lamp with a halo that breathes. */
  lamp(at: readonly [number, number, number], color: number, size: number, geo: THREE.BufferGeometry): void {
    const m = new THREE.Mesh(geo, glow(color, 1.5));
    m.position.set(...at);
    this.group.add(m);
    const s = new THREE.Sprite(haloMaterial(color));
    s.position.set(at[0], at[1], at[2] + 0.5);
    s.scale.setScalar(size);
    s.renderOrder = 5;
    s.userData.base = size;
    this.data.pulses.push(s);
    this.group.add(s);
  }

  finish(): THREE.Group {
    const geo = this.props.build();
    if (geo) {
      this.own(geo);
      const mesh = new THREE.Mesh(weld(geo), toon());
      mesh.name = 'props';
      mesh.userData.casts = true;
      this.group.add(mesh);
    }
    const crowd = this.life.build(0, this.spec.quality.level === 'low');
    if (crowd) {
      this.own(crowd.geometry);
      crowd.userData.casts = true;
      this.group.add(crowd);
    }
    this.group.userData.kitA = this.data;
    return this.group;
  }
}

/** A sphere that holds everything in the set wherever it goes, so a set out of sight costs nothing. */
function reach(geo: THREE.BufferGeometry, items: Mover[]): THREE.Sphere {
  geo.computeBoundingSphere();
  const own = geo.boundingSphere!.center.length() + geo.boundingSphere!.radius;
  const box = new THREE.Box3();
  const p = new THREE.Vector3();
  for (const it of items) {
    const r = own * it.scale + 14;
    const add = (x: number, y: number, z: number): void => {
      box.expandByPoint(p.set(x - r, y - r, z - r));
      box.expandByPoint(p.set(x + r, y + r, z + r));
    };
    if (it.path) for (let i = 0; i < it.path.length; i += 3) add(it.path[i]!, it.path[i + 1]!, it.path[i + 2]!);
    else {
      const range = it.range ?? 60;
      add(it.x, it.y, it.z);
      if (it.kind === 'roll' || it.kind === 'drive') add(it.x + range, it.y, it.z);
      if (it.kind === 'fly') for (const d of [-range, range]) add(it.x + d, it.y, it.z + d * 0.6);
    }
  }
  return box.getBoundingSphere(new THREE.Sphere());
}

/** An instanced mesh of things that move, placed for time 0. */
export function moverSet(geo: THREE.BufferGeometry, items: Mover[], alive = false): MoverSet {
  const mesh = new THREE.InstancedMesh(geo, alive ? toon({ life: true }) : toon(), items.length);
  mesh.boundingSphere = reach(geo, items);
  const set = { mesh, items };
  placeSet(set, 0);
  return set;
}

export function placeSet(set: MoverSet, time: number): void {
  const { mesh, items } = set;
  for (let i = 0; i < items.length; i++) {
    const it = items[i]!;
    const t = time * it.speed + it.phase;
    let x = it.x;
    let y = it.y;
    if (it.kind === 'bob') {
      y += Math.sin(t) * 0.35;
      e4.set(Math.sin(t * 0.8) * 0.06, it.rotY, Math.sin(t * 0.63 + 1) * 0.08, 'YXZ');
    } else if (it.kind === 'path') {
      const path = it.path!;
      const n = path.length / 3;
      const u = (((time * it.speed + it.phase) % 1) + 1) % 1;
      const f = u * (it.open ? n - 1 : n);
      const i0 = Math.min(Math.floor(f), n - 1);
      const i1 = it.open ? Math.min(i0 + 1, n - 1) : (i0 + 1) % n;
      const k = f - i0;
      const back = i1 === i0 ? i0 - 1 : i0;
      const px = path[i0 * 3]! + (path[i1 * 3]! - path[i0 * 3]!) * k;
      const py = path[i0 * 3 + 1]! + (path[i1 * 3 + 1]! - path[i0 * 3 + 1]!) * k;
      const pz = path[i0 * 3 + 2]! + (path[i1 * 3 + 2]! - path[i0 * 3 + 2]!) * k;
      const i2 = it.open ? Math.min(i1 + 1, n - 1) : (i1 + 1) % n;
      // Head for a point a little farther on, so that it steers through the bends.
      const ax = path[i1 * 3]! + (path[i2 * 3]! - path[i1 * 3]!) * k - path[back * 3]! - (path[i1 * 3]! - path[back * 3]!) * k;
      const ay = path[i1 * 3 + 1]! + (path[i2 * 3 + 1]! - path[i1 * 3 + 1]!) * k - path[back * 3 + 1]! - (path[i1 * 3 + 1]! - path[back * 3 + 1]!) * k;
      const az = path[i1 * 3 + 2]! + (path[i2 * 3 + 2]! - path[i1 * 3 + 2]!) * k - path[back * 3 + 2]! - (path[i1 * 3 + 2]! - path[back * 3 + 2]!) * k;
      const lean = Math.sin(t * 40) * 0.05;
      e4.set(lean, Math.atan2(-az, ax), Math.atan2(ay, Math.hypot(ax, az)), 'YXZ');
      q4.setFromEuler(e4);
      p4.set(px, py, pz);
      s4.setScalar(it.scale * (it.open ? Math.min(1, Math.min(u, 1 - u) * 40) : 1) + 0.0001);
      mesh.setMatrixAt(i, m4.compose(p4, q4, s4));
      continue;
    } else if (it.kind === 'spin') {
      e4.set(0, it.rotY, -t, 'YXZ');
    } else if (it.kind === 'drive') {
      // There and back, turning round at the ends.
      const range = it.range ?? 60;
      const w = (((t * 2) % (range * 2)) + range * 2) % (range * 2);
      const back = w > range;
      const d = back ? range * 2 - w : w;
      const turn = Math.min(1, Math.min(d, range - d) / 5);
      x += d;
      y += Math.abs(Math.sin(t * 9)) * 0.06;
      e4.set(0, (back ? Math.PI : 0) + (1 - turn) * (back === d < range / 2 ? 1 : -1) * 1.2 * (d < range / 2 ? -1 : 1), Math.sin(t * 7) * 0.02, 'YXZ');
    } else if (it.kind === 'fly') {
      const r = it.range ?? 30;
      const a = t * 0.35;
      x += Math.cos(a) * r;
      y += Math.sin(t * 0.7) * 3;
      e4.set(0.35, -a - Math.PI / 2, Math.sin(t * 0.7 + 1.5) * 0.15, 'YXZ');
      q4.setFromEuler(e4);
      p4.set(x, y, it.z + Math.sin(a) * r * 0.6);
      s4.setScalar(it.scale);
      mesh.setMatrixAt(i, m4.compose(p4, q4, s4));
      continue;
    } else if (it.kind === 'leap') {
      // Out of the water in an arc, then a while out of sight.
      const cycle = ((t % 5) + 5) % 5;
      const u = cycle / 1.7;
      x += Math.min(u, 1) * 9 * it.scale;
      y += u < 1 ? Math.sin(u * Math.PI) * 4.2 * it.scale - 1.2 * it.scale : -9;
      e4.set(0, 0, u < 1 ? Math.cos(u * Math.PI) * 1.05 : 0, 'YXZ');
    } else if (it.kind === 'float') {
      x += Math.sin(t * 0.21) * 7;
      y += Math.sin(t * 0.5) * 2.4;
      e4.set(Math.sin(t * 0.4) * 0.03, it.rotY, Math.sin(t * 0.33) * 0.04, 'YXZ');
    } else {
      const range = it.range ?? 60;
      const d = ((t * 3) % range + range) % range;
      x += d;
      y += Math.abs(Math.sin(t * 2.2)) * 0.9;
      e4.set(0, it.rotY, -d / it.scale, 'YXZ');
    }
    q4.setFromEuler(e4);
    p4.set(x, y, it.z);
    s4.setScalar(it.scale);
    mesh.setMatrixAt(i, m4.compose(p4, q4, s4));
  }
  mesh.instanceMatrix.needsUpdate = true;
}

export function updateChunk(chunk: THREE.Object3D, frame: FrameInfo): void {
  const data = chunk.userData.kitA as ChunkData | undefined;
  if (!data || frame.reduceMotion) return;
  for (const set of data.sets) placeSet(set, frame.time);
  for (let i = 0; i < data.pulses.length; i++) {
    const s = data.pulses[i]!;
    s.scale.setScalar((s.userData.base as number) * (0.85 + 0.15 * Math.sin(frame.time * 2.1 + i)));
  }
}

export function disposeChunk(chunk: THREE.Object3D): void {
  const data = chunk.userData.kitA as ChunkData | undefined;
  if (!data) return;
  for (const g of data.owned) g.dispose();
  for (const s of data.sets) s.mesh.dispose();
  data.owned.length = 0;
  data.sets.length = 0;
  data.pulses.length = 0;
}
