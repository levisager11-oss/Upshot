/**
 * A growing list of coloured triangles that becomes one geometry. Much faster than merging
 * hundreds of small geometries, and lets thousands of windows be written straight in.
 */
import * as THREE from 'three';

const va = new THREE.Vector3();
const vb = new THREE.Vector3();
const vc = new THREE.Vector3();
const vn = new THREE.Vector3();

export class Batch {
  private p: number[] = [];
  private n: number[] = [];
  private c: number[] = [];

  get empty(): boolean {
    return this.p.length === 0;
  }

  get triangles(): number {
    return this.p.length / 9;
  }

  /** One triangle with a given normal (counter-clockwise seen from the front). */
  tri(ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number, nx: number, ny: number, nz: number, col: THREE.Color): void {
    this.p.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    this.n.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    this.c.push(col.r, col.g, col.b, col.r, col.g, col.b, col.r, col.g, col.b);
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

  /** Appends a painted geometry (position, normal, colour) and frees it. */
  geo(geo: THREE.BufferGeometry): void {
    if (!geo.getAttribute('normal')) geo.computeVertexNormals();
    const pos = geo.getAttribute('position');
    const nor = geo.getAttribute('normal');
    const col = geo.getAttribute('color');
    const idx = geo.index;
    const count = idx ? idx.count : pos.count;
    for (let k = 0; k < count; k++) {
      const i = idx ? idx.getX(k) : k;
      this.p.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      this.n.push(nor.getX(i), nor.getY(i), nor.getZ(i));
      if (col) this.c.push(col.getX(i), col.getY(i), col.getZ(i));
      else this.c.push(1, 1, 1);
    }
    geo.dispose();
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(this.n), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.c), 3));
    g.computeBoundingSphere();
    this.p = [];
    this.n = [];
    this.c = [];
    return g;
  }
}

export { va, vb, vc };
