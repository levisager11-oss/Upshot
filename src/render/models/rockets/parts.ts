/**
 * The workshop's shared parts: every rocket body is built from these, so the five read as one
 * family (same bells, same rolled seams, same portholes, same rivets), and they all end the same
 * way: one merged toon mesh, one glowing mesh for the hot insides of the bells and one halo.
 */
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { RocketModel } from '../../contracts';
import { ACCENT, HERO_SELF, ball, donut, glow, halo, lathe, merge, paintLit, place, toon, type Hex } from '../../style';

export const TAU = Math.PI * 2;
/** Turns a donut (which lies in the XY plane) so it rings the rocket's X axis. */
export const AROUND_X: [number, number, number] = [0, Math.PI / 2, 0];

/** Collects the painted parts of one rocket. */
export class Parts {
  readonly list: THREE.BufferGeometry[] = [];
  add(g: THREE.BufferGeometry): THREE.BufferGeometry {
    this.list.push(g);
    return g;
  }
  /** Adds a part with the style's standard paint job. */
  lit(g: THREE.BufferGeometry, color: Hex, amount?: number): THREE.BufferGeometry {
    return this.add(paintLit(g, color, amount));
  }
}

/**
 * Part of a body of revolution: like `lathe`, but only from `from` to `to` (radians, 0 = top,
 * going down the +z side). For stripes and two-tone shells that must have a crisp edge.
 */
export function shell(profile: readonly (readonly [number, number])[], from: number, to: number, segments: number): THREE.BufferGeometry {
  const pts = profile.map(([x, r]) => new THREE.Vector2(Math.max(r, 0), x));
  // LatheGeometry: x = sin(phi) r, z = cos(phi) r. After rotateZ(-90°) the world y is -sin(phi) r.
  // phi = -90° is the top; our angle a (0 = top, towards +z) is phi = a - 90°.
  const geo = new THREE.LatheGeometry(pts, segments, from - Math.PI / 2, to - from);
  geo.rotateZ(-Math.PI / 2);
  return geo;
}

/** Changes a part's shape point by point, then gives it smooth normals again (no seams). */
export function reshape(geo: THREE.BufferGeometry, fn: (p: THREE.Vector3) => void): THREE.BufferGeometry {
  const pos = geo.getAttribute('position');
  const p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    fn(p);
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  geo.deleteAttribute('normal');
  geo.deleteAttribute('uv');
  const welded = mergeVertices(geo, 1e-4);
  geo.dispose();
  welded.computeVertexNormals();
  return welded;
}

/** A rolled seam: a ring around the X axis at x. */
export function seam(p: Parts, x: number, radius: number, color: Hex, thick = 0.035, around = 16): void {
  p.lit(place(donut(radius, thick, around, 4), { rot: AROUND_X, at: [x, 0, 0] }), color);
}

/** A ring of rivets around the X axis. */
export function rivets(p: Parts, x: number, radius: number, count: number, color: Hex, size = 0.035, phase = 0.3, only?: (a: number) => boolean): void {
  for (let i = 0; i < count; i++) {
    const a = (i / count) * TAU + phase;
    if (only && !only(a)) continue;
    p.lit(place(ball(size, 5, 3), { at: [x, Math.cos(a) * radius, Math.sin(a) * radius] }), color);
  }
}

/** A round porthole facing ±z: trim rim, glass and a white glint. */
export function porthole(p: Parts, x: number, y: number, z: number, side: number, r: number, trim: Hex, tilt = 0): void {
  // Built facing +z at the origin, then mirrored to the side and tipped up by `tilt`.
  const rot: [number, number, number] = [-side * tilt, side < 0 ? Math.PI : 0, 0];
  const put = (g: THREE.BufferGeometry, dz: number): THREE.BufferGeometry => place(place(g, { at: [0, 0, dz] }), { rot, at: [x, y, z] });
  p.lit(put(donut(r * 1.1, r * 0.28, 14, 5), 0), trim);
  p.lit(put(place(ball(r, 10, 6), { scale: [1, 1, 0.35] }), -0.03), ACCENT.glass, 0.3);
  p.lit(put(place(ball(r * 0.3, 5, 4), { scale: [1, 1, 0.3], at: [-r * 0.3, r * 0.38, 0] }), r * 0.3 - 0.035), 0xffffff, 0);
}

/** Where a bell is hot: the glowing disc inside it. */
export interface Hot {
  x: number;
  y: number;
  z: number;
  r: number;
}

/**
 * The family's engine bell: a dark folded-lip bell with a coloured rim, throat at x, opening
 * towards -x. `r` is the rim radius, `l` the length. Returns the hot spot inside it.
 */
export function bell(p: Parts, x: number, y: number, z: number, r: number, l: number, rim: Hex, tilt: [number, number] = [0, 0]): Hot {
  const profile: [number, number][] = [
    [-l * 0.55, r * 0.52],
    [-l + 0.035, r * 0.88],
    [-l, r * 0.97],
    [-l + 0.04, r],
    [-l * 0.45, r * 0.72],
    [-0.02, r * 0.5],
    [0.07, r * 0.6],
  ];
  const rot: [number, number, number] = [0, tilt[1], tilt[0]];
  p.lit(place(lathe(profile, 14), { rot, at: [x, y, z] }), ACCENT.dark, 0.3);
  const ring = place(donut(r * 0.99, Math.max(0.025, r * 0.09), 14, 4), { rot: AROUND_X });
  p.lit(place(place(ring, { at: [-l + 0.01, 0, 0] }), { rot, at: [x, y, z] }), rim);
  // The hot disc sits deep in the bell (tilted bells are small burners: close enough).
  return { x: x - l * 0.55 + 0.01, y: y - Math.sin(tilt[0]) * l * 0.5, z: z + Math.sin(tilt[1]) * l * 0.5, r: r * 0.56 };
}

