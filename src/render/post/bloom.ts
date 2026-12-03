/**
 * The glow post-effect (Medium and High). Cheap on purpose:
 *
 *   scene → full-size HDR target (half float, 4× MSAA)
 *   bright pass + 4-tap downsample → 1/4 size → blur H, blur V
 *   downsample → 1/8 size → blur H, blur V
 *   composite (scene + both glows) → screen, converted to sRGB
 *
 * Only what is brighter than white glows: the glow() materials (colour × 1.6, not tone mapped),
 * additive halos stacking up, and the sun disc. Lit toon surfaces stay at or under 1, so the flat
 * painted colours are not smeared. The blur targets are at most 480 px wide, whatever the screen.
 */
import * as THREE from 'three';

const VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4( position.xy, 0.0, 1.0 );
}`;

const BRIGHT = /* glsl */ `
uniform sampler2D tMap;
uniform vec2 uTexel;
uniform float uThreshold;
uniform float uKnee;
varying vec2 vUv;
vec3 pick( vec3 c ) {
  float b = max( c.r, max( c.g, c.b ) );
  float soft = clamp( b - uThreshold + uKnee, 0.0, 2.0 * uKnee );
  soft = soft * soft / ( 4.0 * uKnee + 1e-4 );
  float w = max( soft, b - uThreshold ) / max( b, 1e-4 );
  return c * w;
}
void main() {
  vec3 c = pick( texture2D( tMap, vUv + uTexel * vec2( -1.0, -1.0 ) ).rgb );
  c += pick( texture2D( tMap, vUv + uTexel * vec2( 1.0, -1.0 ) ).rgb );
  c += pick( texture2D( tMap, vUv + uTexel * vec2( -1.0, 1.0 ) ).rgb );
  c += pick( texture2D( tMap, vUv + uTexel * vec2( 1.0, 1.0 ) ).rgb );
  gl_FragColor = vec4( min( c * 0.25, vec3( 8.0 ) ), 1.0 );
}`;

const DOWN = /* glsl */ `
uniform sampler2D tMap;
uniform vec2 uTexel;
varying vec2 vUv;
void main() {
  vec3 c = texture2D( tMap, vUv + uTexel * vec2( -1.0, -1.0 ) ).rgb;
  c += texture2D( tMap, vUv + uTexel * vec2( 1.0, -1.0 ) ).rgb;
  c += texture2D( tMap, vUv + uTexel * vec2( -1.0, 1.0 ) ).rgb;
  c += texture2D( tMap, vUv + uTexel * vec2( 1.0, 1.0 ) ).rgb;
  gl_FragColor = vec4( c * 0.25, 1.0 );
}`;

/** 9-tap Gaussian in 5 fetches (linear sampling between taps). */
const BLUR = /* glsl */ `
uniform sampler2D tMap;
uniform vec2 uDir;
varying vec2 vUv;
void main() {
  vec3 c = texture2D( tMap, vUv ).rgb * 0.2270270270;
  c += texture2D( tMap, vUv + uDir * 1.3846153846 ).rgb * 0.3162162162;
  c += texture2D( tMap, vUv - uDir * 1.3846153846 ).rgb * 0.3162162162;
  c += texture2D( tMap, vUv + uDir * 3.2307692308 ).rgb * 0.0702702703;
  c += texture2D( tMap, vUv - uDir * 3.2307692308 ).rgb * 0.0702702703;
  gl_FragColor = vec4( c, 1.0 );
}`;

const COMPOSITE = /* glsl */ `
uniform sampler2D tScene;
uniform sampler2D tGlowA;
uniform sampler2D tGlowB;
uniform float uStrength;
varying vec2 vUv;
void main() {
  vec3 c = texture2D( tScene, vUv ).rgb;
  vec3 g = texture2D( tGlowA, vUv ).rgb * 0.9 + texture2D( tGlowB, vUv ).rgb * 1.3;
  c += g * uStrength;
  // Tiny dither against banding in the big sky gradients.
  float n = fract( sin( dot( gl_FragCoord.xy, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ) - 0.5;
  gl_FragColor = vec4( c, 1.0 );
  #include <colorspace_fragment>
  gl_FragColor.rgb += n / 255.0;
}`;

export interface Bloom {
  /** Renders the scene with glow to the screen. */
  render(scene: THREE.Scene, camera: THREE.Camera): void;
  /** Drawing-buffer size in device pixels. */
  setSize(width: number, height: number): void;
  dispose(): void;
}

function target(type: THREE.TextureDataType, samples = 0): THREE.WebGLRenderTarget {
  const rt = new THREE.WebGLRenderTarget(1, 1, { type, depthBuffer: samples > 0, samples, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
  rt.texture.colorSpace = THREE.LinearSRGBColorSpace;
  return rt;
}

export function createBloom(renderer: THREE.WebGLRenderer): Bloom {
  const sceneRT = target(THREE.HalfFloatType, 4);
  const a1 = target(THREE.HalfFloatType);
  const b1 = target(THREE.HalfFloatType);
  const a2 = target(THREE.HalfFloatType);
  const b2 = target(THREE.HalfFloatType);

  const pass = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>): THREE.ShaderMaterial =>
    new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false });
  const bright = pass(BRIGHT, { tMap: { value: null }, uTexel: { value: new THREE.Vector2() }, uThreshold: { value: 1.0 }, uKnee: { value: 0.25 } });
  const down = pass(DOWN, { tMap: { value: null }, uTexel: { value: new THREE.Vector2() } });
  const blur = pass(BLUR, { tMap: { value: null }, uDir: { value: new THREE.Vector2() } });
  const composite = pass(COMPOSITE, {
    tScene: { value: sceneRT.texture },
    tGlowA: { value: a1.texture },
    tGlowB: { value: a2.texture },
    uStrength: { value: 0.85 },
  });

  // One big triangle covering the screen.
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const quad = new THREE.Mesh(geo, bright);
  quad.frustumCulled = false;
  const quadScene = new THREE.Scene();
  quadScene.add(quad);
  const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const draw = (mat: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null): void => {
    quad.material = mat;
    renderer.setRenderTarget(to);
    renderer.render(quadScene, quadCam);
  };
  const blurInto = (src: THREE.WebGLRenderTarget, tmp: THREE.WebGLRenderTarget): void => {
    blur.uniforms.tMap!.value = src.texture;
    (blur.uniforms.uDir!.value as THREE.Vector2).set(1 / src.width, 0);
    draw(blur, tmp);
    blur.uniforms.tMap!.value = tmp.texture;
    (blur.uniforms.uDir!.value as THREE.Vector2).set(0, 1 / src.height);
    draw(blur, src);
  };

  return {
    render(scene, camera) {
      renderer.setRenderTarget(sceneRT);
      renderer.render(scene, camera);
      bright.uniforms.tMap!.value = sceneRT.texture;
      (bright.uniforms.uTexel!.value as THREE.Vector2).set(1 / sceneRT.width, 1 / sceneRT.height);
      draw(bright, a1);
      blurInto(a1, b1);
      down.uniforms.tMap!.value = a1.texture;
      (down.uniforms.uTexel!.value as THREE.Vector2).set(0.5 / a1.width, 0.5 / a1.height);
      draw(down, a2);
      blurInto(a2, b2);
      draw(composite, null);
    },
    setSize(width, height) {
      const w = Math.max(1, Math.round(width));
      const h = Math.max(1, Math.round(height));
      sceneRT.setSize(w, h);
      const k = Math.min(0.25, 480 / w);
      const w1 = Math.max(2, Math.round(w * k));
      const h1 = Math.max(2, Math.round(h * k));
      a1.setSize(w1, h1);
      b1.setSize(w1, h1);
      const w2 = Math.max(1, Math.round(w1 / 2));
      const h2 = Math.max(1, Math.round(h1 / 2));
      a2.setSize(w2, h2);
      b2.setSize(w2, h2);
    },
    dispose() {
      [sceneRT, a1, b1, a2, b2].forEach((t) => t.dispose());
      [bright, down, blur, composite].forEach((m) => m.dispose());
      geo.dispose();
    },
  };
}
