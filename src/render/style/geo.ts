/**
 * Shape helpers for Upshot's models. The way to build a model:
 *   1. make parts with these helpers (rounded, bevelled, never razor-thin),
 *   2. colour each part with paint() / paintGradient() (colour lives in the vertices),
 *   3. merge() all parts that share a material into one geometry,
 *   4. wrap it in a mesh with toon().
 * See docs/STYLE.md.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { toon } from './materials';
import { SURF, type Surf } from './tiles';

export type Hex = number;
const tmp = new THREE.Color();
const tmpB = new THREE.Color();

/** Lighter (amount > 0) or darker (amount < 0) version of a colour, -1..1. */
export function shade(color: Hex, amount: number): Hex {
  tmp.setHex(color);
  if (amount >= 0) tmp.lerp(tmpB.setHex(0xffffff), amount);
  else tmp.lerp(tmpB.setHex(0x101538), -amount);
  return tmp.getHex();
}

export function mix(a: Hex, b: Hex, t: number): Hex {
  return tmp.setHex(a).lerp(tmpB.setHex(b), t).getHex();
}

function colorAttr(geo: THREE.BufferGeometry): THREE.BufferAttribute {
  let attr = geo.getAttribute('color') as THREE.BufferAttribute | undefined;
  if (!attr) {
    attr = new THREE.BufferAttribute(new Float32Array(geo.getAttribute('position').count * 3), 3);
    geo.setAttribute('color', attr);
  }
  return attr;
}

/** One flat colour for the whole part. */
export function paint<T extends THREE.BufferGeometry>(geo: T, color: Hex): T {
  const attr = colorAttr(geo);
  tmp.setHex(color);
  for (let i = 0; i < attr.count; i++) attr.setXYZ(i, tmp.r, tmp.g, tmp.b);
  return geo;
}

/**
 * A colour gradient baked along one axis of the part (in the part's coordinates at the time of
 * the call, so paint before moving it). Typical: slightly darker below, lighter on top.
 */
export function paintGradient<T extends THREE.BufferGeometry>(geo: T, axis: 'x' | 'y' | 'z', from: Hex, to: Hex, ease = 1): T {
  const pos = geo.getAttribute('position');
  const attr = colorAttr(geo);
  const get = axis === 'x' ? (i: number) => pos.getX(i) : axis === 'y' ? (i: number) => pos.getY(i) : (i: number) => pos.getZ(i);
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < pos.count; i++) {
    const v = get(i);
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  const a = new THREE.Color(from);
  const b = new THREE.Color(to);
  for (let i = 0; i < pos.count; i++) {
    let t = hi > lo ? (get(i) - lo) / (hi - lo) : 0;
    if (ease !== 1) t = Math.pow(t, ease);
    tmp.copy(a).lerp(b, t);
    attr.setXYZ(i, tmp.r, tmp.g, tmp.b);
  }
  return geo;
}

/** Colour every vertex with a function of its position and normal. */
export function paintBy<T extends THREE.BufferGeometry>(geo: T, fn: (p: THREE.Vector3, n: THREE.Vector3, out: THREE.Color) => void): T {
  const pos = geo.getAttribute('position');
  const nor = geo.getAttribute('normal');
  const attr = colorAttr(geo);
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    if (nor) n.fromBufferAttribute(nor, i);
    fn(p, n, tmp);
    attr.setXYZ(i, tmp.r, tmp.g, tmp.b);
  }
  return geo;
}

/** Paints stripes or panels: colour `b` where fn says so, the existing colour elsewhere. */
export function paintWhere<T extends THREE.BufferGeometry>(geo: T, color: Hex, where: (p: THREE.Vector3, n: THREE.Vector3) => boolean): T {
  const pos = geo.getAttribute('position');
  const nor = geo.getAttribute('normal');
  const attr = colorAttr(geo);
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  tmp.setHex(color);
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    if (nor) n.fromBufferAttribute(nor, i);
    if (where(p, n)) attr.setXYZ(i, tmp.r, tmp.g, tmp.b);
  }
  return geo;
}

/**
 * Says what a part is made of (see tiles.ts): the material paints its brush strokes from this.
 * `vary` 0..1 shifts the pattern, so that two planks side by side are not twins.
 */
export function surf<T extends THREE.BufferGeometry>(geo: T, kind: Surf, vary = 0): T {
  const a = new Float32Array(geo.getAttribute('position').count).fill(SURF[kind] + Math.min(0.98, Math.max(0, vary)));
  geo.setAttribute('surf', new THREE.BufferAttribute(a, 1));
  return geo;
}

export interface Placement {
  at?: [number, number, number];
  /** Euler angles in radians, applied in XYZ order. */
  rot?: [number, number, number];
  scale?: number | [number, number, number];
}

const m4 = new THREE.Matrix4();
const q = new THREE.Quaternion();
const e = new THREE.Euler();
const v3 = new THREE.Vector3();
const s3 = new THREE.Vector3();

