/**
 * The shadows that scenery casts, drawn once per chunk instead of every frame.
 *
 * All chunks share one long strip of depth texture that wraps round in x. When a chunk is built,
 * its trees, houses, people and rocks are drawn into the chunk's own stretch of the strip as the
 * light sees them; after that a shadow costs one texture look-up per pixel, on every quality
 * level. The light's direction for this is the same everywhere (the regions' suns differ a
 * little in height, which nobody can tell from a shadow).
 *
 * Coordinates: a point (x, y, z) lies on the ray that meets y = 0 at (x − Lx·y, z − Lz·y). The
 * strip is indexed by that meeting point (z squeezed logarithmically, so the ground near the
 * plane gets most of the rows) and stores the greatest height on each ray.
 */
import * as THREE from 'three';

/** Metres of world the strip holds in x before it wraps, and in how many chunk-sized slots. */
export const CAST_SLOT = 240;
export const CAST_SLOTS = 16;
const SPAN = CAST_SLOT * CAST_SLOTS;
const Z0 = 130;
const Z1 = -820;
const A = 110;
/** Toward the light, per metre of height (from the left, a little from behind the camera, 43° up: shadows fall beside things, where they show). */
const LX = -1.05;
const LZ = 0.22;

export const castUniforms: { uCast: { value: THREE.Texture | null }; uCastOn: { value: number } } = {
  uCast: { value: null },
  uCastOn: { value: 0 },
};

const COORDS = /* glsl */ `
vec3 castAt( vec3 p ) {
  vec2 g = p.xz - vec2( ${LX.toFixed(3)}, ${LZ.toFixed(3)} ) * p.y;
  float v = log( 1.0 + max( ${Z0.toFixed(1)} - g.y, 0.0 ) / ${A.toFixed(1)} ) / ${Math.log(1 + (Z0 - Z1) / A).toFixed(5)};
  return vec3( g.x, v, 1.0 - clamp( ( p.y + 20.0 ) / 320.0, 0.0, 1.0 ) );
}`;

const v3 = (): string => {
  const l = Math.hypot(LX, 1, LZ);
  return `vec3( ${(LX / l).toFixed(4)}, ${(1 / l).toFixed(4)}, ${(LZ / l).toFixed(4)} )`;
};

/** For materials that receive: `castLight( world position, bias in metres )` → 0 in shadow, 1 in light. */
export const CAST_PARS = /* glsl */ `
uniform highp sampler2DShadow uCast;
uniform float uCastOn;
${COORDS}
/** How squarely a face looks toward that light (−1..1). */
float castFacing( vec3 n ) { return dot( n, ${v3()} ); }
float castLight( vec3 p, float bias ) {
  vec3 c = castAt( p );
  if ( uCastOn < 0.5 || c.y >= 0.995 || c.y <= 0.002 ) return 1.0;
  float l = texture( uCast, vec3( c.x / ${SPAN.toFixed(1)}, c.y, c.z - bias / 320.0 ) );
  l = smoothstep( 0.3, 0.7, l );
  return mix( l, 1.0, smoothstep( 0.86, 0.99, c.y ) );
}`;

interface Caster {
  chunk: number;
  objects: THREE.Object3D[];
}

export interface CastStrip {
  /** Draws a new chunk's shadows (and what falls into its stretch from its neighbours). */
  add(chunk: number, root: THREE.Object3D): void;
  remove(chunk: number): void;
  dispose(): void;
}

