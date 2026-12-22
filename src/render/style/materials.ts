/**
 * Upshot's materials. Almost everything is drawn with ONE shared toon material that takes its
 * colour from the geometry's vertex colours, so a whole model can be merged into a single mesh
 * (one draw call) and still be many colours. See docs/STYLE.md.
 */
import * as THREE from 'three';
import { CAST_PARS, castUniforms } from './cast';
import { paintTiles, setTileFilter, TILE_M, PANE } from './tiles';

/** Shared by every toon material; the sky sets these from the region's palette each frame. */
export const styleUniforms = {
  uRimColor: { value: new THREE.Color(0xfff6d6) },
  uRimStrength: { value: 0.55 },
  /** Seconds, advanced by the view every frame (stands still while paused). Drives water. */
  uTime: { value: 0 },
  /** How dark the shadows of the clouds are (none at night and in space). */
  uCloudShade: { value: 0.7 },
  /** Where the rocket is: people and animals get excited when it comes by. */
  uHero: { value: new THREE.Vector3(0, -1000, 0) },
  /** Direction of the sun or moon in the sky (for glitter on water). */
  uSunAt: { value: new THREE.Vector3(0.4, 0.4, -0.8) },
};

let ramp: THREE.DataTexture | null = null;

/**
 * How light falls on everything: a bright side, a warm half-light and a blue-violet shade, with
 * soft but short steps between them, like gouache. The steps are coloured, so no shadow is grey.
 */
export function toonRamp(): THREE.DataTexture {
  if (ramp) return ramp;
  const n = 128;
  const data = new Uint8Array(n * 4);
  const shade = [0.4, 0.47, 0.76];
  const half = [0.86, 0.74, 0.74];
  const step = (a: number, b: number, v: number): number => {
    const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5) / n;
    const toHalf = step(0.46, 0.52, x);
    const toLight = step(0.59, 0.68, x);
    // The shade side is not quite flat: a little light comes back from the ground.
    const bounce = 0.07 * step(0.3, 0, x);
    for (let k = 0; k < 3; k++) {
      let v = shade[k]! + bounce;
      v += (half[k]! - v) * toHalf;
      v += (1 - v) * toLight;
      data[i * 4 + k] = Math.round(v * 255);
    }
    data[i * 4 + 3] = 255;
  }
  ramp = new THREE.DataTexture(data, n, 1, THREE.RGBAFormat);
  ramp.minFilter = ramp.magFilter = THREE.LinearFilter;
  ramp.colorSpace = THREE.NoColorSpace;
  ramp.needsUpdate = true;
  return ramp;
}

export interface ToonOptions {
  /** Multiplies the vertex colours (default white = use them as they are). */
  color?: THREE.ColorRepresentation;
  /** Glows by itself (lamps, windows, hot parts). Uses the vertex colour when `emissiveFromColor`. */
  emissive?: THREE.ColorRepresentation;
  emissiveStrength?: number;
  /** 0..1 rim glow on sky-facing edges (default 1 = the style's normal amount). */
  rim?: number;
  transparent?: boolean;
  opacity?: number;
  side?: THREE.Side;
  /** Flat-shade every face instead of using smooth normals. */
  flat?: boolean;
  /** Not affected by distance haze (hero objects stay vivid). */
  noFog?: boolean;
  /**
   * 0..1: how much the part keeps its own paint colour whatever the light's colour is. Heroes
   * (rocket, pickups, catapult) use HERO_SELF so they stay warm at night; scenery leaves it at 0.
   */
  self?: number;
  /** A big building that keeps some of its own paint (`self`): its brush strokes stay as large as the scenery's. */
  big?: boolean;
  /** Animals and people: parts swing round their joints (attributes wigP, wigA, wigT; see life.ts). */
  life?: boolean;
  /** The land itself: shadows start right at the foot of what casts them. */
  land?: boolean;
  /** Mountains and skylines far away: no shadows from other scenery fall on them. */
  distant?: boolean;
}

/** The `self` value for hero objects. */
export const HERO_SELF = 0.62;

const cache = new Map<string, THREE.MeshToonMaterial>();

