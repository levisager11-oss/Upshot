// The scenery chunks: a change of quality rebuilds them without the scenery ever going missing
// (it used to vanish and pop back in one chunk per frame, which looked like the background flickering).
// Runs in node: canvas textures get a tiny stand-in document.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { FrameInfo, RenderCore } from '../src/render/contracts';
import { QUALITY_LEVELS } from '../src/render/quality';
import { createWorld } from '../src/sim/world';

const ctx = { createRadialGradient: () => ({ addColorStop() {} }), createLinearGradient: () => ({ addColorStop() {} }), fillRect() {}, beginPath() {}, arc() {}, fill() {}, fillStyle: '' };
// Set before the scenery is loaded: some of it makes its textures as the module loads.
(globalThis as { document?: unknown }).document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };

describe('chunk view', async () => {
  const { createChunkView } = await import('../src/render/chunks');

  it('keeps the old scenery on screen until each chunk has been rebuilt for the new quality', () => {
    const scene = new THREE.Scene();
    const quality = { params: QUALITY_LEVELS.medium };
    // The renderer only draws the scenery's shadows here: a stand-in that does nothing.
    const renderer = { capabilities: { maxTextureSize: 4096 }, shadowMap: { autoUpdate: true }, autoClear: true, getRenderTarget: () => null, setRenderTarget() {}, clear() {}, render() {} };
    const core = { scene, quality, renderer } as unknown as RenderCore;
    const world = createWorld();
    const chunks = createChunkView(core, world);
    const x = 3000;
    const shown = (): THREE.Object3D[] => scene.children.filter((o) => o.name.startsWith('chunk-'));
    const at = (o: THREE.Object3D): number => Number(o.name.split('-')[1]);

    chunks.warm(x);
    const before = shown();
    expect(before.length).toBeGreaterThan(3);

    // Quality goes down: shorter draw distance, everything rebuilt.
    quality.params = QUALITY_LEVELS.low;
    chunks.rebuild();
    const frame = { rocket: { x }, dt: 1 / 60, time: 0 } as unknown as FrameInfo;
    const range = { x0: x, x1: x };
    const rebuilt = new Set<THREE.Object3D>();
    // Where scenery belongs at the new level: what a fresh view builds there.
    const fresh = new THREE.Scene();
    createChunkView({ scene: fresh, quality, renderer } as unknown as RenderCore, world).warm(x);
    const wanted = fresh.children.filter((o) => o.name.startsWith('chunk-')).map(at);
    expect(wanted.length).toBeGreaterThan(2);
    for (let i = 0; i < 30; i++) {
      chunks.update(frame, range);
      const now = shown();
      // Every place that should have scenery has some, in every single frame.
      const places = new Set(now.map(at));
      for (const p of wanted) expect(places.has(p)).toBe(true);
      // Never two chunks for one place.
      expect(places.size).toBe(now.length);
      for (const o of now) if (!before.includes(o)) rebuilt.add(o);
    }
    // In the end every chunk is a new one, built for the new level.
    expect(shown().every((o) => rebuilt.has(o))).toBe(true);
    expect(shown().length).toBe(wanted.length);
  });
});
