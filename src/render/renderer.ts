/**
 * The WebGL renderer, scene, camera and the two lights.
 *
 * Colour: NO tone mapping and sRGB output. Upshot's colours are painted flat and saturated in the
 * vertices and palettes; ACES/AgX/Neutral would desaturate them and shift hues (oranges go
 * yellow, blues go cyan). Lights are tuned so lit surfaces land at about their painted colour.
 * Values above 1 only come from glow() materials, halos and the sun disc, which is exactly what
 * the bloom pass picks up (it renders into a half-float target so nothing is clipped before it).
 *
 * Levels: Low renders straight to the screen (canvas MSAA). Medium and High render into an HDR
 * target with MSAA and add the glow (post/bloom.ts). High also turns on real shadows from the sun,
 * in a tight box around the rocket (the sky aims it, see aimShadow()).
 *
 * Resizing: a ResizeObserver, window/visualViewport resize, orientation changes and a
 * device-pixel-ratio watcher mark the size dirty; render() applies it before drawing, so `size`
 * is always current. A lost WebGL context pauses drawing until it is restored.
 */
import * as THREE from 'three';
import type { Quality, RenderCore, ViewSize } from './contracts';
import { createBloom, type Bloom } from './post/bloom';
import { setPaintLevel } from './style';

/** Half the width of the sun's shadow box around the rocket (m), in flight and on the ground. */
const SHADOW_FLIGHT = 16;
const SHADOW_GROUND = 34;
const SHADOW_DEPTH = 1800;

export interface RenderCoreExtras {
  /** True while the WebGL context is lost (nothing is drawn). */
  readonly contextLost: boolean;
  /** Draw calls and triangles of the last frame, post passes included. */
  readonly stats: { calls: number; triangles: number };
  /** The canvas may have changed size since the last frame (a frame should be drawn). */
  readonly dirty: boolean;
}

