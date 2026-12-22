/**
 * The sky dome: one sphere drawn behind everything, following the camera. A single shader paints
 * the palette's three-colour gradient, rays fanning out from the sun, brushed high cloud, the sun or
 * moon disc with its soft halo, a rainbow, the darkening toward space with height, the aurora, and
 * in orbit the planet with its seas, land and clouds, a moon and nebulae. One draw call.
 */
import * as THREE from 'three';
import { paintTiles } from '../style';

const VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
  gl_Position = p.xyww;
}`;

const FRAG = /* glsl */ `
uniform vec3 uTop;
uniform vec3 uMid;
uniform vec3 uHorizon;
uniform vec3 uHaze;
uniform vec3 uGround;
uniform vec3 uSpace;
uniform vec3 uSun;
uniform vec3 uSunDir;
uniform vec3 uCloud;
uniform float uSunSize;
uniform float uMoon;
uniform float uSpaceAmount;
uniform float uHorizonLift;
uniform float uAurora;
uniform float uRainbow;
uniform vec3 uAuroraA;
uniform vec3 uAuroraB;
uniform float uTime;
uniform float uOrbit;
uniform float uViewAz;
uniform float uRoll;
uniform vec3 uLimb;
uniform sampler2DArray uTiles;
varying vec3 vDir;

float hash( float n ) { return fract( sin( n ) * 43758.5453 ); }
float soft( vec2 p ) { return texture( uTiles, vec3( p, 0.0 ) ).a; }
// The same soft noise wrapped round a ball.
float soft3( vec3 p, float k ) {
  vec3 w = abs( normalize( p ) ); w = w * w * w; w /= w.x + w.y + w.z;
  return textureLod( uTiles, vec3( p.yz * k, 0.0 ), 0.0 ).a * w.x + textureLod( uTiles, vec3( p.zx * k + 0.37, 0.0 ), 0.0 ).a * w.y + textureLod( uTiles, vec3( p.xy * k + 0.71, 0.0 ), 0.0 ).a * w.z;
}

