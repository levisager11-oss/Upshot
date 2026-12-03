// STAND-IN (package 5 replaces this file). Keeps the contract: createCameraRig(core): CameraRig.
import * as THREE from 'three';
import { damp } from '../core/math';
import type { Insets } from '../core/types';
import type { CameraMode, CameraRig, RenderCore } from './contracts';

export function createCameraRig(core: RenderCore): CameraRig {
  const cam = core.camera;
  let mode: CameraMode = 'menu';
  let dist = 60;
  const target = new THREE.Vector3();
  const v = new THREE.Vector3();
  let first = true;
  return {
    setMode(m) { mode = m; },
    update(frame) {
      const r = frame.rocket;
      const close = mode === 'menu' || mode === 'shop' || mode === 'launch';
      const want = close ? 22 : 70 + Math.min(r.speed, 200) * 0.5 + Math.min(r.y, 600) * 0.12;
      dist = first ? want : damp(dist, want * (core.size.portrait ? 1.5 : 1), 2, frame.dt);
      const lead = close ? 0 : dist * (core.size.portrait ? 0.08 : 0.3);
      target.set(r.x + lead, Math.max(r.y, dist * 0.18), 0);
      const yaw = close ? 0.5 : 0.42;
      cam.position.set(target.x - Math.sin(yaw) * dist, target.y + dist * 0.12, Math.cos(yaw) * dist);
      cam.lookAt(target);
      first = false;
    },
    shake() { /* none in the stand-in */ },
    setInsets(_insets: Insets) { /* ignored in the stand-in */ },
    project(x, y) {
      v.set(x, y, 0).project(cam);
      if (v.z > 1 || Math.abs(v.x) > 1.2 || Math.abs(v.y) > 1.2) return null;
      return { x: (v.x * 0.5 + 0.5) * core.size.width, y: (-v.y * 0.5 + 0.5) * core.size.height };
    },
    visibleRange() { return { x0: target.x - dist * 2.5, x1: target.x + dist * 4 }; },
  };
}