export function createCastStrip(renderer: THREE.WebGLRenderer, fine: boolean): CastStrip {
  const slotW = fine && renderer.capabilities.maxTextureSize >= 8192 ? 512 : Math.min(256, Math.floor(renderer.capabilities.maxTextureSize / CAST_SLOTS / 32) * 32);
  const width = slotW * CAST_SLOTS;
  const height = fine ? 1024 : 512;
  const target = new THREE.WebGLRenderTarget(width, height, { format: THREE.RedFormat, type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
  const depth = new THREE.DepthTexture(width, height, THREE.UnsignedIntType);
  depth.compareFunction = THREE.LessEqualCompare;
  depth.minFilter = depth.magFilter = THREE.LinearFilter;
  depth.wrapS = THREE.RepeatWrapping;
  depth.wrapT = THREE.ClampToEdgeWrapping;
  target.depthTexture = depth;
  target.scissorTest = true;

  const material = new THREE.ShaderMaterial({
    uniforms: { uSlot: { value: 0 } },
    vertexShader: /* glsl */ `
      uniform float uSlot;
      ${COORDS}
      void main() {
        vec4 w = vec4( position, 1.0 );
        #ifdef USE_INSTANCING
          w = instanceMatrix * w;
        #endif
        w = modelMatrix * w;
        vec3 c = castAt( w.xyz );
        gl_Position = vec4( ( c.x - uSlot ) / ${CAST_SLOT.toFixed(1)} * 2.0 - 1.0, c.y * 2.0 - 1.0, c.z * 2.0 - 1.0, 1.0 );
      }`,
    fragmentShader: 'void main() { gl_FragColor = vec4( 1.0 ); }',
    side: THREE.DoubleSide,
    colorWrite: false,
  });
  const scene = new THREE.Scene();
  scene.matrixAutoUpdate = false;
  const camera = new THREE.Camera();
  const casters = new Map<number, Caster>();
  let cleared = false;

  const twin = (o: THREE.Object3D): THREE.Object3D | null => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !o.userData.casts) return null;
    const src = o as THREE.InstancedMesh;
    let t: THREE.Mesh;
    if (src.isInstancedMesh) {
      const im = new THREE.InstancedMesh(m.geometry, material, 1);
      im.instanceMatrix = src.instanceMatrix;
      im.count = src.count;
      t = im;
    } else t = new THREE.Mesh(m.geometry, material);
    t.frustumCulled = false;
    t.matrixAutoUpdate = false;
    t.matrix.copy(o.matrixWorld);
    t.matrixWorld.copy(o.matrixWorld);
    return t;
  };

  /** Draws the given chunks into one slot. */
  const paint = (slot: number, from: number[], clear: boolean): void => {
    const k = ((slot % CAST_SLOTS) + CAST_SLOTS) % CAST_SLOTS;
    target.viewport.set(k * slotW, 0, slotW, height);
    target.scissor.set(k * slotW, 0, slotW, height);
    material.uniforms.uSlot!.value = slot * CAST_SLOT;
    scene.clear();
    for (const c of from) for (const o of casters.get(c)?.objects ?? []) scene.add(o);
    renderer.setRenderTarget(target);
    if (clear) renderer.clear(true, true, false);
    if (scene.children.length) renderer.render(scene, camera);
  };

  return {
    add(chunk, root) {
      const fresh = !casters.has(chunk);
      root.updateMatrixWorld(true);
      const objects: THREE.Object3D[] = [];
      root.traverse((o) => {
        const t = twin(o);
        if (t) objects.push(t);
      });
      casters.set(chunk, { chunk, objects });
      const was = renderer.getRenderTarget();
      const auto = renderer.autoClear;
      const shadows = renderer.shadowMap.autoUpdate;
      renderer.autoClear = false;
      renderer.shadowMap.autoUpdate = false;
      if (!cleared) {
        cleared = true;
        for (let s = 0; s < CAST_SLOTS; s++) paint(s, [], true);
      }
      paint(chunk, [chunk - 1, chunk, chunk + 1], true);
      // The light comes from the left, so long shadows only fall into the next chunk.
      if (fresh) paint(chunk + 1, [chunk], false);
      else paint(chunk + 1, [chunk, chunk + 1, chunk + 2], true);
      renderer.autoClear = auto;
      renderer.shadowMap.autoUpdate = shadows;
      renderer.setRenderTarget(was);
      scene.clear();
      castUniforms.uCast.value = depth;
      castUniforms.uCastOn.value = 1;
    },
    remove(chunk) {
      casters.delete(chunk);
    },
    dispose() {
      if (castUniforms.uCast.value === depth) {
        castUniforms.uCastOn.value = 0;
        castUniforms.uCast.value = null;
      }
      target.dispose();
      depth.dispose();
      material.dispose();
    },
  };
}
