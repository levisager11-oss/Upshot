/**
 * Soft toy clouds in layers, each layer one instanced mesh (one draw call):
 *  - deck: plump puffs around LAYER_MID (150 m): the line between the low and the middle layer,
 *  - high: thin flat streaks around LAYER_HIGH (450 m): the edge of the thin air,
 *  - far: big puffs low on the horizon, far behind everything, for depth (not on Low).
 * Clouds stand behind the play plane (z < 0) so they never hide the rocket or pickups. They are
 * fixed in the world (so they rush past at speed) and drift slowly with the wind; each layer is a
 * strip that wraps around the camera's x.
 */
import * as THREE from 'three';
import { LAYER_HIGH, LAYER_MID } from '../../core/constants';
import { createRng } from '../../core/math';
import { paintTiles } from '../style';

const VERT = /* glsl */ `
varying vec3 vNormal;
varying vec3 vView;
varying float vDepth;
varying float vTone;
varying vec2 vCurl;
varying float vUp;
void main() {
  vUp = position.y;
  vCurl = vec2( length( instanceMatrix[0].xyz ) * position.x, -length( instanceMatrix[1].xyz ) * position.y );
  vec4 world = modelMatrix * instanceMatrix * vec4( position, 1.0 );
  vec4 mv = viewMatrix * world;
  vNormal = normalize( mat3( modelMatrix * instanceMatrix ) * normal );
  vView = normalize( cameraPosition - world.xyz );
  vDepth = -mv.z;
  // A little variety per cloud, from where it stands.
  vTone = fract( sin( dot( instanceMatrix[3].xz, vec2( 0.0123, 0.0371 ) ) ) * 4375.85 );
  gl_Position = projectionMatrix * mv;
}`;

const FRAG = /* glsl */ `
uniform vec3 uLight;
uniform vec3 uShade;
uniform vec3 uRim;
uniform vec3 uHaze;
uniform vec3 uSunDir;
uniform float uFogNear;
uniform float uFogFar;
uniform float uFogAmount;
uniform float uOpacity;
uniform sampler2DArray uTiles;
varying vec2 vCurl;
varying float vUp;
varying vec3 vNormal;
varying vec3 vView;
varying float vDepth;
varying float vTone;
void main() {
  vec3 n = normalize( vNormal );
  // Brushed curls: they bend the edge of the shade, so every belly has a scalloped rim.
  vec4 b = texture( uTiles, vec3( vCurl / 62.0 + vTone * 7.0, 13.0 ) );
  float lit = n.y * 0.72 + dot( n, uSunDir ) * 0.5 + 0.12 + ( b.g - b.r ) * 0.34 + ( vUp - 0.22 ) * 0.5;
  float t = smoothstep( 0.0, 0.12, lit ) * 0.55 + smoothstep( 0.42, 0.52, lit ) * 0.45;
  vec3 col = mix( uShade, uLight, t );
  col *= 0.97 + vTone * 0.05;
  // Sky-coloured glow on the edges.
  float rim = pow( 1.0 - clamp( dot( n, normalize( vView ) ), 0.0, 1.0 ), 2.5 );
  col += uRim * smoothstep( 0.3, 0.8, rim ) * 0.35 * clamp( n.y + 0.6, 0.0, 1.0 );
  float fog = smoothstep( uFogNear, uFogFar, vDepth ) * uFogAmount;
  col = mix( col, uHaze, fog );
  gl_FragColor = vec4( col, uOpacity );
  #include <colorspace_fragment>
}`;

export interface CloudLayerSpec {
  name: string;
  count: number;
  /** Centre height and spread (m). */
  y: number;
  ySpread: number;
  /** z range behind the play plane. */
  z0: number;
  z1: number;
  /** Size range (length of a cloud, m) and how flat (height/length). */
  size0: number;
  size1: number;
  flat: number;
  /** Width of the strip that wraps around the camera (m). */
  wrap: number;
  /** How much of the scene's haze the layer takes (far clouds keep some shape). */
  fog: number;
  opacity: number;
  /** Wind (m/s along +x). */
  wind: number;
  geometry: THREE.BufferGeometry;
  /** A lighter version of the same shape, for Low quality. */
  lite?: THREE.BufferGeometry;
}

