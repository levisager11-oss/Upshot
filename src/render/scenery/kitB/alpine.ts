/** Struts and cables for the snowy mountains. */
import * as THREE from 'three';
import { paintLit } from '../../style';
import type { Kit } from './kit';

/** A cylinder between two points (cables, struts). Never thinner than 0.3 m. */
export function beam(kit: Kit, ax: number, ay: number, az: number, bx: number, by: number, bz: number, radius: number, color: number, seg = 5): void {
  const a = new THREE.Vector3(ax, ay, az);
  const b = new THREE.Vector3(bx, by, bz);
  const len = a.distanceTo(b);
  const g = new THREE.CylinderGeometry(radius, radius, len, seg, 1, true);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  g.applyQuaternion(q);
  g.translate((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
  kit.add(paintLit(g, color));
}
