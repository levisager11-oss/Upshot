/**
 * Things that stand, drive and float about in the evening city, built like kit A's props
 * (kitA/batch.ts): round little cars, a bus, stalls, a kiosk, benches, a fountain, a paddle
 * steamer, an airship, a carousel. Base at y = 0; cars and boats head for +x.
 */
import * as THREE from 'three';
import { ball, cone, donut, post, roundedBox } from '../../style';
import { Proto, type Paint, type PartSpec } from '../kitA/batch';
import { at, block, foliage, plate, vlathe } from '../kitA/shapes';

const cache = new Map<string, Proto>();
function once(key: string, make: () => PartSpec[]): Proto {
  let p = cache.get(key);
  if (!p) {
    p = new Proto(make());
    cache.set(key, p);
  }
  return p;
}

const GLASS: Paint = 0x8fd4ff;
const TYRE: Paint = 0x2a2848;
const IRON: Paint = 0x3a3f78;

function wheels(x: number, z: number, r: number): PartSpec[] {
  return [1, -1].flatMap((a) => [1, -1].flatMap((b) => [
    { geo: at(new THREE.CylinderGeometry(r, r, 0.36, 10), a * x, r, b * z, Math.PI / 2), paint: TYRE } as PartSpec,
    { geo: at(new THREE.CylinderGeometry(r * 0.5, r * 0.5, 0.42, 6), a * x, r, b * z, Math.PI / 2), paint: 0xdfe6ff } as PartSpec,
  ]));
}

/** A round little car, 4.4 m; `$c` is its paint. kind 1 is a taxi, 2 a delivery van. */
export function car(kind: number): Proto {
  return once(`car${kind}`, () => {
    const parts: PartSpec[] = [...wheels(1.35, 0.92, 0.48)];
    if (kind === 2) {
      parts.push(
        { geo: at(roundedBox(4.6, 1.9, 2.1, 0.45, 1), -0.1, 1.5, 0), paint: '$c', surf: 'paint' },
        { geo: at(roundedBox(1.1, 0.8, 2.14, 0.2, 1), 1.35, 1.85, 0), paint: GLASS },
        { geo: at(roundedBox(4.7, 0.35, 2.16, 0.12, 1), -0.1, 1.15, 0), paint: 0xffffff },
        { geo: at(ball(0.42, 9, 6), -0.9, 2.7, 0, 0, 0, 0, [1.4, 1, 1]), paint: 0xffc533 },
      );
    } else {
      parts.push(
        { geo: at(roundedBox(4.4, 0.95, 2.05, 0.42, 1), 0, 0.98, 0), paint: '$c', surf: 'paint' },
        { geo: at(roundedBox(2.5, 1.05, 1.75, 0.48, 1), -0.25, 1.72, 0), paint: '$c', shade: 0.12, surf: 'paint' },
        { geo: at(roundedBox(2.56, 0.56, 1.5, 0.2, 1), -0.25, 1.75, 0), paint: GLASS },
        { geo: at(roundedBox(2.0, 0.54, 1.8, 0.2, 1), -0.25, 1.75, 0), paint: GLASS },
        { geo: at(roundedBox(4.6, 0.24, 2.1, 0.1, 1), 0, 0.7, 0), paint: 0xe9efff, surf: 'metal' },
        { geo: at(ball(0.24, 8, 6), 0.2, 1.75, 0.35), paint: 0xffd2ac },
      );
      if (kind === 1) {
        parts.push({ geo: at(roundedBox(0.9, 0.36, 0.5, 0.1, 1), -0.25, 2.4, 0), paint: 0xffffff });
        for (let i = 0; i < 8; i++) parts.push({ geo: at(roundedBox(0.28, 0.16, 2.12, 0.02, 1), -1.8 + i * 0.5, 1.08 + (i % 2) * 0.16, 0), paint: 0x2a2848 });
      }
    }
    return parts;
  });
}

