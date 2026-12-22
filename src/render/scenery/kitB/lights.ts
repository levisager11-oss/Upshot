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

/* ───────────── Fireworks ───────────── */

let fireMat: THREE.ShaderMaterial | null = null;

/** Rockets bursting in the sky at the given places, over and over, each time in another colour. One draw call. */
export function fireworks(kit: { group: THREE.Object3D }, at: [number, number, number][], colors: number[]): THREE.Points {
  fireMat ??= new THREE.ShaderMaterial({
    uniforms: { map: { value: softDotTexture() }, uTime: kitUniforms.uTime, uScale: { value: 800 } },
    vertexShader: /* glsl */ `
      attribute vec3 dir;
      attribute vec3 burst; // period, phase, which spark
      uniform float uTime;
      uniform float uScale;
      varying vec3 vColor;
      void main() {
        float t = fract( uTime / burst.x + burst.y );
        // First third: the climb (all sparks together); then the burst.
        float up = min( t / 0.3, 1.0 );
        float b = clamp( ( t - 0.3 ) / 0.6, 0.0, 1.0 );
        vec3 p = position - vec3( 0.0, ( 1.0 - up ) * ( 1.0 - up ) * 95.0, 0.0 );
        p += dir * ( 1.0 - exp( -b * 4.2 ) ) * 34.0;
        p.y -= b * b * 20.0;
        float lead = step( burst.z, 0.5 );
        float a = t < 0.3 ? lead * 0.8 : ( 1.0 - b ) * ( 0.7 + 0.3 * sin( uTime * 24.0 + burst.z * 7.0 ) );
        vColor = mix( vec3( 1.0, 0.95, 0.8 ), color, smoothstep( 0.0, 0.16, b ) ) * a;
        vec4 mv = modelViewMatrix * vec4( p, 1.0 );
        gl_PointSize = clamp( ( t < 0.3 ? 5.0 : 6.5 - b * 3.0 ) * uScale / max( -mv.z, 1.0 ), 0.0, 90.0 );
        gl_Position = a < 0.01 ? vec4( 2.0, 2.0, 2.0, 1.0 ) : projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D map;
      varying vec3 vColor;
      void main() {
        gl_FragColor = vec4( vColor * texture2D( map, gl_PointCoord ).a * 1.4, 1.0 );
        #include <colorspace_fragment>
      }`,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const pos: number[] = [];
  const dir: number[] = [];
  const col: number[] = [];
  const burst: number[] = [];
  const c = new THREE.Color();
  at.forEach(([x, y, z], k) => {
    const n = 110;
    for (let i = 0; i < n; i++) {
      // Evenly over a ball, in two shells.
      const u = 1 - (2 * (i + 0.5)) / n;
      const a = i * 2.39996;
      const r = Math.sqrt(1 - u * u);
      const s = i % 3 ? 1 : 0.55;
      pos.push(x, y, z);
      dir.push(Math.cos(a) * r * s, u * s, Math.sin(a) * r * s);
      c.setHex(colors[(k + (i % 3 ? 0 : 1)) % colors.length]!);
      col.push(c.r, c.g, c.b);
      burst.push(4.2 + k * 0.7, k * 0.37, i);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('dir', new THREE.Float32BufferAttribute(dir, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('burst', new THREE.Float32BufferAttribute(burst, 3));
  const points = new THREE.Points(g, fireMat);
  points.frustumCulled = false;
  points.renderOrder = 7;
  points.name = 'fireworks';
  kit.group.add(points);
  return points;
}