/** 1 on the lowest level (one brush pattern per pixel), 2 above (big patches and cloud shadows too). */
let paintLevel = 2;

/** How much painting the shaders do: set by the renderer when the quality changes. */
export function setPaintLevel(level: 1 | 2): void {
  if (level === paintLevel) return;
  paintLevel = level;
  setTileFilter(level > 1);
  for (const m of [...cache.values(), ...(waterMat ? [waterMat] : [])]) {
    m.defines!.PAINT = level;
    m.needsUpdate = true;
  }
}

/** The shadow of the sun map does not switch the sun off: it turns the light into the ramp's shade colour. */
const LIGHTS = THREE.ShaderChunk.lights_fragment_begin.replace(
  /directLight\.color \*= \( directLight\.visible && receiveShadow \) \? (getShadow\( directionalShadowMap[^;]*?\)) : 1\.0;/,
  'directLight.color *= mix( vec3( 0.4, 0.47, 0.76 ), vec3( 1.0 ), ( directLight.visible && receiveShadow ) ? $1 : 1.0 );',
);
/** Shadows cast by scenery (cast.ts) do the same, on every side that is in the light at all. */
const LIGHTS_CAST = LIGHTS.replace(
  'getDirectionalLightInfo( directionalLight, directLight );',
  `getDirectionalLightInfo( directionalLight, directLight );
    #if UNROLLED_LOOP_INDEX == 0
      directLight.color *= mix( vec3( 1.0 ), vec3( 0.42, 0.5, 0.8 ), 1.0 - castLit );
    #endif`,
);
const GRADIENT = THREE.ShaderChunk.gradientmap_pars_fragment.replace('vec3( texture2D( gradientMap, coord ).r )', 'texture2D( gradientMap, coord ).rgb');

