/**
 * The trail the rocket leaves in the sky: a ribbon in the flight plane through the last few
 * hundred metres of the path. While the engine burns it is a fat cartoon smoke trail with scalloped
 * edges and an ink line; as it ages it is eaten away between the scallops until only balls of smoke
 * are left, and then nothing. While gliding it is a thin vapour line. Fixed number of points, one
 * draw call.
 */
import * as THREE from 'three';
import { COVER } from './particles';

const VERT = /* glsl */ `
attribute vec4 aData; // across (-1..1), how thick the smoke was, age (0..1), light on this side (-1..1)
attribute float aPhase;
varying vec4 vData;
varying float vPhase;
void main() {
  vData = aData;
  vPhase = aPhase;
  gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}
`;

const FRAG = /* glsl */ `
uniform vec3 uSmoke;
uniform vec3 uShade;
uniform float uInk;
varying vec4 vData;
varying float vPhase;
void main() {
  float x = vData.x;
  float s = abs( x );
  float k = vData.z;
  float solid = smoothstep( 0.3, 0.42, vData.y );
  // Vapour: soft and thin.
  float a = vData.y * ( 1.0 - s * s ) * pow( 1.0 - k, 1.6 ) * 1.6;
  vec3 col = uSmoke;
  if ( solid > 0.0 ) {
    // Scallops, shifted against each other on the two sides and never quite the same.
    float ph = vPhase + ( x > 0.0 ? 0.0 : 0.5 );
    float n = floor( ph );
    float vary = fract( sin( n * 12.9898 ) * 43758.5453 );
    float f = fract( ph ) * 2.0 - 1.0;
    float bump = sqrt( max( 0.0, 1.0 - f * f * 0.92 ) );
    float limit = 0.5 + ( 0.32 + 0.16 * vary ) * bump;
    // Eaten away: from the gaps between the balls first.
    float eat = smoothstep( 0.3, 1.0, k + vary * 0.12 );
    limit -= eat * ( 1.35 - 0.6 * bump );
    float d = s - limit;
    float px = d / clamp( length( vec2( dFdx( d ), dFdy( d ) ) ), fwidth( s ) * 0.6, fwidth( s ) * 3.0 + 1e-4 );
    float cover = 1.0 - smoothstep( uInk - 0.6, uInk + 0.6, px );
    float line = smoothstep( -0.6, 0.6, px );
    // Two tones: the side away from the sun in shade, with the same scallops.
    float lit = x * vData.w + bump * 0.34;
    float w = 0.05;
    vec3 body = mix( uShade, uSmoke, smoothstep( -0.12 - w, -0.12 + w, lit ) );
    body = mix( body, vec3( 1.0 ), 0.75 * smoothstep( 0.62 - w, 0.62 + w, lit ) );
    // Fresh smoke is still warm from the flame.
    body = mix( body, vec3( 1.0, 0.72, 0.36 ), ( 1.0 - smoothstep( 0.0, 0.035, k ) ) * 0.85 );
    body = mix( body, uShade * vec3( 0.26, 0.2, 0.32 ), line );
    col = mix( col, body, solid );
    a = mix( a, cover, solid );
  }
  if ( a < 0.004 ) discard;
  gl_FragColor = vec4( linearToOutputTexel( vec4( col, 1.0 ) ).rgb, a );
}
`;

/** x, y, age, width, strength, phase. */
const F = 6;

export class Trail {
  readonly mesh: THREE.Mesh;
  /** Points, newest first. */
  private readonly pts: Float32Array;
  private m = 0;
  private readonly N: number;
  private readonly posA: THREE.BufferAttribute;
  private readonly dataA: THREE.BufferAttribute;
  private readonly phaseA: THREE.BufferAttribute;
  private readonly geo: THREE.BufferGeometry;
  private readonly attrs: THREE.BufferAttribute[];
  readonly uniforms = { uSmoke: { value: new THREE.Color(0xffffff) }, uShade: { value: new THREE.Color(0xcfd6e6) }, uInk: { value: 2 } };
  /** Seconds a point lives. */
  life = 3.6;
  private phase = 0;

