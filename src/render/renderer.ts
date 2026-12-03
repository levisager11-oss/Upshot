// STAND-IN (package 5 replaces this file). Keeps the contract: createRenderCore(canvas, quality): RenderCore.
import * as THREE from 'three';
import type { Quality, RenderCore, ViewSize } from './contracts';

export function createRenderCore(canvas: HTMLCanvasElement, quality: Quality): RenderCore {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xd9ecf5, 300, 2400);
  const camera = new THREE.PerspectiveCamera(42, 1, 1, 6000);
  const sun = new THREE.DirectionalLight(0xffffff, 2.4);
  sun.position.set(-0.4, 0.8, 0.6);
  const hemi = new THREE.HemisphereLight(0xbfe3ff, 0x8fb86a, 1.2);
  scene.add(sun, sun.target, hemi);
  const size: ViewSize = { width: 1, height: 1, aspect: 1, portrait: false };
  const listeners = new Set<(s: ViewSize) => void>();
  const resize = (): void => {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    if (w === size.width && h === size.height) return;
    size.width = w; size.height = h; size.aspect = w / h; size.portrait = h > w;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality.params.pixelRatio));
    renderer.setSize(w, h, false);
    camera.aspect = size.aspect;
    camera.updateProjectionMatrix();
    listeners.forEach((f) => f(size));
  };
  quality.onChange(() => { size.width = 0; resize(); });
  window.addEventListener('resize', resize);
  resize();
  return {
    renderer, scene, camera, quality, sun, hemi, size,
    render() { resize(); renderer.render(scene, camera); },
    resize,
    onResize(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };
}