const PAINT_PARS = /* glsl */ `
uniform sampler2DArray uTiles;
uniform float uTime;
uniform float uCloudShade;
varying vec3 vPaintP;
varying vec3 vPaintN;
varying vec3 vCastP;
flat varying float vSurf;
${CAST_PARS}
const float TILE_M[ ${TILE_M.length} ] = float[ ${TILE_M.length} ]( ${TILE_M.map((n) => n.toFixed(2)).join(', ')} );
float softNoise( vec2 p ) { return texture( uTiles, vec3( p, 0.0 ) ).a; }
#ifndef HERO
float hash21( vec2 p ) { p = fract( p * vec2( 0.1031, 0.1137 ) ); p += dot( p, p.yx + 33.33 ); return fract( ( p.x + p.y ) * p.x * 7.13 ); }
/** Rows of windows on a wall: frames, sills, lit rooms with curtains and somebody at home (rgb and strength go to pane). */
vec3 windows( vec3 wall, int code, float seed, bool side, inout vec4 pane ) {
  vec2 w = vec2( side ? vPaintP.z : vPaintP.x, vPaintP.y ) / ( code == 24 ? vec2( ${PANE.panes[0].toFixed(1)}, ${PANE.panes[1].toFixed(1)} ) : code == 25 ? vec2( ${PANE.panesBig[0].toFixed(1)}, ${PANE.panesBig[1].toFixed(1)} ) : vec2( ${PANE.arches[0].toFixed(1)}, ${PANE.arches[1].toFixed(1)} ) );
  vec2 id = floor( w );
  vec2 f = w - id - 0.5;
  vec2 aa = clamp( fwidth( w ), 0.004, 0.3 );
  float a = max( aa.x, aa.y );
  float h = hash21( id + vec2( seed * 371.0, side ? 57.0 : 11.0 ) );
  float h2 = fract( h * 57.31 );
  float h3 = fract( h * 131.7 );
  vec2 q = abs( f ) - vec2( 0.25, 0.3 );
  float d = max( q.x, q.y );
  if ( code == 26 && f.y > 0.08 ) d = length( vec2( f.x, ( f.y - 0.08 ) * 1.15 ) ) - 0.25;
  float frame = 1.0 - smoothstep( 0.065 - a, 0.065 + a, d );
  float glass = 1.0 - smoothstep( -a, a, d );
  float sill = ( 1.0 - smoothstep( -a, a, abs( f.x ) - 0.36 ) ) * ( 1.0 - smoothstep( -a, a, abs( f.y + 0.39 ) - 0.03 ) );
  float under = ( 1.0 - smoothstep( -a, a, abs( f.x ) - 0.34 ) ) * ( 1.0 - smoothstep( -a, a, abs( f.y + 0.445 ) - 0.03 ) );
  vec3 trim = mix( wall, vec3( 1.0, 0.95, 0.9 ), 0.55 );
  vec3 c = mix( wall, wall * vec3( 0.6, 0.6, 0.78 ), under );
  c = mix( c, trim, max( frame, sill ) );
  #if PAINT > 1
  float bars = max( 1.0 - smoothstep( 0.012, 0.012 + a, abs( f.x ) ), 1.0 - smoothstep( 0.012, 0.012 + a, abs( f.y - 0.1 ) ) ) * step( a, 0.12 );
  #else
  float bars = 0.0;
  #endif
  if ( h < ( code == 25 ? 0.34 : 0.56 ) ) {
    vec3 room = h2 < 0.66 ? vec3( 1.0, 0.78, 0.36 ) : h2 < 0.84 ? vec3( 1.0, 0.6, 0.42 ) : h2 < 0.93 ? vec3( 0.55, 0.92, 1.0 ) : vec3( 1.0, 0.62, 0.86 );
    room *= 0.78 + 0.45 * ( 1.0 - clamp( length( f - vec2( 0.0, 0.16 ) ) * 2.6, 0.0, 1.0 ) );
    #if PAINT > 1
    if ( a < 0.2 ) {
      if ( h3 > 0.55 ) room = mix( room, room * vec3( 0.86, 0.5, 0.52 ), smoothstep( 0.13, 0.15, abs( f.x ) + ( f.y + 0.3 ) * 0.09 ) );
      if ( h3 < 0.16 ) {
        vec2 p = f - vec2( ( h2 - 0.5 ) * 0.2, -0.05 );
        float who = min( length( p * vec2( 1.0, 1.1 ) ) - 0.065, length( ( p + vec2( 0.0, 0.2 ) ) * vec2( 1.0, 0.8 ) ) - 0.11 );
        room = mix( room, room * vec3( 0.32, 0.2, 0.34 ), 1.0 - smoothstep( 0.0, a + 0.01, who ) );
      }
    }
    #endif
    pane = vec4( mix( room, trim * 0.7, bars ), glass * ( code == 25 ? 0.62 : 1.0 ) );
  } else {
    vec3 dark = mix( vec3( 0.13, 0.16, 0.44 ), vec3( 0.42, 0.42, 0.85 ), clamp( f.y * 1.4 + 0.5, 0.0, 1.0 ) );
    dark += 0.16 * step( abs( f.x + f.y * 0.5 - ( h2 - 0.5 ) * 0.3 ), 0.045 );
    c = mix( c, mix( dark, trim * 0.8, bars ), glass );
  }
  return c;
}
#endif`;

