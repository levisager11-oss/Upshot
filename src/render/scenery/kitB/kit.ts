/**
 * Kit B: the chunk builder shared by the mountains, the night city and the spaceport zone.
 *
 * A chunk collects its parts while it is built and turns them into very few meshes at the end:
 *   - every toon part merged into ONE mesh (one draw call),
 *   - every lit part (windows, lamp bulbs, neon) merged into one glow mesh,
 *   - every soft light (lamp halos, beacons, runway lights) as one point cloud that can blink,
 *   - repeated things (trees, train cars, cabins) as instanced meshes on shared geometry.
 * Colours come from the palette at each x (`col`), so regions fade into each other.
 */
import * as THREE from 'three';
import type { ChunkSpec, FrameInfo } from '../../contracts';
import { colorAt, glow, toon, type Hex, type RegionPalette } from '../../style';
import { Batch } from './batch';
import { lightsMaterial } from './lights';

export type PaletteKey = Exclude<keyof RegionPalette, 'sunHeight' | 'sunSize' | 'lightStrength' | 'fillStrength' | 'stars'>;
export type Anim = (frame: FrameInfo) => void;

const tmpColor = new THREE.Color();

/** Shared geometries are marked so dispose() leaves them alone. */
export function markShared<T extends THREE.BufferGeometry>(geo: T): T {
  geo.userData.shared = true;
  return geo;
}

export class Kit {
  readonly group = new THREE.Group();
  /** Parts drawn with the house material (one mesh). */
  readonly solid = new Batch();
  /** Parts that give light: windows, bulbs, neon (one glow mesh, vertex colours). */
  readonly lit = new Batch();
  /** Soft additive light lying on things: reflections on water, neon spill (one mesh). */
  readonly spill = new Batch();
  readonly anims: Anim[] = [];
  /** 0..1: how many objects this chunk gets (quality). */
  readonly density: number;
  readonly x0: number;
  readonly x1: number;
  readonly lap: number;
  private lp: number[] = [];
  private lc: number[] = [];
  private ls: number[] = [];
  private lb: number[] = [];

  constructor(readonly spec: ChunkSpec) {
    this.density = spec.quality.density;
    this.x0 = spec.x0;
    this.x1 = spec.x1;
    this.lap = spec.span.lap;
  }

  get rng() {
    return this.spec.rng;
  }

  private colCache = new Map<string, Hex>();

  /** A palette colour at x as a hex number (palettes change slowly: cached in 8 m steps). */
  col(x: number, key: PaletteKey): Hex {
    const xi = Math.round(x / 8);
    const k = key + xi;
    let v = this.colCache.get(k);
    if (v === undefined) {
      v = colorAt(this.spec.world, xi * 8, key, tmpColor).getHex();
      this.colCache.set(k, v);
    }
    return v;
  }

  /** A palette colour at x into `out`. */
  colInto(x: number, key: PaletteKey, out: THREE.Color): THREE.Color {
    return colorAt(this.spec.world, x, key, out);
  }

  /** How many to make: n scaled by the quality's density (at least `min`). */
  count(n: number, min = 0): number {
    return Math.max(min, Math.round(n * this.density));
  }

  /** Adds a painted part to the toon mesh (the geometry is consumed). */
  add(geo: THREE.BufferGeometry): void {
    this.solid.geo(geo);
  }

  /** Adds a painted part to the glow mesh (the geometry is consumed). */
  glowPart(geo: THREE.BufferGeometry): void {
    this.lit.geo(geo);
  }

  /**
   * A soft round light that always faces the camera. size = diameter in metres.
   * blink = 0: steady; > 0: period in seconds of a short flash; < 0: slow breathing (period -blink).
   * phase 0..1 shifts the flash (lights blink out of step unless you line them up).
   */
  light(x: number, y: number, z: number, size: number, color: Hex, blink = 0, phase = -1, strength = 1): void {
    this.lp.push(x, y, z);
    tmpColor.setHex(color).multiplyScalar(strength);
    this.lc.push(tmpColor.r, tmpColor.g, tmpColor.b);
    this.ls.push(size);
    this.lb.push(blink, phase < 0 ? this.spec.rng.next() : phase);
  }