/** An open double-decker full of sightseers, 9 m. */
export function bus(): Proto {
  return once('bus', () => {
    const parts: PartSpec[] = [
      ...wheels(2.8, 1.2, 0.62),
      { geo: at(roundedBox(9, 2.5, 2.7, 0.4, 1), 0, 1.75, 0), paint: 0xf0343c, surf: 'paint' },
      { geo: at(roundedBox(9.1, 0.3, 2.8, 0.1, 1), 0, 1.35, 0), paint: 0xfff0dc },
      { geo: at(roundedBox(9.0, 0.9, 2.7, 0.2, 1), 0, 3.4, 0), paint: 0xf0343c, surf: 'paint' },
      { geo: at(roundedBox(8.6, 0.5, 2.3, 0.1, 1), 0, 3.68, 0), paint: 0x8a2f3a },
      { geo: at(roundedBox(9.1, 0.16, 2.8, 0.06, 1), 0, 3.88, 0), paint: 0xfff0dc },
    ];
    for (let i = 0; i < 5; i++) parts.push({ geo: at(roundedBox(1.35, 0.95, 2.76, 0.12, 1), -3.4 + i * 1.6, 2.2, 0), paint: 0xffe6a8 });
    for (let i = 0; i < 6; i++) {
      const c = [0x2f8fe8, 0xffc533, 0x3cbc5a, 0xff8fb4, 0xffffff, 0x9a62dc][i]!;
      const z = i % 2 ? 0.55 : -0.5;
      parts.push({ geo: at(ball(0.36, 8, 6), -3.2 + i * 1.25, 4.05, z, 0, 0, 0, [1, 1.2, 1]), paint: c });
      parts.push({ geo: at(ball(0.29, 8, 6), -3.2 + i * 1.25, 4.65, z), paint: i % 3 ? 0xffd2ac : 0xa86a42 });
    }
    return parts;
  });
}

export function bench(): Proto {
  return once('bench', () => [
    ...[0, 1, 2].map((i) => ({ geo: at(roundedBox(2.4, 0.09, 0.18, 0.03, 1), 0, 0.55, -0.2 + i * 0.22), paint: 0xc98a4e }) as PartSpec),
    ...[0, 1].map((i) => ({ geo: at(roundedBox(2.4, 0.18, 0.09, 0.03, 1), 0, 0.82 + i * 0.25, -0.34 - i * 0.05), paint: 0xc98a4e }) as PartSpec),
    ...[-0.95, 0.95].map((x) => ({ geo: at(roundedBox(0.12, 1.1, 0.7, 0.04, 1), x, 0.5, -0.05), paint: IRON }) as PartSpec),
  ]);
}

/** A cart with a giant hot dog on its roof. */
export function hotdog(): Proto {
  return once('hotdog', () => {
    const parts: PartSpec[] = [
      { geo: at(roundedBox(3, 1.2, 1.5, 0.14, 1), 0, 1.05, 0), paint: 0xffc533, surf: 'paint' },
      { geo: at(roundedBox(3.1, 0.14, 1.7, 0.05, 1), 0, 1.7, 0), paint: 0xffffff },
      ...[-1, 1].map((x) => ({ geo: at(new THREE.CylinderGeometry(0.45, 0.45, 0.14, 12), x, 0.45, 0.82, Math.PI / 2), paint: 0xf0343c }) as PartSpec),
      { geo: at(post(0.07, 0.07, 2.2, 6), 0, 1.6, -0.3), paint: 0xffffff },
      { geo: at(roundedBox(2.7, 0.55, 0.95, 0.27, 1), 0, 3.95, -0.3), paint: 0xf5b766 },
      { geo: at(new THREE.CapsuleGeometry(0.27, 2.6, 4, 9), 0, 4.2, -0.3, 0, 0, Math.PI / 2), paint: 0xd8452f },
    ];
    for (let i = 0; i < 7; i++) parts.push({ geo: at(roundedBox(0.42, 0.1, 0.12, 0.04, 1), -1.05 + i * 0.35, 4.48, -0.3 + (i % 2 ? 0.1 : -0.1), 0, i % 2 ? 0.7 : -0.7), paint: 0xffe25c });
    const cloth = new THREE.ConeGeometry(1.8, 0.7, 10, 1, true);
    parts.push({ geo: at(cloth, 0, 3.45, -0.3), paint: 0xf0343c, surf: 'cloth' });
    return parts;
  });
}

