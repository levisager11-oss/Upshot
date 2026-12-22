/**
 * Builds a chunk's ground (one crisp-quilted mesh with smooth light), its water surface (vertex
 * coloured by depth: foam at the shore, turquoise shallows, deep blue far out) and a low skirt
 * that runs far ahead and behind so the world never shows an edge past the last chunk.
 */
import * as THREE from 'three';
import type { Column, Field, Sample } from './field';
import { groundColor, waterColor, type QuadInfo } from './ground';

export const COL_STEP = 6;

/** Rows of the ground grid, front (toward the camera) to back. */
export const ROWS: readonly number[] = [
  470, 360, 270, 200, 145, 105, 75, 52, 36, 24, 15, 8, 0, -8, -15, -21, -27, -34, -42, -51, -61, -72, -85, -100, -117, -136, -158, -183, -212, -245, -283, -327,
  -378, -436, -503, -580, -668, -770, -887, -1020, -1170, -1340, -1530, -1750, -2000, -2300, -2700, -3600,
];

export interface GroundBuild {
  ground: THREE.BufferGeometry;
  water: THREE.BufferGeometry | null;
  /** Heights of the grid (for placing things): [col][row]. */
  heights: Float32Array;
  cols: number;
}

const tmpS: Sample = { h: 0, wet: 0 };
const color = new THREE.Color();

export function buildGround(field: Field, x0: number, x1: number, opts: { skirt?: boolean } = {}): GroundBuild {
  const world = field.world;
  const nc = Math.round((x1 - x0) / COL_STEP) + 1;
  const nr = ROWS.length;
  // Heights and wetness with one extra column each side (for normals).
  const W = nc + 2;
  const H = new Float32Array(W * nr);
  const WET = new Float32Array(W * nr);
  const cols: Column[] = [];
  for (let i = -1; i <= nc; i++) {
    const x = x0 + i * COL_STEP;
    const c = field.col(x);
    cols.push(c);
    for (let j = 0; j < nr; j++) {
      field.at(c, ROWS[j]!, tmpS);
      H[(i + 1) * nr + j] = tmpS.h;
      WET[(i + 1) * nr + j] = tmpS.wet;
    }
  }
  const h = (i: number, j: number): number => H[(i + 1) * nr + j]!;
  const wet = (i: number, j: number): number => WET[(i + 1) * nr + j]!;
  // Smooth normals per vertex.
  const N = new Float32Array(nc * nr * 3);
  for (let i = 0; i < nc; i++) {
    for (let j = 0; j < nr; j++) {
      const dhdx = (h(i + 1, j) - h(i - 1, j)) / (2 * COL_STEP);
      const j0 = Math.max(0, j - 1);
      const j1 = Math.min(nr - 1, j + 1);
      const dhdz = (h(i, j1) - h(i, j0)) / (ROWS[j1]! - ROWS[j0]!);
      const len = Math.hypot(dhdx, 1, dhdz);
      const o = (i * nr + j) * 3;
      N[o] = -dhdx / len;
      N[o + 1] = 1 / len;
      N[o + 2] = -dhdz / len;
    }
  }

  const quads = (nc - 1) * (nr - 1);
  const pos = new Float32Array(quads * 18);
  const nor = new Float32Array(quads * 18);
  const colArr = new Float32Array(quads * 18);
  const srf = new Float32Array(quads * 6);
  let code = 0;
  const q: QuadInfo = { x: 0, z: 0, h: 0, wet: 0, row: 0, slope: 0, col: cols[1]! };
  let o = 0;
  // Fields have straight edges and one colour each; sand and dunes flow, so there every corner has its own.
  const soft = new Float32Array(nc * nr * 3).fill(-1);
  const corner = (i: number, j: number): void => {
    const k = (i * nr + j) * 3;
    if (soft[k]! < 0) {
      q.x = x0 + i * COL_STEP;
      q.z = ROWS[j]!;
      q.h = h(i, j);
      q.wet = wet(i, j);
      q.slope = 1 - N[k + 1]!;
      q.col = cols[i + 1]!;
      groundColor(world, q, color);
      soft[k] = color.r;
      soft[k + 1] = color.g;
      soft[k + 2] = color.b;
    }
    color.setRGB(soft[k]!, soft[k + 1]!, soft[k + 2]!);
  };
  let flows = false;
  const put = (i: number, j: number): void => {
    if (flows) corner(i, j);
    pos[o] = x0 + i * COL_STEP;
    pos[o + 1] = h(i, j);
    pos[o + 2] = ROWS[j]!;
    const n = (i * nr + j) * 3;
    nor[o] = N[n]!;
    nor[o + 1] = N[n + 1]!;
    nor[o + 2] = N[n + 2]!;
    srf[o / 3] = code;
    colArr[o] = color.r;
    colArr[o + 1] = color.g;
    colArr[o + 2] = color.b;
    o += 3;
  };
  let anyWet = false;
  for (let i = 0; i < nc - 1; i++) {
    for (let j = 0; j < nr - 1; j++) {
      const hc = (h(i, j) + h(i + 1, j) + h(i, j + 1) + h(i + 1, j + 1)) / 4;
      const wc = (wet(i, j) + wet(i + 1, j) + wet(i, j + 1) + wet(i + 1, j + 1)) / 4;
      const hmax = Math.max(h(i, j), h(i + 1, j), h(i, j + 1), h(i + 1, j + 1));
      if (Math.min(h(i, j), h(i + 1, j), h(i, j + 1), h(i + 1, j + 1)) < -0.02) anyWet = true;
      // Under the (opaque) water: nothing to draw.
      if (hmax < -0.3) continue;
      q.x = x0 + (i + 0.5) * COL_STEP;
      q.z = (ROWS[j]! + ROWS[j + 1]!) / 2;
      q.h = hc;
      q.wet = wc;
      q.row = j;
      q.slope = 1 - (N[(i * nr + j) * 3 + 1]! + N[((i + 1) * nr + j + 1) * 3 + 1]!) / 2;
      q.col = cols[i + 1]!;
      code = groundColor(world, q, color);
      flows = !q.col.comps.some((c) => c.id === 'meadows' && c.w > 0.5);
      quad(i, j, h, put);
    }
  }
  let ground = new THREE.BufferGeometry();
  ground.setAttribute('position', new THREE.BufferAttribute(pos.slice(0, o), 3));
  ground.setAttribute('normal', new THREE.BufferAttribute(nor.slice(0, o), 3));
  ground.setAttribute('color', new THREE.BufferAttribute(colArr.slice(0, o), 3));
  ground.setAttribute('surf', new THREE.BufferAttribute(srf.slice(0, o / 3), 1));
  if (opts.skirt !== false) {
    const skirt = buildSkirt(field, x0, x1);
    const merged = joinGeometries([ground, skirt]);
    ground.dispose();
    skirt.dispose();
    ground = merged;
  }
  ground.boundingSphere = new THREE.Sphere(new THREE.Vector3((x0 + x1) / 2, 0, -1100), 3000);

  let water: THREE.BufferGeometry | null = null;
  if (anyWet) water = buildWater(field, x0, nc, nr, h, wet);
  const heights = new Float32Array(nc * nr);
  for (let i = 0; i < nc; i++) for (let j = 0; j < nr; j++) heights[i * nr + j] = h(i, j);
  return { ground, water, heights, cols: nc };
}

