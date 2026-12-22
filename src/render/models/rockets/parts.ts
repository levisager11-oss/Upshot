/**
 * The workshop's shared parts: every rocket body is built from these, so the five read as one
 * family (same bells, same rolled seams, same portholes, same rivets), and they all end the same
 * way: one merged toon mesh, one glowing mesh for the hot insides of the bells and one halo.
 */
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { RocketModel, RocketMood } from '../../contracts';
import { ACCENT, HERO_SELF, ball, donut, glow, halo, lathe, merge, paintLit, place, shade, slab, surf, toon, type Hex, type Surf } from '../../style';
import { buildPilot, type PilotSpec } from './pilot';

export const TAU = Math.PI * 2;
/** Turns a donut (which lies in the XY plane) so it rings the rocket's X axis. */
export const AROUND_X: [number, number, number] = [0, Math.PI / 2, 0];

/** What a part is made of when nobody says so: guessed from its paint. */
const KIND = new Map<number, Surf>([
  [ACCENT.metal, 'metal'], [ACCENT.metalDark, 'metal'], [ACCENT.dark, 'metal'], [ACCENT.wood, 'planks'], [ACCENT.woodDark, 'planks'], [ACCENT.rope, 'cloth'], [ACCENT.glass, 'plain'], [ACCENT.white, 'metal'], [0xffffff, 'plain'],
]);

/** Collects the painted parts of one rocket. */
export class Parts {
  readonly list: THREE.BufferGeometry[] = [];
  add(g: THREE.BufferGeometry): THREE.BufferGeometry {
    this.list.push(g);
    return g;
  }
  /** Adds a part with the style's standard paint job. */
  lit(g: THREE.BufferGeometry, color: Hex, amount?: number, kind?: Surf): THREE.BufferGeometry {
    return this.add(surf(paintLit(g, color, amount), kind ?? KIND.get(color) ?? 'paint'));
  }
}

/** The radius of a profile (tail to nose) at x. */
export function radiusOn(profile: readonly (readonly [number, number])[], x: number): number {
  for (let i = 1; i < profile.length; i++) {
    const [x0, r0] = profile[i - 1]!;
    const [x1, r1] = profile[i]!;
    if (x <= x1) return r0 + ((r1 - r0) * Math.max(0, x - x0)) / (x1 - x0);
  }
  return 0;
}

/* ───────────── Workshop marks: patches, bolts, dents, plasters, numbers ───────────── */

/** Lays a flat part (facing +z) on the hull at x, angle a round the X axis (0 = top, quarter turn = the side we see). */
export function onHull(g: THREE.BufferGeometry, x: number, a: number, r: number, turn = 0): THREE.BufferGeometry {
  if (turn) g.rotateZ(turn);
  return place(g, { rot: [a - Math.PI / 2, 0, 0], at: [x, Math.cos(a) * r, Math.sin(a) * r] });
}

/** A hexagonal bolt head on the hull. */
export function bolt(p: Parts, x: number, a: number, r: number, size = 0.036, color: Hex = ACCENT.metal): void {
  p.lit(onHull(new THREE.CylinderGeometry(size * 0.8, size, size * 1.1, 6).rotateX(Math.PI / 2), x, a, r + size * 0.3), color, 0.3, 'metal');
}

/** A sheet of metal bolted over a hole: `w` long, `arc` radians round the hull. */
export function patch(p: Parts, x: number, a: number, r: number, w: number, arc: number, color: Hex, boltColor: Hex = ACCENT.metal): void {
  const e = 0.016;
  p.lit(shell([[x - w / 2, r], [x - w / 2 + e, r + 0.024], [x + w / 2 - e, r + 0.024], [x + w / 2, r]], a - arc / 2, a + arc / 2, 5), color, 0.16, 'metal');
  for (const dx of [-1, 1]) for (const da of [-1, 1]) bolt(p, x + dx * (w / 2 - 0.045), a + da * (arc / 2 - 0.05 / r), r + 0.02, 0.026, boltColor);
}

