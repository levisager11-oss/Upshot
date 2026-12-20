/**
 * The sky dome: one sphere drawn behind everything, following the camera. A single shader paints
 * the palette's three-colour gradient, a warm glow along the horizon toward the sun, the sun or
 * moon disc with its soft halo, the darkening toward space with height, and the aurora.
 * One draw call.
 */
import * as THREE from 'three';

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
uniform float uSunSize;
uniform float uMoon;
uniform float uSpaceAmount;
uniform float uHorizonLift;
uniform float uAurora;
uniform vec3 uAuroraA;
uniform vec3 uAuroraB;
uniform float uTime;
uniform float uOrbit;
uniform float uViewAz;
uniform vec3 uPlanetA;
uniform vec3 uPlanetB;
uniform vec3 uLimb;
varying vec3 vDir;

float hash( float n ) { return fract( sin( n ) * 43758.5453 ); }

void main() {
  vec3 dir = normalize( vDir );
  float e = dir.y - uHorizonLift;
  float sunDot = dot( dir, uSunDir );

  // Gradient: horizon → middle → top, with the horizon band thinning as we climb to space.
  float band = mix( 0.28, 0.12, uSpaceAmount );
  float tMid = smoothstep( -0.02, band, e );
  float tTop = smoothstep( band * 0.6, 0.95, e );
  vec3 top = mix( uTop, uSpace, uSpaceAmount );
  vec3 mid = mix( uMid, mix( uSpace, uTop, 0.45 ), uSpaceAmount );
  vec3 col = mix( uHorizon, mid, tMid );
  col = mix( col, top, tTop * tTop * ( 3.0 - 2.0 * tTop ) );

  // Warm light along the horizon toward the sun.
  float toward = pow( max( dot( normalize( dir.xz + 1e-4 ), normalize( uSunDir.xz + 1e-4 ) ), 0.0 ), 3.0 );
  float horizonGlow = exp( -abs( e ) * 9.0 ) * toward * ( 1.0 - uMoon * 0.7 );
  col += uSun * horizonGlow * 0.22;

  // Below the horizon: fade into the haze the ground disappears into.
  col = mix( col, uHaze, smoothstep( 0.0, -0.06, e ) );
  // Looking down from high up: the land far below, deep in haze.
  col = mix( col, uGround, smoothstep( -0.03, -0.5, e ) * 0.55 );

  // Orbit (2.0): black space above, the planet's curved edge below with a thin glowing atmosphere.
  if ( uOrbit > 0.001 ) {
    float az = atan( dir.x, -dir.z );
    float d = az - uViewAz;
    float limb = -0.03 - 0.06 * uOrbit - 0.3 * ( 1.0 - cos( d ) );
    float below = smoothstep( limb + 0.004, limb - 0.004, dir.y );
    vec2 q = vec2( az * 3.0, dir.y * 9.0 );
    float swirl = 0.5 + 0.5 * sin( q.x * 2.1 + sin( q.y * 1.7 + uTime * 0.02 ) * 1.6 ) * sin( q.y * 2.6 + q.x * 0.7 );
    float land = smoothstep( 0.62, 0.7, 0.5 + 0.5 * sin( q.x * 0.9 + 1.3 ) * sin( q.y * 0.8 - 0.4 ) );
    vec3 ground = mix( uPlanetA, vec3( 0.18, 0.42, 0.2 ), land * 0.7 );
    ground = mix( ground, uPlanetB, smoothstep( 0.6, 0.92, swirl ) * 0.75 );
    ground *= mix( 1.0, 0.55, smoothstep( limb - 0.03, limb - 0.6, dir.y ) );
    vec3 space = mix( col * 0.35, vec3( 0.012, 0.016, 0.05 ), 0.85 );
    vec3 c2 = mix( space, ground, below );
    float up = exp( -max( dir.y - limb, 0.0 ) * 38.0 ) * ( 1.0 - below );
    float down = exp( -max( limb - dir.y, 0.0 ) * 22.0 ) * below;
    c2 += uLimb * ( up * 0.95 + down * 0.55 );
    col = mix( col, c2, uOrbit );
  }

  // Sun or moon: disc, a tight halo and a wide soft glow.
  float r = acos( clamp( sunDot, -1.0, 1.0 ) );
  float radius = 0.038 * uSunSize;
  float disc = 1.0 - smoothstep( radius * 0.94, radius, r );
  float halo = exp( -max( r - radius, 0.0 ) * mix( 26.0, 40.0, uMoon ) ) * mix( 0.55, 0.35, uMoon ) * ( 1.0 - 0.35 * uOrbit );
  // In space there is no air to scatter the light: the wide glow all but goes.
  float wide = exp( -r * 3.2 ) * mix( 0.32, 0.16, uMoon ) * ( 1.0 - 0.8 * uOrbit );
  col += uSun * ( halo + wide );
  // Moon: a few soft grey seas and a cool edge.
  vec3 discCol = uSun * mix( 1.4, 1.12, uMoon );
  if ( uMoon > 0.0 && disc > 0.0 ) {
    vec3 side = normalize( cross( uSunDir, vec3( 0.0, 1.0, 0.0 ) ) );
    vec3 up = cross( side, uSunDir );
    vec2 q = vec2( dot( dir, side ), dot( dir, up ) ) / radius;
    float seas = smoothstep( 0.32, 0.22, length( q - vec2( 0.25, 0.2 ) ) ) * 0.5
      + smoothstep( 0.26, 0.16, length( q - vec2( -0.3, -0.15 ) ) ) * 0.45
      + smoothstep( 0.18, 0.1, length( q - vec2( 0.05, -0.45 ) ) ) * 0.35;
    discCol *= 1.0 - seas * 0.22 * uMoon;
  }
  col = mix( col, discCol, disc );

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
    col = mix( col, aur, k * 0.55 ) + aur * k * 0.25;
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
    uPlanetA: { value: THREE.Color };
    uPlanetB: { value: THREE.Color };
    uLimb: { value: THREE.Color };
  };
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
    uPlanetA: { value: new THREE.Color(0x1f5aa8) },
    uPlanetB: { value: new THREE.Color(0xeaf4ff) },
    uLimb: { value: new THREE.Color(0x8fd8ff) },
  };
  const material = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    fog: false,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), material);
  mesh.name = 'sky-dome';
  mesh.frustumCulled = false;
  mesh.renderOrder = -1000;
  mesh.matrixAutoUpdate = false;
  // The dome sits on the camera, whatever camera draws it (the game's or the gallery's).
  mesh.onBeforeRender = (_r, _s, camera) => {
    const far = (camera as THREE.PerspectiveCamera).far || 1000;
    mesh.matrixWorld.makeScale(far * 0.5, far * 0.5, far * 0.5).setPosition(camera.matrixWorld.elements[12]!, camera.matrixWorld.elements[13]!, camera.matrixWorld.elements[14]!);
    mesh.modelViewMatrix.multiplyMatrices(camera.matrixWorldInverse, mesh.matrixWorld);
  };
  return { mesh, uniforms };
}
