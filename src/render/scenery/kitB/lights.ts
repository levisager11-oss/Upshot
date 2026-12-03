/**
 * Soft lights as one point cloud per chunk: lamp halos, beacons, runway lights, string lights.
 * Each point has a colour, a size in metres and an optional blink, all done on the GPU, so a
 * whole chunk's lights are one draw call and blinking costs nothing on the CPU. Far lights fade
 * into the haze a little (they stay visible: lights carry far at night).
 *
 * Also the falling snow: the same idea, flakes drift down and sway in the shader.
 */
import * as THREE from 'three';
import { softDotTexture } from '../../style';

/** Seconds; set from frame.time by the providers' update(). */
export const kitUniforms = {
  uTime: { value: 0 },
};

let lightsMat: THREE.ShaderMaterial | null = null;

export function lightsMaterial(): THREE.ShaderMaterial {
  if (lightsMat) return lightsMat;
  lightsMat = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      { map: { value: softDotTexture() }, uScale: { value: 800 } },
    ]),
    vertexShader: /* glsl */ `
      attribute float size;
      attribute vec2 blink;
      uniform float uScale;
      uniform float uTime;
      varying vec3 vColor;
      #include <fog_pars_vertex>
      void main() {
        vec4 mvPosition = modelViewMatrix * vec4( position, 1.0 );
        float b = 1.0;
        if ( blink.x > 0.0 ) {
          float p = fract( uTime / blink.x + blink.y );
          b = 0.08 + 0.92 * smoothstep( 0.0, 0.04, p ) * ( 1.0 - smoothstep( 0.12, 0.32, p ) );
        } else if ( blink.x < 0.0 ) {
          b = 0.55 + 0.45 * sin( ( uTime / -blink.x + blink.y ) * 6.2832 );
        }
        vColor = color * b;
        gl_PointSize = clamp( size * uScale / max( -mvPosition.z, 1.0 ), 0.0, 320.0 );
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D map;
      varying vec3 vColor;
      #include <fog_pars_fragment>
      void main() {
        float a = texture2D( map, gl_PointCoord ).a;
        #ifdef USE_FOG
          float fogFactor = smoothstep( fogNear, fogFar * 1.6, vFogDepth );
          a *= 1.0 - fogFactor * 0.75;
        #endif
        gl_FragColor = vec4( vColor * a, 1.0 );
        #include <colorspace_fragment>
      }`,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: true,
  });
  lightsMat.uniforms.uTime = kitUniforms.uTime;
  return lightsMat;
}

let snowMat: THREE.ShaderMaterial | null = null;

/** Snowflakes: positions are spawn points in a box of the given height; they fall and wrap. */
export function snowMaterial(): THREE.ShaderMaterial {
  if (snowMat) return snowMat;
  snowMat = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      { map: { value: softDotTexture() }, uScale: { value: 800 }, uColor: { value: new THREE.Color(0xffffff) }, uHeight: { value: 260 } },
    ]),
    vertexShader: /* glsl */ `
      attribute float seed;
      uniform float uScale;
      uniform float uTime;
      uniform float uHeight;
      varying float vAlpha;
      #include <fog_pars_vertex>
      void main() {
        vec3 p = position;
        float speed = 2.2 + seed * 2.6;
        p.y = mod( p.y - uTime * speed, uHeight );
        p.x += sin( uTime * ( 0.35 + seed * 0.4 ) + seed * 40.0 ) * 3.5 + uTime * 1.6;
        p.z += cos( uTime * 0.3 + seed * 23.0 ) * 2.5;
        vec4 mvPosition = modelViewMatrix * vec4( p, 1.0 );
        float edge = smoothstep( 0.0, 20.0, p.y ) * ( 1.0 - smoothstep( uHeight - 30.0, uHeight, p.y ) );
        vAlpha = edge * ( 0.55 + seed * 0.45 );
        gl_PointSize = clamp( ( 0.55 + seed * 0.5 ) * uScale / max( -mvPosition.z, 1.0 ), 0.0, 24.0 );
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D map;
      uniform vec3 uColor;
      varying float vAlpha;
      #include <fog_pars_fragment>
      void main() {
        float a = texture2D( map, gl_PointCoord ).a * 1.4 * vAlpha;
        #ifdef USE_FOG
          a *= 1.0 - smoothstep( fogNear * 0.5, fogFar * 0.5, vFogDepth );
        #endif
        if ( a < 0.02 ) discard;
        gl_FragColor = vec4( uColor, min( a, 1.0 ) );
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    fog: true,
  });
  snowMat.uniforms.uTime = kitUniforms.uTime;
  return snowMat;
}