/** A dent: a shaded hollow with a bright lower lip. */
export function dent(p: Parts, x: number, a: number, r: number, size: number, hull: Hex): void {
  p.lit(onHull(place(ball(size, 14, 6), { scale: [1, 0.8, 0.09] }), x, a, r + 0.002), shade(hull, -0.3), 0);
  p.lit(onHull(place(new THREE.TorusGeometry(size * 0.86, size * 0.1, 4, 10, Math.PI * 0.8), { rot: [0, 0, Math.PI * 1.1], scale: [1, 0.8, 0.4] }), x, a, r + 0.008), shade(hull, 0.45), 0);
}

/** A crossed sticking plaster. */
export function plaster(p: Parts, x: number, a: number, r: number, size: number, turn = 0.5): void {
  const strip = (): THREE.BufferGeometry => slab(roundRect(size * 2, size * 0.62, size * 0.3), 0.03, 0.01);
  p.lit(onHull(strip(), x, a, r + 0.012, turn), 0xf7c897, 0.1, 'cloth');
  p.lit(onHull(strip(), x, a, r + 0.03, turn + Math.PI / 2), 0xf7c897, 0.1, 'cloth');
  p.lit(onHull(slab(roundRect(size * 0.6, size * 0.6, size * 0.08), 0.02, 0.006), x, a, r + 0.05, turn), 0xfde6c8, 0.1, 'cloth');
}

function roundRect(w: number, h: number, r: number): [number, number][] {
  const out: [number, number][] = [];
  for (const [cx, cy, a0] of [[w / 2 - r, h / 2 - r, 0], [-w / 2 + r, h / 2 - r, 1], [-w / 2 + r, -h / 2 + r, 2], [w / 2 - r, -h / 2 + r, 3]] as const) {
    for (let i = 0; i <= 3; i++) out.push([cx + Math.cos((a0 + i / 3) * (Math.PI / 2)) * r, cy + Math.sin((a0 + i / 3) * (Math.PI / 2)) * r]);
  }
  return out;
}

export function starShape(r: number, inner = 0.46, n = 5): [number, number][] {
  return Array.from({ length: n * 2 }, (_, i) => {
    const a = Math.PI / 2 + (i * Math.PI) / n;
    const k = i % 2 ? r * inner : r;
    return [Math.cos(a) * k, Math.sin(a) * k];
  });
}

const DIGITS: Record<string, [number, number][][]> = {
  '1': [[[-0.16, 0.3], [0.06, 0.5], [0.06, -0.5]]],
  '2': [[[-0.26, 0.26], [-0.12, 0.48], [0.14, 0.48], [0.26, 0.24], [0.1, -0.06], [-0.27, -0.48], [0.3, -0.48]]],
  '3': [[[-0.24, 0.46], [0.22, 0.46], [-0.02, 0.1], [0.24, -0.02], [0.24, -0.34], [0, -0.5], [-0.26, -0.36]]],
  '4': [[[0.12, -0.5], [0.12, 0.5], [-0.3, -0.16], [0.32, -0.16]]],
  '5': [[[0.24, 0.48], [-0.2, 0.48], [-0.24, 0.06], [0.06, 0.1], [0.27, -0.16], [0.08, -0.48], [-0.25, -0.38]]],
  '7': [[[-0.26, 0.48], [0.27, 0.48], [-0.06, -0.5]]],
  '8': [[[0, 0.04], [-0.22, 0.26], [0, 0.5], [0.22, 0.26], [0, 0.04], [-0.27, -0.22], [0, -0.5], [0.27, -0.22], [0, 0.04]]],
};

/** A hand-painted racing number on the hull, `h` high. */
export function racingNumber(p: Parts, text: string, x: number, a: number, r: number, h: number, color: Hex): void {
  [...text].forEach((ch, i) => {
    const off = (i - (text.length - 1) / 2) * 0.72 * h;
    for (const line of DIGITS[ch] ?? []) {
      const path = new THREE.CurvePath<THREE.Vector3>();
      const pts = line.map(([u, v]) => new THREE.Vector3(u * h, v * h, 0));
      const sharp = ch === '1' || ch === '4' || ch === '7';
      if (sharp) for (let k = 1; k < pts.length; k++) path.add(new THREE.LineCurve3(pts[k - 1]!, pts[k]!));
      const g = new THREE.TubeGeometry(sharp ? (path as unknown as THREE.Curve<THREE.Vector3>) : new THREE.CatmullRomCurve3(pts, false, 'centripetal'), sharp ? 18 : 26, h * 0.085, 6);
      for (const e of [pts[0]!, pts[pts.length - 1]!]) p.lit(onHull(place(ball(h * 0.085, 6, 4), { scale: [1, 1, 0.4], at: [e.x + off, e.y, 0] }), x, a, r + 0.012), color, 0.05);
      p.lit(onHull(place(g, { scale: [1, 1, 0.4], at: [off, 0, 0] }), x, a, r + 0.012), color, 0.05);
    }
  });
}

