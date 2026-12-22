/**
 * A growing list of coloured triangles that becomes one geometry. Much faster than merging
 * hundreds of small geometries, and lets thousands of windows be written straight in.
 */
import * as THREE from 'three';

import { SURF, chamferBox, type Surf } from '../../style';

const WHITE = new THREE.Color(0xffffff);
const DEEP = new THREE.Color(0x101538);

const va = new THREE.Vector3();
const vb = new THREE.Vector3();
const vc = new THREE.Vector3();
const vn = new THREE.Vector3();

/** A growing Float32Array. */
class Floats {
  a = new Float32Array(4096);
  n = 0;
  reserve(k: number): void {
    if (this.n + k <= this.a.length) return;
    let size = this.a.length * 2;
    while (size < this.n + k) size *= 2;
    const b = new Float32Array(size);
    b.set(this.a.subarray(0, this.n));
    this.a = b;
  }
  push1(v: number): void {
    this.reserve(1);
    this.a[this.n++] = v;
  }
  pushAll(from: Float32Array): void {
    this.reserve(from.length);
    this.a.set(from, this.n);
    this.n += from.length;
  }
  push3(x: number, y: number, z: number): void {
    this.reserve(3);
    const a = this.a;
    const n = this.n;
    a[n] = x;
    a[n + 1] = y;
    a[n + 2] = z;
    this.n = n + 3;
  }
  take(): Float32Array {
    const out = this.a.slice(0, this.n);
    this.n = 0;
    return out;
  }
}

/** A unit rounded box (size 2, edge radius UR) reused to make rounded boxes of any size. */
const UR = 0.4;
let unitBox: { p: Float32Array; n: Float32Array } | null = null;
function unitRoundedBox(): { p: Float32Array; n: Float32Array } {
  if (unitBox) return unitBox;
  const r = chamferBox(2, 2, 2, UR / 0.8);
  const g = r.index ? r.toNonIndexed() : r;
  unitBox = { p: (g.getAttribute('position').array as Float32Array).slice(), n: (g.getAttribute('normal').array as Float32Array).slice() };
  g.dispose();
  r.dispose();
  return unitBox;
}

const litTmp = new THREE.Color();
const litHi = new THREE.Color();
const litLo = new THREE.Color();

export class Batch {
  private p = new Floats();
  private n = new Floats();
  private c = new Floats();
  private s = new Floats();
  private code = 0;

  /** Everything added from now on is made of this (style/tiles.ts); `vary` 0..1 shifts the pattern. */
  as(kind: Surf, vary = 0): this {
    this.code = SURF[kind] + Math.min(0.98, Math.max(0, vary));
    return this;
  }

  get empty(): boolean {
    return this.p.n === 0;
  }

  get triangles(): number {
    return this.p.n / 9;
  }

  private vtx(x: number, y: number, z: number, nx: number, ny: number, nz: number, r: number, g: number, b: number): void {
    this.p.push3(x, y, z);
    this.n.push3(nx, ny, nz);
    this.c.push3(r, g, b);
    this.s.push1(this.code);
  }

