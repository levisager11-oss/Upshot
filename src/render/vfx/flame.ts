/**
 * The rocket's flame: one mesh of two nested teardrop shells (a hot white-yellow core inside an
 * orange body) with a shader that flickers, licks and fades toward the tip. Premultiplied
 * blending: the core is pure light, the body has a little substance so it stays orange on a
 * bright sky. One draw call.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ACCENT } from '../style';

const VERT = /* glsl */ `
attribute float aLayer;
uniform float uTime;
uniform float uLick;
varying float vT;
varying float vLayer;
varying vec3 vN;
varying vec3 vV;
varying float vAround;
void main() {
  vec3 p = position;
  float t = p.x;
  float ang = atan( p.z, p.y );
  // Licks: the surface ripples outward, more toward the tip.
  float lick = sin( t * 11.0 - uTime * 38.0 + ang * 3.0 ) * 0.5 + sin( t * 6.0 - uTime * 23.0 - ang * 2.0 ) * 0.5;
  p.yz *= 1.0 + lick * uLick * t * 0.55;
  p.x *= 1.0 + sin( uTime * 31.0 + aLayer * 2.0 ) * 0.05 * uLick;
  vT = t;
  vLayer = aLayer;
  vAround = ang;
  vec4 mv = modelViewMatrix * vec4( p, 1.0 );
  vN = normalize( normalMatrix * normal );
  vV = normalize( -mv.xyz );
  gl_Position = projectionMatrix * mv;
}
`;

const FRAG = /* glsl */ `
uniform float uTime;
uniform float uPower;
uniform float uFlicker;
uniform vec3 uCore;
uniform vec3 uBody;
uniform vec3 uTip;
varying float vT;
varying float vLayer;
varying vec3 vN;
varying vec3 vV;
varying float vAround;
void main() {
  float facing = abs( dot( normalize( vN ), normalize( vV ) ) );
  float t = vT;
  float bands = 0.8 + 0.2 * sin( t * 22.0 - uTime * 55.0 + vAround * 2.0 );
  vec3 col;
  float a;
  float occl;
  if ( vLayer < 0.5 ) {
    col = mix( uCore, uBody, smoothstep( 0.0, 0.14, t ) );
    col = mix( col, uTip, smoothstep( 0.45, 0.95, t ) );
    a = pow( facing, 0.9 ) * ( 1.0 - smoothstep( 0.5, 1.0, t ) ) * bands;
    occl = 0.85 * smoothstep( 0.05, 0.3, t ) * ( 1.0 - smoothstep( 0.5, 0.95, t ) );
    col *= 1.1;
  } else {
    col = mix( vec3( 1.0, 1.0, 0.95 ), uCore, smoothstep( 0.1, 0.6, t ) );
    a = pow( facing, 1.4 ) * ( 1.0 - smoothstep( 0.35, 1.0, t ) );
    occl = 0.0;
    col *= 1.25;
  }
  a *= uPower * uFlicker;
  if ( a < 0.004 ) discard;
  gl_FragColor = vec4( linearToOutputTexel( vec4( col, 1.0 ) ).rgb * a, a * occl );
}
`;

/** Radius along the flame (t: 0 at the nozzle, 1 at the tip), for a flame of radius 1. */
function profile(t: number): number {
  const swell = Math.sin(Math.min(1, t / 0.28) * Math.PI * 0.5);
  const taper = Math.pow(1 - Math.max(0, (t - 0.22) / 0.78), 0.85);
  return (0.62 + 0.38 * swell) * taper;
}

function shell(lengthScale: number, radiusScale: number, layer: number): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [];
  const N = 14;
  for (let k = 0; k <= N; k++) {
    const t = k / N;
    pts.push(new THREE.Vector2(Math.max(0.0001, profile(t) * radiusScale), t * lengthScale));
  }
  // Lathe turns around +y; the flame points along +x, with x running 0..1 along its length.
  const geo = new THREE.LatheGeometry(pts, 16).rotateZ(-Math.PI / 2);
  geo.deleteAttribute('uv');
  const count = geo.getAttribute('position').count;
  geo.setAttribute('aLayer', new THREE.Float32BufferAttribute(new Float32Array(count).fill(layer), 1));
  return geo;
}

export class Flame {
  readonly mesh: THREE.Mesh;
  private readonly u: {
    uTime: { value: number };
    uPower: { value: number };
    uFlicker: { value: number };
    uLick: { value: number };
    uCore: { value: THREE.Color };
    uBody: { value: THREE.Color };
    uTip: { value: THREE.Color };
  };
  private readonly x = new THREE.Vector3(1, 0, 0);

  constructor() {
    const geo = mergeGeometries([shell(1, 1, 0), shell(0.5, 0.42, 1)])!;
    this.u = {
      uTime: { value: 0 },
      uPower: { value: 0 },
      uFlicker: { value: 1 },
      uLick: { value: 1 },
      uCore: { value: new THREE.Color(ACCENT.flameCore) },
      uBody: { value: new THREE.Color(ACCENT.flame).lerp(new THREE.Color(0xff7a2a), 0.35) },
      uTip: { value: new THREE.Color(0xff5a2e) },
    };
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: this.u,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
      toneMapped: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 7;
    this.mesh.visible = false;
  }

  /**
   * power: 0..1 how strong; flicker: 0..1 momentary brightness (sputter); length and radius in
   * metres; lick: how much the surface ripples.
   */
  set(pos: THREE.Vector3, dir: THREE.Vector3, power: number, flicker: number, length: number, radius: number, lick: number, time: number): void {
    const m = this.mesh;
    m.visible = power > 0.01;
    if (!m.visible) return;
    m.position.copy(pos);
    m.quaternion.setFromUnitVectors(this.x, dir);
    m.scale.set(length, radius, radius);
    this.u.uPower.value = power;
    this.u.uFlicker.value = flicker;
    this.u.uLick.value = lick;
    this.u.uTime.value = time;
  }

  hide(): void {
    this.mesh.visible = false;
  }
}