/** A round badge with a rim. */
export function badge(p: Parts, x: number, a: number, r: number, size: number, field: Hex, rim: Hex): void {
  p.lit(onHull(new THREE.CylinderGeometry(size, size, 0.04, 22).rotateX(Math.PI / 2), x, a, r), field, 0.08);
  p.lit(onHull(donut(size, size * 0.11, 22, 5), x, a, r + 0.02), rim, 0.2, 'metal');
}

/** A welded seam: a ring of beads. */
export function weld(p: Parts, x: number, r: number, color: Hex, n = 26, size = 0.03): void {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    p.lit(place(ball(size, 6, 4), { scale: [0.8, 1, 1.25], rot: [a, 0, 0], at: [x + (i % 2) * 0.008, Math.cos(a) * r, Math.sin(a) * r] }), color, 0.25, 'metal');
  }
}

/** An open cockpit on top of the hull with a rolled rim and a little windscreen; the pilot sits at (x, y). */
export function cockpit(p: Parts, x: number, y: number, r: number, hull: Hex, rim: Hex): void {
  p.lit(place(new THREE.CylinderGeometry(r * 1.05, r * 1.32, 0.24, 22, 1, true), { scale: [1.18, 1, 1], at: [x, y - 0.11, 0] }), hull);
  p.lit(place(donut(r * 1.04, 0.045, 24, 7), { rot: [Math.PI / 2, 0, 0], scale: [1.18, 1, 1], at: [x, y + 0.01, 0] }), rim, 0.2, 'cloth');
  p.lit(place(new THREE.CylinderGeometry(r, r, 0.02, 18), { scale: [1.18, 1, 1], at: [x, y - 0.02, 0] }), 0x4a3040, 0, 'plain');
  // Windscreen: a slice of a cylinder leaning back.
  const glass = new THREE.CylinderGeometry(r * 1.02, r * 1.2, 0.1, 14, 1, true, Math.PI / 2 - 0.95, 1.9);
  p.lit(place(glass, { at: [x + r * 0.26, y + 0.055, 0] }), 0xa8ecff, 0.2, 'plain');
  const top = new THREE.TorusGeometry(r * 1.02, 0.018, 5, 14, 1.9).rotateX(Math.PI / 2).rotateY(0.95);
  p.lit(place(top, { at: [x + r * 0.26, y + 0.105, 0] }), ACCENT.metal, 0.2, 'metal');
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
export function seam(p: Parts, x: number, radius: number, color: Hex, thick = 0.035, around = 28): void {
  p.lit(place(donut(radius, thick, Math.max(around, 26), 6), { rot: AROUND_X, at: [x, 0, 0] }), color);
}

/** A ring of rivets around the X axis. */
export function rivets(p: Parts, x: number, radius: number, count: number, color: Hex, size = 0.035, phase = 0.3, only?: (a: number) => boolean): void {
  for (let i = 0; i < count; i++) {
    const a = (i / count) * TAU + phase;
    if (only && !only(a)) continue;
    p.lit(place(ball(size, 8, 5), { at: [x, Math.cos(a) * radius, Math.sin(a) * radius] }), color);
  }
}

/** A round porthole facing ±z: trim rim, glass and a white glint. */
export function porthole(p: Parts, x: number, y: number, z: number, side: number, r: number, trim: Hex, tilt = 0): void {
  // Built facing +z at the origin, then mirrored to the side and tipped up by `tilt`.
  const rot: [number, number, number] = [-side * tilt, side < 0 ? Math.PI : 0, 0];
  const put = (g: THREE.BufferGeometry, dz: number): THREE.BufferGeometry => place(place(g, { at: [0, 0, dz] }), { rot, at: [x, y, z] });
  p.lit(put(donut(r * 1.1, r * 0.28, 22, 7), 0), trim, 0.2, 'metal');
  p.lit(put(place(ball(r, 16, 7), { scale: [1, 1, 0.35] }), -0.03), ACCENT.glass, 0.3);
  p.lit(put(place(ball(r * 0.26, 8, 5), { scale: [1.5, 0.8, 0.3], rot: [0, 0, 0.7], at: [-r * 0.34, r * 0.4, 0] }), r * 0.3 - 0.035), 0xffffff, 0);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.5;
    p.lit(put(place(ball(r * 0.13, 6, 4), { at: [Math.cos(a) * r * 1.12, Math.sin(a) * r * 1.12, r * 0.24] }), 0), shade(trim, -0.35), 0.2, 'metal');
  }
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
  p.lit(place(lathe(profile, 24), { rot, at: [x, y, z] }), 0x515a86, 0.3, 'metal');
  // Cooling rings and a collar of bolts where the bell meets the hull.
  for (const [k, w] of [[0.3, 0.62], [0.6, 0.8]] as const) p.lit(place(place(donut(r * w, Math.max(0.014, r * 0.05), 22, 5), { rot: AROUND_X, at: [-l * k, 0, 0] }), { rot, at: [x, y, z] }), 0x8a94bc, 0.25, 'metal');
  const ring = place(donut(r * 0.99, Math.max(0.028, r * 0.1), 24, 7), { rot: AROUND_X });
  p.lit(place(place(ring, { at: [-l + 0.01, 0, 0] }), { rot, at: [x, y, z] }), rim);
  // The hot disc sits deep in the bell (tilted bells are small burners: close enough).
  return { x: x - l * 0.55 + 0.01, y: y - Math.sin(tilt[0]) * l * 0.5, z: z + Math.sin(tilt[1]) * l * 0.5, r: r * 0.56 };
}

