// STAND-IN (package 10 replaces this file). Keeps the contract: createVfx(core, bus): VfxSystem.
import * as THREE from 'three';
import type { Bus } from '../../core/contracts';
import type { RenderCore, VfxSystem } from '../contracts';

export function createVfx(_core: RenderCore, _bus: Bus): VfxSystem {
  return { root: new THREE.Group(), setNozzle() {}, update() {}, clear() {} };
}