#ifdef ORBIT
// The planet below: seas, green and golden land, ice, curling clouds, city lights on the night
// side and a thin bright skin of air. d is the view direction turned so that -z is ahead.
vec4 planet( vec3 d, vec3 sun ) {
  const float A = 1.12;
  vec3 C = vec3( 0.0, -sin( A + 0.08 ), -cos( A + 0.08 ) );
  float R = sin( A );
  float b = dot( d, C );
  float q = b * b - ( 1.0 - R * R );
  // How far outside the edge we are (for the glow of the air).
  float off = acos( clamp( b, -1.0, 1.0 ) ) - A;
  if ( q <= 0.0 ) {
    float air = exp( -off * 30.0 ) * 0.85 + exp( -off * 8.0 ) * 0.22;
    return vec4( uLimb * air, 0.0 );
  }
  vec3 n = ( d * ( b - sqrt( q ) ) - C ) / R;
  float cr = cos( uRoll ), sr = sin( uRoll );
  vec3 p = vec3( n.x * cr - n.y * sr, n.x * sr + n.y * cr, n.z );
  float cw = cos( uTime * 0.004 ), sw = sin( uTime * 0.004 );
  vec3 pc = vec3( p.x * cw - p.y * sw, p.x * sw + p.y * cw, p.z );

  float big = soft3( p, 0.36 );
  float fine = soft3( p, 1.55 );
  float grain = soft3( p + 0.7, 4.7 );
  #ifdef LITE
    float speck = grain;
  #else
    float speck = soft3( p - 1.9, 12.0 );
  #endif
  // Height: broad shapes with bays, headlands and islands cut into them.
  float h = big * 0.64 + fine * 0.22 + grain * 0.1 + speck * 0.04;
  float w = fwidth( h ) + 1e-5;
  const float SHORE = 0.505;
  // The sea in flat steps like a printed map: deep, middle, shallows, and foam on the beach.
  vec3 sea = mix( vec3( 0.015, 0.2, 0.6 ), vec3( 0.03, 0.36, 0.78 ), smoothstep( 0.44 - w, 0.44 + w, h + ( grain - 0.5 ) * 0.05 ) );
  sea = mix( sea, vec3( 0.08, 0.62, 0.88 ), smoothstep( 0.476 - w, 0.476 + w, h ) );
  sea = mix( sea, vec3( 0.5, 0.94, 0.93 ), smoothstep( 0.496 - w, 0.496 + w, h ) );
  // Land: meadows and woods, golden deserts, brown mountains with small snow caps.
  float dry = smoothstep( 0.53, 0.56, soft3( p + 3.1, 0.5 ) + ( grain - 0.5 ) * 0.16 );
  float wood = smoothstep( 0.52, 0.56, fine * 0.45 + grain * 0.55 );
  vec3 soil = mix( mix( vec3( 0.36, 0.76, 0.24 ), vec3( 0.12, 0.5, 0.24 ), wood ), mix( vec3( 1.0, 0.78, 0.36 ), vec3( 0.9, 0.54, 0.24 ), wood ), dry );
  float peak = h + ( speck - 0.5 ) * 0.1 + ( grain - 0.5 ) * 0.08;
  soil = mix( soil, mix( vec3( 0.5, 0.35, 0.4 ), vec3( 0.36, 0.25, 0.36 ), smoothstep( 0.5, 0.53, speck ) ), smoothstep( 0.64, 0.652, peak ) );
  soil = mix( soil, vec3( 0.97, 0.98, 1.0 ), smoothstep( 0.72, 0.728, peak ) );
  soil = mix( vec3( 1.0, 0.92, 0.66 ), soil, smoothstep( SHORE + 0.004, SHORE + 0.009, h ) );
  vec3 c = mix( sea, soil, smoothstep( SHORE - w, SHORE + w, h ) );
  c *= 1.0 - 0.55 * ( 1.0 - smoothstep( 0.6, 1.6, abs( h - SHORE ) / w ) );
  // Ice round the pole: a sheet with blue cracks that breaks into floes at its edge.
  float cold = abs( p.z ) + ( fine - 0.5 ) * 0.3;
  float floe = smoothstep( 0.02, 0.0, abs( grain - 0.5 ) - 0.012 - 0.1 * smoothstep( 0.93, 0.8, cold ) );
  c = mix( c, mix( vec3( 0.95, 0.99, 1.0 ), mix( c, vec3( 0.4, 0.78, 0.95 ), 0.6 ), floe ), smoothstep( 0.82, 0.83, cold ) );
  // Clouds: curls that follow a slow swirl, white on top and violet below, with a shadow on the ground.
  vec3 wv = vec3( soft3( pc + 1.7, 0.55 ), soft3( pc - 2.3, 0.55 ), soft3( pc + 5.1, 0.55 ) ) - 0.5;
  vec3 cq = pc + wv * 0.32;
  float fields = ( soft3( pc + 0.9, 0.7 ) - 0.5 ) * 0.42;
  float cl = soft3( cq, 2.3 ) * 0.6 + soft3( cq, 7.4 ) * 0.4 + fields;
  float cs = soft3( cq + sun * 0.02, 2.3 ) * 0.6 + soft3( cq + sun * 0.02, 7.4 ) * 0.4 + fields;
  c *= 1.0 - 0.45 * smoothstep( 0.585, 0.6, cs );
  c = mix( c, mix( vec3( 0.72, 0.77, 0.97 ), vec3( 1.0 ), smoothstep( 0.615, 0.63, cl ) ), smoothstep( 0.588, 0.598, cl ) );
  // Day and night in two soft steps.
  float day = dot( n, sun );
  float lit = smoothstep( -0.12, 0.02, day ) * 0.55 + smoothstep( 0.16, 0.34, day ) * 0.45;
  vec3 night = c * vec3( 0.05, 0.07, 0.2 );
  float town = smoothstep( 0.62, 0.7, soft3( p, 7.0 ) ) * smoothstep( 0.5, 0.62, soft3( p, 1.1 ) ) * smoothstep( SHORE, SHORE + 0.02, h ) * ( 1.0 - smoothstep( 0.57, 0.59, cl ) );
  night += vec3( 1.0, 0.68, 0.28 ) * town * 1.3;
  c = mix( night, c * vec3( 1.06, 1.04, 1.0 ), lit );
  // The skin of air over the edge, blue where the sun reaches it, rose at the line of dusk.
  float edge = 1.0 - clamp( dot( n, -d ), 0.0, 1.0 );
  float skin = pow( edge, 3.0 );
  c = mix( c, uLimb * 1.05, skin * 0.8 * ( 0.25 + 0.75 * lit ) );
  c += vec3( 1.0, 0.42, 0.3 ) * exp( -abs( day ) * 14.0 ) * ( 0.12 + 0.4 * skin );
  return vec4( c, 1.0 );
}
#endif