/** An advertising column with posters and a little onion roof, 4.2 m. */
export function kiosk(): Proto {
  return once('kiosk', () => {
    const parts: PartSpec[] = [
      { geo: vlathe([[0, 1.0], [0.4, 0.85], [3.0, 0.82], [3.1, 1.1], [3.3, 1.1], [3.7, 0.7], [4.0, 0.3], [4.4, 0.05]], 14), paint: 0x2f8f90, surf: 'paint' },
      { geo: at(ball(0.16, 7, 5), 0, 4.5, 0), paint: 0xffc533 },
    ];
    for (let i = 0; i < 5; i++) {
      const a = i * 1.26 + 0.3;
      parts.push({ geo: at(roundedBox(0.8, 1.9 - (i % 2) * 0.5, 0.06, 0.02, 1), Math.sin(a) * 0.85, 1.75, Math.cos(a) * 0.85, 0, a), paint: [0xffc533, 0xf0343c, 0xffffff, 0xff8fb4, 0x4f8df0][i]! });
    }
    return parts;
  });
}

/** A round fountain with a leaping stone fish, 9 m across. */
export function fountain(): Proto {
  return once('fountain', () => {
    const stone: Paint = 0xc9cdf0;
    const water: Paint = 0x6fd0ff;
    const parts: PartSpec[] = [
      { geo: vlathe([[0, 4.6], [0.9, 4.6], [1.0, 4.4], [1.0, 4.0], [0.6, 3.9]], 22), paint: stone, surf: 'stone' },
      { geo: at(new THREE.CylinderGeometry(4.1, 4.1, 0.2, 22), 0, 0.65, 0), paint: water, lit: 0.2 },
      { geo: vlathe([[0.5, 0.8], [1.8, 0.5], [2.2, 1.9], [2.5, 2.0], [2.5, 1.7], [2.35, 0.1]], 16), paint: stone },
      { geo: at(new THREE.CylinderGeometry(1.7, 1.7, 0.1, 16), 0, 2.45, 0), paint: water, lit: 0.2 },
      { geo: vlathe([[2.4, 0.4], [3.3, 0.3], [3.6, 0.1]], 8), paint: stone },
    ];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const arc = new THREE.TorusGeometry(0.95, 0.09, 5, 9, Math.PI);
      parts.push({ geo: at(arc, Math.cos(a) * 2.3, 2.4, Math.sin(a) * 2.3, 0, -a, 0, [1, 1.1, 1]), paint: 0xe6f8ff, lit: 0.3 });
    }
    parts.push({ geo: at(vlathe([[3.6, 0.1], [4.7, 0.12], [5.0, 0.3], [5.1, 0.05]], 8), 0, 0, 0), paint: 0xe6f8ff, lit: 0.3 });
    return parts;
  });
}

/** A tree in a tub, clipped round, for pavements and roofs. ~3.6 m. */
export function tubTree(v: number): Proto {
  return once(`tub${v}`, () => [
    { geo: vlathe([[0, 0.7], [0.9, 0.85], [1.0, 0.7]], 9), paint: [0xf0705c, 0x4f8df0, 0xffdcb0][v % 3]!, surf: 'stone' },
    { geo: at(post(0.1, 0.13, 1.4, 5), 0, 0.8, 0), paint: 0x7a4a34 },
    { geo: at(foliage(1.15, v + 3, 9, 7), 0, 2.7, 0), paint: '$leaf', surf: 'leaf' },
  ]);
}

