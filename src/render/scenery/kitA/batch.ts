/**
 * Kit A's way of building props: a model is made once (a `Proto`: parts with a palette key
 * each), and a chunk stamps copies of it into one `Batch`, which becomes a single merged
 * geometry. Colours are looked up in the palette at each copy's x, so props blend across
 * region borders like the ground does. The style's standard paint job (lighter on top, darker
 * below) is applied per vertex after the copy is turned.
 */
import * as THREE from 'three';
import type { World } from '../../../core/contracts';
import { SURF, type Surf } from '../../style';
import { pal as colorAt } from './pal';

export type Key = 'ground' | 'groundDark' | 'groundAccent' | 'water' | 'waterDeep' | 'foam' | 'far' | 'mid' | 'near' | 'propA' | 'propB' | 'lamp' | 'plant' | 'wood';
/** A palette key, a fixed colour, a `$variable`, or a mix of two paints. */
export type Paint = Key | number | `$${string}` | readonly [Paint, Paint, number];
export type Vars = Record<string, Paint>;

export interface PartSpec {
  geo: THREE.BufferGeometry;
  paint: Paint;
  /** -1..1: darker or lighter than the paint. */
  shade?: number;
  /** Strength of the lit-from-above paint job (default 0.1). */
  lit?: number;
  /** What it is made of (style/tiles.ts): the brush strokes painted over the colour. */
  surf?: Surf;
  /** Extra shade per vertex (in the part's own coordinates). */
  vshade?: (p: THREE.Vector3, n: THREE.Vector3) => number;
}

interface Part {
  pos: Float32Array;
  nor: Float32Array;
  vshade: Float32Array | null;
  paint: Paint;
  shade: number;
  lit: number;
  surf: number;
}

const pv = new THREE.Vector3();
const nv = new THREE.Vector3();

export class Proto {
  readonly parts: Part[];
  readonly vertices: number;
  readonly radius: number;
  constructor(specs: PartSpec[]) {
    let r = 0;
    this.parts = specs.map((s) => {
      const g = s.geo.index ? s.geo.toNonIndexed() : s.geo;
      if (!g.getAttribute('normal')) g.computeVertexNormals();
      const pos = new Float32Array(g.getAttribute('position').array as ArrayLike<number>);
      const nor = new Float32Array(g.getAttribute('normal').array as ArrayLike<number>);
      let vshade: Float32Array | null = null;
      if (s.vshade) {
        vshade = new Float32Array(pos.length / 3);
        for (let i = 0; i < vshade.length; i++) {
          pv.fromArray(pos, i * 3);
          nv.fromArray(nor, i * 3);
          vshade[i] = s.vshade(pv, nv);
        }
      }
      for (let i = 0; i < pos.length; i += 3) r = Math.max(r, Math.hypot(pos[i]!, pos[i + 1]!, pos[i + 2]!));
      if (g !== s.geo) g.dispose();
      s.geo.dispose();
      return { pos, nor, vshade, paint: s.paint, shade: s.shade ?? 0, lit: s.lit ?? 0.1, surf: SURF[s.surf ?? 'plain'] };
    });
    this.vertices = this.parts.reduce((n, p) => n + p.pos.length / 3, 0);
    this.radius = r;
  }
  get triangles(): number {
    return this.vertices / 3;
  }
}

const DEEP = new THREE.Color(0x101538);
const WHITE = new THREE.Color(0xffffff);
const ca = new THREE.Color();

const mixStack: THREE.Color[] = [];
let mixDepth = 0;

/** Resolves a paint at x into `out`. */
export function resolvePaint(world: World, x: number, paint: Paint, vars: Vars | undefined, out: THREE.Color): THREE.Color {
  if (typeof paint === 'number') return out.setHex(paint);
  if (typeof paint === 'string') {
    if (paint.startsWith('$')) {
      const v = vars?.[paint.slice(1)];
      return resolvePaint(world, x, v ?? 'propB', undefined, out);
    }
    return colorAt(world, x, paint as Key, out);
  }
  const [a, b, t] = paint as readonly [Paint, Paint, number];
  resolvePaint(world, x, a, vars, out);
  const tmp = mixStack[mixDepth++] ?? new THREE.Color();
  mixStack[mixDepth - 1] = tmp;
  resolvePaint(world, x, b, vars, tmp);
  mixDepth--;
  return out.lerp(tmp, t);
}

/** Lighter (amount > 0) or darker (< 0) in the style's way (shadows go blue-violet). */
export function shadeColor(c: THREE.Color, amount: number, out: THREE.Color): THREE.Color {
  out.copy(c);
  if (amount >= 0) out.lerp(WHITE, Math.min(amount, 1));
  else out.lerp(DEEP, Math.min(-amount, 1));
  return out;
}

interface Item {
  proto: Proto;
  m: THREE.Matrix4;
  x: number;
  vars: Vars | undefined;
  shade: number;
}

const mat = new THREE.Matrix4();
const quat = new THREE.Quaternion();
const eul = new THREE.Euler();
const vpos = new THREE.Vector3();
const vscale = new THREE.Vector3();
const nmat = new THREE.Matrix3();

/** Many stamped copies of protos, built into one geometry. */
export class Batch {
  private items: Item[] = [];
  private verts = 0;
  constructor(private world: World) {}