/** Moves, turns and scales a part (changes the geometry itself). */
export function place<T extends THREE.BufferGeometry>(geo: T, p: Placement): T {
  const sc = p.scale ?? 1;
  s3.set(...(typeof sc === 'number' ? ([sc, sc, sc] as const) : sc));
  e.set(...(p.rot ?? ([0, 0, 0] as const)));
  v3.set(...(p.at ?? ([0, 0, 0] as const)));
  geo.applyMatrix4(m4.compose(v3, q.setFromEuler(e), s3));
  return geo;
}

/**
 * Joins parts into one geometry (position, normal, colour, surface). Parts without colour become white.
 * The inputs are disposed.
 */
export function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const ready = parts.map((part) => {
    const g = part.index ? part.toNonIndexed() : part;
    if (g !== part) part.dispose();
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'color' && name !== 'surf') g.deleteAttribute(name);
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    if (!g.getAttribute('color')) paint(g, 0xffffff);
    if (!g.getAttribute('surf')) surf(g, 'plain');
    g.morphAttributes = {};
    return g;
  });
  const merged = mergeGeometries(ready, false);
  ready.forEach((g) => g.dispose());
  if (!merged) throw new Error('merge(): parts could not be joined');
  merged.computeBoundingSphere();
  return merged;
}

/** Hard-edged faces instead of smooth shading (rocks, crystals, cut shapes). */
export function facet<T extends THREE.BufferGeometry>(geo: T): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (g !== geo) geo.dispose();
  g.computeVertexNormals();
  return g;
}

/** A mesh in the house material. */
export function toonMesh(geo: THREE.BufferGeometry, material: THREE.Material = toon()): THREE.Mesh {
  return new THREE.Mesh(geo, material);
}

/* ───────────── Basic shapes ───────────── */

/** A box with rounded edges. `r` is the edge radius; keep it at least 8% of the smallest side. */
export function roundedBox(w: number, h: number, d: number, r: number, segments = 2): THREE.BufferGeometry {
  if (segments < 2) return chamferBox(w, h, d, r);
  return new RoundedBoxGeometry(w, h, d, segments, Math.min(r, Math.min(w, h, d) / 2 - 1e-4));
}

/**
 * A box with its edges cut off, 44 triangles: the faces are flat and the light runs softly round
 * the cut edges, which looks like a rounded box from any distance scenery is seen at.
 */
export function chamferBox(w: number, h: number, d: number, r: number): THREE.BufferGeometry {
  r = Math.min(r, Math.min(w, h, d) / 2 - 1e-4) * 0.8;
  const H = [w / 2, h / 2, d / 2];
  const pos: number[] = [];
  const nor: number[] = [];
  const idx: number[] = [];
  // Every corner of the box is three points, one on each face: point(axis, corner signs).
  const id = (axis: number, sx: number, sy: number, sz: number): number => axis * 8 + (sx > 0 ? 4 : 0) + (sy > 0 ? 2 : 0) + (sz > 0 ? 1 : 0);
  for (let axis = 0; axis < 3; axis++) for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
    const sign = [sx, sy, sz];
    for (let k = 0; k < 3; k++) {
      pos.push(sign[k]! * (H[k]! - (k === axis ? 0 : r)));
      nor.push(k === axis ? sign[k]! : 0);
    }
  }
  /** Adds a polygon, turned so that it faces away from the middle. */
  const poly = (...v: number[]): void => {
    const p = (i: number): THREE.Vector3 => new THREE.Vector3(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
    const [a, b, c] = [p(v[0]!), p(v[1]!), p(v[2]!)];
    const out = b.clone().sub(a).cross(c.clone().sub(a)).dot(a.clone().add(b).add(c)) > 0;
    const o = out ? v : [...v].reverse();
    for (let i = 1; i < o.length - 1; i++) idx.push(o[0]!, o[i]!, o[i + 1]!);
  };
  const S = [-1, 1];
  for (const s of S) {
    poly(id(0, s, -1, -1), id(0, s, 1, -1), id(0, s, 1, 1), id(0, s, -1, 1));
    poly(id(1, -1, s, -1), id(1, 1, s, -1), id(1, 1, s, 1), id(1, -1, s, 1));
    poly(id(2, -1, -1, s), id(2, 1, -1, s), id(2, 1, 1, s), id(2, -1, 1, s));
    for (const t of S) {
      poly(id(0, s, t, -1), id(0, s, t, 1), id(1, s, t, 1), id(1, s, t, -1));
      poly(id(0, s, -1, t), id(0, s, 1, t), id(2, s, 1, t), id(2, s, -1, t));
      poly(id(1, -1, s, t), id(1, 1, s, t), id(2, 1, s, t), id(2, -1, s, t));
      for (const u of S) poly(id(0, s, t, u), id(1, s, t, u), id(2, s, t, u));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.setIndex(idx);
  return g;
}

/**
 * A body of revolution around the X axis (the rocket's axis): fuselages, nozzles, tanks, domes.
 * `profile` lists [x, radius] pairs from tail to nose. Repeat a point to get a crisp edge
 * there; otherwise the surface is smooth.
 */
export function lathe(profile: readonly (readonly [number, number])[], segments = 16): THREE.BufferGeometry {
  const pts = profile.map(([x, r]) => new THREE.Vector2(Math.max(r, 0), x));
  // LatheGeometry spins around Y: its "height" is our x. Turn it so the axis is X.
  const geo = new THREE.LatheGeometry(pts, segments);
  geo.rotateZ(-Math.PI / 2);
  return geo;
}

/** A cylinder along the X axis. */
export function tube(radiusTail: number, radiusNose: number, length: number, segments = 14, open = false): THREE.BufferGeometry {
  return new THREE.CylinderGeometry(radiusNose, radiusTail, length, segments, 1, open).rotateZ(-Math.PI / 2);
}

/** A cylinder standing upright (Y axis): poles, towers, trunks. */
export function post(radiusTop: number, radiusBottom: number, height: number, segments = 10): THREE.BufferGeometry {
  return new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments).translate(0, height / 2, 0);
}

export function ball(radius: number, wide = 14, tall = 10): THREE.BufferGeometry {
  return new THREE.SphereGeometry(radius, wide, tall);
}

/** A capsule along the X axis. */
export function pill(radius: number, length: number, segments = 12): THREE.BufferGeometry {
  return new THREE.CapsuleGeometry(radius, Math.max(length - radius * 2, 0.001), 5, segments).rotateZ(-Math.PI / 2);
}

export function donut(radius: number, thickness: number, around = 28, across = 10): THREE.BufferGeometry {
  return new THREE.TorusGeometry(radius, thickness, across, around);
}

/**
 * A flat part with thickness and a bevelled edge: fins, wings, panels, signs. `outline` lists
 * [x, y] corners; the slab is centred on z = 0 and `thickness` deep. Never thinner than 0.04.
 */
export function slab(outline: readonly (readonly [number, number])[], thickness: number, bevel = thickness * 0.35): THREE.BufferGeometry {
  const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
  const depth = Math.max(thickness - bevel * 2, 0.01);
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 6 });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