export function createRenderCore(canvas: HTMLCanvasElement, quality: Quality, plain = false): RenderCore & RenderCoreExtras {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: false });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.info.autoReset = false;
  renderer.setClearColor(0xd9ecf5, 1);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xd9ecf5, 300, 2400);
  const camera = new THREE.PerspectiveCamera(40, 1, 1, 9000);

  const sun = new THREE.DirectionalLight(0xffffff, 2.4);
  sun.position.set(-0.4, 0.8, 0.6);
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  const sc = sun.shadow.camera;
  sc.left = sc.bottom = -SHADOW_FLIGHT;
  sc.right = sc.top = SHADOW_FLIGHT;
  sc.near = 1;
  sc.far = SHADOW_DEPTH;
  const hemi = new THREE.HemisphereLight(0xbfe3ff, 0x8fb86a, 1.2);
  scene.add(sun, sun.target, hemi);

  const size: ViewSize = { width: 1, height: 1, aspect: 1, portrait: false };
  const listeners = new Set<(s: ViewSize) => void>();
  let bloom: Bloom | null = null;
  let dirty = true;
  let lost = false;
  let frameNo = 0;
  let pixelRatio = 0;
  const stats = { calls: 0, triangles: 0 };

  const currentRatio = (): number => Math.min(window.devicePixelRatio || 1, quality.params.pixelRatio);

  const resize = (): void => {
    dirty = false;
    const w = Math.max(1, Math.round(canvas.clientWidth || window.innerWidth));
    const h = Math.max(1, Math.round(canvas.clientHeight || window.innerHeight));
    const ratio = currentRatio();
    if (w === size.width && h === size.height && ratio === pixelRatio) return;
    const sizeChanged = w !== size.width || h !== size.height;
    pixelRatio = ratio;
    size.width = w;
    size.height = h;
    size.aspect = w / h;
    size.portrait = h > w;
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    camera.aspect = size.aspect;
    camera.updateProjectionMatrix();
    if (bloom) {
      const buf = renderer.getDrawingBufferSize(new THREE.Vector2());
      bloom.setSize(buf.x, buf.y, ratio);
    }
    if (sizeChanged) listeners.forEach((f) => f(size));
  };
  const markDirty = (): void => {
    dirty = true;
  };

  /* Device pixel ratio changes (moving the window to another screen, browser zoom). */
  let dprQuery: MediaQueryList | null = null;
  const watchRatio = (): void => {
    dprQuery?.removeEventListener('change', onRatio);
    if (typeof matchMedia !== 'function') return;
    dprQuery = matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
    dprQuery.addEventListener('change', onRatio);
  };
  function onRatio(): void {
    markDirty();
    watchRatio();
  }
  watchRatio();
  window.addEventListener('resize', markDirty);
  window.addEventListener('orientationchange', markDirty);
  window.visualViewport?.addEventListener('resize', markDirty);
  if (typeof ResizeObserver === 'function') new ResizeObserver(markDirty).observe(canvas);

  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    lost = true;
  });
  canvas.addEventListener('webglcontextrestored', () => {
    lost = false;
    pixelRatio = 0;
    markDirty();
  });

  /* Quality: pixel ratio, glow and shadows. */
  const applyQuality = (): void => {
    const p = quality.params;
    if (p.bloom && !bloom) bloom = createBloom(renderer, plain);
    if (!p.bloom && bloom) {
      bloom.dispose();
      bloom = null;
    }
    setPaintLevel(p.level === 'low' ? 1 : 2);
    bloom?.ink(0.92, 420, p.level === 'high');
    renderer.shadowMap.enabled = p.shadows;
    sun.castShadow = p.shadows;
    renderer.shadowMap.needsUpdate = true;
    pixelRatio = 0;
    resize();
    if (bloom) {
      const buf = renderer.getDrawingBufferSize(new THREE.Vector2());
      bloom.setSize(buf.x, buf.y, pixelRatio);
    }
  };
  quality.onChange(applyQuality);
  applyQuality();

  /* Real shadows: the rocket and its launcher cast, everything opaque receives. Checked twice a second, so chunks built later join in. */
  const flagShadows = (o: THREE.Object3D): void => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || (m as unknown as THREE.Sprite).isSprite) return;
    const mat = m.material as THREE.Material;
    if (!mat || Array.isArray(mat) || mat.transparent || !(mat as THREE.MeshToonMaterial).isMeshToonMaterial) return;
    // Scenery's shadows are drawn once per chunk (style/cast.ts); only the rocket's move.
    m.castShadow = !!mat.defines?.HERO;
    m.receiveShadow = true;
  };

  return {
    renderer,
    scene,
    camera,
    quality,
    sun,
    hemi,
    size,
    get contextLost() {
      return lost;
    },
    get dirty() {
      return dirty;
    },
    stats,
    render() {
      frameNo++;
      if (dirty || frameNo % 60 === 0) resize();
      if (lost) return;
      if (quality.params.shadows && frameNo % 30 === 1) scene.traverse(flagShadows);
      renderer.info.reset();
      if (bloom) bloom.render(scene, camera);
      else {
        renderer.setRenderTarget(null);
        renderer.render(scene, camera);
      }
      stats.calls = renderer.info.render.calls;
      stats.triangles = renderer.info.render.triangles;
    },
    resize,
    onResize(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}

/**
 * Points the sun's shadow box at (x, y): a column along the light, tight around the rocket, so the
 * rocket's shadow lands inside it wherever the ground is. `wide` for the catapult scenes.
 */
export function aimShadow(core: RenderCore, x: number, y: number, dir: THREE.Vector3, wide: boolean): void {
  const sun = core.sun;
  sun.target.position.set(x, y, 0);
  sun.position.set(x + dir.x * SHADOW_DEPTH * 0.5, y + dir.y * SHADOW_DEPTH * 0.5, dir.z * SHADOW_DEPTH * 0.5);
  sun.target.updateMatrixWorld();
  sun.updateMatrixWorld();
  const half = wide ? SHADOW_GROUND : SHADOW_FLIGHT;
  const sc = sun.shadow.camera;
  if (sc.right !== half) {
    sc.left = sc.bottom = -half;
    sc.right = sc.top = half;
    sc.updateProjectionMatrix();
  }
}