/** Two triangles, split along the diagonal whose ends are most alike: shores and banks run smooth instead of in teeth. */
function quad(i: number, j: number, h: (i: number, j: number) => number, put: (i: number, j: number) => void): void {
  const other = Math.abs(h(i, j) - h(i + 1, j + 1)) < Math.abs(h(i + 1, j) - h(i, j + 1));
  put(i, j);
  put(i + 1, j);
  if (other) {
    put(i + 1, j + 1);
    put(i, j);
    put(i + 1, j + 1);
  } else {
    put(i, j + 1);
    put(i + 1, j);
    put(i + 1, j + 1);
  }
  put(i, j + 1);
}

function buildWater(field: Field, x0: number, nc: number, nr: number, h: (i: number, j: number) => number, _wet: (i: number, j: number) => number): THREE.BufferGeometry {
  const world = field.world;
  const pos: number[] = [];
  const col: number[] = [];
  const nor: number[] = [];
  const c = new THREE.Color();
  const put = (i: number, j: number): void => {
    const x = x0 + i * COL_STEP;
    pos.push(x, 0, ROWS[j]!);
    nor.push(0, 1, 0);
    waterColor(world, x, -h(i, j), c, ROWS[j]!);
    col.push(c.r, c.g, c.b);
  };
  for (let i = 0; i < nc - 1; i++) {
    for (let j = 0; j < nr - 1; j++) {
      if (Math.min(h(i, j), h(i + 1, j), h(i, j + 1), h(i + 1, j + 1)) >= -0.02) continue;
      quad(i, j, h, put);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(x0 + nc * 3, 0, -1100), 3000);
  return g;
}

const SKIRT_ROWS = [470, 145, 36, 0, -51, -158, -436, -887, -1530, -2700, -3600];

/**
 * A coarse, lowered copy of the ground that reaches 1,600 m ahead and 800 m behind the chunk.
 * Real chunks cover it where they exist; past the last chunk it fills the view to the haze.
 * Every vertex sits below the lowest real ground nearby, so it never pokes through.
 */
function buildSkirt(field: Field, x0: number, x1: number): THREE.BufferGeometry {
  const world = field.world;
  const xsAhead = [x1, x1 + 200, x1 + 400, x1 + 600, x1 + 800, x1 + 1100, x1 + 1600, x1 + 2400, x1 + 3600];
  const xsBehind = [x0 - 3600, x0 - 2000, x0 - 1200, x0 - 800, x0 - 500, x0 - 300, x0 - 150, x0];
  const pos: number[] = [];
  const col: number[] = [];
  const nor: number[] = [];
  const srf: number[] = [];
  const c = new THREE.Color();
  const s: Sample = { h: 0, wet: 0 };
  const strip = (xs: number[]): void => {
    const nx = xs.length;
    const nr = SKIRT_ROWS.length;
    const hh = new Float32Array(nx * nr);
    const ww = new Float32Array(nx * nr);
    for (let i = 0; i < nx; i++) {
      for (let j = 0; j < nr; j++) {
        const zc = SKIRT_ROWS[j]!;
        const zLo = SKIRT_ROWS[Math.min(nr - 1, j + 1)]!;
        const zHi = SKIRT_ROWS[Math.max(0, j - 1)]!;
        let lo = Infinity;
        let wsum = 0;
        let cnt = 0;
        for (let dx = -200; dx <= 200; dx += 100) {
          const cc = field.col(Math.round((xs[i]! + dx) / 50) * 50);
          for (const z of [zHi, zc, zLo]) {
            field.at(cc, z, s);
            lo = Math.min(lo, s.h);
            wsum += s.wet;
            cnt++;
          }
        }
        // Lower the further from its own chunk, so the skirts of neighbouring chunks never fight.
        hh[i * nr + j] = Math.min(lo, 0) - 8 - 0.012 * Math.max(xs[i]! - x1, x0 - xs[i]!, 0);
        ww[i * nr + j] = wsum / cnt;
      }
    }
    for (let i = 0; i < nx - 1; i++) {
      for (let j = 0; j < nr - 1; j++) {
        const xm = (xs[i]! + xs[i + 1]!) / 2;
        const zm = (SKIRT_ROWS[j]! + SKIRT_ROWS[j + 1]!) / 2;
        const wm = (ww[i * nr + j]! + ww[(i + 1) * nr + j + 1]!) / 2;
        let code = 0;
        if (wm > 0.5) waterColor(world, xm, 6, c, zm);
        else code = groundColor(world, { x: xm, z: zm, h: 5, wet: 0, row: j, slope: 0, col: field.col(Math.round(xm / 50) * 50) }, c);
        const v = (ii: number, jj: number): void => {
          pos.push(xs[ii]!, hh[ii * nr + jj]!, SKIRT_ROWS[jj]!);
          nor.push(0, 1, 0);
          col.push(c.r, c.g, c.b);
          srf.push(code);
        };
        v(i, j);
        v(i + 1, j);
        v(i, j + 1);
        v(i + 1, j);
        v(i + 1, j + 1);
        v(i, j + 1);
      }
    }
  };
  strip(xsAhead);
  strip(xsBehind);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('surf', new THREE.Float32BufferAttribute(srf, 1));
  return g;
}

/** Joins non-indexed geometries with position, normal, colour and surface. */
export function joinGeometries(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let n = 0;
  for (const g of list) n += g.getAttribute('position').count;
  const out = new THREE.BufferGeometry();
  for (const [name, size] of [['position', 3], ['normal', 3], ['color', 3], ['surf', 1]] as const) {
    const arr = new Float32Array(n * size);
    let o = 0;
    for (const g of list) {
      const a = g.getAttribute(name).array as Float32Array;
      arr.set(a, o);
      o += a.length;
    }
    out.setAttribute(name, new THREE.BufferAttribute(arr, size));
  }
  return out;
}