/** Works out what the surface is made of and paints it over the plain colour. */
const PAINT_MAIN = /* glsl */ `
#if defined( HERO ) || defined( DISTANT ) || ( PAINT < 2 && ! defined( LAND ) )
  // (On the lowest level shadows only fall on the land.)
  float castLit = 1.0;
#elif defined( LAND )
  float castLit = castLight( vCastP, 0.15 );
#else
  // Faces that look away from the light are in their own shade already; slanting ones need more room.
  float castFace = castFacing( normalize( vPaintN ) );
  float castLit = mix( 1.0, castLight( vCastP, 1.7 + 5.0 * ( 1.0 - castFace ) * ( 1.0 - castFace ) ), smoothstep( 0.06, 0.22, castFace ) );
#endif
float gloss = 0.0;
vec4 pane = vec4( 0.0 );
{
  int code = int( vSurf + 0.01 );
  int layer = code < 24 ? code : code < 27 && fract( vSurf + 0.01 ) > 0.5 ? 11 : 0;
  float vary = fract( vSurf + 0.01 );
  vec3 an = abs( vPaintN );
  bool flatOn = an.y > 0.72 && ( code < 9 || code == 10 || code == 20 || code == 21 );
  vec2 q = flatOn ? vec2( vPaintP.x, vPaintP.z * 0.55 )
    : ( code == 9 || code == 13 || code == 19 || code == 22 || code == 8 ) ? vec2( vPaintP.x * 0.86 + vPaintP.z * 0.5, -vPaintP.y )
    : an.x > an.z ? vec2( vPaintP.z, -vPaintP.y ) : vec2( vPaintP.x, -vPaintP.y );
  #ifdef HERO
    q *= 5.0;
  #endif
  if ( code == 14 || code == 18 ) q.x *= 1.0;
  vec4 s = texture( uTiles, vec3( q / TILE_M[ code ] + vary * vec2( 7.31, 3.17 ), float( layer ) ) );
  vec3 c = diffuseColor.rgb;
  c *= 0.92 + 0.16 * s.a;
  c = mix( c, c * ( code == 8 ? vec3( 0.5, 0.7, 1.02 ) : vec3( 0.42, 0.44, 0.62 ) ), s.r );
  c = mix( c, c * 1.12 + vec3( 0.13, 0.12, 0.06 ), s.g );
  if ( s.b > 0.02 ) {
    vec3 extra = vec3( 0.95 );
    if ( code == 1 ) {
      #if PAINT > 1
        float f = softNoise( floor( q * 0.13 ) * 0.371 );
      #else
        float f = fract( dot( floor( q * 0.13 ), vec2( 0.371, 0.617 ) ) ) * 0.7;
      #endif
      extra = f < 0.42 ? vec3( 1.0, 0.98, 0.95 ) : f < 0.56 ? vec3( 1.0, 0.72, 0.08 ) : vec3( 0.98, 0.3, 0.42 ); }
    else if ( code == 5 ) extra = c * 1.25 + 0.05;
    else if ( layer == 11 ) extra = mix( c, vec3( 0.85, 0.78, 0.7 ), 0.65 );
    else if ( code == 17 ) extra = vec3( 0.55, 0.6, 0.7 );
    c = mix( c, extra, s.b );
  }
  #if PAINT > 1
    if ( code > 0 && code < 9 ) {
      // Big soft patches, so that no field is one flat colour from end to end.
      float big = softNoise( vPaintP.xz * vec2( 0.0031, 0.0043 ) );
      c *= code == 8 ? mix( vec3( 0.86, 0.94, 1.03 ), vec3( 1.05, 1.03, 1.0 ), big ) : mix( vec3( 0.84, 0.88, 0.98 ), vec3( 1.12, 1.08, 0.94 ), big );
    }
  #endif
  if ( code == 16 ) gloss = 1.0;
  else if ( code == 17 ) gloss = 0.6 * ( 1.0 - s.b );
  if ( code == 27 ) pane = vec4( diffuseColor.rgb, 1.0 );
  #ifndef HERO
    else if ( code > 23 && an.y < 0.5 ) c = windows( c, code, vary, an.x > an.z, pane );
  #endif
  diffuseColor.rgb = c;
}`;

