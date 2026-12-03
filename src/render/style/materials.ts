/**
 * Upshot's materials. Almost everything is drawn with ONE shared toon material that takes its
 * colour from the geometry's vertex colours, so a whole model can be merged into a single mesh
 * (one draw call) and still be many colours. See docs/STYLE.md.
 */
import * as THREE from 'three';

/** Shared by every toon material; the sky sets these from the region's palette each frame. */
export const styleUniforms = {
  uRimColor: { value: new THREE.Color(0xfff6d6) },
  uRimStrength: { value: 0.55 },
  /** Seconds, advanced by the view every frame (stands still while paused). Drives water. */
  uTime: { value: 0 },
};

let ramp: THREE.DataTexture | null = null;

/** The three soft steps of light: shade, half-light, light. */
export function toonRamp(): THREE.DataTexture {
  if (ramp) return ramp;
  const steps = [0.52, 0.52, 0.78, 0.78, 0.78, 1, 1, 1];
  const data = new Uint8Array(steps.length * 4);
  steps.forEach((v, i) => {
    data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = Math.round(v * 255);
    data[i * 4 + 3] = 255;
  });
  ramp = new THREE.DataTexture(data, steps.length, 1, THREE.RGBAFormat);
  ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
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
}

/** The `self` value for hero objects. */
export const HERO_SELF = 0.62;

const cache = new Map<string, THREE.MeshToonMaterial>();

/**
 * The house material: soft three-step toon shading, vertex colours, and a rim that glows in the
 * sky's colour on edges that face up and away. Materials are cached by their options, so calling
 * this with the same options always returns the same material.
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
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uRimColor = styleUniforms.uRimColor;
    shader.uniforms.uRimStrength = styleUniforms.uRimStrength;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uRimColor;\nuniform float uRimStrength;')
      .replace(
        '#include <opaque_fragment>',
        `{
          vec3 rimN = normalize( normal );
          vec3 rimV = normalize( vViewPosition );
          float rimF = pow( 1.0 - clamp( dot( rimN, rimV ), 0.0, 1.0 ), 2.6 );
          float rimUp = clamp( inverseTransformDirection( rimN, viewMatrix ).y * 0.6 + 0.55, 0.0, 1.0 );
          float selfAmount = ${self.toFixed(3)};
          if ( selfAmount > 0.0 ) {
            float lit = dot( outgoingLight, vec3( 0.3333 ) ) / max( dot( diffuseColor.rgb, vec3( 0.3333 ) ), 0.05 );
            outgoingLight = mix( outgoingLight, diffuseColor.rgb * clamp( lit, 0.6, 1.12 ), selfAmount );
          }
          outgoingLight += uRimColor * ( smoothstep( 0.35, 0.75, rimF ) * rimUp * uRimStrength * ${rim.toFixed(3)} ) * mix( vec3( 1.0 ), diffuseColor.rgb, 0.35 );
        }
        #include <opaque_fragment>`,
      );
  };
  mat.customProgramCacheKey = () => `upshot-toon-${rim.toFixed(3)}-${self.toFixed(3)}`;
  cache.set(key, mat);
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
    blending: opts.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    depthWrite: !opts.additive && !(opts.transparent ?? false),
    fog: false,
    toneMapped: false,
  });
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
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  });
  const sprite = new THREE.Sprite(mat);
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
 * The one water material (sea, lakes, rivers, canals): house shading with slow moving glints and
 * a gentle swell of light. Colour comes from the vertices: paint the surface with the palette's
 * `water` (and `waterDeep` away from shores, `foam` right at them). Lay the surface flat at y = 0.
 */
export function water(): THREE.MeshToonMaterial {
  if (waterMat) return waterMat;
  const mat = new THREE.MeshToonMaterial({ color: 0xffffff, vertexColors: true, gradientMap: toonRamp() });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uRimColor = styleUniforms.uRimColor;
    shader.uniforms.uTime = styleUniforms.uTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWaterPos;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWaterPos = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uRimColor;\nuniform float uTime;\nvarying vec3 vWaterPos;')
      .replace(
        '#include <opaque_fragment>',
        `{
          vec2 wp = vWaterPos.xz;
          float bands = sin( wp.x * 0.045 + uTime * 0.7 + sin( wp.y * 0.03 + uTime * 0.25 ) * 2.2 ) * sin( wp.y * 0.09 - uTime * 0.5 + wp.x * 0.012 );
          float glint = smoothstep( 0.86, 0.97, bands );
          float swell = sin( wp.x * 0.011 - uTime * 0.35 ) * sin( wp.y * 0.017 + uTime * 0.22 ) * 0.5 + 0.5;
          outgoingLight = outgoingLight * ( 0.93 + swell * 0.12 ) + uRimColor * glint * 0.38;
        }
        #include <opaque_fragment>`,
      );
  };
  mat.customProgramCacheKey = () => 'upshot-water';
  waterMat = mat;
  return mat;
}
