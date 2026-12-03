/**
 * The trail the rocket leaves in the sky: a ribbon in the flight plane through the last few
 * hundred metres of the path. Thick, billowing smoke while the engine burns, a thin vapour line
 * while gliding; it widens and fades as it ages. Fixed number of points, one draw call.
 */
import * as THREE from 'three';

const VERT = /* glsl */ `
attribute vec2 aData; // across (-1..1), alpha
attribute float aAge;
varying float vAcross;
varying float vAlpha;
varying float vAge;
varying vec2 vW;
void main() {
  vAcross = aData.x;
  vAlpha = aData.y;
  vAge = aAge;
  vW = position.xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}
`;

const FRAG = /* glsl */ `
uniform vec3 uSmoke;
uniform vec3 uShade;
uniform float uTime;
varying float vAcross;
varying float vAlpha;
varying float vAge;
varying vec2 vW;
void main() {
  float edge = 1.0 - vAcross * vAcross;
  // Billows: lumpy along the path, softening with age.
  float b = sin( vW.x * 0.21 + vW.y * 0.13 ) * sin( vW.x * 0.083 - vW.y * 0.17 + 1.7 ) * 0.5 + 0.5;
  float lump = mix( 0.55 + 0.45 * b, 1.0, smoothstep( 0.0, 3.0, vAge ) * 0.4 );
  float a = vAlpha * edge * mix( 1.0, lump, 0.8 );
  a *= smoothstep( 0.0, 0.35, edge + b * 0.15 );
  if ( a < 0.004 ) discard;
  vec3 col = mix( uShade, uSmoke, 0.55 + 0.45 * ( vAcross * 0.5 + 0.5 ) * b + 0.2 );
  gl_FragColor = vec4( linearToOutputTexel( vec4( col, 1.0 ) ).rgb, a );
}
`;

export class Trail {
  readonly mesh: THREE.Mesh;
  /** Points, newest first: x, y, age, width, strength. */
  private readonly pts: Float32Array;
  private m = 0;
  private readonly N: number;
  private readonly posA: THREE.BufferAttribute;
  private readonly dataA: THREE.BufferAttribute;
  private readonly ageA: THREE.BufferAttribute;
  private readonly geo: THREE.BufferGeometry;
  private readonly attrs: THREE.BufferAttribute[];
  readonly uniforms = { uSmoke: { value: new THREE.Color(0xffffff) }, uShade: { value: new THREE.Color(0xcfd6e6) }, uTime: { value: 0 } };
  /** Seconds a point lives. */
  life = 4.5;

  constructor(points = 200) {
    this.N = points;
    this.pts = new Float32Array(points * 5);
    const geo = new THREE.BufferGeometry();
    this.posA = new THREE.BufferAttribute(new Float32Array(points * 2 * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.dataA = new THREE.BufferAttribute(new Float32Array(points * 2 * 2), 2).setUsage(THREE.DynamicDrawUsage);
    this.ageA = new THREE.BufferAttribute(new Float32Array(points * 2), 1).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', this.posA);
    geo.setAttribute('aData', this.dataA);
    geo.setAttribute('aAge', this.ageA);
    this.attrs = [this.posA, this.dataA, this.ageA];
    const idx: number[] = [];
    for (let i = 0; i < points - 1; i++) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      idx.push(a, b, c, b, d, c);
    }
    geo.setIndex(idx);
    geo.setDrawRange(0, 0);
    this.geo = geo;
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
      toneMapped: false,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
  }

  /** Last committed point (the one after the moving head). */
  private lastX = 0;
  private lastY = 0;

  /**
   * Called every frame while flying. The newest point follows the nozzle; a new point is fixed
   * once the head has moved `spacing` metres.
   */
  feed(x: number, y: number, width: number, strength: number, spacing: number): void {
    const P = this.pts;
    if (this.m > 0) {
      const dx = x - P[0], dy = y - P[1];
      if (dx * dx + dy * dy > 250 * 250) this.m = 0; // jumped: start a new trail
    }
    if (this.m === 0) {
      this.push(x, y, width, strength);
      this.push(x, y, width, strength);
      this.lastX = x; this.lastY = y;
      return;
    }
    // Move the head.
    P[0] = x; P[1] = y; P[2] = 0; P[3] = width; P[4] = strength;
    const dx = x - this.lastX, dy = y - this.lastY;
    if (dx * dx + dy * dy >= spacing * spacing) {
      this.push(x, y, width, strength);
      this.lastX = x; this.lastY = y;
    }
  }

  private push(x: number, y: number, width: number, strength: number): void {
    const P = this.pts;
    const keep = Math.min(this.m, this.N - 1);
    P.copyWithin(5, 0, keep * 5);
    P[0] = x; P[1] = y; P[2] = 0; P[3] = width; P[4] = strength;
    this.m = keep + 1;
  }

  update(dt: number, time: number): void {
    const P = this.pts;
    this.uniforms.uTime.value = time;
    // Age points; drop the dead tail.
    for (let i = 0; i < this.m; i++) P[i * 5 + 2] += dt;
    while (this.m > 0 && P[(this.m - 1) * 5 + 2] >= this.life) this.m--;
    const m = this.m;
    const pos = this.posA.array as Float32Array;
    const data = this.dataA.array as Float32Array;
    const ages = this.ageA.array as Float32Array;
    for (let i = 0; i < m; i++) {
      const o = i * 5;
      // Direction along the path for the ribbon's width.
      const j0 = Math.max(0, i - 1), j1 = Math.min(m - 1, i + 1);
      let tx = P[j0 * 5] - P[j1 * 5], ty = P[j0 * 5 + 1] - P[j1 * 5 + 1];
      const tl = Math.hypot(tx, ty);
      if (tl > 1e-4) { tx /= tl; ty /= tl; } else { tx = 1; ty = 0; }
      const age = P[o + 2];
      const k = age / this.life;
      const w = P[o + 3] * (1 + age * 0.9) * 0.5;
      // Fade in over the first metres behind the nozzle, out with age.
      const head = Math.min(1, i / 3);
      const alpha = P[o + 4] * Math.pow(1 - k, 1.6) * head;
      const nx = -ty * w, ny = tx * w;
      const v = i * 6;
      pos[v] = P[o] + nx; pos[v + 1] = P[o + 1] + ny; pos[v + 2] = -0.4;
      pos[v + 3] = P[o] - nx; pos[v + 4] = P[o + 1] - ny; pos[v + 5] = -0.4;
      data[i * 4] = 1; data[i * 4 + 1] = alpha;
      data[i * 4 + 2] = -1; data[i * 4 + 3] = alpha;
      ages[i * 2] = ages[i * 2 + 1] = age;
    }
    const count = m > 1 ? (m - 1) * 6 : 0;
    this.geo.setDrawRange(0, count);
    this.mesh.visible = count > 0;
    if (m > 0) {
      const attrs = this.attrs;
      for (let k = 0; k < 3; k++) {
        attrs[k].clearUpdateRanges();
        attrs[k].addUpdateRange(0, m * attrs[k].itemSize * 2);
        attrs[k].needsUpdate = true;
      }
    }
  }

  clear(): void {
    this.m = 0;
    this.geo.setDrawRange(0, 0);
    this.mesh.visible = false;
  }
}