export interface CloudLayer {
  mesh: THREE.InstancedMesh;
  uniforms: {
    uLight: { value: THREE.Color };
    uShade: { value: THREE.Color };
    uRim: { value: THREE.Color };
    uHaze: { value: THREE.Color };
    uSunDir: { value: THREE.Vector3 };
    uFogNear: { value: number };
    uFogFar: { value: number };
    uFogAmount: { value: number };
    uOpacity: { value: number };
  };
  /** Moves the clouds around the camera's x; time drives the drift. */
  update(cameraX: number, time: number): void;
  spec: CloudLayerSpec;
}

/**
 * A cumulus: a broad flat-bottomed row of balls, heaped up towards the middle and crowned with
 * smaller ones, like a cauliflower. Length 1 along x, about 0.55 tall.
 */
export function puffGeometry(seed: number, balls = 7, detail = 2): THREE.BufferGeometry {
  const rng = createRng(seed);
  const parts: THREE.BufferGeometry[] = [];
  /** x, y, z, radius of every ball, to drop the triangles hidden inside a neighbour. */
  const spheres: number[] = [];
  const ball = (x: number, y: number, z: number, r: number, d = detail): void => {
    parts.push(new THREE.IcosahedronGeometry(r, d).translate(x, y, z));
    spheres.push(x, y, z, r);
  };
  // The peak is off the middle, so clouds lean and no two look alike.
  const peak = rng.range(0.36, 0.64);
  for (let i = 0; i < balls; i++) {
    const u = balls === 1 ? 0.5 : i / (balls - 1);
    const middle = Math.max(0, 1 - Math.abs(u - peak) * 1.9);
    const r = 0.085 + middle * 0.13 + rng.range(-0.015, 0.025);
    ball(-0.4 + u * 0.8 + rng.range(-0.02, 0.02), r * 0.5 + middle * 0.05, rng.range(-0.05, 0.07), r);
  }
  const px = -0.4 + peak * 0.8;
  const heap = detail > 1 ? 7 : 3;
  for (let i = 0; i < heap; i++) {
    const k = i / heap;
    const side = i % 2 ? 1 : -1;
    const r = 0.15 - k * 0.07 + rng.range(-0.01, 0.015);
    ball(px + side * (0.2 - k * 0.14) + rng.range(-0.03, 0.03), 0.24 + k * 0.25 + rng.range(-0.02, 0.02), rng.range(-0.03, 0.08), r, Math.max(1, detail - (r < 0.1 ? 1 : 0)));
  }
  const merged = dropHidden(mergeSimple(parts), spheres);
  // Flatten the belly: nothing below y = 0.03, and the normals there point down.
  const pos = merged.getAttribute('position') as THREE.BufferAttribute;
  const nor = merged.getAttribute('normal') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    if (pos.getY(i) < 0.03) {
      pos.setY(i, 0.03 - (0.03 - pos.getY(i)) * 0.15);
      const nx = nor.getX(i) * 0.4;
      const nz = nor.getZ(i) * 0.4;
      const len = Math.hypot(nx, -1, nz);
      nor.setXYZ(i, nx / len, -1 / len, nz / len);
    }
  }
  merged.computeBoundingSphere();
  return merged;
}