const PAINT_LIGHT = /* glsl */ `
{
  vec3 rimN = normalize( normal );
  vec3 rimV = normalize( vViewPosition );
  #if PAINT > 1 && ! defined( HERO )
    // The shadows of the clouds, drifting over the land.
    float shadeC = smoothstep( 0.53, 0.62, softNoise( vPaintP.xz * vec2( 0.00135, 0.0019 ) + uTime * vec2( 0.0021, 0.0004 ) ) ) * uCloudShade;
    outgoingLight *= mix( vec3( 1.0 ), vec3( 0.66, 0.72, 0.9 ), shadeC );
  #endif
  #if NUM_DIR_LIGHTS > 0 && ( PAINT > 1 || defined( HERO ) )
    if ( gloss > 0.0 ) {
      // A hard cartoon highlight and the pale band of sky that polished metal shows.
      vec3 h = normalize( directionalLights[ 0 ].direction + rimV );
      float sp = smoothstep( 0.965, 0.978, dot( rimN, h ) );
      float up = inverseTransformDirection( reflect( -rimV, rimN ), viewMatrix ).y;
      float band = smoothstep( 0.2, 0.3, up ) * ( 1.0 - smoothstep( 0.44, 0.6, up ) );
      outgoingLight += directionalLights[ 0 ].color * ( sp * 0.24 * gloss );
      outgoingLight = mix( outgoingLight, outgoingLight * 1.18 + uRimColor * 0.12, band * gloss );
    }
  #endif
  // A cast shadow also takes some of the sky's light: it reads as one clear shape.
  outgoingLight *= mix( vec3( 0.56, 0.64, 0.92 ), vec3( 1.0 ), castLit );
  outgoingLight = mix( outgoingLight, pane.rgb * 1.12, pane.a );
  float selfAmount = SELF_AMOUNT;
  if ( selfAmount > 0.0 ) {
    float lit = dot( outgoingLight, vec3( 0.3333 ) ) / max( dot( diffuseColor.rgb, vec3( 0.3333 ) ), 0.05 );
    outgoingLight = mix( outgoingLight, diffuseColor.rgb * clamp( lit, 0.6, 1.2 ), selfAmount );
  }
  #if PAINT > 1 || defined( HERO )
    float rimF = pow( 1.0 - clamp( dot( rimN, rimV ), 0.0, 1.0 ), 2.6 );
    float rimUp = clamp( inverseTransformDirection( rimN, viewMatrix ).y * 0.6 + 0.55, 0.0, 1.0 );
    outgoingLight += uRimColor * ( smoothstep( 0.35, 0.75, rimF ) * rimUp * uRimStrength * RIM_AMOUNT ) * mix( vec3( 1.0 ), diffuseColor.rgb, 0.35 );
  #elif ! defined( LAND )
    // The same glow in short.
    float rimF = 1.0 - clamp( dot( rimN, rimV ), 0.0, 1.0 );
    outgoingLight += uRimColor * ( rimF * rimF * rimF * 0.8 * uRimStrength * RIM_AMOUNT );
  #endif
}`;

/** Animals and people: every corner belongs to a part that swings round a joint. */
const LIFE_PARS = /* glsl */ `
attribute vec3 wigP;
attribute vec4 wigA;
attribute vec2 wigT;
attribute vec4 aLife;
uniform float uTime;
uniform vec3 uHero;
vec3 swing( vec3 v, vec3 k, float a ) { float c = cos( a ), s = sin( a ); return v * c + cross( k, v ) * s + k * dot( k, v ) * ( 1.0 - c ); }
float lifeJoy;
float lifeAngle;`;
const LIFE_NORMAL = /* glsl */ `
lifeJoy = ( 1.0 - smoothstep( 40.0, 190.0, distance( vec2( aLife.w, 0.0 ), uHero.xy ) ) ) * aLife.y;
{
  float t = uTime * wigT.x + wigT.y + aLife.x * 6.2832;
  float calm = sin( t );
  float wild = sin( uTime * 9.0 + wigT.y + aLife.x * 6.2832 );
  // wigA.w: how far the part is raised (radians) when the rocket comes by.
  lifeAngle = wigA.w * lifeJoy + length( wigA.xyz ) * mix( calm, wild, lifeJoy ) * ( 1.0 + lifeJoy * 0.6 );
  if ( dot( wigA.xyz, wigA.xyz ) > 0.0 ) objectNormal = swing( objectNormal, normalize( wigA.xyz ), lifeAngle );
}`;
const LIFE_POSITION = /* glsl */ `
if ( dot( wigA.xyz, wigA.xyz ) > 0.0 ) transformed = wigP + swing( transformed - wigP, normalize( wigA.xyz ), lifeAngle );
transformed.y += abs( sin( uTime * 6.5 + aLife.x * 6.2832 ) ) * aLife.z * lifeJoy;`;