/** A paddle steamer, 26 m, hung with lamps, dancers on deck. */
export function steamer(): Proto {
  return once('steamer', () => {
    const hull: [number, number][] = [[-11.5, 0.1], [-10, -0.9], [10, -0.9], [13.5, 1.8], [-12.4, 1.8]];
    const parts: PartSpec[] = [
      { geo: plate(hull, 6, 0.3), paint: 0xfff4e6, surf: 'planks' },
      { geo: at(roundedBox(25.4, 0.45, 6.4, 0.15, 1), 0.3, 1.75, 0), paint: 0xf0343c },
      { geo: at(roundedBox(17, 2.7, 4.6, 0.25, 1), -0.5, 3.3, 0), paint: 0xffffff, surf: 'planks' },
      { geo: at(roundedBox(19.5, 0.35, 6.2, 0.1, 1), -0.5, 4.8, 0), paint: 0x2f8f90 },
      { geo: at(roundedBox(8, 2.2, 3.6, 0.25, 1), 1.5, 6.0, 0), paint: 0xffffff, surf: 'planks' },
      { geo: at(roundedBox(9.6, 0.35, 5, 0.1, 1), 1.5, 7.25, 0), paint: 0x2f8f90 },
    ];
    for (const x of [-1.2, 4.2]) {
      parts.push({ geo: vlathe([[4.9, 0.55], [11, 0.5], [11.1, 0.75], [11.6, 0.75]], 10).translate(x, 0, 0), paint: 0x2a2848 });
      parts.push({ geo: at(new THREE.CylinderGeometry(0.58, 0.58, 1.4, 10), x, 9.4, 0), paint: 0xf0343c });
    }
    // Windows.
    for (let i = 0; i < 7; i++) parts.push({ geo: at(roundedBox(1.3, 1.2, 4.7, 0.12, 1), -7.7 + i * 2.4, 3.45, 0), paint: 0xffdf8a, lit: 0 });
    for (let i = 0; i < 3; i++) parts.push({ geo: at(roundedBox(1.3, 0.95, 3.7, 0.12, 1), -1 + i * 2.5, 6.15, 0), paint: 0xffdf8a, lit: 0 });
    // The paddle wheel.
    parts.push({ geo: at(donut(2.5, 0.16, 20, 5), -12.6, 1.9, 2.0), paint: 0xf0343c });
    parts.push({ geo: at(donut(2.5, 0.16, 20, 5), -12.6, 1.9, -2.0), paint: 0xf0343c });
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      parts.push({ geo: at(roundedBox(1.0, 0.12, 4.3, 0.03, 1), -12.6 + Math.cos(a) * 2.2, 1.9 + Math.sin(a) * 2.2, 0, 0, 0, a), paint: 0xd99a5a });
    }
    // Dancers.
    for (let i = 0; i < 6; i++) {
      const x = -8.6 + i * 1.15;
      parts.push({ geo: at(cone(0.45, 1.2, 7), x, 5.6, i % 2 ? 1.4 : 0.2), paint: [0xff8fb4, 0x4f8df0, 0xffc533, 0x3cbc5a, 0xffffff, 0x9a62dc][i]! });
      parts.push({ geo: at(ball(0.3, 8, 6), x, 6.45, i % 2 ? 1.4 : 0.2), paint: i % 3 ? 0xffd2ac : 0x8a5434 });
    }
    return parts;
  });
}

/** An airship, 46 m, striped like a sweet, with a gondola of sightseers. */
export function airship(): Proto {
  return once('airship', () => {
    const parts: PartSpec[] = [];
    const n = 12;
    // The hull in slices round the long axis, alternating colours.
    for (let i = 0; i < n; i++) {
      const g = new THREE.SphereGeometry(1, 3, 22, (i / n) * Math.PI * 2, (Math.PI * 2) / n);
      parts.push({ geo: at(g, 0, 0, 0, 0, 0, Math.PI / 2, [7.4, 23, 7.4]), paint: i % 2 ? 0xfff2dc : 0xff6f6a, surf: 'cloth' });
    }
    parts.push({ geo: at(cone(1.0, 1.6, 9), 23.2, 0, 0, 0, 0, -Math.PI / 2), paint: 0xffc533 });
    for (const [rx, k] of [[0, 1], [Math.PI, 1], [Math.PI / 2, 0], [-Math.PI / 2, 0]] as const) {
      const fin = plate([[-3.4, 3.4], [3.6, 3.0], [1.0, 8.2], [-3.8, 8.6]], 0.7, 0.2);
      parts.push({ geo: at(fin, -18.2, 0, 0, rx, 0, 0), paint: k ? 0x3aa6c8 : 0x4fc0e0, surf: 'cloth' });
    }
    parts.push({ geo: at(roundedBox(11, 2.6, 3.2, 1.1, 1), 1, -8.9, 0), paint: 0x3aa6c8, surf: 'paint' });
    parts.push({ geo: at(roundedBox(10, 0.9, 3.3, 0.3, 1), 1.2, -8.5, 0), paint: 0xffe6a0, lit: 0 });
    for (let i = 0; i < 5; i++) parts.push({ geo: at(ball(0.42, 7, 5), -2.6 + i * 1.8, -8.5, 1.55), paint: i % 2 ? 0xa86a42 : 0xffd2ac });
    for (const s of [1, -1]) {
      parts.push({ geo: at(roundedBox(2.4, 1.3, 1.3, 0.5, 1), -4, -7.6, s * 3.4), paint: 0xffc533, surf: 'metal' });
      parts.push({ geo: at(roundedBox(0.2, 4.2, 0.5, 0.08, 1), -5.4, -7.6, s * 3.4, 0.6), paint: 0x3a3f78 });
      for (const x of [-2.5, 4.5]) parts.push({ geo: at(post(0.12, 0.12, 2, 5), x, -8.2, s * 1.4), paint: 0x3a3f78 });
    }
    return parts;
  });
}

