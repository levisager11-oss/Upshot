// The five rocket bodies build at every upgrade level, keep their budgets and free their geometry.
// Runs in node: the halo sprite's canvas texture gets a tiny stand-in document.
import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { BODIES, TRACKS, VISUAL_TIERS } from '../src/core/constants';
import type { Levels } from '../src/core/types';

const ctx = { createRadialGradient: () => ({ addColorStop() {} }), fillRect() {}, fillStyle: '' };
beforeAll(() => {
  (globalThis as { document?: unknown }).document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };
});

const all = (n: number): Levels => Object.fromEntries(TRACKS.map((t) => [t, n])) as Levels;

function triangles(root: THREE.Object3D): number {
  let n = 0;
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) n += (m.geometry.index ? m.geometry.index.count : m.geometry.getAttribute('position').count) / 3;
  });
  return n;
}

describe('rocket models', async () => {
  const { buildRocket } = await import('../src/render/models/rockets');

  for (const body of BODIES) {
    it(`${body}: every level combination builds within budget`, () => {
      const levels = [0, ...VISUAL_TIERS];
      // Each track alone at every tier, plus everything together.
      const combos: Levels[] = levels.map(all);
      for (const track of TRACKS) for (const lv of levels) combos.push({ ...all(0), [track]: lv });
      for (let i = 0; i < 12; i++) combos.push(Object.fromEntries(TRACKS.map((t, k) => [t, levels[(i * 7 + k * 3) % levels.length]!])) as Levels);
      for (const lv of combos) {
        const m = buildRocket(body, lv);
        expect(m.nozzle.parent).toBe(m.root);
        expect(m.length).toBeGreaterThanOrEqual(2.6);
        expect(m.length).toBeLessThanOrEqual(3.6);
        const size = new THREE.Box3().setFromObject(m.root.getObjectByName('body')!).getSize(new THREE.Vector3());
        expect(size.x).toBeGreaterThan(2.6);
        expect(size.x).toBeLessThan(3.7);
        expect(triangles(m.root)).toBeLessThanOrEqual(28000);
        m.update?.(0.016, { thrust: 1, speed: 80, time: 1 });
        m.dispose();
      }
      expect(triangles(buildRocket(body, all(0)).root)).toBeLessThanOrEqual(22000);
    });
  }

  it('dispose() frees every geometry', () => {
    const m = buildRocket('anvil', all(10));
    const geos: THREE.BufferGeometry[] = [];
    m.root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) geos.push((o as THREE.Mesh).geometry);
    });
    let freed = 0;
    geos.forEach((g) => g.addEventListener('dispose', () => freed++));
    m.dispose();
    expect(freed).toBe(geos.length);
  });
});
