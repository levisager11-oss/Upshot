/**
 * Assembling a kit A chunk: ground, water, one merged mesh of props, soft blob shadows (one
 * mesh), and a few instanced sets of things that move (sails, boats, buoys). Knows what the chunk
 * owns, so dispose() frees exactly that and nothing shared.
 */
import * as THREE from 'three';
import type { ChunkSpec, FrameInfo } from '../../contracts';
import { glow, softDotTexture, toon, water } from '../../style';
import { Batch } from './batch';
import { makeField, type Field } from './field';
import { buildGround } from './terrain';

let shadowMat: THREE.MeshBasicMaterial | null = null;
function shadowMaterial(): THREE.MeshBasicMaterial {
  shadowMat ??= new THREE.MeshBasicMaterial({
    map: softDotTexture(),
    color: 0x1a1f55,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    toneMapped: false,
  });
  return shadowMat;
}

let haloMat: THREE.SpriteMaterial | null = null;
/** One shared halo material (tinted by the sprite's own colour is not possible, so keep one warm tone). */
export function haloMaterial(color: number): THREE.SpriteMaterial {
  haloMat ??= new THREE.SpriteMaterial({ map: softDotTexture(), color, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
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
  /** 'bob' (boats, buoys), 'spin' (windmill sails around z), 'roll' (tumbleweed). */
  kind: 'bob' | 'spin' | 'roll';
  speed: number;
  /** For 'roll': how far it travels before looping. */
  range?: number;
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
  private shadows: number[] = [];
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
    const mesh = new THREE.Mesh(g.ground, toon({ rim: 0.35 }));
    mesh.name = 'ground';
    this.group.add(mesh);
    if (g.water) {
      this.own(g.water);
      const w = new THREE.Mesh(g.water, water());
      w.name = 'water';
      this.group.add(w);
    }
  }

  own(g: THREE.BufferGeometry): THREE.BufferGeometry {
    this.data.owned.push(g);
    return g;
  }

  /** A soft round shadow on the ground under something (radius rx along x, rz along z). */
  shadow(x: number, z: number, rx: number, rz = rx): void {
    this.shadows.push(x, z, rx, rz);
  }

  /** Count scaled by the quality's density. */
  n(count: number): number {
    return Math.round(count * this.density);
  }

  set(geo: THREE.BufferGeometry, items: Mover[]): void {
    if (items.length === 0) return;
    const mesh = new THREE.InstancedMesh(geo, toon(), items.length);
    mesh.frustumCulled = false;
    const set = { mesh, items };
    placeSet(set, 0);
    this.data.sets.push(set);
    this.group.add(mesh);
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
      const mesh = new THREE.Mesh(geo, toon());
      mesh.name = 'props';
      this.group.add(mesh);
    }
    if (this.shadows.length) {
      const sh = this.own(buildShadows(this.field, this.shadows));
      const mesh = new THREE.Mesh(sh, shadowMaterial());
      mesh.renderOrder = 1;
      mesh.name = 'shadows';
      this.group.add(mesh);
    }
    this.group.userData.kitA = this.data;
    return this.group;
  }
}

function buildShadows(field: Field, s: number[]): THREE.BufferGeometry {
  const count = s.length / 4;
  const pos = new Float32Array(count * 18);
  const uv = new Float32Array(count * 12);
  const corners = [
    [-1, -1, 0, 0],
    [-1, 1, 0, 1],
    [1, -1, 1, 0],
    [1, -1, 1, 0],
    [-1, 1, 0, 1],
    [1, 1, 1, 1],
  ] as const;
  for (let k = 0; k < count; k++) {
    const x = s[k * 4]!;
    const z = s[k * 4 + 1]!;
    const rx = s[k * 4 + 2]!;
    const rz = s[k * 4 + 3]!;
    corners.forEach(([cx, cz, u, v], i) => {
      const px = x + cx * rx;
      const pz = z + cz * rz;
      const o = (k * 6 + i) * 3;
      pos[o] = px;
      pos[o + 1] = Math.max(field.height(px, pz), 0) + 0.12;
      pos[o + 2] = pz;
      uv[(k * 6 + i) * 2] = u;
      uv[(k * 6 + i) * 2 + 1] = v;
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.computeBoundingSphere();
  return g;
}

function placeSet(set: MoverSet, time: number): void {
  const { mesh, items } = set;
  for (let i = 0; i < items.length; i++) {
    const it = items[i]!;
    const t = time * it.speed + it.phase;
    let x = it.x;
    let y = it.y;
    if (it.kind === 'bob') {
      y += Math.sin(t) * 0.35;
      e4.set(Math.sin(t * 0.8) * 0.06, it.rotY, Math.sin(t * 0.63 + 1) * 0.08, 'YXZ');
    } else if (it.kind === 'spin') {
      e4.set(0, it.rotY, -t, 'YXZ');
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
