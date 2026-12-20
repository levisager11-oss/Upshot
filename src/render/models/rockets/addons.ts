/**
 * The bolt-on parts (2.0), drawn on any rocket: a booster under the belly, a parachute pack, floats,
 * a spare tank, an afterburner ring, a ram scoop, solar wings, a shield cap. Each body is about
 * `length` long with its nose along +x; parts are placed by that. One toon mesh per part (they
 * come and go one by one), plus a glow for the booster's flame.
 */
import * as THREE from 'three';
import type { PartId } from '../../../core/types';
import type { RocketModel } from '../../contracts';
import { ACCENT, HERO_SELF, donut, glow, lathe, merge, paintLit, place, pill, roundedBox, toon, tube } from '../../style';
import { AROUND_X } from './parts';

export interface PartsLook {
  root: THREE.Group;
  /** A part came off (booster burnt out, spare tank empty). */
  drop(part: PartId): void;
  /** All back on (a new flight). */
  reset(): void;
  update(dt: number, time: number, boosterOn: boolean): void;
  dispose(): void;
}

export function addParts(model: RocketModel, parts: readonly PartId[]): PartsLook {
  const root = new THREE.Group();
  root.name = 'parts';
  const k = model.length / 3;
  const mat = toon({ noFog: true, self: HERO_SELF });
  const meshes = new Map<PartId, THREE.Mesh>();
  const geos: THREE.BufferGeometry[] = [];
  const add = (id: PartId, list: THREE.BufferGeometry[]): void => {
    const g = merge(list);
    g.scale(k, k, k);
    geos.push(g);
    const m = new THREE.Mesh(g, mat);
    m.name = `part-${id}`;
    root.add(m);
    meshes.set(id, m);
  };
  let flame: THREE.Mesh | null = null;
  const nozzleX = model.nozzle.position.x / k;

  for (const id of parts) {
    switch (id) {
      case 'booster':
        add(id, [
          paintLit(place(pill(0.17, 1.3), { at: [-0.35, -0.66, 0] }), ACCENT.white),
          paintLit(place(lathe([[-0.09, 0.172], [0.09, 0.172]], 12), { at: [-0.2, -0.66, 0] }), 0xff5a4a),
          paintLit(place(lathe([[0, 0.12], [-0.2, 0.17], [-0.24, 0.18]], 10), { at: [-1, -0.66, 0] }), ACCENT.dark, 0.3),
          paintLit(place(roundedBox(0.3, 0.14, 0.1, 0.04), { at: [-0.35, -0.52, 0] }), ACCENT.metalDark),
        ]);
        // The flame points back from the booster's bell; it is scaled along its length while burning.
        flame = new THREE.Mesh(new THREE.ConeGeometry(0.15 * k, 0.8 * k, 10).rotateZ(Math.PI / 2).translate(-0.4 * k, 0, 0), glow(ACCENT.flame, 1.8));
        flame.position.set(-1.24 * k, -0.66 * k, 0);
        root.add(flame);
        break;
      case 'chute':
        add(id, [
          paintLit(place(roundedBox(0.55, 0.24, 0.42, 0.08), { at: [-0.75, 0.6, 0] }), 0xff5a4a),
          paintLit(place(roundedBox(0.12, 0.26, 0.44, 0.04), { at: [-0.75, 0.6, 0] }), ACCENT.white),
        ]);
        break;
      case 'floats':
        for (const z of [0.38, -0.38]) {
          add(id, [
            paintLit(place(pill(0.13, 1.25), { at: [0.05, -0.74, z] }), 0xffc533),
            paintLit(place(lathe([[-0.05, 0.135], [0.05, 0.135]], 10), { at: [0.3, -0.74, z] }), 0xff5a4a),
            paintLit(place(tube(0.035, 0.035, 0.32, 6), { rot: [0, 0, Math.PI / 2], at: [-0.2, -0.56, z * 0.8] }), ACCENT.metal),
            paintLit(place(tube(0.035, 0.035, 0.32, 6), { rot: [0, 0, Math.PI / 2], at: [0.35, -0.56, z * 0.8] }), ACCENT.metal),
          ]);
        }
        break;
      case 'sparetank':
        add(id, [
          paintLit(place(pill(0.22, 1.5), { at: [-0.25, 0.7, 0] }), ACCENT.white),
          paintLit(place(lathe([[-0.12, 0.225], [0.12, 0.225]], 12), { at: [-0.25, 0.7, 0] }), 0xff5a4a),
          paintLit(place(roundedBox(0.16, 0.2, 0.12, 0.04), { at: [-0.7, 0.52, 0] }), ACCENT.metalDark),
          paintLit(place(roundedBox(0.16, 0.2, 0.12, 0.04), { at: [0.2, 0.52, 0] }), ACCENT.metalDark),
        ]);
        break;
      case 'afterburner':
        add(id, [
          paintLit(place(donut(0.36, 0.07, 16, 6), { rot: AROUND_X, at: [nozzleX + 0.06, 0, 0] }), 0xff7a4d),
          paintLit(place(lathe([[0, 0.3], [-0.16, 0.36], [-0.2, 0.34]], 14), { at: [nozzleX + 0.04, 0, 0] }), ACCENT.dark, 0.3),
          paintLit(place(donut(0.38, 0.03, 16, 4), { rot: AROUND_X, at: [nozzleX - 0.14, 0, 0] }), 0xffc533),
        ]);
        break;
      case 'scoop':
        add(id, [
          paintLit(place(lathe([[0.1, 0.55], [0.3, 0.6], [0.45, 0.6], [0.5, 0.56]], 16), { at: [0.35, 0, 0] }), 0x4fb2ff),
          paintLit(place(donut(0.6, 0.04, 16, 4), { rot: AROUND_X, at: [0.8, 0, 0] }), ACCENT.white),
        ]);
        break;
      case 'solar':
        add(id, [
          ...[1, -1].map((s) => paintLit(place(roundedBox(0.85, 0.05, 0.62, 0.02), { at: [-0.25, 0.18, s * 0.98] }), 0x2f6fbf, 0.25)),
          ...[1, -1].map((s) => paintLit(place(roundedBox(0.88, 0.07, 0.05, 0.02), { at: [-0.25, 0.19, s * 0.98] }), ACCENT.metal)),
          ...[1, -1].map((s) => paintLit(place(tube(0.03, 0.03, 0.42, 6), { rot: [Math.PI / 2, 0, 0], at: [-0.25, 0.18, s * 0.55] }), ACCENT.metal)),
        ]);
        break;
      case 'shield':
        add(id, [
          paintLit(place(lathe([[0, 0.5], [0.18, 0.47], [0.32, 0.36], [0.42, 0.2], [0.46, 0]], 16), { at: [model.length * 0.42 / k, 0, 0] }), 0x8fe6ff, 0.25),
          paintLit(place(donut(0.5, 0.05, 16, 4), { rot: AROUND_X, at: [model.length * 0.42 / k, 0, 0] }), 0xff7a4d),
        ]);
        break;
    }
  }
  model.root.add(root);
  let flameT = 0;
  return {
    root,
    drop(part) {
      const m = meshes.get(part);
      if (m) m.visible = false;
      if (part === 'booster' && flame) flame.visible = false;
    },
    reset() {
      for (const m of meshes.values()) m.visible = true;
      if (flame) flame.visible = true;
    },
    update(dt, time, boosterOn) {
      if (!flame) return;
      flameT = boosterOn ? Math.min(1, flameT + dt * 6) : Math.max(0, flameT - dt * 6);
      flame.visible = flameT > 0.01 && (meshes.get('booster')?.visible ?? false);
      flame.scale.set(flameT * (1 + Math.sin(time * 40) * 0.18), flameT, flameT);
    },
    dispose() {
      for (const g of geos) g.dispose();
      flame?.geometry.dispose();
    },
  };
}
