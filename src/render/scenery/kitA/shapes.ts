/** Small shape helpers for kit A on top of the style kit. */
import * as THREE from 'three';
import { hashN } from './noise';

/** A plain box with its base at y = 0 (for small parts where a bevel would not show). */
export function block(w: number, h: number, d: number, at: readonly [number, number, number] = [0, 0, 0], rot: readonly [number, number, number] = [0, 0, 0]): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(0, h / 2, 0);
  g.rotateX(rot[0]);
  g.rotateY(rot[1]);
  g.rotateZ(rot[2]);
  g.translate(at[0], at[1], at[2]);
  return g;
}

/** A body of revolution around the vertical axis: profile lists [y, radius] from bottom to top. */
export function vlathe(profile: readonly (readonly [number, number])[], segments = 10, phase = 0): THREE.BufferGeometry {
  const pts = profile.map(([y, r]) => new THREE.Vector2(Math.max(r, 0.0001), y));
  return new THREE.LatheGeometry(pts, segments, phase);
}

/** A soft lumpy ball (canopies, bushes, wool): smooth normals, gentle bumps. */
export function lump(r: number, seed: number, wide = 8, tall = 6, amount = 0.13): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(r, wide, tall);
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const k = 1 + (hashN(Math.round(x * 50), Math.round(y * 50) * 131 + Math.round(z * 50), seed) - 0.5) * 2 * amount;
    pos.setXYZ(i, x * k, y * k, z * k);
  }
  g.computeVertexNormals();
  return g;
}

/** An extruded outline standing up (extruded along +y), base at y = 0. Outline is [x, z]. */
export function prism(outline: readonly (readonly [number, number])[], height: number, bevel = 0.4): THREE.BufferGeometry {
  const shape = new THREE.Shape(outline.map(([x, z]) => new THREE.Vector2(x, -z)));
  const depth = Math.max(height - bevel * 2, 0.05);
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 4 });
  g.rotateX(-Math.PI / 2);
  g.translate(0, bevel, 0);
  return g;
}

/** A flat outline [x, y] extruded along z, centred on z = 0 (gables, sails, signs). */
export function plate(outline: readonly (readonly [number, number])[], thickness: number, bevel = 0.08): THREE.BufferGeometry {
  const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
  const depth = Math.max(thickness - bevel * 2, 0.02);
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 4 });
  g.translate(0, 0, -depth / 2);
  return g;
}

/** Moves/turns a geometry in place and returns it. */
export function at<T extends THREE.BufferGeometry>(g: T, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, s: number | readonly [number, number, number] = 1): T {
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')),
    typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(s[0], s[1], s[2]),
  );
  g.applyMatrix4(m);
  return g;
}

/**
 * A clump of leaves: a ball with a dozen soft bulges, so its outline is scalloped like a drawn
 * tree. `up` lifts the normals toward the sky a little: whole crowns are lit as one.
 */
export function foliage(r: number, seed: number, wide = 10, tall = 7, bulge = 0.2): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(r, wide, tall);
  const pos = g.getAttribute('position');
  const dirs: [number, number, number][] = [];
  for (let i = 0; i < 13; i++) {
    const y = 1 - ((i + 0.5) / 13) * 1.75;
    const a = i * 2.39996 + hashN(i, seed, 3) * 0.9 + seed;
    const k = Math.sqrt(Math.max(0, 1 - y * y));
    dirs.push([Math.cos(a) * k, y, Math.sin(a) * k]);
  }
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) / r;
    const y = pos.getY(i) / r;
    const z = pos.getZ(i) / r;
    let best = -1;
    for (const d of dirs) best = Math.max(best, x * d[0] + y * d[1] + z * d[2]);
    const k = 1 - bulge * 0.55 + bulge * Math.pow(Math.max(0, best), 5);
    pos.setXYZ(i, x * r * k, (y < 0 ? y * 0.82 : y) * r * k, z * r * k);
  }
  g.computeVertexNormals();
  return g;
}
