/**
 * Expanding rings, drawn like a comic's shock waves (a white line inside a coloured band, breaking
 * into dashes as they die): shock rings at boost rings, ripples on water, the soft ring when a new
 * region opens up. One instanced mesh (one draw call), a fixed number of slots.
 */
import * as THREE from 'three';
import { COVER } from './particles';

const VERT = /* glsl */ `
attribute vec4 iCol;   // colour, alpha
attribute vec3 iShape; // thickness (share of the radius), inner fill, age (0..1)
varying vec2 vP;
varying vec4 vCol;
varying vec3 vShape;
void main() {
  vP = position.xy;
  vCol = iCol;
  vShape = iShape;
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4( position, 1.0 );
}
`;

const FRAG = /* glsl */ `
varying vec2 vP;
varying vec4 vCol;
varying vec3 vShape;
void main() {
  float r = length( vP );
  float th = vShape.x;
  float d = abs( r - ( 1.0 - th ) ) / th;
  float w = fwidth( r ) / th;
  float ang = atan( vP.y, vP.x );
  // Dashes of uneven length that shorten.
  float dash = sin( ang * 9.0 + sin( ang * 4.0 ) * 1.3 ) * 0.5 + 0.5;
  float cut = smoothstep( 0.35, 1.0, vShape.z ) * 1.15;
  float keep = smoothstep( cut - 0.08, cut + 0.08, dash + 0.08 );
  float band = ( 1.0 - smoothstep( 1.0 - w, 1.0 + w, d ) ) * keep;
  float fill = vShape.y * smoothstep( 0.0, 1.0 - th, r ) * step( r, 1.0 - th );
  float a = max( band, fill ) * vCol.a * step( r, 1.0 );
  if ( a < 0.004 ) discard;
  vec3 col = mix( vCol.rgb, vec3( 1.0 ), 0.85 * ( 1.0 - smoothstep( 0.42 - w, 0.42 + w, d ) ) );
  gl_FragColor = vec4( linearToOutputTexel( vec4( col, 1.0 ) ).rgb * a, a * 0.92 );
}
`;

/** How a ring is turned. */
export const FACING = { camera: 0, flat: 1, side: 2 } as const;

export class Rings {
  readonly mesh: THREE.InstancedMesh;
  n = 0;
  private readonly cap: number;
  private readonly aCol: THREE.InstancedBufferAttribute;
  private readonly aShape: THREE.InstancedBufferAttribute;
  private readonly st: Float32Array; // x y z, r0 r1, age life, alpha, thick, fill, facing, r g b
  private static readonly S = 14;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly qFlat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
  private readonly qSide = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();

  constructor(cap: number) {
    this.cap = cap;
    const geo = new THREE.PlaneGeometry(2, 2);
    this.aCol = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.aShape = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('iCol', this.aCol);
    geo.setAttribute('iShape', this.aShape);
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
      toneMapped: false,
      ...COVER,
      blendSrc: THREE.OneFactor,
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, cap);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    this.st = new Float32Array(cap * Rings.S);
  }

  /**
   * Adds a ring growing from r0 to r1 metres over `life` seconds (after `delay`).
   * thick: width of the band as a share of the radius; fill: faint glow inside (0..1).
   */
  add(x: number, y: number, z: number, r0: number, r1: number, life: number, color: THREE.Color, alpha: number, thick: number, fill: number, facing: number, delay = 0): void {
    let i = this.n;
    if (i >= this.cap) {
      // Full: replace the oldest-looking (first) slot.
      i = 0;
    } else this.n++;
    const o = i * Rings.S;
    const st = this.st;
    st[o] = x; st[o + 1] = y; st[o + 2] = z;
    st[o + 3] = r0; st[o + 4] = r1;
    st[o + 5] = -delay; st[o + 6] = life;
    st[o + 7] = alpha; st[o + 8] = thick; st[o + 9] = fill; st[o + 10] = facing;
    st[o + 11] = color.r; st[o + 12] = color.g; st[o + 13] = color.b;
  }

  update(dt: number, camera: THREE.Camera): void {
    const st = this.st;
    const C = this.aCol.array as Float32Array;
    const SH = this.aShape.array as Float32Array;
    let i = 0;
    while (i < this.n) {
      const o = i * Rings.S;
      const age = (st[o + 5] += dt);
      const life = st[o + 6];
      if (age >= life) {
        this.n--;
        if (i !== this.n) st.copyWithin(o, this.n * Rings.S, this.n * Rings.S + Rings.S);
        continue;
      }
      const t = Math.max(0, age) / life;
      const ease = 1 - (1 - t) * (1 - t) * (1 - t);
      const r = st[o + 3] + (st[o + 4] - st[o + 3]) * ease;
      const facing = st[o + 10];
      if (facing === FACING.flat) this.q.copy(this.qFlat);
      else if (facing === FACING.side) this.q.copy(this.qSide);
      else this.q.copy(camera.quaternion);
      this.p.set(st[o], st[o + 1], st[o + 2]);
      this.s.set(r, r, r);
      this.m.compose(this.p, this.q, this.s);
      this.mesh.setMatrixAt(i, this.m);
      C[i * 4] = st[o + 11]; C[i * 4 + 1] = st[o + 12]; C[i * 4 + 2] = st[o + 13];
      C[i * 4 + 3] = age < 0 ? 0 : st[o + 7] * Math.min(1, t * 12) * Math.min(1, (1 - t) * 2.5);
      SH[i * 3] = st[o + 8] * (1 - 0.72 * t) * 0.62;
      SH[i * 3 + 1] = st[o + 9] * (1 - t);
      SH[i * 3 + 2] = t;
      i++;
    }
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0;
    if (this.n > 0) {
      this.mesh.instanceMatrix.clearUpdateRanges();
      this.mesh.instanceMatrix.addUpdateRange(0, this.n * 16);
      this.mesh.instanceMatrix.needsUpdate = true;
      this.aCol.clearUpdateRanges();
      this.aCol.addUpdateRange(0, this.n * 4);
      this.aCol.needsUpdate = true;
      this.aShape.clearUpdateRanges();
      this.aShape.addUpdateRange(0, this.n * 3);
      this.aShape.needsUpdate = true;
    }
  }

  clear(): void {
    this.n = 0;
    this.mesh.count = 0;
    this.mesh.visible = false;
  }
}