/** One strap-on tank: a capsule with a painted band in the middle, optional straps at the ends. */
export function tank(p: Parts, x: number, y: number, z: number, r: number, l: number, color: Hex, band: Hex, strap: Hex | null): void {
  p.lit(place(pillLow(r, l), { at: [x, y, z] }), color);
  p.lit(place(lathe([[-0.09, r + 0.012], [0.09, r + 0.012]], 12), { at: [x, y, z] }), band);
  if (strap !== null) for (const dx of [-l * 0.3, l * 0.3]) p.lit(place(donut(r + 0.012, 0.026, 12, 4), { rot: AROUND_X, at: [x + dx, y, z] }), strap);
}

/** A capsule along X with fewer rings than `pill` (small things at play size need few). */
export function pillLow(r: number, l: number, segments = 10): THREE.BufferGeometry {
  const body = Math.max(l - r * 2, 0.001);
  return new THREE.CapsuleGeometry(r, body, 3, segments).rotateZ(-Math.PI / 2);
}

export interface Finish {
  name: string;
  length: number;
  /** Where the exhaust leaves (the main bell's mouth). */
  nozzle: [number, number, number];
  /** Hot discs inside the bells. */
  hot: Hot[];
  /** Size of the soft glow around the engine at full thrust. */
  haloSize: number;
  /** Optional moving parts (their geometries are freed on dispose). */
  extra?: THREE.Mesh[];
  animate?: (dt: number, pose: { thrust: number; speed: number; time: number }) => void;
}

/**
 * Ends every rocket the same way: one merged body mesh, one glowing mesh with all hot discs
 * (they swell with thrust through a morph target, so it is still one draw call), one halo.
 */
export function finish(p: Parts, f: Finish): RocketModel {
  const root = new THREE.Group();
  root.name = `rocket-${f.name}`;
  const body = new THREE.Mesh(merge(p.list), toon({ noFog: true, self: HERO_SELF }));
  body.name = 'body';
  root.add(body);
  for (const m of f.extra ?? []) root.add(m);

  const nozzle = new THREE.Object3D();
  nozzle.name = 'nozzle';
  nozzle.position.set(...f.nozzle);
  root.add(nozzle);

  // Hot discs: an orange disc with a pale core, small at idle; the morph target is full thrust.
  const flame = new THREE.Color(ACCENT.flame);
  const core = new THREE.Color(ACCENT.flameCore);
  const discs: THREE.BufferGeometry[] = [];
  const big: number[] = [];
  for (const h of f.hot) {
    for (const [k, c, dx] of [[1, flame, 0], [0.5, core, -0.012]] as const) {
      const g = new THREE.CircleGeometry(h.r * k, 14).rotateY(-Math.PI / 2);
      g.deleteAttribute('uv');
      const pos = g.getAttribute('position');
      const col = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) {
        col.set([c.r, c.g, c.b], i * 3);
        big.push(h.x + dx, h.y + pos.getY(i) * 1.05, h.z + pos.getZ(i) * 1.05);
        pos.setXYZ(i, h.x + dx, h.y + pos.getY(i) * 0.55, h.z + pos.getZ(i) * 0.55);
      }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      discs.push(g);
    }
  }
  const hotGeo = mergeGeometries(discs, false)!;
  discs.forEach((g) => g.dispose());
  // mergeGeometries keeps the order of vertices, so the big positions line up one to one.
  hotGeo.morphAttributes.position = [new THREE.Float32BufferAttribute(big, 3)];
  const hot = new THREE.Mesh(hotGeo, glow(0xffffff, 1.4, { vertexColors: true }));
  hot.name = 'hot';
  root.add(hot);

  const ember = halo(ACCENT.flame, f.haloSize, 0.35);
  ember.position.set(f.nozzle[0] + 0.05, f.nozzle[1], f.nozzle[2]);
  root.add(ember);
  const emberMat = ember.material as THREE.SpriteMaterial;

  return {
    root,
    nozzle,
    length: f.length,
    update(dt, pose) {
      const k = 0.25 + pose.thrust * 0.75;
      const flicker = Math.sin(pose.time * 31) * 0.5 + Math.sin(pose.time * 47 + 1.3) * 0.5;
      hot.morphTargetInfluences![0] = Math.min(1, Math.max(0, pose.thrust * 0.9 + flicker * 0.08 * pose.thrust + 0.05));
      emberMat.opacity = 0.18 + k * 0.6 + flicker * 0.04 * pose.thrust;
      ember.scale.setScalar(f.haloSize * (0.5 + pose.thrust * 0.62));
      f.animate?.(dt, pose);
    },
    dispose() {
      body.geometry.dispose();
      hotGeo.dispose();
      emberMat.dispose();
      for (const m of f.extra ?? []) m.geometry.dispose();
    },
  };
}
