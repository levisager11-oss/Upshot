/**
 * The pickups' shapes, each built once and shared by every instance. All are centred on the
 * pickup's position, face the camera along +z and stay under 400 triangles.
 */
import * as THREE from 'three';
import { ACCENT, lathe, merge, mix, paint, paintLit, place, shade } from '../../style';
import { block, chamferBox, plate, rod } from '../catapult/kit';

export const COIN_R = 1.6;
export const BIG_SCALE = 1.55;
export const FUEL_H = 3.2;

/** A five-pointed star outline. */
export function star(r: number, inner: number, points = 5): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < points * 2; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / points;
    const rr = i % 2 ? inner : r;
    out.push([Math.cos(a) * rr, Math.sin(a) * rr]);
  }
  return out;
}

/** Profile of a thick coin with a raised rim, from the back face's centre to the front's. */
function coinProfile(r: number): [number, number][] {
  return [
    [-0.15, 0], [-0.15, r * 0.7], [-0.27, r * 0.8], [-0.29, r * 0.9], [-0.22, r],
    [0.22, r], [0.29, r * 0.9], [0.27, r * 0.8], [0.15, r * 0.7], [0.15, 0],
  ];
}

/** Gold coin: thick, raised rim, a star embossed on both faces. Axis along z. */
export function coinGeometry(): THREE.BufferGeometry {
  const r = COIN_R;
  const body = lathe(coinProfile(r), 16).rotateY(-Math.PI / 2);
  paintLit(body, ACCENT.coin, 0.22);
  // Rim a touch lighter, edge darker: paint by radius and depth.
  const pos = body.getAttribute('position');
  const col = body.getAttribute('color');
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const rr = Math.hypot(pos.getX(i), pos.getY(i));
    const z = Math.abs(pos.getZ(i));
    if (rr > r * 0.75 && z > 0.25) c.setHex(ACCENT.coinLight);
    else if (z < 0.23 && rr > r * 0.95) c.setHex(ACCENT.coinDark);
    else continue;
    col.setXYZ(i, c.r, c.g, c.b);
  }
  const parts = [body];
  for (const side of [1, -1]) {
    const s = plate(star(r * 0.55, r * 0.24), 0.12, 0);
    paintLit(s, shade(ACCENT.coinLight, -0.04), 0.1);
    parts.push(place(s, { rot: [0, side > 0 ? 0 : Math.PI, 0], at: [0, -0.02, side * 0.17] }));
  }
  return merge(parts);
}

/** Big coin: an octagonal faceted coin with a cut ruby-gold gem in the middle. */
export function bigCoinGeometry(): THREE.BufferGeometry {
  const r = COIN_R;
  const body = lathe(coinProfile(r), 8).rotateY(-Math.PI / 2).rotateZ(Math.PI / 8);
  const flat = body.toNonIndexed();
  body.dispose();
  flat.computeVertexNormals();
  paintLit(flat, mix(ACCENT.coin, ACCENT.coinLight, 0.2), 0.3);
  const parts: THREE.BufferGeometry[] = [flat];
  // Ring of small studs on the rim.
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const g = new THREE.OctahedronGeometry(0.12, 0);
    parts.push(paint(place(g, { at: [Math.cos(a) * r * 0.85, Math.sin(a) * r * 0.85, 0.3] }), ACCENT.white));
  }
  // The gem: a faceted double cone, sticking out of both faces.
  const gem = new THREE.CylinderGeometry(0.62, 0.62, 0.3, 8, 1).rotateX(Math.PI / 2);
  const tipF = new THREE.ConeGeometry(0.62, 0.42, 8).rotateX(Math.PI / 2).translate(0, 0, 0.36);
  const tipB = new THREE.ConeGeometry(0.62, 0.42, 8).rotateX(-Math.PI / 2).translate(0, 0, -0.36);
  for (const g of [gem, tipF, tipB]) {
    const f = g.toNonIndexed();
    g.dispose();
    f.computeVertexNormals();
    paintLit(f, 0xff5a7a, 0.35);
    parts.push(f);
  }
  // A gold bezel around the gem.
  const bezel = new THREE.TorusGeometry(0.66, 0.09, 4, 12);
  parts.push(paintLit(bezel, ACCENT.coinLight));
  return merge(parts);
}