  /**
   * A soft pool of light lying flat at y: bright in the middle, fading to nothing at radius r
   * (for additive batches: black adds nothing). sx/sz stretch it (reflections on water).
   */
  pool(x: number, y: number, z: number, r: number, col: THREE.Color, sx = 1, sz = 1, seg = 10): void {
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI * 2;
      const a1 = ((i + 1) / seg) * Math.PI * 2;
      this.vtx(x, y, z, 0, 1, 0, col.r, col.g, col.b);
      this.vtx(x + Math.cos(a1) * r * sx, y, z + Math.sin(a1) * r * sz, 0, 1, 0, 0, 0, 0);
      this.vtx(x + Math.cos(a0) * r * sx, y, z + Math.sin(a0) * r * sz, 0, 1, 0, 0, 0, 0);
    }
  }

  /** A flat disc facing +z (clock faces, portholes), one colour. */
  discZ(x: number, y: number, z: number, r: number, col: THREE.Color, seg = 12): void {
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI * 2;
      const a1 = ((i + 1) / seg) * Math.PI * 2;
      this.tri(x, y, z, x + Math.cos(a0) * r, y + Math.sin(a0) * r, z, x + Math.cos(a1) * r, y + Math.sin(a1) * r, z, 0, 0, 1, col);
    }
  }

  /** One triangle with a given normal (counter-clockwise seen from the front). */
  tri(ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number, nx: number, ny: number, nz: number, col: THREE.Color): void {
    this.vtx(ax, ay, az, nx, ny, nz, col.r, col.g, col.b);
    this.vtx(bx, by, bz, nx, ny, nz, col.r, col.g, col.b);
    this.vtx(cx, cy, cz, nx, ny, nz, col.r, col.g, col.b);
  }

  /**
   * A box with rounded edges (radius r) centred at (x, y, z), turned by rotY, painted like
   * paintLit: `top` colour on faces looking up (default a touch lighter), base colour on the
   * sides, darker below. top may also be given to paint snow on roofs and walls.
   */
  roundBox(x: number, y: number, z: number, w: number, h: number, d: number, r: number, color: number, top?: number, rotY = 0, rotZ = 0): void {
    const u = unitRoundedBox();
    r = Math.min(r, w / 2 - 0.01, h / 2 - 0.01, d / 2 - 0.01);
    const k = r / UR;
    const hx = w / 2 - r;
    const hy = h / 2 - r;
    const hz = d / 2 - r;
    litTmp.setHex(color);
    litHi.setHex(top ?? color);
    if (top === undefined) litHi.lerp(WHITE, 0.16);
    litLo.setHex(color).lerp(DEEP, 0.2);
    const cy = Math.cos(rotY);
    const sy = Math.sin(rotY);
    const cz = Math.cos(rotZ);
    const sz = Math.sin(rotZ);
    const P = u.p;
    const N = u.n;
    for (let i = 0; i < P.length; i += 3) {
      const px = P[i]!;
      const py = P[i + 1]!;
      const pz = P[i + 2]!;
      let lx = Math.sign(px) * hx + (px - Math.sign(px) * (1 - UR)) * k;
      let ly = Math.sign(py) * hy + (py - Math.sign(py) * (1 - UR)) * k;
      const lz = Math.sign(pz) * hz + (pz - Math.sign(pz) * (1 - UR)) * k;
      let nx = N[i]!;
      let ny = N[i + 1]!;
      const nz0 = N[i + 2]!;
      // Colour from the normal before turning (so "top" means the box's own top).
      let cr: number;
      let cg: number;
      let cb: number;
      if (ny >= 0) {
        const t = top === undefined ? ny : ny > 0.5 ? 1 : 0;
        cr = litTmp.r + (litHi.r - litTmp.r) * t;
        cg = litTmp.g + (litHi.g - litTmp.g) * t;
        cb = litTmp.b + (litHi.b - litTmp.b) * t;
      } else {
        cr = litTmp.r + (litLo.r - litTmp.r) * -ny;
        cg = litTmp.g + (litLo.g - litTmp.g) * -ny;
        cb = litTmp.b + (litLo.b - litTmp.b) * -ny;
      }
      if (rotZ) {
        const ax = lx * cz - ly * sz;
        ly = lx * sz + ly * cz;
        lx = ax;
        const bx = nx * cz - ny * sz;
        ny = nx * sz + ny * cz;
        nx = bx;
      }
      const wx = lx * cy + lz * sy;
      const wz = -lx * sy + lz * cy;
      const mx = nx * cy + nz0 * sy;
      const mz = -nx * sy + nz0 * cy;
      this.vtx(x + wx, y + ly, z + wz, mx, ny, mz, cr, cg, cb);
    }
  }

  /**
   * Appends a shared geometry (non-indexed, with normals) moved to (x, y, z), scaled and turned
   * about y, coloured per vertex by paint(normal y of the unturned part) without allocating.
   */
  xform(src: THREE.BufferGeometry, x: number, y: number, z: number, sx: number, sy: number, sz: number, rotY: number, paint: (ny: number, out: THREE.Color) => void): void {
    const P = src.getAttribute('position').array as Float32Array;
    const N = src.getAttribute('normal').array as Float32Array;
    const cy = Math.cos(rotY);
    const sn = Math.sin(rotY);
    for (let i = 0; i < P.length; i += 3) {
      const lx = P[i]! * sx;
      const ly = P[i + 1]! * sy;
      const lz = P[i + 2]! * sz;
      // Normals of a scaled part: divide by the scale, then normalise.
      let nx = N[i]! / sx;
      let ny = N[i + 1]! / sy;
      let nz = N[i + 2]! / sz;
      const l = Math.hypot(nx, ny, nz) || 1;
      nx /= l;
      ny /= l;
      nz /= l;
      paint(ny, litTmp);
      this.vtx(x + lx * cy + lz * sn, y + ly, z - lx * sn + lz * cy, nx * cy + nz * sn, ny, -nx * sn + nz * cy, litTmp.r, litTmp.g, litTmp.b);
    }
  }

  /** One triangle with its own face normal; returns the normal (shared vector: copy it to keep). */
  face(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, col: THREE.Color): THREE.Vector3 {
    vn.subVectors(c, b).cross(va.subVectors(a, b)).normalize();
    this.tri(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, vn.x, vn.y, vn.z, col);
    return vn;
  }

  /** A flat rectangle facing +z (sign 1) or -z, centred at (x, y, z). */
  rectZ(x: number, y: number, z: number, w: number, h: number, col: THREE.Color, sign = 1): void {
    const hw = (w / 2) * sign;
    const hh = h / 2;
    this.tri(x - hw, y - hh, z, x + hw, y - hh, z, x + hw, y + hh, z, 0, 0, sign, col);
    this.tri(x - hw, y - hh, z, x + hw, y + hh, z, x - hw, y + hh, z, 0, 0, sign, col);
  }

  /** A flat rectangle facing +x (sign 1) or -x, centred at (x, y, z); d = width along z. */
  rectX(x: number, y: number, z: number, d: number, h: number, col: THREE.Color, sign = 1): void {
    const hd = (d / 2) * sign;
    const hh = h / 2;
    this.tri(x, y - hh, z + hd, x, y - hh, z - hd, x, y + hh, z - hd, sign, 0, 0, col);
    this.tri(x, y - hh, z + hd, x, y + hh, z - hd, x, y + hh, z + hd, sign, 0, 0, col);
  }

  /** A flat rectangle lying on y, facing up. */
  rectY(x: number, y: number, z: number, w: number, d: number, col: THREE.Color): void {
    const hw = w / 2;
    const hd = d / 2;
    this.tri(x - hw, y, z + hd, x + hw, y, z + hd, x + hw, y, z - hd, 0, 1, 0, col);
    this.tri(x - hw, y, z + hd, x + hw, y, z - hd, x - hw, y, z - hd, 0, 1, 0, col);
  }

  /** A plain box (12 triangles), sides lit by the given colours: top, sides, front (+z). */
  box(x: number, y0: number, z: number, w: number, h: number, d: number, side: THREE.Color, top: THREE.Color = side, front: THREE.Color = side): void {
    const x0 = x - w / 2;
    const x1 = x + w / 2;
    const y1 = y0 + h;
    const z0 = z - d / 2;
    const z1 = z + d / 2;
    // +z front
    this.tri(x0, y0, z1, x1, y0, z1, x1, y1, z1, 0, 0, 1, front);
    this.tri(x0, y0, z1, x1, y1, z1, x0, y1, z1, 0, 0, 1, front);
    // -z back
    this.tri(x1, y0, z0, x0, y0, z0, x0, y1, z0, 0, 0, -1, side);
    this.tri(x1, y0, z0, x0, y1, z0, x1, y1, z0, 0, 0, -1, side);
    // +x
    this.tri(x1, y0, z1, x1, y0, z0, x1, y1, z0, 1, 0, 0, side);
    this.tri(x1, y0, z1, x1, y1, z0, x1, y1, z1, 1, 0, 0, side);
    // -x
    this.tri(x0, y0, z0, x0, y0, z1, x0, y1, z1, -1, 0, 0, side);
    this.tri(x0, y0, z0, x0, y1, z1, x0, y1, z0, -1, 0, 0, side);
    // top
    this.tri(x0, y1, z1, x1, y1, z1, x1, y1, z0, 0, 1, 0, top);
    this.tri(x0, y1, z1, x1, y1, z0, x0, y1, z0, 0, 1, 0, top);
  }

  /** Appends a finished geometry (position, normal, colour, surf; no index) as it is, and frees it. */
  raw(geo: THREE.BufferGeometry): void {
    for (const [to, name] of [[this.p, 'position'], [this.n, 'normal'], [this.c, 'color'], [this.s, 'surf']] as const) to.pushAll(geo.getAttribute(name).array as Float32Array);
    geo.dispose();
  }

  /** Appends another batch whole; with `kind`, all of it becomes that surface. */
  append(from: Batch, kind?: Surf): void {
    this.p.pushAll(from.p.take());
    this.n.pushAll(from.n.take());
    this.c.pushAll(from.c.take());
    const s = from.s.take();
    if (kind) s.fill(SURF[kind]);
    this.s.pushAll(s);
  }

  /** Appends a painted geometry (position, normal, colour) and frees it. */
  geo(geo: THREE.BufferGeometry): void {
    if (!geo.getAttribute('normal')) geo.computeVertexNormals();
    const pos = geo.getAttribute('position');
    const nor = geo.getAttribute('normal');
    const col = geo.getAttribute('color');
    const srf = geo.getAttribute('surf');
    const was = this.code;
    const idx = geo.index;
    const count = idx ? idx.count : pos.count;
    for (let k = 0; k < count; k++) {
      const i = idx ? idx.getX(k) : k;
      if (srf) this.code = srf.getX(i);
      if (col) this.vtx(pos.getX(i), pos.getY(i), pos.getZ(i), nor.getX(i), nor.getY(i), nor.getZ(i), col.getX(i), col.getY(i), col.getZ(i));
      else this.vtx(pos.getX(i), pos.getY(i), pos.getZ(i), nor.getX(i), nor.getY(i), nor.getZ(i), 1, 1, 1);
    }
    this.code = was;
    geo.dispose();
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.p.take(), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(this.n.take(), 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.c.take(), 3));
    g.setAttribute('surf', new THREE.BufferAttribute(this.s.take(), 1));
    g.computeBoundingSphere();
    return g;
  }
}

export { va, vb, vc };