  anim(fn: Anim): void {
    this.anims.push(fn);
  }

  /** Builds the meshes and returns the chunk's root. */
  finish(): THREE.Group {
    const g = this.group;
    if (!this.solid.empty) g.add(named(new THREE.Mesh(this.solid.build(), toon()), 'props'));
    if (!this.lit.empty) g.add(named(new THREE.Mesh(this.lit.build(), glow(0xffffff, 1.35, { vertexColors: true })), 'lit'));
    if (!this.spill.empty) {
      const m = new THREE.Mesh(this.spill.build(), glow(0xffffff, 1, { vertexColors: true, additive: true }));
      m.renderOrder = 4;
      g.add(named(m, 'spill'));
    }
    if (this.ls.length) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(this.lp, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(this.lc, 3));
      geo.setAttribute('size', new THREE.Float32BufferAttribute(this.ls, 1));
      geo.setAttribute('blink', new THREE.Float32BufferAttribute(this.lb, 2));
      geo.computeBoundingSphere();
      const pts = new THREE.Points(geo, lightsMaterial());
      pts.renderOrder = 6;
      pts.onBeforeRender = pointScaleHook;
      g.add(named(pts, 'lights'));
    }
    if (this.anims.length) g.userData.anims = this.anims;
    return g;
  }
}

function named<T extends THREE.Object3D>(o: T, name: string): T {
  o.name = name;
  return o;
}

const bufSize = new THREE.Vector2();
/** Point sizes are in metres: the shader needs the screen's height in pixels per unit of depth. */
export function pointScaleHook(this: THREE.Points, renderer: THREE.WebGLRenderer, _s: THREE.Scene, camera: THREE.Camera): void {
  const mat = this.material as THREE.ShaderMaterial;
  renderer.getDrawingBufferSize(bufSize);
  const fov = (camera as THREE.PerspectiveCamera).fov ?? 45;
  mat.uniforms.uScale!.value = bufSize.y / (2 * Math.tan((fov * Math.PI) / 360));
}

/** Runs a chunk's animations. */
export function runAnims(chunk: THREE.Object3D, frame: FrameInfo): void {
  const anims = chunk.userData.anims as Anim[] | undefined;
  if (anims) for (const a of anims) a(frame);
}

/** Frees what this chunk alone owns: its geometries (not the shared ones) and instance buffers. */
export function disposeChunk(chunk: THREE.Object3D): void {
  chunk.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!(mesh.isMesh || (o as THREE.Points).isPoints)) return;
    if (!mesh.geometry.userData.shared) mesh.geometry.dispose();
    if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose();
  });
  chunk.userData.anims = undefined;
}

/** An instanced mesh on shared geometry, filled from a list of matrices and colours. */
export function instances(geo: THREE.BufferGeometry, material: THREE.Material, mats: THREE.Matrix4[], colors?: THREE.Color[]): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geo, material, Math.max(1, mats.length));
  mats.forEach((m, i) => mesh.setMatrixAt(i, m));
  if (colors) colors.forEach((c, i) => mesh.setColorAt(i, c));
  mesh.count = mats.length;
  mesh.computeBoundingSphere();
  return mesh;
}

const m4 = new THREE.Matrix4();
const q = new THREE.Quaternion();
const eu = new THREE.Euler();
const v = new THREE.Vector3();
const s = new THREE.Vector3();
/** A transform matrix (new object: keep it). */
export function trs(x: number, y: number, z: number, rotY = 0, sx = 1, sy = sx, sz = sx, rotX = 0, rotZ = 0): THREE.Matrix4 {
  eu.set(rotX, rotY, rotZ);
  return new THREE.Matrix4().copy(m4.compose(v.set(x, y, z), q.setFromEuler(eu), s.set(sx, sy, sz)));
}