/** The still part of a carousel (base and roof stand still, `carouselTop` turns), 13 m across. */
export function carousel(): Proto {
  return once('carousel', () => {
    const parts: PartSpec[] = [
      { geo: vlathe([[0, 7], [0.9, 7], [1.0, 6.7]], 24), paint: 0xff8fb4 },
      { geo: at(new THREE.CylinderGeometry(6.7, 6.7, 0.1, 24), 0, 0.98, 0), paint: 0xd99a5a, surf: 'planks' },
      { geo: vlathe([[1, 1.5], [6, 1.3]], 12), paint: 0xffc533, surf: 'paint' },
    ];
    return parts;
  });
}

/** What turns: a striped roof, poles and wooden animals. Origin on the ground. */
export function carouselTop(): Proto {
  return once('carouselTop', () => {
    const parts: PartSpec[] = [];
    const n = 16;
    for (let i = 0; i < n; i++) {
      const g = new THREE.ConeGeometry(7.6, 3, 1, 1, true, (i / n) * Math.PI * 2, (Math.PI * 2) / n);
      parts.push({ geo: at(g, 0, 8.0, 0), paint: i % 2 ? 0xffffff : 0xf0343c, surf: 'cloth' });
      const a = ((i + 0.5) / n) * Math.PI * 2;
      parts.push({ geo: at(roundedBox(2.9, 0.95, 0.2, 0.1, 1), Math.sin(a) * 7.4, 6.35, Math.cos(a) * 7.4, 0, a), paint: i % 2 ? 0xffc533 : 0x4fc0e0 });
    }
    parts.push({ geo: at(ball(0.6, 9, 7), 0, 9.8, 0), paint: 0xffc533, surf: 'metal' });
    const cols = [0xffffff, 0xff8fb4, 0x8fd4ff, 0xffe08a, 0xc9a0ff, 0xa6e8b0];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const [x, z] = [Math.sin(a) * 5, Math.cos(a) * 5];
      const y = 2.6 + (i % 2) * 0.7;
      const r = a + Math.PI / 2;
      const put = (g: THREE.BufferGeometry, lx: number, ly: number, paint: Paint): void => {
        g.rotateY(0).translate(lx, ly, 0).rotateY(r - Math.PI / 2 + Math.PI);
        g.translate(x, y, z);
        parts.push({ geo: g, paint });
      };
      parts.push({ geo: at(post(0.1, 0.1, 5.6, 6), x, 1, z), paint: 0xffc533, surf: 'metal' });
      const c = cols[i % cols.length]!;
      put(new THREE.SphereGeometry(0.62, 9, 7).scale(1.5, 0.95, 0.8), 0, 0, c);
      put(new THREE.SphereGeometry(0.34, 8, 6).scale(0.8, 1.7, 0.8), 0.85, 0.6, c);
      put(new THREE.SphereGeometry(0.34, 8, 6).scale(1.5, 0.85, 0.8), 1.15, 1.1, c);
      for (const lx of [-0.6, 0.6]) put(new THREE.CylinderGeometry(0.13, 0.11, 1.0, 6), lx, -0.85, c);
      put(new THREE.SphereGeometry(0.5, 8, 5).scale(1, 0.4, 1.1), 0, 0.5, 0xf0343c);
    }
    return parts;
  });
}

