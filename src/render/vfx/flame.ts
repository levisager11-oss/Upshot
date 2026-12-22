/**
 * The rocket's flame, drawn like a comic's: flat tongues of red, orange and yellow round a white
 * heart, with a dark red line. One card that lies along the jet and turns to the camera; the shader
 * tears its edge into licking tongues that break off at the tip. One draw call.
 */
import * as THREE from 'three';
import { COVER } from './particles';

const VERT = /* glsl */ `
uniform vec3 uDir;
uniform vec2 uSize; // length, radius (m)
varying vec2 vP;
void main() {
  vec3 at = ( modelMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz;
  vec3 side = normalize( cross( uDir, cameraPosition - at ) );
  vP = position.xy;
  vec3 p = at + uDir * ( position.x * 1.25 - 0.08 ) * uSize.x + side * position.y * uSize.y * 1.9;
  gl_Position = projectionMatrix * viewMatrix * vec4( p, 1.0 );
}
`;

const FRAG = /* glsl */ `
uniform float uTime;
uniform float uPower;
uniform float uFlicker;
uniform float uLick;
uniform float uInk;
uniform vec2 uSize;
varying vec2 vP;

float hash( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float noise( vec2 p ) {
  vec2 i = floor( p ), f = fract( p );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( hash( i ), hash( i + vec2( 1.0, 0.0 ) ), f.x ), mix( hash( i + vec2( 0.0, 1.0 ) ), hash( i + vec2( 1.0, 1.0 ) ), f.x ), f.y );
}
/** How far inside the flame (0 at its edge) at t along and v across. */
float flame( float t, float v, float n ) {
  float swell = 0.55 + 0.45 * smoothstep( 0.0, 0.2, t );
  float taper = pow( max( 0.0, 1.0 - max( 0.0, ( t - 0.18 ) / 0.82 ) ), 0.7 );
  float w = swell * taper;
  return w - abs( v ) - ( n - 0.42 ) * ( 0.25 + t * 1.5 ) * ( 0.6 + 0.6 * uLick );
}
void main() {
  float t = vP.x * 1.25 - 0.08;
  float v = vP.y * 1.9;
  if ( t < 0.0 ) { t = -t * 3.0; }
  float run = uTime * 5.5;
  float n = noise( vec2( t * 5.0 - run, v * 2.6 + 7.0 ) ) * 0.65 + noise( vec2( t * 11.0 - run * 1.9, v * 5.0 ) ) * 0.35;
  float f = flame( t, v, n ) * ( 0.55 + 0.45 * uFlicker ) - ( 1.0 - uFlicker ) * 0.18;
  float px = f / max( length( vec2( dFdx( f ), dFdy( f ) ) ), 1e-4 );
  float a = smoothstep( -uInk - 0.6, -uInk + 0.6, px );
  if ( a * uPower < 0.01 ) discard;
  float w = 0.02;
  float heat = f + 0.34 * ( 1.0 - t );
  vec3 col = vec3( 0.42, 0.03, 0.05 );
  col = mix( col, vec3( 1.0, 0.16, 0.05 ), smoothstep( -0.6, 0.6, px ) );
  float in1 = smoothstep( 0.0, 0.6, px );
  col = mix( col, vec3( 1.0, 0.36, 0.03 ), in1 * smoothstep( 0.36 - w, 0.36 + w, heat ) );
  col = mix( col, vec3( 1.0, 0.68, 0.06 ), in1 * smoothstep( 0.62 - w, 0.62 + w, heat ) );
  col = mix( col, vec3( 1.1, 0.95, 0.42 ), in1 * smoothstep( 0.86 - w, 0.86 + w, heat ) );
  // A white heart with the beads of a strong jet in it.
  float beads = 0.14 * sin( t * 26.0 - uTime * 9.0 ) * smoothstep( 0.6, 1.0, uPower );
  float heart = smoothstep( 0.0, 0.05, 0.27 * ( 1.0 - t / 0.52 ) + beads * ( 1.0 - t ) - abs( v ) );
  col = mix( col, vec3( 1.35, 1.3, 1.15 ), in1 * heart * step( t, 0.56 ) );
  a *= min( 1.0, uPower * 3.0 );
  gl_FragColor = vec4( linearToOutputTexel( vec4( col, 1.0 ) ).rgb * a, a );
}
`;

export class Flame {
  readonly mesh: THREE.Mesh;
  readonly uInk = { value: 2 };
  private readonly u = {
    uTime: { value: 0 },
    uPower: { value: 0 },
    uFlicker: { value: 1 },
    uLick: { value: 1 },
    uInk: this.uInk,
    uDir: { value: new THREE.Vector3(-1, 0, 0) },
    uSize: { value: new THREE.Vector2(1, 1) },
  };

  constructor() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: this.u,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
      toneMapped: false,
      ...COVER,
      blendSrc: THREE.OneFactor,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 7;
    this.mesh.visible = false;
  }

  /**
   * power: 0..1 how strong; flicker: 0..1 momentary brightness (sputter); length and radius in
   * metres; lick: how wildly the edge moves.
   */
  set(pos: THREE.Vector3, dir: THREE.Vector3, power: number, flicker: number, length: number, radius: number, lick: number, time: number): void {
    const m = this.mesh;
    m.visible = power > 0.01;
    if (!m.visible) return;
    m.position.copy(pos);
    this.u.uDir.value.copy(dir);
    this.u.uSize.value.set(length, radius);
    this.u.uPower.value = power;
    this.u.uFlicker.value = flicker;
    this.u.uLick.value = lick;
    this.u.uTime.value = time;
  }

  hide(): void {
    this.mesh.visible = false;
  }
}