/** One strap-on tank: a capsule with a painted band in the middle, optional straps at the ends. */
export function tank(p: Parts, x: number, y: number, z: number, r: number, l: number, color: Hex, band: Hex, strap: Hex | null): void {
  p.lit(place(pillLow(r, l), { at: [x, y, z] }), color);
  p.lit(place(lathe([[-0.11, r + 0.002], [-0.1, r + 0.014], [0.1, r + 0.014], [0.11, r + 0.002]], 20), { at: [x, y, z] }), band);
  for (const dx of [-l * 0.3, l * 0.3]) p.lit(place(donut(r + 0.008, strap !== null ? 0.026 : 0.016, 20, 5), { rot: AROUND_X, at: [x + dx, y, z] }), strap ?? ACCENT.metalDark, 0.2, 'metal');
  // Filler cap in front, a drop painted on the side.
  p.lit(place(lathe([[0, r * 0.34], [0.05, r * 0.34], [0.07, r * 0.2], [0.075, 0]], 10), { at: [x + l / 2 - 0.02, y, z] }), ACCENT.metalDark, 0.2, 'metal');
  for (const s of [1, -1]) p.lit(place(ball(r * 0.3, 8, 6), { scale: [0.8, 1.15, 0.2], at: [x + l * 0.17 + 0.06, y, z + s * r * 0.98] }), band, 0.05);
}

/** A capsule along X with fewer rings than `pill` (small things at play size need few). */
export function pillLow(r: number, l: number, segments = 16): THREE.BufferGeometry {
  const body = Math.max(l - r * 2, 0.001);
  return new THREE.CapsuleGeometry(r, body, 5, Math.max(segments, 12)).rotateZ(-Math.PI / 2);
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
  /** Who flies it, and where they sit. */
  pilot?: PilotSpec;
  /** Optional moving parts (their geometries are freed on dispose). */
  extra?: THREE.Mesh[];
  animate?: (dt: number, pose: RocketMood) => void;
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
  const pilot = f.pilot ? buildPilot(f.pilot) : null;
  if (pilot) root.add(pilot.group);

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
      const g = new THREE.CircleGeometry(h.r * k, 20).rotateY(-Math.PI / 2);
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
      pilot?.update(dt, pose);
      f.animate?.(dt, pose);
    },
    dispose() {
      body.geometry.dispose();
      hotGeo.dispose();
      emberMat.dispose();
      pilot?.dispose();
      for (const m of f.extra ?? []) m.geometry.dispose();
    },
  };
}