/** A striped fairground stall. */
export function stall(v: number): Proto {
  return once(`stall${v}`, () => {
    const c = [0xf0343c, 0x2f8fe8, 0x3cbc5a, 0xffa21f][v % 4]!;
    const parts: PartSpec[] = [
      { geo: at(roundedBox(4.4, 1.2, 2.6, 0.1, 1), 0, 0.6, 0), paint: c, surf: 'planks' },
      ...[[-2, 1.1], [2, 1.1], [-2, -1.1], [2, -1.1]].map(([x, z]) => ({ geo: at(post(0.08, 0.08, 3.0, 5), x!, 0, z!), paint: 0xffffff }) as PartSpec),
    ];
    for (let i = 0; i < 8; i++) {
      const g = new THREE.ConeGeometry(3.3, 1.5, 1, 1, true, (i / 8) * Math.PI * 2, Math.PI / 4);
      parts.push({ geo: at(g, 0, 3.75, 0, 0, 0, 0, [1, 1, 0.72]), paint: i % 2 ? 0xffffff : c, surf: 'cloth' });
    }
    parts.push({ geo: at(ball(0.18, 7, 5), 0, 4.6, 0), paint: 0xffc533 });
    for (let i = 0; i < 6; i++) parts.push({ geo: at(ball(0.26, 7, 5), -1.7 + i * 0.68, 1.45, 0.6 - (i % 2) * 0.5), paint: [0xffc533, 0xff8fb4, 0x8fd4ff][i % 3]! });
    // Balloons tied to one corner.
    for (let i = 0; i < 5; i++) parts.push({ geo: at(ball(0.42, 9, 7), 2.4 + Math.sin(i * 2.4) * 0.6, 4.6 + (i % 3) * 0.65, 1.1 + Math.cos(i * 2.4) * 0.5, 0, 0, 0, [1, 1.2, 1]), paint: [0xf0343c, 0xffc533, 0x3cbc5a, 0x4f8df0, 0xff8fb4][i]!, lit: 0.25 });
    parts.push({ geo: block(0.04, 2.4, 0.04, [2.4, 2.6, 1.1]), paint: 0xffffff });
    return parts;
  });
}

/** A jazz band's bandstand: an open pavilion on a round stone base, 9 m across. */
export function bandstand(): Proto {
  return once('bandstand', () => {
    const parts: PartSpec[] = [
      { geo: vlathe([[0, 4.8], [0.9, 4.8], [1.0, 4.6]], 8, Math.PI / 8), paint: 0xc9cdf0, surf: 'stone' },
      { geo: at(new THREE.CylinderGeometry(4.6, 4.6, 0.1, 8), 0, 0.98, 0, 0, Math.PI / 8), paint: 0xd99a5a, surf: 'planks' },
      { geo: vlathe([[4.6, 4.9], [5.0, 4.9], [6.6, 2.0], [7.6, 0.5], [8.2, 0.06]], 8, Math.PI / 8), paint: 0x2f8f90, surf: 'roof' },
      { geo: at(ball(0.3, 8, 6), 0, 8.3, 0), paint: 0xffc533, surf: 'metal' },
    ];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      parts.push({ geo: at(post(0.13, 0.13, 3.7, 6), Math.cos(a) * 4.2, 1, Math.sin(a) * 4.2), paint: 0xffffff });
      parts.push({ geo: at(roundedBox(3.2, 0.1, 0.1, 0.03, 1), Math.cos(a + Math.PI / 8) * 3.95, 1.9, Math.sin(a + Math.PI / 8) * 3.95, 0, -a - Math.PI / 8 + Math.PI / 2), paint: 0xffffff });
    }
    // The tuba player's tuba, a drum, a double bass.
    parts.push({ geo: at(vlathe([[0, 0.12], [0.8, 0.2], [1.5, 0.75], [1.55, 0.6]], 12), -1.4, 2.4, 1.2, 0.3), paint: 0xffc533, surf: 'metal' });
    parts.push({ geo: at(new THREE.CylinderGeometry(0.8, 0.8, 0.7, 14), 0.4, 1.9, 0.8, Math.PI / 2), paint: 0xf0343c });
    parts.push({ geo: at(new THREE.CylinderGeometry(0.72, 0.72, 0.74, 14), 0.4, 1.9, 0.8, Math.PI / 2), paint: 0xffffff });
    parts.push({ geo: at(ball(0.55, 9, 7), 2.0, 1.8, 0.9, 0, 0, 0.1, [0.9, 1.3, 0.5]), paint: 0xb4683a });
    parts.push({ geo: at(post(0.07, 0.07, 1.9, 5), 2.0, 2.2, 0.9, 0, 0, 0.1), paint: 0x5a3020 });
    return parts;
  });
}