  get triangles(): number {
    return this.verts / 3;
  }

  /** A copy at `at`, turned around y by `rotY` (and optionally tilted), scaled. */
  add(proto: Proto, at: readonly [number, number, number], rotY = 0, scale: number | readonly [number, number, number] = 1, opts: { vars?: Vars; tilt?: readonly [number, number]; shade?: number; paintX?: number } = {}): void {
    eul.set(opts.tilt?.[0] ?? 0, rotY, opts.tilt?.[1] ?? 0, 'YXZ');
    quat.setFromEuler(eul);
    vpos.set(at[0], at[1], at[2]);
    if (typeof scale === 'number') vscale.setScalar(scale);
    else vscale.set(scale[0], scale[1], scale[2]);
    this.addMatrix(proto, mat.compose(vpos, quat, vscale), opts.paintX ?? at[0], opts.vars, opts.shade ?? 0);
  }

  addMatrix(proto: Proto, m: THREE.Matrix4, paintX: number, vars?: Vars, shade = 0): void {
    this.items.push({ proto, m: m.clone(), x: paintX, vars, shade });
    this.verts += proto.vertices;
  }

  /** The merged geometry, or null when nothing was added. */
  build(): THREE.BufferGeometry | null {
    if (this.verts === 0) return null;
    const pos = new Float32Array(this.verts * 3);
    const nor = new Float32Array(this.verts * 3);
    const col = new Float32Array(this.verts * 3);
    const srf = new Float32Array(this.verts);
    let o = 0;
    for (const it of this.items) {
      const e = it.m.elements;
      // Every copy lies elsewhere in the brush pattern, so no two barns are twins.
      const vary = Math.abs((e[12]! * 0.137 + e[14]! * 0.071) % 0.98);
      nmat.getNormalMatrix(it.m);
      const n = nmat.elements;
      for (const part of it.proto.parts) {
        resolvePaint(this.world, it.x, part.paint, it.vars, ca);
        const base = part.shade + it.shade;
        const p = part.pos;
        const q = part.nor;
        const count = p.length / 3;
        for (let i = 0; i < count; i++) {
          const i3 = i * 3;
          const x = p[i3]!;
          const y = p[i3 + 1]!;
          const z = p[i3 + 2]!;
          srf[o / 3] = part.surf + vary;
          pos[o] = e[0]! * x + e[4]! * y + e[8]! * z + e[12]!;
          pos[o + 1] = e[1]! * x + e[5]! * y + e[9]! * z + e[13]!;
          pos[o + 2] = e[2]! * x + e[6]! * y + e[10]! * z + e[14]!;
          const a = q[i3]!;
          const b = q[i3 + 1]!;
          const c = q[i3 + 2]!;
          let nx = n[0]! * a + n[3]! * b + n[6]! * c;
          let ny = n[1]! * a + n[4]! * b + n[7]! * c;
          let nz = n[2]! * a + n[5]! * b + n[8]! * c;
          const len = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
          nx /= len;
          ny /= len;
          nz /= len;
          nor[o] = nx;
          nor[o + 1] = ny;
          nor[o + 2] = nz;
          const amount = base + (ny >= 0 ? ny * part.lit : ny * part.lit * 1.25) + (part.vshade ? part.vshade[i]! : 0);
          if (amount >= 0) {
            const t = Math.min(amount, 1);
            col[o] = ca.r + (1 - ca.r) * t;
            col[o + 1] = ca.g + (1 - ca.g) * t;
            col[o + 2] = ca.b + (1 - ca.b) * t;
          } else {
            const t = Math.min(-amount, 1);
            col[o] = ca.r + (DEEP.r - ca.r) * t;
            col[o + 1] = ca.g + (DEEP.g - ca.g) * t;
            col[o + 2] = ca.b + (DEEP.b - ca.b) * t;
          }
          o += 3;
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('surf', new THREE.BufferAttribute(srf, 1));
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const it of this.items) {
      const e = it.m.elements;
      const r = it.proto.radius * Math.max(Math.hypot(e[0]!, e[1]!, e[2]!), Math.hypot(e[4]!, e[5]!, e[6]!), Math.hypot(e[8]!, e[9]!, e[10]!));
      minX = Math.min(minX, e[12]! - r); maxX = Math.max(maxX, e[12]! + r);
      minY = Math.min(minY, e[13]! - r); maxY = Math.max(maxY, e[13]! + r);
      minZ = Math.min(minZ, e[14]! - r); maxZ = Math.max(maxZ, e[14]! + r);
    }
    const c = new THREE.Vector3((minX + maxX) / 2, (minY + maxY) / 2, (minZ + maxZ) / 2);
    geo.boundingSphere = new THREE.Sphere(c, Math.hypot(maxX - minX, maxY - minY, maxZ - minZ) / 2);
    return geo;
  }
}

/**
 * A proto as a geometry of its own, painted with one region's palette (for instanced things
 * that move: sails, boats, buoys). Shared between chunks: never dispose it.
 */
export function protoGeometry(proto: Proto, world: World, x: number, vars?: Vars): THREE.BufferGeometry {
  const b = new Batch(world);
  b.add(proto, [0, 0, 0], 0, 1, { vars, paintX: x });
  return b.build()!;
}
