// STAND-IN (package 7 replaces this file). Keeps the contract: buildCatapult(): CatapultModel.
import * as THREE from 'three';
import type { CatapultModel } from '../contracts';
import { ACCENT, HERO_SELF, merge, paintLit, place, roundedBox, toon } from '../style';

export function buildCatapult(): CatapultModel {
  const root = new THREE.Group();
  const base = new THREE.Mesh(
    merge([
      paintLit(place(roundedBox(7, 0.6, 3, 0.15), { at: [-2.5, 0.3, 0] }), ACCENT.wood),
      paintLit(place(roundedBox(0.5, 3.2, 0.5, 0.1), { at: [-1.2, 1.8, 1.1] }), ACCENT.woodDark),
      paintLit(place(roundedBox(0.5, 3.2, 0.5, 0.1), { at: [-1.2, 1.8, -1.1] }), ACCENT.woodDark),
    ]),
    toon({ self: HERO_SELF }),
  );
  root.add(base);
  const pivot = new THREE.Group();
  pivot.position.set(-1.2, 3.2, 0);
  root.add(pivot);
  const arm = new THREE.Mesh(paintLit(place(roundedBox(5.4, 0.36, 0.36, 0.1), { at: [1.9, 0, 0] }), ACCENT.wood), toon({ self: HERO_SELF }));
  pivot.add(arm);
  const cradle = new THREE.Object3D();
  cradle.position.set(4.4, 0.7, 0);
  pivot.add(cradle);
  let tension = 0;
  let angle = Math.PI / 4;
  let fired = 0;
  const pose = (): void => {
    pivot.rotation.z = fired > 0 ? angle + 0.5 : angle - 0.25 - tension * 0.5;
    cradle.rotation.z = 0;
  };
  pose();
  return {
    root,
    cradle,
    setTension(t) { tension = t; pose(); },
    setAngle(a) { angle = a; pose(); },
    fire() { fired = 1; pose(); },
    reset() { fired = 0; tension = 0; pose(); },
    update() { /* no animation in the stand-in */ },
    dispose() { base.geometry.dispose(); arm.geometry.dispose(); },
  };
}