/** A slab whose outline is a smooth closed curve through the given points (rounded wings, leaves, clouds). */
export function softSlab(points: readonly (readonly [number, number])[], thickness: number, bevel = thickness * 0.35, detail = 5): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, y]) => new THREE.Vector3(x, y, 0)), true, 'catmullrom', 0.5);
  const shape = new THREE.Shape(curve.getPoints(points.length * detail).map((p) => new THREE.Vector2(p.x, p.y)));
  const depth = Math.max(thickness - bevel * 2, 0.01);
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 4 });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

/** A cone standing upright with a rounded tip feel (few segments = a stylised tree or peak). */
export function cone(radius: number, height: number, segments = 8): THREE.BufferGeometry {
  return new THREE.ConeGeometry(radius, height, segments).translate(0, height / 2, 0);
}

/** A lumpy rock or boulder: a low-poly ball pushed around by seeded noise, then faceted. */
export function rock(radius: number, seed: number, detail = 1): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(radius, detail);
  const pos = geo.getAttribute('position');
  const p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    const h = Math.sin(p.x * 12.9898 + p.y * 78.233 + p.z * 37.719 + seed * 1.37) * 43758.5453;
    const n = (h - Math.floor(h)) * 2 - 1;
    p.multiplyScalar(1 + n * 0.16);
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  return facet(geo);
}

/** Counts triangles of everything under an object (for the budgets in docs/STYLE.md). */
export function triangleCount(root: THREE.Object3D): number {
  let n = 0;
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const g = mesh.geometry;
    const count = g.index ? g.index.count / 3 : g.getAttribute('position').count / 3;
    const inst = (mesh as unknown as THREE.InstancedMesh).isInstancedMesh ? (mesh as unknown as THREE.InstancedMesh).count : 1;
    n += count * inst;
  });
  return Math.round(n);
}

/** Frees the geometries under an object (materials from toon()/glow() are shared: leave them). */
export function disposeGeometries(root: THREE.Object3D): void {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh) mesh.geometry.dispose();
  });
}

/**
 * The style's standard paint job for one part: the colour, a touch lighter where the surface
 * faces up and darker where it faces down, so parts have depth even in flat light.
 * `amount` 0..1 is how strong that is (default 0.16).
 */
export function paintLit<T extends THREE.BufferGeometry>(geo: T, color: Hex, amount = 0.16): T {
  const light = new THREE.Color(shade(color, amount));
  const dark = new THREE.Color(shade(color, -amount * 1.25));
  const base = new THREE.Color(color);
  return paintBy(geo, (_p, n, out) => {
    if (n.y >= 0) out.copy(base).lerp(light, n.y);
    else out.copy(base).lerp(dark, -n.y);
  });
}
