/**
 * Stars: one Points draw call on a sphere around the camera, drawn right after the dome and
 * before everything else (so scenery and clouds simply cover them). They twinkle out of step and
 * fade near the horizon. Hidden entirely while `amount` is 0.
 */
import * as THREE from 'three';
import { createRng } from '../../core/math';
import { addLight } from '../style';

const VERT = /* glsl */ `
attribute float aSize;
attribute float aPhase;
uniform float uTime;
uniform float uAmount;
uniform float uScale;
uniform float uLow;
varying float vAlpha;
void main() {
  vec4 p = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
  gl_Position = p.xyww;
  float tw = 0.7 + 0.3 * sin( uTime * ( 1.3 + aPhase * 2.1 ) + aPhase * 40.0 );
  float horizon = smoothstep( uLow, uLow + 0.22, position.y );
  // Faint stars come out last.
  float show = smoothstep( aPhase * 0.75, aPhase * 0.75 + 0.25, uAmount );
  vAlpha = tw * horizon * show;
  gl_PointSize = aSize * uScale;
}`;

const FRAG = /* glsl */ `
uniform vec3 uColor;
varying float vAlpha;
void main() {
  vec2 d = gl_PointCoord - 0.5;
  float a = smoothstep( 0.5, 0.15, length( d ) ) * vAlpha;
  if ( a < 0.01 ) discard;
  gl_FragColor = vec4( uColor * a * 1.3, 1.0 );
  #include <colorspace_fragment>
}`;

export interface Stars {
  points: THREE.Points;
  uniforms: { uTime: { value: number }; uAmount: { value: number }; uScale: { value: number }; uLow: { value: number }; uColor: { value: THREE.Color } };
}

export function createStars(count = 900): Stars {
  const rng = createRng(4242);
  const pos = new Float32Array(count * 3);
  const size = new Float32Array(count);
  const phase = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    // Uniform on the upper part of the sphere.
    const y = rng.range(0.02, 1);
    const a = rng.range(0, Math.PI * 2);
    const r = Math.sqrt(1 - y * y);
    pos.set([Math.cos(a) * r, y, Math.sin(a) * r], i * 3);
    const big = rng.next();
    size[i] = big > 0.97 ? 4 : big > 0.85 ? 3 : 2.1;
    phase[i] = rng.next();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
  const uniforms = { uTime: { value: 0 }, uAmount: { value: 0 }, uScale: { value: 1 }, uLow: { value: 0 }, uColor: { value: new THREE.Color(0xfff6e8) } };
  const material = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms,
    depthTest: true,
    depthFunc: THREE.LessEqualDepth,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  });
  addLight(material);
  const points = new THREE.Points(geo, material);
  points.name = 'sky-stars';
  points.frustumCulled = false;
  points.renderOrder = 101; // On the sky (100).
  points.matrixAutoUpdate = false;
  points.onBeforeRender = (renderer, _s, camera) => {
    const far = (camera as THREE.PerspectiveCamera).far || 1000;
    const e = camera.matrixWorld.elements;
    points.matrixWorld.makeScale(far * 0.5, far * 0.5, far * 0.5).setPosition(e[12]!, e[13]!, e[14]!);
    points.modelViewMatrix.multiplyMatrices(camera.matrixWorldInverse, points.matrixWorld);
    uniforms.uScale.value = Math.max(1, renderer.getPixelRatio());
  };
  return { points, uniforms };
}
