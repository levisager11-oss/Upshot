// STAND-IN (package 7 replaces this file). Keeps the contract: createPickupView(core): PickupView.
import * as THREE from 'three';
import type { PickupView, RenderCore } from '../contracts';
import { ACCENT, glow } from '../style';

const MAX = 400;

export function createPickupView(_core: RenderCore): PickupView {
  const root = new THREE.Group();
  const make = (geo: THREE.BufferGeometry, color: number): THREE.InstancedMesh => {
    const m = new THREE.InstancedMesh(geo, glow(color, 1.2), MAX);
    m.frustumCulled = false;
    m.count = 0;
    root.add(m);
    return m;
  };
  const coins = make(new THREE.CylinderGeometry(1.6, 1.6, 0.4, 14).rotateX(Math.PI / 2), ACCENT.coin);
  const fuel = make(new THREE.BoxGeometry(2.6, 3.4, 1.6), ACCENT.fuel);
  const rings = make(new THREE.TorusGeometry(1, 0.08, 6, 24).rotateY(Math.PI / 2), ACCENT.ring);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  return {
    root,
    sync(list, frame) {
      let c = 0, f = 0, r = 0;
      q.setFromAxisAngle(up, frame.time * 2.4);
      for (const item of list) {
        p.set(item.x, item.y, 0);
        if (item.kind === 'coin' && c < MAX) { const k = item.value > 1 ? 1.7 : 1; coins.setMatrixAt(c++, m4.compose(p, q, s.set(k, k, k))); }
        else if (item.kind === 'fuel' && f < MAX) fuel.setMatrixAt(f++, m4.compose(p, q, s.set(1, 1, 1)));
        else if (item.kind === 'ring' && r < MAX) rings.setMatrixAt(r++, m4.identity().makeScale(item.radius, item.radius, item.radius).setPosition(p));
      }
      coins.count = c; fuel.count = f; rings.count = r;
      coins.instanceMatrix.needsUpdate = fuel.instanceMatrix.needsUpdate = rings.instanceMatrix.needsUpdate = true;
    },
    dispose() { for (const m of [coins, fuel, rings]) m.geometry.dispose(); },
  };
}