void main() {
  vec3 dir = normalize( vDir );
  float e = dir.y - uHorizonLift;
  float sunDot = dot( dir, uSunDir );

  // Gradient: horizon → middle → top, with the horizon band thinning as we climb to space.
  float band = mix( 0.3, 0.12, uSpaceAmount );
  float tMid = smoothstep( -0.02, band, e );
  float tTop = smoothstep( band * 0.6, 0.9, e );
  vec3 top = mix( uTop, uSpace, uSpaceAmount );
  vec3 mid = mix( uMid, mix( uSpace, uTop, 0.45 ), uSpaceAmount );
  vec3 col = mix( uHorizon, mid, tMid );
  col = mix( col, top, tTop * tTop * ( 3.0 - 2.0 * tTop ) );

  float r = acos( clamp( sunDot, -1.0, 1.0 ) );
  vec3 side = normalize( cross( uSunDir, vec3( 0.0, 1.0, 0.0 ) ) );
  vec3 up = cross( side, uSunDir );

  // Broad rays fanning out from the sun, like the first page of a comic.
  float an = atan( dot( dir, up ), dot( dir, side ) );
  float fan = smoothstep( -0.12, 0.12, sin( an * 11.0 + uTime * 0.035 ) );
  col += uSun * fan * exp( -r * 2.6 ) * 0.13 * ( 1.0 - uMoon ) * ( 1.0 - uSpaceAmount );

  // Brushed high cloud.
  if ( e > 0.02 && uSpaceAmount < 0.98 ) {
    vec2 p = dir.xz / ( dir.y + 0.12 );
    float w1 = soft( p * vec2( 0.045, 0.21 ) + vec2( uTime * 0.0006, 0.0 ) );
    #ifdef LITE
      float w2 = w1;
    #else
      float w2 = soft( p * vec2( 0.12, 0.5 ) + 0.4 );
    #endif
    float wisp = smoothstep( 0.54, 0.74, w1 * 0.72 + w2 * 0.28 ) * smoothstep( 0.02, 0.2, e );
    col = mix( col, uCloud, wisp * 0.6 * ( 1.0 - uSpaceAmount ) );
  }

  // Warm light along the horizon toward the sun.
  float toward = pow( max( dot( normalize( dir.xz + 1e-4 ), normalize( uSunDir.xz + 1e-4 ) ), 0.0 ), 3.0 );
  float horizonGlow = exp( -abs( e ) * 9.0 ) * toward * ( 1.0 - uMoon * 0.7 );
  col += uSun * horizonGlow * 0.2;

  // A rainbow, six clean bands.
  if ( uRainbow > 0.001 && e > -0.02 ) {
    vec3 rc = normalize( vec3( -0.12, -0.16, -1.0 ) );
    float a = ( acos( clamp( dot( dir, rc ), -1.0, 1.0 ) ) - 0.5 ) / 0.052;
    if ( a > 0.0 && a < 1.0 ) {
      float k = floor( a * 6.0 );
      vec3 bow = k < 1.0 ? vec3( 0.62, 0.42, 0.95 ) : k < 2.0 ? vec3( 0.28, 0.6, 1.0 ) : k < 3.0 ? vec3( 0.35, 0.9, 0.5 ) : k < 4.0 ? vec3( 1.0, 0.9, 0.35 ) : k < 5.0 ? vec3( 1.0, 0.62, 0.25 ) : vec3( 1.0, 0.36, 0.42 );
      float f = smoothstep( 0.0, 0.05, a ) * smoothstep( 1.0, 0.95, a ) * smoothstep( 0.0, 0.16, e );
      col = mix( col, bow, f * uRainbow );
    }
  }

  // Below the horizon: fade into the haze the ground disappears into.
  col = mix( col, uHaze, smoothstep( 0.0, -0.06, e ) );
  // Looking down from high up: the land far below, deep in haze.
  col = mix( col, uGround, smoothstep( -0.03, -0.5, e ) * 0.55 );

  float hidden = 0.0;
  #ifdef ORBIT
    // Orbit (2.0): black space with painted nebulae above, the planet below, a cratered moon.
    float ca = cos( uViewAz ), sa = sin( uViewAz );
    vec3 v = vec3( dir.x * ca + dir.z * sa, dir.y, -dir.x * sa + dir.z * ca );
    vec3 sv = vec3( uSunDir.x * ca + uSunDir.z * sa, uSunDir.y, -uSunDir.x * sa + uSunDir.z * ca );
    vec3 nd = vec3( v.x * 0.8 + v.y * 0.6, v.y * 0.8 - v.x * 0.6, v.z );
    float n1 = soft3( nd + 0.6, 0.62 ), n2 = soft3( nd * 1.0 + vec3( n1 ) * 0.5, 1.3 );
    float lane = exp( -pow( abs( nd.y - 0.16 ) * 2.6, 2.0 ) );
    vec3 space = mix( vec3( 0.02, 0.02, 0.085 ), vec3( 0.05, 0.03, 0.17 ), lane );
    space += vec3( 0.42, 0.13, 0.62 ) * smoothstep( 0.44, 0.74, n2 ) * lane * 0.75;
    space += vec3( 0.05, 0.34, 0.62 ) * smoothstep( 0.46, 0.7, n1 ) * ( 0.25 + lane ) * 0.5;
    space += vec3( 0.95, 0.4, 0.45 ) * smoothstep( 0.6, 0.78, n2 * 0.6 + n1 * 0.45 ) * lane * 0.4;
    vec3 md = normalize( vec3( -0.34, 0.27, -1.0 ) );
    float mr = acos( clamp( dot( v, md ), -1.0, 1.0 ) ) / 0.062;
    if ( mr < 1.0 ) {
      vec3 ms = normalize( cross( md, vec3( 0.0, 1.0, 0.0 ) ) ), mu = cross( ms, md );
      vec2 m2 = vec2( dot( v, ms ), dot( v, mu ) ) / 0.062;
      vec3 mn = vec3( m2, sqrt( max( 0.0, 1.0 - dot( m2, m2 ) ) ) );
      float ml = dot( mn, normalize( vec3( 0.75, 0.3, 0.55 ) ) );
      vec3 rock = mix( vec3( 0.86, 0.84, 0.92 ), vec3( 0.62, 0.6, 0.74 ), smoothstep( 0.46, 0.54, soft( m2 * 0.11 + 0.3 ) ) );
      float pit = 0.0;
      pit += smoothstep( 0.24, 0.2, length( m2 - vec2( 0.2, 0.3 ) ) ) + smoothstep( 0.17, 0.14, length( m2 - vec2( -0.35, -0.05 ) ) ) + smoothstep( 0.13, 0.1, length( m2 - vec2( 0.12, -0.42 ) ) ) + smoothstep( 0.1, 0.07, length( m2 - vec2( 0.55, -0.15 ) ) );
      rock *= 1.0 - pit * 0.22;
      space = mix( space, rock * ( 0.16 + 0.84 * smoothstep( -0.05, 0.12, ml ) ), smoothstep( 1.0, 0.96, mr ) );
    }
    vec4 pl = planet( v, sv );
    vec3 c2 = pl.a > 0.5 ? pl.rgb : space + pl.rgb;
    col = mix( col, c2, uOrbit );
    hidden = pl.a * uOrbit;
  #endif

  // Sun or moon: disc, a tight halo and a wide soft glow.
  float radius = 0.038 * uSunSize;
  float disc = 1.0 - smoothstep( radius * 0.96, radius, r );
  float halo = exp( -max( r - radius, 0.0 ) * mix( 26.0, 40.0, uMoon ) ) * mix( 0.5, 0.35, uMoon ) * ( 1.0 - 0.35 * uOrbit );
  // In space there is no air to scatter the light: the wide glow all but goes.
  float wide = exp( -r * 3.2 ) * mix( 0.24, 0.16, uMoon ) * ( 1.0 - 0.8 * uOrbit );
  // A clean ring of light round the sun.
  float ring = smoothstep( radius * 1.62, radius * 1.56, r ) * 0.16 * ( 1.0 - uMoon );
  col += uSun * ( halo + wide + ring ) * ( 1.0 - hidden );
  // Moon: soft grey seas, craters and a cool edge.
  vec3 discCol = uSun * mix( 1.4, 1.08, uMoon );
  if ( uMoon > 0.0 && disc > 0.0 ) {
    vec2 q = vec2( dot( dir, side ), dot( dir, up ) ) / radius;
    float seas = smoothstep( 0.32, 0.28, length( q - vec2( 0.25, 0.2 ) ) ) * 0.5
      + smoothstep( 0.26, 0.22, length( q - vec2( -0.3, -0.15 ) ) ) * 0.45
      + smoothstep( 0.18, 0.15, length( q - vec2( 0.05, -0.45 ) ) ) * 0.35
      + smoothstep( 0.12, 0.09, length( q - vec2( -0.45, 0.42 ) ) ) * 0.4;
    discCol *= 1.0 - seas * 0.32 * uMoon;
    discCol *= 1.0 - 0.28 * smoothstep( 0.55, 0.62, length( q - vec2( 0.16, 0.12 ) ) - 0.28 ) * uMoon;
  }
  col = mix( col, discCol, disc * ( 1.0 - hidden ) );

  // Aurora: soft curtains of light above the horizon, swaying slowly.
  if ( uAurora > 0.001 && e > -0.02 ) {
    float az = atan( dir.x, -dir.z );
    float base = 0.2 + 0.06 * sin( az * 2.3 + uTime * 0.11 ) + 0.035 * sin( az * 5.1 - uTime * 0.17 );
    float h = e - base;
    float curtain = smoothstep( -0.03, 0.03, h ) * exp( -max( h, 0.0 ) * 4.0 );
    float rays = 0.55 + 0.45 * sin( az * 31.0 + sin( az * 7.0 + uTime * 0.3 ) * 2.4 + uTime * 0.2 );
    rays *= 0.7 + 0.3 * sin( az * 13.0 - uTime * 0.23 );
    float span = smoothstep( -1.25, -0.2, az ) * smoothstep( 1.6, 0.5, az );
    vec3 aur = mix( uAuroraA, uAuroraB, smoothstep( 0.02, 0.3, h ) );
    // Mostly replaces the sky's colour, so the curtains stay green and violet over the dawn glow.
    float k = curtain * rays * span * uAurora;
    col = mix( col, aur, k * 0.6 ) + aur * k * 0.28;
  }

  // Dither against banding.
  col += ( hash( dot( gl_FragCoord.xy, vec2( 12.9898, 78.233 ) ) ) - 0.5 ) / 255.0;
  gl_FragColor = vec4( col, 1.0 );
  #include <colorspace_fragment>
}`;

export interface Dome {
  mesh: THREE.Mesh;
  uniforms: {
    uTop: { value: THREE.Color };
    uMid: { value: THREE.Color };
    uHorizon: { value: THREE.Color };
    uHaze: { value: THREE.Color };
    uGround: { value: THREE.Color };
    uSpace: { value: THREE.Color };
    uSun: { value: THREE.Color };
    uSunDir: { value: THREE.Vector3 };
    uSunSize: { value: number };
    uMoon: { value: number };
    uSpaceAmount: { value: number };
    uHorizonLift: { value: number };
    uAurora: { value: number };
    uAuroraA: { value: THREE.Color };
    uAuroraB: { value: THREE.Color };
    uTime: { value: number };
    uOrbit: { value: number };
    uViewAz: { value: number };
    /** How far the planet has turned under us (radians). */
    uRoll: { value: number };
    uLimb: { value: THREE.Color };
    /** Colour of the brushed high cloud. */
    uCloud: { value: THREE.Color };
    /** 0..1 how strong the rainbow is. */
    uRainbow: { value: number };
  };
  /** Space needs a longer shader (planet, moon, nebulae): only switched on up there. */
  orbit(on: boolean): void;
  /** The lowest level: fewer look-ups per pixel. */
  lite(on: boolean): void;
}

export function createDome(): Dome {
  const uniforms = {
    uTop: { value: new THREE.Color() },
    uMid: { value: new THREE.Color() },
    uHorizon: { value: new THREE.Color() },
    uHaze: { value: new THREE.Color() },
    uGround: { value: new THREE.Color() },
    uSpace: { value: new THREE.Color() },
    uSun: { value: new THREE.Color() },
    uSunDir: { value: new THREE.Vector3(0, 0.3, -1).normalize() },
    uSunSize: { value: 1 },
    uMoon: { value: 0 },
    uSpaceAmount: { value: 0 },
    uHorizonLift: { value: 0 },
    uAurora: { value: 0 },
    uAuroraA: { value: new THREE.Color() },
    uAuroraB: { value: new THREE.Color() },
    uTime: { value: 0 },
    uOrbit: { value: 0 },
    uViewAz: { value: 0.4 },
    uRoll: { value: 0 },
    uLimb: { value: new THREE.Color(0x5fc4ff) },
    uCloud: { value: new THREE.Color(0xffffff) },
    uRainbow: { value: 0 },
    uTiles: { value: paintTiles() },
  };
  const make = (defines: Record<string, number>): THREE.ShaderMaterial => new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms,
    defines,
    side: THREE.BackSide,
    depthWrite: false,
    // Drawn last of all solid things, at the far end of the depth: only where nothing covers it.
    depthTest: true,
    depthFunc: THREE.LessEqualDepth,
    fog: false,
    toneMapped: false,
  });
  const day = make({});
  const dayLite = make({ LITE: 1 });
  let isLite = false;
  let isOrbit = false;
  const space = make({ ORBIT: 1 });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), day);
  mesh.name = 'sky-dome';
  mesh.frustumCulled = false;
  mesh.renderOrder = 100;
  mesh.matrixAutoUpdate = false;
  // The dome sits on the camera, whatever camera draws it (the game's or the gallery's).
  mesh.onBeforeRender = (_r, _s, camera) => {
    const far = (camera as THREE.PerspectiveCamera).far || 1000;
    mesh.matrixWorld.makeScale(far * 0.5, far * 0.5, far * 0.5).setPosition(camera.matrixWorld.elements[12]!, camera.matrixWorld.elements[13]!, camera.matrixWorld.elements[14]!);
    mesh.modelViewMatrix.multiplyMatrices(camera.matrixWorldInverse, mesh.matrixWorld);
  };
  return {
    mesh,
    uniforms,
    orbit(on) {
      isOrbit = on;
      mesh.material = on ? space : isLite ? dayLite : day;
    },
    lite(on) {
      isLite = on;
      if (!isOrbit) mesh.material = on ? dayLite : day;
    },
  };
}
