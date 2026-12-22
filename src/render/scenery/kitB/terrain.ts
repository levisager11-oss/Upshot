/**
 * The ground of a chunk: one smooth sheet from behind the camera (z = +430) to far beyond the
 * silhouettes (z = -4500, deep in the haze), and the water lying in it.
 *
 * At the play plane (|z| < 15) the height is exactly world.groundHeight(x) (a little below 0 where
 * the world has water, so the water surface shows). Farther out each region shapes the ground with
 * its own height function. Heights and normals are pure functions of (x, z), so neighbouring
 * chunks meet without seams; near region borders the shaping fades out so the ground meets
 * whatever region comes next at the plain ground height.
 */
import * as THREE from 'three';
import type { World } from '../../../core/contracts';
import { smoothstep } from '../../../core/math';
import { SURF, toon, water, type Surf } from '../../style';
import type { Kit } from './kit';

/** Depth of the bed under water at the play plane. */
export const WATER_BED = -2.6;
/** The water surface sits this much below 0 so land at exactly 0 next to it never flickers. */
export const WATER_Y = -0.06;
export const Z_NEAR = 430;
export const Z_FAR = -4500;

/** Rows of the ground sheet: dense near the play plane, sparse far away. */
const ROWS = [430, 330, 250, 185, 135, 95, 62, 38, 22, 15, 8, 0, -8, -15, -24, -38, -58, -85, -120, -165, -220, -290, -380, -490, -620, -780, -960, -1180, -1450, -1800, -2400, -4500];

export function isWet(world: World, x: number): boolean {
  return world.surfaceAt(x) === 'water';
}

/** Height at the play plane. */
export function planeHeight(world: World, x: number): number {
  return isWet(world, x) ? WATER_BED : world.groundHeight(x);
}

/**
 * 0 at a border with another region (or region kind), 1 from 170 m inside: shaping and big props
 * fade out toward borders so any neighbour fits.
 */
export function borderFade(world: World, x: number): number {
  const span = world.regionAt(x);
  const d = Math.min(x - span.start, span.end - x);
  return smoothstep(30, 170, d);
}

/**
 * Distance (m, up to `reach`) from x to the nearest water at the play plane. 0 on water.
 * Sampled every 4 m; a pure function of x.
 */
export function waterDistance(world: World, x: number, reach = 64): number {
  if (world !== wdWorld || wdCache.size > 40000) {
    wdWorld = world;
    wdCache.clear();
  }
  const xi = Math.round(x);
  const key = xi * 256 + reach;
  let d = wdCache.get(key);
  if (d === undefined) {
    d = reach;
    if (isWet(world, xi)) d = 0;
    else for (let k = 4; k <= reach; k += 4) if (isWet(world, xi - k) || isWet(world, xi + k)) { d = k; break; }
    wdCache.set(key, d);
  }
  return d;
}
let wdWorld: World | null = null;
const wdCache = new Map<number, number>();

export interface GroundStyle {
  /** The region's own ground height off the plane (absolute y). base = planeHeight(x). */
  shape(x: number, z: number, base: number): number;
  /** Vertex colour of the ground; n is the surface normal. */
  paint(x: number, z: number, y: number, n: THREE.Vector3, out: THREE.Color): void;
  /** What the ground is made of there (style/tiles.ts); one answer per triangle. */
  surf?(x: number, z: number, y: number, n: THREE.Vector3): Surf;
  /** Extra rows (z) for crisp colour edges (roads, banks). */
  rows?: number[];
  /** Column spacing in x (default 6 m). */
  step?: number;
}

/** The final ground height at (x, z): the plane near z = 0, the region's shape farther out. */
export function groundAt(world: World, style: GroundStyle, x: number, z: number): number {
  const base = planeHeight(world, x);
  const az = Math.abs(z);
  if (az <= 15) return base;
  const t = smoothstep(15, 48, az);
  return base + (style.shape(x, z, base) - base) * t;
}

const nrm = new THREE.Vector3();