/** Fuel can: a coral jerrycan with a cream band, X ribs, a three-bar handle and a cap. */
export function fuelGeometry(): THREE.BufferGeometry {
  const w = 2.2;
  const h = FUEL_H;
  const d = 1.25;
  const parts: THREE.BufferGeometry[] = [];
  parts.push(paintLit(chamferBox(w, h, d, 0.3), ACCENT.fuel, 0.2));
  // Cream band around the middle.
  parts.push(paintLit(place(chamferBox(w + 0.08, 0.55, d + 0.08, 0.12), { at: [0, -0.15, 0] }), ACCENT.fuelBand));
  // X ribs on both big faces, above and below the band.
  for (const side of [1, -1]) {
    for (const [cy, hh] of [[0.78, 0.9], [-1.03, 0.7]] as const) {
      const len = Math.hypot(w * 0.62, hh);
      const a = Math.atan2(hh, w * 0.62);
      for (const s of [1, -1]) parts.push(paintLit(place(block(len, 0.16, 0.1), { rot: [0, 0, s * a], at: [0, cy, side * (d / 2 + 0.02)] }), ACCENT.fuelLight));
    }
  }
  // Handle: three bars on top, joined by a grip.
  for (const x of [-0.55, 0, 0.55]) parts.push(paintLit(place(block(0.18, 0.38, 0.22), { at: [x - 0.2, h / 2 + 0.17, 0] }), shade(ACCENT.fuel, -0.12)));
  parts.push(paintLit(rod([-0.95, h / 2 + 0.42, 0], [0.55, h / 2 + 0.42, 0], 0.13, 6), shade(ACCENT.fuel, -0.12)));
  // Spout cap on the front corner.
  parts.push(paintLit(place(new THREE.CylinderGeometry(0.28, 0.3, 0.32, 8), { rot: [0, 0, -0.35], at: [w / 2 - 0.25, h / 2 + 0.1, 0] }), ACCENT.coin));
  parts.push(paintLit(place(new THREE.CylinderGeometry(0.2, 0.2, 0.14, 8), { rot: [0, 0, -0.35], at: [w / 2 - 0.19, h / 2 + 0.28, 0] }), ACCENT.dark));
  return merge(parts);
}

/** Boost ring of radius 1, opening facing along x, with forward-pointing chevrons. */
export function ringGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const torus = new THREE.TorusGeometry(1, 0.085, 5, 24).rotateY(Math.PI / 2);
  paint(torus, ACCENT.ringGlow);
  // Lighter inner edge.
  const pos = torus.getAttribute('position');
  const col = torus.getAttribute('color');
  const c = new THREE.Color(ACCENT.ring);
  for (let i = 0; i < pos.count; i++) if (Math.hypot(pos.getY(i), pos.getZ(i)) < 0.99) col.setXYZ(i, c.r, c.g, c.b);
  parts.push(torus);
  // Chevrons: four around the ring, each a ">" pointing +x, lying on the ring's surface.
  const chev: [number, number][] = [[-0.18, 0.2], [0.04, 0.2], [0.24, 0], [0.04, -0.2], [-0.18, -0.2], [0.02, 0]];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const g = plate(chev, 0.12, 0);
    // Outline is in x-y; stand it so it lies tangent to the ring at angle a around x.
    g.rotateX(Math.PI / 2); // now in x-z
    g.rotateX(a);
    g.translate(0, Math.cos(a) * 1.13, Math.sin(a) * 1.13);
    paint(g, ACCENT.ring);
    parts.push(g);
    const g2 = plate(chev, 0.12, 0);
    g2.rotateX(Math.PI / 2).rotateX(a).translate(-0.42, Math.cos(a) * 1.13, Math.sin(a) * 1.13);
    paint(g2, mix(ACCENT.ring, ACCENT.ringGlow, 0.5));
    parts.push(g2);
  }
  return merge(parts);
}

/** A camera-facing quad (the halos and sparkles turn it toward the camera). */
export function quad(size = 1): THREE.BufferGeometry {
  return new THREE.PlaneGeometry(size, size);
}

/** A four-pointed glint for the big coins. */
export function glintGeometry(): THREE.BufferGeometry {
  const g = plate(star(1, 0.16, 4), 0.02, 0);
  return g;
}
