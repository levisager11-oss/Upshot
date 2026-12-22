/**
 * The finish of the picture (Medium and High): ink lines round everything, like a drawn comic, and
 * the glow of lights. Cheap on purpose:
 *
 *   scene → full-size HDR target (half float, 4× MSAA)
 *   bright pass + 4-tap downsample → 1/4 size → blur H, blur V
 *   downsample → 1/8 size → blur H, blur V
 *   composite (scene + ink lines from the depth picture + both glows) → screen, converted to sRGB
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
uniform highp sampler2D tDepth;
uniform float uStrength;
uniform vec2 uPx;
uniform vec2 uNearFar;
uniform float uPixAngle;
uniform float uInk;
uniform float uInkFar;
uniform float uCorner;
varying vec2 vUv;

// 1 / distance: along any flat surface it changes evenly over the screen, so whatever is left of
// (one side + other side - 2 x middle) is a real edge or a fold, never a slope.
float near1( vec2 uv ) { return mix( 1.0 / uNearFar.x, 1.0 / uNearFar.y, texture2D( tDepth, uv ).r ); }

void main() {
  vec4 s = texture2D( tScene, vUv );
  vec3 c = s.rgb;
  if ( uInk > 0.0 ) {
    float m = near1( vUv );
    vec2 ex = vec2( uPx.x, 0.0 ), ey = vec2( 0.0, uPx.y );
    float l = near1( vUv - ex ), r = near1( vUv + ex ), d = near1( vUv - ey ), u = near1( vUv + ey );
    float edge = max( abs( l + r - 2.0 * m ), abs( d + u - 2.0 * m ) ) / ( m * uPixAngle );
    float top = max( max( l, r ), max( max( d, u ), m ) );
    vec2 at = top == m ? vUv : top == l ? vUv - ex : top == r ? vUv + ex : top == d ? vUv - ey : vUv + ey;
    float z = 1.0 / top;
    float lo = 1.5 + z * 0.006;
    float ink = smoothstep( lo, lo * 2.4, edge );
    #if INK_TAPS > 5
      vec2 g = uPx * 0.95;
      float a1 = near1( vUv - g ), a2 = near1( vUv + g ), b1 = near1( vUv + vec2( -g.x, g.y ) ), b2 = near1( vUv + vec2( g.x, -g.y ) );
      float edge2 = max( abs( a1 + a2 - 2.0 * m ), abs( b1 + b2 - 2.0 * m ) ) / ( m * uPixAngle );
      ink = ink * 0.62 + smoothstep( lo * 1.3, lo * 3.0, edge2 ) * 0.38;
    #endif
    // Mixed in linear light, half an ink line would look almost white: lean towards the dark.
    ink = 1.0 - ( 1.0 - ink ) * ( 1.0 - ink );
    // Coloured ink: the nearer thing's own paint, much darker and a little violet. Far things fade out.
    vec4 near = texture2D( tScene, at );
    ink *= uInk * exp( -z / uInkFar ) * near.a;
    vec3 line = min( near.rgb, vec3( 1.0 ) );
    c = mix( c, line * vec3( 0.075, 0.05, 0.13 ), ink );
  }
  vec3 g = texture2D( tGlowA, vUv ).rgb * 0.9 + texture2D( tGlowB, vUv ).rgb * 1.3;
  c += g * uStrength;
  // The corners of the picture a touch deeper, like a printed page.
  vec2 q = vUv - 0.5;
  c *= 1.0 - uCorner * smoothstep( 0.22, 0.72, dot( q, q ) * 1.4 );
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
  setSize(width: number, height: number, ratio: number): void;
  /** Ink lines: how strong (0 = none), how far away they fade out (m), and how carefully they are drawn. */
  ink(strength: number, far: number, fine: boolean): void;
  dispose(): void;
}

function target(type: THREE.TextureDataType, samples = 0): THREE.WebGLRenderTarget {
  const rt = new THREE.WebGLRenderTarget(1, 1, { type, depthBuffer: samples > 0, samples, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
  rt.texture.colorSpace = THREE.LinearSRGBColorSpace;
  return rt;
}

/** `plain`: ink lines only, without the glow and the darker corners (the cut-out pictures for the menus). */
export function createBloom(renderer: THREE.WebGLRenderer, plain = false): Bloom {
  const sceneRT = target(THREE.HalfFloatType, 4);
  sceneRT.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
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
    tDepth: { value: sceneRT.depthTexture },
    uStrength: { value: plain ? 0 : 0.85 },
    uCorner: { value: plain ? 0 : 0.34 },
    uPx: { value: new THREE.Vector2() },
    uNearFar: { value: new THREE.Vector2(1, 9000) },
    uPixAngle: { value: 0.001 },
    uInk: { value: 0.9 },
    uInkFar: { value: 420 },
  });
  composite.defines.INK_TAPS = 9;
  let inkPx = 1;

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
      const cam = camera as THREE.PerspectiveCamera;
      const cu = composite.uniforms;
      (cu.uPx!.value as THREE.Vector2).set(inkPx / sceneRT.width, inkPx / sceneRT.height);
      (cu.uNearFar!.value as THREE.Vector2).set(cam.near, cam.far);
      cu.uPixAngle!.value = (2 * Math.tan((cam.fov * Math.PI) / 360) * inkPx) / sceneRT.height;
      draw(composite, null);
    },
    ink(strength, far, fine) {
      composite.uniforms.uInk!.value = strength;
      composite.uniforms.uInkFar!.value = far;
      const taps = fine ? 9 : 5;
      if (composite.defines.INK_TAPS !== taps) {
        composite.defines.INK_TAPS = taps;
        composite.needsUpdate = true;
      }
    },
    setSize(width, height, ratio) {
      // Lines about one and a half points wide, whatever the screen's density.
      inkPx = Math.max(1, ratio * 0.8 * Math.min(1.35, Math.max(0.8, height / ratio / 720)));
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
      sceneRT.depthTexture?.dispose();
      [sceneRT, a1, b1, a2, b2].forEach((t) => t.dispose());
      [bright, down, blur, composite].forEach((m) => m.dispose());
      geo.dispose();
    },
  };
}
