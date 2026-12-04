/**
 * Small shape helpers shared by package 7's models (catapult, spaceport, pickups). They sit on
 * top of the style kit: cheap chamfered boxes (44 triangles instead of a rounded box's 300),
 * beams and rods between two points, and rope tubes.
 */
import * as THREE from 'three';
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js';

export type V3 = readonly [number, number, number];

/**
 * A box with chamfered edges and corners: reads as a bevelled toy block under toon light and
 * costs 44 triangles. `r` is the chamfer size (kept under half of the smallest side).
 */
export function chamferBox(w: number, h: number, d: number, r: number): THREE.BufferGeometry {
  const c = Math.min(r, Math.min(w, h, d) / 2 - 1e-3);
  const x = w / 2;
  const y = h / 2;
  const z = d / 2;
  const pts: THREE.Vector3[] = [];
  for (const sx of [-1, 1])
    for (const sy of [-1, 1])
      for (const sz of [-1, 1]) {
        pts.push(new THREE.Vector3(sx * (x - c), sy * (y - c), sz * z));
        pts.push(new THREE.Vector3(sx * (x - c), sy * y, sz * (z - c)));
        pts.push(new THREE.Vector3(sx * x, sy * (y - c), sz * (z - c)));
      }
  return new ConvexGeometry(pts);
}

const xAxis = new THREE.Vector3(1, 0, 0);
const dir = new THREE.Vector3();
const quat = new THREE.Quaternion();
const mat = new THREE.Matrix4();
const one = new THREE.Vector3(1, 1, 1);
const mid = new THREE.Vector3();

/** Moves a part built along +x (centred on the origin) so it runs from a to b. */
export function alongTo<T extends THREE.BufferGeometry>(geo: T, a: V3, b: V3, roll = 0): T {
  dir.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
  if (roll) geo.rotateX(roll);
  quat.setFromUnitVectors(xAxis, dir);
  mid.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  geo.applyMatrix4(mat.compose(mid, quat, one));
  return geo;
}

export function dist(a: V3, b: V3): number {
  return Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
}

/** A chamfered beam from a to b; w is its size across in the plane of turning, d its depth. */
export function beam(a: V3, b: V3, w: number, d: number, r = Math.min(w, d) * 0.22, overhang = 0): THREE.BufferGeometry {
  return alongTo(prism(dist(a, b) + overhang * 2, w, d, r), a, b);
}

/**
 * A long timber along x with its four long edges chamfered (an octagonal prism, 28 triangles).
 * The ends are cut square, as sawn wood is.
 */
export function prism(len: number, w: number, d: number, r: number): THREE.BufferGeometry {
  const c = Math.min(r, Math.min(w, d) / 2 - 1e-3);
  const y = w / 2;
  const z = d / 2;
  const ring: [number, number][] = [[y - c, z], [y, z - c], [y, -(z - c)], [y - c, -z], [-(y - c), -z], [-y, -(z - c)], [-y, z - c], [-(y - c), z]];
  const pts: THREE.Vector3[] = [];
  for (const sx of [-len / 2, len / 2]) for (const [py, pz] of ring) pts.push(new THREE.Vector3(sx, py, pz));
  return new ConvexGeometry(pts);
}

/** A round rod from a to b. */
export function rod(a: V3, b: V3, radius: number, segments = 8, radiusB = radius): THREE.BufferGeometry {
  return alongTo(new THREE.CylinderGeometry(radiusB, radius, dist(a, b), segments, 1).rotateZ(-Math.PI / 2), a, b);
}

/** A rope or cable through the given points (smooth curve). */
export function ropeTube(points: readonly V3[], radius: number, segments = 12, radial = 5): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  return new THREE.TubeGeometry(curve, segments, radius, radial, false);
}

/** A cylinder along z (axles, wheels, drums). */
export function disc(radius: number, depth: number, segments = 12): THREE.BufferGeometry {
  return new THREE.CylinderGeometry(radius, radius, depth, segments, 1).rotateX(Math.PI / 2);
}

/** A flat part in the x-y plane from an outline, extruded `depth` along z (centred), with a small chamfer. */
export function plate(outline: readonly (readonly [number, number])[], depth: number, bevel = Math.min(depth * 0.3, 0.06)): THREE.BufferGeometry {
  const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
  const core = Math.max(depth - bevel * 2, 0.005);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: core, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 4 });
  geo.translate(0, 0, -core / 2);
  return geo;
}

/** An arc-shaped outline (ring segment) for plate(): from angle a0 to a1 (radians), radii r0..r1. */
export function arcOutline(r0: number, r1: number, a0: number, a1: number, steps = 6): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const a = a0 + ((a1 - a0) * i) / steps;
    out.push([Math.cos(a) * r1, Math.sin(a) * r1]);
  }
  for (let i = steps; i >= 0; i--) {
    const a = a0 + ((a1 - a0) * i) / steps;
    out.push([Math.cos(a) * r0, Math.sin(a) * r0]);
  }
  return out;
}

/** A damped spring step (semi-implicit Euler, substepped): returns nothing, writes into s. */
export interface Spring {
  x: number;
  v: number;
}
export function springStep(s: Spring, target: number, k: number, zeta: number, dt: number): void {
  const c = 2 * zeta * Math.sqrt(k);
  let left = dt;
  while (left > 1e-6) {
    const h = Math.min(left, 1 / 240);
    s.v += (-k * (s.x - target) - c * s.v) * h;
    s.x += s.v * h;
    left -= h;
  }
}

/** Triangles of one geometry. */
export function tris(geo: THREE.BufferGeometry): number {
  return geo.index ? geo.index.count / 3 : geo.getAttribute('position').count / 3;
}

/** A plain box (12 triangles) for small straps, bands and planks where a chamfer would not show. */
export function block(w: number, h: number, d: number): THREE.BufferGeometry {
  return new THREE.BoxGeometry(w, h, d);
}