/** Removes the triangles that lie wholly inside another ball: nobody can see them. */
function dropHidden(g: THREE.BufferGeometry, spheres: number[]): THREE.BufferGeometry {
  const pos = g.getAttribute('position').array as Float32Array;
  const nor = g.getAttribute('normal').array as Float32Array;
  const inside = (i: number): number => {
    // Bit mask of the balls this vertex is inside of (not counting the one it lies on).
    let mask = 0;
    for (let b = 0; b * 4 < spheres.length; b++) {
      const dx = pos[i * 3] - spheres[b * 4];
      const dy = pos[i * 3 + 1] - spheres[b * 4 + 1];
      const dz = pos[i * 3 + 2] - spheres[b * 4 + 2];
      const r = spheres[b * 4 + 3] * 0.97;
      if (dx * dx + dy * dy + dz * dz < r * r) mask |= 1 << b;
    }
    return mask;
  };
  const keepP: number[] = [];
  const keepN: number[] = [];
  for (let t = 0; t < pos.length / 9; t++) {
    if (inside(t * 3) & inside(t * 3 + 1) & inside(t * 3 + 2)) continue;
    for (let k = t * 9; k < t * 9 + 9; k++) {
      keepP.push(pos[k]);
      keepN.push(nor[k]);
    }
  }
  g.dispose();
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(new Float32Array(keepP), 3));
  out.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(keepN), 3));
  return out;
}

function mergeSimple(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let vertices = 0;
  const flat = parts.map((p) => {
    const g = p.index ? p.toNonIndexed() : p;
    if (g !== p) p.dispose();
    vertices += g.getAttribute('position').count;
    return g;
  });
  const position = new Float32Array(vertices * 3);
  const normal = new Float32Array(vertices * 3);
  let at = 0;
  for (const g of flat) {
    position.set(g.getAttribute('position').array as Float32Array, at * 3);
    normal.set(g.getAttribute('normal').array as Float32Array, at * 3);
    at += g.getAttribute('position').count;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(position, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  return out;
}

export function createCloudLayer(spec: CloudLayerSpec, seed: number): CloudLayer {
  const uniforms = {
    uLight: { value: new THREE.Color(0xffffff) },
    uShade: { value: new THREE.Color(0xdcecf7) },
    uRim: { value: new THREE.Color(0xffffff) },
    uHaze: { value: new THREE.Color(0xd9ecf5) },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uFogNear: { value: 300 },
    uFogFar: { value: 2400 },
    uFogAmount: { value: spec.fog },
    uOpacity: { value: spec.opacity },
    uTiles: { value: paintTiles() },
  };
  const transparent = spec.opacity < 1;
  const material = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms,
    transparent,
    depthWrite: !transparent,
    fog: false,
    toneMapped: false,
  });
  const mesh = new THREE.InstancedMesh(spec.geometry, material, spec.count);
  mesh.name = `clouds-${spec.name}`;
  mesh.frustumCulled = false;
  mesh.renderOrder = transparent ? 0 : 3;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  const rng = createRng(seed);
  const baseX = new Float32Array(spec.count);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  const arr = mesh.instanceMatrix.array as Float32Array;
  for (let i = 0; i < spec.count; i++) {
    // Even spacing with jitter, so the layer reads as a layer and never clumps or gaps badly.
    baseX[i] = ((i + rng.range(0.1, 0.9)) / spec.count) * spec.wrap;
    const len = rng.range(spec.size0, spec.size1);
    const tall = len * spec.flat * rng.range(0.8, 1.25);
    s.set(len, tall, len * rng.range(0.5, 0.8));
    q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, rng.range(-0.35, 0.35));
    // Nearer clouds a little lower in the spread, so the deck has a readable front edge.
    const zt = rng.next();
    p.set(0, spec.y + rng.range(-spec.ySpread, spec.ySpread) - tall * 0.3, spec.z0 + (spec.z1 - spec.z0) * zt * zt);
    m.compose(p, q, s);
    m.toArray(arr, i * 16);
  }
  mesh.instanceMatrix.needsUpdate = true;
  let lastStart = Number.NaN;

  return {
    mesh,
    uniforms,
    spec,
    update(cameraX, time) {
      const start = cameraX - spec.wrap / 2;
      const drift = time * spec.wind;
      if (Math.abs(start - lastStart) < 0.01 && spec.wind === 0) return;
      lastStart = start;
      const w = spec.wrap;
      for (let i = 0; i < spec.count; i++) {
        let x = (baseX[i]! + drift - start) % w;
        if (x < 0) x += w;
        arr[i * 16 + 12] = start + x;
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

export const CLOUD_DECK = { y: LAYER_MID, high: LAYER_HIGH };