  constructor(points = 200) {
    this.N = points;
    this.pts = new Float32Array(points * F);
    const geo = new THREE.BufferGeometry();
    this.posA = new THREE.BufferAttribute(new Float32Array(points * 2 * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.dataA = new THREE.BufferAttribute(new Float32Array(points * 2 * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.phaseA = new THREE.BufferAttribute(new Float32Array(points * 2), 1).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', this.posA);
    geo.setAttribute('aData', this.dataA);
    geo.setAttribute('aPhase', this.phaseA);
    this.attrs = [this.posA, this.dataA, this.phaseA];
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
      ...COVER,
      blendSrc: THREE.SrcAlphaFactor,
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
    const dx = x - this.lastX, dy = y - this.lastY;
    const far = Math.hypot(dx, dy);
    // One scallop is about as long as the trail is wide once it has swelled.
    const phase = this.phase + far / Math.max(1.2, width * 1.35);
    // Move the head.
    P[0] = x; P[1] = y; P[2] = 0; P[3] = width; P[4] = strength; P[5] = phase;
    if (far >= spacing) {
      this.phase = phase;
      this.push(x, y, width, strength);
      this.lastX = x; this.lastY = y;
    }
  }

  private push(x: number, y: number, width: number, strength: number): void {
    const P = this.pts;
    const keep = Math.min(this.m, this.N - 1);
    P.copyWithin(F, 0, keep * F);
    P[0] = x; P[1] = y; P[2] = 0; P[3] = width; P[4] = strength; P[5] = this.phase;
    this.m = keep + 1;
  }

  update(dt: number): void {
    const P = this.pts;
    // Age points; drop the dead tail.
    for (let i = 0; i < this.m; i++) P[i * F + 2] += dt;
    while (this.m > 0 && P[(this.m - 1) * F + 2] >= this.life) this.m--;
    const m = this.m;
    const pos = this.posA.array as Float32Array;
    const data = this.dataA.array as Float32Array;
    const phases = this.phaseA.array as Float32Array;
    for (let i = 0; i < m; i++) {
      const o = i * F;
      // Direction along the path for the ribbon's width.
      const j0 = Math.max(0, i - 1), j1 = Math.min(m - 1, i + 1);
      let tx = P[j0 * F] - P[j1 * F], ty = P[j0 * F + 1] - P[j1 * F + 1];
      const tl = Math.hypot(tx, ty);
      if (tl > 1e-4) { tx /= tl; ty /= tl; } else { tx = 1; ty = 0; }
      const age = P[o + 2];
      const k = age / this.life;
      // Swells quickly behind the nozzle, then slowly.
      const w = P[o + 3] * (0.62 + 0.75 * Math.min(1, age * 5) + age * 0.35);
      const light = -ty * -0.42 + tx * 0.9; // the ribbon's + side against the sun (top left)
      const v = i * 6;
      pos[v] = P[o] - ty * w; pos[v + 1] = P[o + 1] + tx * w; pos[v + 2] = -0.4;
      pos[v + 3] = P[o] + ty * w; pos[v + 4] = P[o + 1] - tx * w; pos[v + 5] = -0.4;
      const d = i * 8;
      data[d] = 1; data[d + 4] = -1;
      data[d + 1] = data[d + 5] = P[o + 4];
      data[d + 2] = data[d + 6] = k;
      data[d + 3] = data[d + 7] = light;
      phases[i * 2] = phases[i * 2 + 1] = P[o + 5];
    }
    const count = m > 1 ? (m - 1) * 6 : 0;
    this.geo.setDrawRange(0, count);
    this.mesh.visible = count > 0;
    if (m > 0) {
      for (const at of this.attrs) {
        at.clearUpdateRanges();
        at.addUpdateRange(0, m * at.itemSize * 2);
        at.needsUpdate = true;
      }
    }
  }

  clear(): void {
    this.m = 0;
    this.phase = 0;
    this.geo.setDrawRange(0, 0);
    this.mesh.visible = false;
  }
}
