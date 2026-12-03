// STAND-IN (package 7 replaces this file). Keeps the contract: buildSpaceport(): SpaceportModel.
import * as THREE from 'three';
import type { SpaceportModel } from '../contracts';
import { ACCENT, merge, paintLit, place, post, roundedBox, toon } from '../style';

export function buildSpaceport(): SpaceportModel {
  const root = new THREE.Group();
  const mesh = new THREE.Mesh(
    merge([
      paintLit(place(roundedBox(60, 2, 40, 0.4), { at: [0, 1, -30] }), ACCENT.metalDark),
      paintLit(place(post(6, 7, 150, 12), { at: [10, 2, -30] }), ACCENT.white),
      paintLit(place(roundedBox(8, 160, 8, 1), { at: [-8, 82, -30] }), ACCENT.metal),
    ]),
    toon(),
  );
  root.add(mesh);
  return {
    root,
    dockPoint: new THREE.Vector3(0, 120, 0),
    setDock() { /* no arm in the stand-in */ },
    update() { /* nothing */ },
    dispose() { mesh.geometry.dispose(); },
  };
}
