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
import { colorAt, glow, toon, weld, type Hex, type RegionPalette } from '../../style';
import { Batch as ProtoBatch, type Proto, type Vars } from '../kitA/batch';
import { moverSet, placeSet, type Mover } from '../kitA/chunk';
import { Life, type Critter, type LifeOpts } from '../kitA/life';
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
  /** Far scenery (peaks, skylines, the curtains under chunk ends): takes and casts no shadows. */
  readonly far = new Batch();
  /** Parts that give light: windows, bulbs, neon (one glow mesh, vertex colours). */
  readonly lit = new Batch();
  /** Soft additive light lying on things: reflections on water, neon spill (one mesh). */
  readonly spill = new Batch();
  /** Copies of ready-made models (kit A's way of building; they join the house mesh). */
  readonly protos: ProtoBatch;
  /** People and animals. */
  readonly life = new Life();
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
    this.protos = new ProtoBatch(spec.world);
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

  /** Stamps a model at (x, y, z). */
  put(proto: Proto, x: number, y: number, z: number, o: { rotY?: number; scale?: number | readonly [number, number, number]; vars?: Vars; tilt?: readonly [number, number]; shade?: number } = {}): void {
    this.protos.add(proto, [x, y, z], o.rotY ?? 0, o.scale ?? 1, { vars: o.vars, tilt: o.tilt, shade: o.shade });
  }

  /** Someone at (x, y, z). */
  who(c: Critter, x: number, y: number, z: number, rotY = 0, o: LifeOpts = {}): void {
    this.life.add(c, x, y, z, rotY, this.spec.rng.next(), o);
  }

  /** Things that move by themselves (kit A's movers), on shared geometry. */
  movers(geo: THREE.BufferGeometry, items: Mover[], alive = false): THREE.InstancedMesh | null {
    if (!items.length) return null;
    const set = moverSet(geo, items, alive);
    this.group.add(set.mesh);
    this.anim((f) => {
      if (!f.reduceMotion) placeSet(set, f.time);
    });
    return set.mesh;
  }

  /** A lit pane on a model that stands at (x, y, z) turned by rotY: (lx, ly, lz) are the model's own coordinates. */
  pane(x: number, y: number, z: number, rotY: number, lx: number, ly: number, lz: number, w: number, h: number, color: Hex, strength = 1): void {
    const c = Math.cos(rotY);
    const s = Math.sin(rotY);
    tmpColor.setHex(color).multiplyScalar(strength);
    const p = (u: number, v: number): [number, number, number] => [x + (lx + u) * c + lz * s, y + ly + v, z - (lx + u) * s + lz * c];
    const [a, b, d, e] = [p(-w / 2, -h / 2), p(w / 2, -h / 2), p(w / 2, h / 2), p(-w / 2, h / 2)];
    this.lit.tri(...a, ...b, ...d, s, 0, c, tmpColor);
    this.lit.tri(...a, ...d, ...e, s, 0, c, tmpColor);
  }

  anim(fn: Anim): void {
    this.anims.push(fn);
  }

  /** Builds the meshes and returns the chunk's root. */
  finish(): THREE.Group {
    const g = this.group;
    const stamped = this.protos.build();
    if (stamped) this.solid.raw(stamped);
    if (!this.lit.empty) this.solid.append(this.lit, 'lamp');
    if (!this.solid.empty) {
      const m = named(new THREE.Mesh(weld(this.solid.build()), toon()), 'props');
      m.userData.casts = true;
      g.add(m);
    }
    if (!this.far.empty) g.add(named(new THREE.Mesh(weld(this.far.build()), toon({ distant: true, rim: 0.6 })), 'far'));
    const crowd = this.life.build(0, this.spec.quality.level === 'low');
    if (crowd) {
      crowd.userData.casts = true;
      g.add(crowd);
    }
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