const CAST_VERTEX = /* glsl */ `
{
  vec4 castW = vec4( transformed, 1.0 );
  #ifdef USE_INSTANCING
    castW = instanceMatrix * castW;
  #endif
  vCastP = ( modelMatrix * castW ).xyz;
}`;

function addPaint(shader: { vertexShader: string; fragmentShader: string; uniforms: Record<string, THREE.IUniform> }): void {
  shader.uniforms.uTiles = { value: paintTiles() };
  shader.uniforms.uTime = styleUniforms.uTime;
  shader.uniforms.uCloudShade = styleUniforms.uCloudShade;
  shader.uniforms.uRimColor = styleUniforms.uRimColor;
  shader.uniforms.uRimStrength = styleUniforms.uRimStrength;
  shader.uniforms.uCast = castUniforms.uCast;
  shader.uniforms.uCastOn = castUniforms.uCastOn;
}

/**
 * The house material: painted surfaces (tiles.ts) under a coloured three-step light, and a rim
 * that glows in the sky's colour on edges that face up and away. Materials are cached by their
 * options, so calling this with the same options always returns the same material.
 */
export function toon(options: ToonOptions = {}): THREE.MeshToonMaterial {
  const key = JSON.stringify(options);
  const hit = cache.get(key);
  if (hit) return hit;
  const rim = options.rim ?? 1;
  const self = options.self ?? 0;
  const mat = new THREE.MeshToonMaterial({
    color: options.color ?? 0xffffff,
    vertexColors: true,
    gradientMap: toonRamp(),
    emissive: options.emissive ?? 0x000000,
    emissiveIntensity: options.emissiveStrength ?? 1,
    transparent: options.transparent ?? false,
    opacity: options.opacity ?? 1,
    side: options.side ?? THREE.FrontSide,
    fog: !options.noFog,
  });
  (mat as THREE.MeshToonMaterial & { flatShading?: boolean }).flatShading = !!options.flat;
  mat.defines = { ...(mat.defines ?? {}), PAINT: paintLevel };
  if (self > 0 && !options.big) mat.defines.HERO = 1;
  if (options.life) mat.defines.LIFE = 1;
  if (options.land) mat.defines.LAND = 1;
  if (options.distant) mat.defines.DISTANT = 1;
  mat.onBeforeCompile = (shader) => {
    addPaint(shader);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute float surf;\nvarying vec3 vPaintP;\nvarying vec3 vPaintN;\nvarying vec3 vCastP;\nflat varying float vSurf;${options.life ? LIFE_PARS : ''}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>${options.life ? LIFE_NORMAL : ''}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPaintP = position;\nvPaintN = normal;\nvSurf = surf;')
      .replace('#include <project_vertex>', `${options.life ? LIFE_POSITION : ''}\n#include <project_vertex>${CAST_VERTEX}`);
    if (options.life) shader.uniforms.uHero = styleUniforms.uHero;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform vec3 uRimColor;\nuniform float uRimStrength;${PAINT_PARS}`)
      .replace('#include <gradientmap_pars_fragment>', GRADIENT)
      .replace('#include <color_fragment>', `#include <color_fragment>${PAINT_MAIN}`)
      .replace('#include <lights_fragment_begin>', LIGHTS_CAST)
      .replace('#include <opaque_fragment>', `${PAINT_LIGHT.replaceAll('SELF_AMOUNT', self.toFixed(3)).replaceAll('RIM_AMOUNT', rim.toFixed(3))}\n#include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => `upshot-toon-${rim.toFixed(3)}-${self.toFixed(3)}-${options.life ? 1 : 0}-${options.land ? 1 : 0}-${options.distant ? 1 : 0}-${options.big ? 1 : 0}`;
  cache.set(key, mat);
  return mat;
}

/**
 * Light laid over the picture. It leaves the picture's alpha alone: there the finish keeps how
 * strongly ink lines may show (post/bloom.ts), and light must not make them any blacker.
 */
export function addLight<T extends THREE.Material>(mat: T): T {
  mat.blending = THREE.CustomBlending;
  mat.blendSrc = THREE.SrcAlphaFactor;
  mat.blendDst = THREE.OneFactor;
  mat.blendSrcAlpha = THREE.ZeroFactor;
  mat.blendDstAlpha = THREE.OneFactor;
  return mat;
}

const glowCache = new Map<string, THREE.MeshBasicMaterial>();

/**
 * Pure light: lamps, flames, pickups' cores. Not shaded, not hazed, brighter than white so the
 * glow post-effect picks it up on Medium and High.
 */
export function glow(color: THREE.ColorRepresentation, strength = 1.6, opts: { transparent?: boolean; opacity?: number; additive?: boolean; vertexColors?: boolean } = {}): THREE.MeshBasicMaterial {
  const key = `${new THREE.Color(color).getHexString()}|${strength}|${JSON.stringify(opts)}`;
  const hit = glowCache.get(key);
  if (hit) return hit;
  const mat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(color).multiplyScalar(strength),
    vertexColors: !!opts.vertexColors,
    transparent: opts.transparent ?? !!opts.additive,
    opacity: opts.opacity ?? 1,
    depthWrite: !opts.additive && !(opts.transparent ?? false),
    fog: false,
    toneMapped: false,
  });
  if (opts.additive) addLight(mat);
  glowCache.set(key, mat);
  return mat;
}

let haloTexture: THREE.CanvasTexture | null = null;

/** A soft round gradient, white in the middle, clear at the edge. */
export function softDotTexture(): THREE.Texture {
  if (haloTexture) return haloTexture;
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d')!;
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.25, 'rgba(255,255,255,0.55)');
  grad.addColorStop(0.6, 'rgba(255,255,255,0.14)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  haloTexture = new THREE.CanvasTexture(canvas);
  haloTexture.colorSpace = THREE.SRGBColorSpace;
  return haloTexture;
}

/** A halo of light that always faces the camera. Cheap glow that also works on Low quality. */
export function halo(color: THREE.ColorRepresentation, size: number, opacity = 0.8): THREE.Sprite {
  const mat = new THREE.SpriteMaterial({
    map: softDotTexture(),
    color,
    transparent: true,
    opacity,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  });
  const sprite = new THREE.Sprite(addLight(mat));
  sprite.scale.setScalar(size);
  sprite.renderOrder = 5;
  return sprite;
}

let shadowMat: THREE.MeshBasicMaterial | null = null;
let shadowGeo: THREE.CircleGeometry | null = null;

/** A soft dark blob to lay flat on the ground under something. Radius 1; scale it. */
export function blobShadow(opacity = 0.32): THREE.Mesh {
  shadowGeo ??= new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2);
  shadowMat ??= new THREE.MeshBasicMaterial({ map: softDotTexture(), color: 0x0a1030, transparent: true, depthWrite: false, fog: false, toneMapped: false });
  const mat = opacity === 0.32 ? shadowMat : shadowMat.clone();
  mat.opacity = opacity;
  const mesh = new THREE.Mesh(shadowGeo, mat);
  mesh.renderOrder = 1;
  return mesh;
}

let waterMat: THREE.MeshToonMaterial | null = null;

/**
 * The one water material (sea, lakes, rivers, canals): bright cartoon water. Curling foam lines
 * wander over it, long swells pass through, and it sparkles toward the sun. Colour comes from the
 * vertices: paint the surface with the palette's `water` (and `waterDeep` away from shores, `foam`
 * right at them). Lay the surface flat at y = 0.
 */
export function water(): THREE.MeshToonMaterial {
  if (waterMat) return waterMat;
  const mat = new THREE.MeshToonMaterial({ color: 0xffffff, vertexColors: true, gradientMap: toonRamp() });
  mat.defines = { ...(mat.defines ?? {}), PAINT: paintLevel };
  mat.onBeforeCompile = (shader) => {
    addPaint(shader);
    shader.uniforms.uSunAt = styleUniforms.uSunAt;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWaterPos;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWaterPos = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform sampler2DArray uTiles;\nuniform vec3 uRimColor;\nuniform vec3 uSunAt;\nuniform float uTime;\nuniform float uCloudShade;\nvarying vec3 vWaterPos;
float softNoise( vec2 p ) { return texture( uTiles, vec3( p, 0.0 ) ).a; }
${CAST_PARS}`)
      .replace('#include <gradientmap_pars_fragment>', GRADIENT)
      .replace('#include <color_fragment>', '#include <color_fragment>\n#if PAINT > 1\nfloat castLit = castLight( vWaterPos, 0.3 );\n#else\nfloat castLit = 1.0;\n#endif')
      .replace('#include <lights_fragment_begin>', LIGHTS_CAST)
      .replace(
        '#include <opaque_fragment>',
        `{
          vec2 wp = vWaterPos.xz * vec2( 1.0, 0.62 );
          float far = clamp( length( vViewPosition ) / 900.0, 0.0, 1.0 );
          float a = softNoise( wp * 0.0105 + vec2( uTime * 0.006, uTime * 0.004 ) );
          #if PAINT > 1
            float b = softNoise( wp * 0.0145 - vec2( uTime * 0.007, -uTime * 0.003 ) + a * 0.14 );
          #else
            float b = softNoise( vec2( wp.x * 0.83 + wp.y * 0.31, wp.y * 1.9 - wp.x * 0.17 ) * 0.031 + vec2( uTime * 0.013, 0.0 ) );
          #endif
          float m = a * 0.55 + b * 0.45;
          // Curls of foam: the contour lines of a wandering landscape, thin and broken.
          float w = 0.010 + 0.02 * far;
          float curl = 1.0 - smoothstep( w, w * 2.0, abs( m - 0.5 ) );
          curl *= smoothstep( 0.42, 0.6, b );
          #if PAINT > 1
          float curl2 = ( 1.0 - smoothstep( w * 0.7, w * 1.5, abs( m - 0.6 ) ) ) * smoothstep( 0.5, 0.68, a );
          #else
          float curl2 = 0.0;
          #endif
          outgoingLight *= mix( vec3( 0.82, 0.88, 0.98 ), vec3( 1.1, 1.08, 1.02 ), smoothstep( 0.36, 0.62, m ) );
          vec3 foam = mix( outgoingLight, vec3( 1.0 ), 0.62 ) * ( 0.55 + 0.45 * clamp( uRimColor.g, 0.0, 1.0 ) );
          outgoingLight = mix( outgoingLight, foam, ( curl * 0.8 + curl2 * 0.45 ) * ( 1.0 - far * 0.75 ) );
          // Glitter on the way to the sun.
          vec3 toEye = normalize( cameraPosition - vWaterPos );
          vec3 r = reflect( -toEye, vec3( 0.0, 1.0, 0.0 ) );
          float path = pow( max( dot( normalize( r.xz + 1e-4 ), normalize( uSunAt.xz + 1e-4 ) ), 0.0 ), 26.0 );
          vec2 gp = vec2( wp.x * 0.83 + wp.y * 0.31, wp.y * 1.9 - wp.x * 0.17 );
          #if PAINT > 1
            float g1 = softNoise( gp * 0.031 + vec2( uTime * 0.013, 0.0 ) );
          #else
            float g1 = b;
          #endif
          #if PAINT > 1
            float g2 = softNoise( vec2( wp.x * 0.053 - uTime * 0.017, wp.y * 0.127 + wp.x * 0.011 ) );
          #else
            float g2 = a * 1.1;
          #endif
          float gl = smoothstep( 0.44, 0.5, g1 * g2 * 1.25 );
          outgoingLight += uRimColor * gl * path * 0.6;
          #if PAINT > 1
            float shadeC = smoothstep( 0.53, 0.62, softNoise( vWaterPos.xz * vec2( 0.00135, 0.0019 ) + uTime * vec2( 0.0021, 0.0004 ) ) ) * uCloudShade;
            outgoingLight *= mix( vec3( 1.0 ), vec3( 0.7, 0.78, 0.92 ), shadeC );
          #endif
        }
        #include <opaque_fragment>`,
      );
  };
  mat.customProgramCacheKey = () => 'upshot-water';
  waterMat = mat;
  return mat;
}
