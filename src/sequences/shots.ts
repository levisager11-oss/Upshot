/**
 * Camera shots for the docking, made the same way as the camera rig makes its shots: a point the
 * shot is about (anchor), where on screen it sits (nx, ny in -1..1 of the whole screen), how many
 * metres fit across the shorter side of the screen (span), and the camera's yaw and pitch. Two
 * shots blend by blending these numbers, so moves stay smooth and the subject stays put.
 */
import * as THREE from 'three';
import type { Insets } from '../core/types';
import type { RenderCore } from '../render/contracts';

const DEG = Math.PI / 180;

export interface Shot {
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  span: number;
  /** 0 = looking straight along -z; positive turns toward +x (the route ahead). */
  yaw: number;
  /** Positive looks down. */
  pitch: number;
}

export const shot = (): Shot => ({ x: 0, y: 0, z: 0, nx: 0, ny: 0, span: 30, yaw: 25 * DEG, pitch: 5 * DEG });

export function copyShot(to: Shot, from: Shot): Shot {
  to.x = from.x; to.y = from.y; to.z = from.z;
  to.nx = from.nx; to.ny = from.ny; to.span = from.span;
  to.yaw = from.yaw; to.pitch = from.pitch;
  return to;
}

export function mixShot(out: Shot, a: Shot, b: Shot, t: number): Shot {
  const k = Math.min(1, Math.max(0, t));
  out.x = a.x + (b.x - a.x) * k;
  out.y = a.y + (b.y - a.y) * k;
  out.z = a.z + (b.z - a.z) * k;
  out.nx = a.nx + (b.nx - a.nx) * k;
  out.ny = a.ny + (b.ny - a.ny) * k;
  // Spans blend in log space, so a big zoom feels even all the way.
  out.span = Math.exp(Math.log(a.span) + (Math.log(b.span) - Math.log(a.span)) * k);
  out.yaw = a.yaw + (b.yaw - a.yaw) * k;
  out.pitch = a.pitch + (b.pitch - a.pitch) * k;
  return out;
}

const fwd = new THREE.Vector3();
const right = new THREE.Vector3();
const up = new THREE.Vector3();
const tmp = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

/** Field of view the rig uses for this screen shape (degrees). */
export const fovFor = (core: RenderCore): number => (core.size.portrait ? 50 : 40);

/**
 * Turns a shot meant for the part of the screen the UI leaves free into the same shot for the
 * whole screen, so shots made for different insets can blend.
 */
export function toFullScreen(out: Shot, s: Shot, core: RenderCore, insets: Insets): Shot {
  const w = core.size.width;
  const h = core.size.height;
  const L = Math.min(Math.max(insets.left, 0), w * 0.7);
  const R = w - Math.min(Math.max(insets.right, 0), w * 0.7);
  const T = Math.min(Math.max(insets.top, 0), h * 0.7);
  const B = h - Math.min(Math.max(insets.bottom, 0), h * 0.7);
  const fx = Math.max(0.2, (R - L) / w);
  const fy = Math.max(0.2, (B - T) / h);
  const cx = (L + R) / w - 1;
  const cy = 1 - (T + B) / h;
  const tanY = Math.tan((fovFor(core) * DEG) / 2);
  const tanX = tanY * core.size.aspect;
  const depth = s.span / (2 * Math.min(fx * tanX, fy * tanY));
  copyShot(out, s);
  out.nx = cx + s.nx * fx;
  out.ny = cy + s.ny * fy;
  out.span = depth * 2 * Math.min(tanX, tanY);
  return out;
}

/** Reads the shot the camera shows right now, around the given anchor. */
export function readShot(out: Shot, cam: THREE.PerspectiveCamera, x: number, y: number, z: number): Shot {
  cam.updateMatrixWorld();
  cam.getWorldDirection(fwd);
  out.x = x; out.y = y; out.z = z;
  out.yaw = Math.atan2(fwd.x, -fwd.z);
  out.pitch = Math.asin(Math.min(1, Math.max(-1, -fwd.y)));
  const depth = Math.max(1, tmp.set(x, y, z).sub(cam.position).dot(fwd));
  tmp.set(x, y, z).project(cam);
  out.nx = Number.isFinite(tmp.x) ? Math.min(1.2, Math.max(-1.2, tmp.x)) : 0;
  out.ny = Number.isFinite(tmp.y) ? Math.min(1.2, Math.max(-1.2, tmp.y)) : 0;
  const tanY = Math.tan((cam.fov * DEG) / 2);
  out.span = depth * 2 * Math.min(tanY * cam.aspect, tanY);
  return out;
}

/**
 * Places the camera for a whole-screen shot. shakeX/shakeY move it sideways and up (metres) for
 * a kick. Also sets the haze to suit the distance, the way the rig does.
 */
export function placeCamera(core: RenderCore, s: Shot, shakeX = 0, shakeY = 0, roll = 0): void {
  const cam = core.camera;
  const fov = fovFor(core);
  if (cam.fov !== fov) cam.fov = fov;
  if (cam.aspect !== core.size.aspect) cam.aspect = core.size.aspect;
  const tanY = Math.tan((cam.fov * DEG) / 2);
  const tanX = tanY * cam.aspect;
  const depth = s.span / (2 * Math.min(tanX, tanY));
  fwd.set(Math.sin(s.yaw) * Math.cos(s.pitch), -Math.sin(s.pitch), -Math.cos(s.yaw) * Math.cos(s.pitch));
  right.crossVectors(fwd, UP).normalize();
  up.crossVectors(right, fwd);
  cam.position
    .set(s.x, s.y, s.z)
    .addScaledVector(fwd, -depth)
    .addScaledVector(right, -s.nx * depth * tanX + shakeX)
    .addScaledVector(up, -s.ny * depth * tanY + shakeY);
  tmp.copy(cam.position).add(fwd);
  cam.up.copy(UP);
  cam.lookAt(tmp);
  if (roll) cam.rotateZ(roll);
  cam.near = Math.max(0.5, depth * 0.05);
  cam.far = 9000;
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
  const fog = core.scene.fog as THREE.Fog | null;
  if (fog && 'near' in fog) {
    const height = Math.max(0, cam.position.y);
    fog.near = depth * 1.1 + 120 + height * 0.3;
    fog.far = fog.near + 900 + height * 1.4;
  }
}