/** Builds the ground sheet into the kit's group (its own mesh: one draw call). */
export function buildGround(kit: Kit, style: GroundStyle): void {
  const world = kit.spec.world;
  const step = style.step ?? 6;
  const cols = Math.max(2, Math.round((kit.x1 - kit.x0) / step));
  const rows = [...new Set([...ROWS, ...(style.rows ?? [])])].sort((a, b) => b - a);
  const nx = cols + 1;
  const nz = rows.length;
  // Two extra rows of skirt (hanging down at both chunk ends) are built as their own strips below.
  const pos = new Float32Array(nx * nz * 3);
  const nor = new Float32Array(nx * nz * 3);
  const colr = new Float32Array(nx * nz * 3);
  const srf = new Float32Array(nx * nz);
  const c = new THREE.Color();
  const e = 1.5;
  for (let i = 0; i < nx; i++) {
    const x = kit.x0 + ((kit.x1 - kit.x0) * i) / cols;
    for (let j = 0; j < nz; j++) {
      const z = rows[j]!;
      const y = groundAt(world, style, x, z);
      const k = (i * nz + j) * 3;
      pos[k] = x;
      pos[k + 1] = y;
      pos[k + 2] = z;
      // Normals from the height function itself, so they match across chunk seams.
      const ez = Math.max(e, Math.abs(z) * 0.01);
      const dx = (groundAt(world, style, x + e, z) - groundAt(world, style, x - e, z)) / (2 * e);
      const dz = (groundAt(world, style, x, z + ez) - groundAt(world, style, x, z - ez)) / (2 * ez);
      nrm.set(-dx, 1, -dz).normalize();
      nor[k] = nrm.x;
      nor[k + 1] = nrm.y;
      nor[k + 2] = nrm.z;
      style.paint(x, z, y, nrm, c);
      if (style.surf) srf[i * nz + j] = SURF[style.surf(x, z, y, nrm)];
      colr[k] = c.r;
      colr[k + 1] = c.g;
      colr[k + 2] = c.b;
    }
  }
  const index: number[] = [];
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < nz - 1; j++) {
      const a = i * nz + j;
      const b = (i + 1) * nz + j;
      // rows run from near (+z) to far (-z); x grows with i: keep the faces pointing up.
      index.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colr, 3));
  geo.setAttribute('surf', new THREE.BufferAttribute(srf, 1));
  geo.setIndex(index);
  geo.computeBoundingSphere();
  const mesh = new THREE.Mesh(geo, toon({ rim: 0.35, land: true }));
  mesh.name = 'ground';
  mesh.renderOrder = 1; // After what stands on it.
  kit.group.add(mesh);

  // Skirts: a curtain hanging under both chunk ends, so a neighbour with other heights never
  // shows a gap to the sky.
  for (const end of [0, cols]) {
    for (let j = 0; j < nz - 1; j++) {
      const k0 = (end * nz + j) * 3;
      const k1 = (end * nz + j + 1) * 3;
      const x = pos[k0]!;
      const y0 = pos[k0 + 1]!;
      const y1 = pos[k1 + 1]!;
      const z0 = pos[k0 + 2]!;
      const z1 = pos[k1 + 2]!;
      c.setRGB(colr[k0]!, colr[k0 + 1]!, colr[k0 + 2]!).multiplyScalar(0.8);
      // Both windings, so it shows from either side.
      kit.far.tri(x, y0, z0, x, y1, z1, x, y0 - 40, z0, 0, 1, 0, c);
      kit.far.tri(x, y1, z1, x, y1 - 40, z1, x, y0 - 40, z0, 0, 1, 0, c);
      kit.far.tri(x, y0, z0, x, y0 - 40, z0, x, y1, z1, 0, 1, 0, c);
      kit.far.tri(x, y1, z1, x, y0 - 40, z0, x, y1 - 40, z1, 0, 1, 0, c);
    }
  }
}

export interface WaterArea {
  x0: number;
  x1: number;
  /** Near and far edge (z), near > far. */
  zNear: number;
  zFar: number;
  /** Surface height (default WATER_Y). */
  y?: number;
}

/**
 * Water surfaces (one mesh for all areas of the chunk, the shared water material). The ground
 * shapes the shores: wherever it rises above the surface, there is land.
 * paint(x, z, out) colours each vertex (water near shores, waterDeep in the middle).
 */
export function buildWater(kit: Kit, areas: WaterArea[], paint: (x: number, z: number, out: THREE.Color) => void): void {
  if (!areas.length) return;
  const parts: THREE.BufferGeometry[] = [];
  const c = new THREE.Color();
  for (const a of areas) {
    const w = a.x1 - a.x0;
    const d = a.zNear - a.zFar;
    if (w <= 0 || d <= 0) continue;
    const sx = Math.max(1, Math.ceil(w / 16));
    const sz = Math.max(1, Math.ceil(d / 40));
    const geo = new THREE.PlaneGeometry(w, d, sx, sz).rotateX(-Math.PI / 2);
    geo.deleteAttribute('normal');
    geo.translate(a.x0 + w / 2, a.y ?? WATER_Y, (a.zNear + a.zFar) / 2);
    const p = geo.getAttribute('position');
    const cols = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      paint(p.getX(i), p.getZ(i), c);
      cols.set([c.r, c.g, c.b], i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(p.count * 3).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    geo.deleteAttribute('uv');
    parts.push(geo.toNonIndexed());
    geo.dispose();
  }
  if (!parts.length) return;
  const geo = parts.length === 1 ? parts[0]! : mergeSimple(parts);
  geo.computeBoundingSphere();
  const mesh = new THREE.Mesh(geo, water());
  mesh.name = 'water';
  mesh.renderOrder = 2;
  kit.group.add(mesh);
}

function mergeSimple(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const keys = ['position', 'normal', 'color'] as const;
  const out = new THREE.BufferGeometry();
  for (const k of keys) {
    const arrays = parts.map((p) => p.getAttribute(k).array as Float32Array);
    const total = arrays.reduce((n, a) => n + a.length, 0);
    const merged = new Float32Array(total);
    let o = 0;
    for (const a of arrays) {
      merged.set(a, o);
      o += a.length;
    }
    out.setAttribute(k, new THREE.BufferAttribute(merged, 3));
  }
  parts.forEach((p) => p.dispose());
  return out;
}

/** The x stretches of the chunk (with a margin) where the world has water at the play plane. */
export function wetRuns(world: World, x0: number, x1: number, step = 4): { x0: number; x1: number }[] {
  const runs: { x0: number; x1: number }[] = [];
  let start: number | null = null;
  for (let x = x0 - 80; x <= x1 + 80; x += step) {
    const wet = isWet(world, x);
    if (wet && start === null) start = x;
    if (!wet && start !== null) {
      runs.push({ x0: start, x1: x });
      start = null;
    }
  }
  if (start !== null) runs.push({ x0: start, x1: x1 + 80 });
  return runs;
}
