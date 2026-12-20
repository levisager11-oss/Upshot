/**
 * The Orbit Station's welcome (2.0): plays the first time the rocket flies into the station's
 * docking ring. The rocket glides into the bay, nose level, braking on its engine; the ring flashes
 * and confetti flies (dock:caught); the camera settles on a wide shot of the station with the little
 * rocket in its ring. Then the ending screen shows. Like the spaceport's docking, everything is a
 * function of time, so skip() jumps to the end; the sequence drives the camera itself.
 */
import * as THREE from 'three';
import { angleDiff, clamp01, smoothstep } from '../core/math';
import type { Insets } from '../core/types';
import type { Bus } from '../core/events';
import type { CameraRig, RenderCore, Sequence } from '../render/contracts';
import { dockLink } from './link';
import { copyShot, mixShot, placeCamera, readShot, shot, toFullScreen } from './shots';

const DEG = Math.PI / 180;
const easeInOut = (u: number): number => {
  const t = clamp01(u);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
};

export interface StationContext {
  core: RenderCore;
  bus: Bus;
  camera: CameraRig;
  /** Where the rocket rests in the bay, and the ring's middle, in world space. */
  bay: THREE.Vector3;
  ring: THREE.Vector3;
  from: { x: number; y: number; angle: number };
  setRocket(pose: { x: number; y: number; angle: number; z?: number; roll?: number; thrust?: number }): void;
  pulse(): void;
  reduceMotion: boolean;
}

export function createStationDock(ctx: StationContext): Sequence {
  const { core, bay, ring, reduceMotion: calm } = ctx;
  ctx.camera.setMode('dock');
  const T_GLIDE = calm ? 1.6 : 2.4;
  const T_SETTLE = calm ? 1 : 1.6;
  const END = T_GLIDE + T_SETTLE;
  const from = { ...ctx.from };
  const turn = angleDiff(from.angle, 0);
  const start = readShot(shot(), core.camera, from.x, from.y, 0);
  const follow = shot();
  const hero = shot();
  const heroFree = shot();
  const out = shot();
  const portrait = (): boolean => core.size.portrait;
  const freeInsets = (): Insets => {
    if (dockLink.measured) return dockLink.insets;
    const w = core.size.width;
    const h = core.size.height;
    return portrait() ? { left: 0, right: 0, top: h * 0.14, bottom: h * 0.5 } : { left: 0, right: Math.min(w * 0.5, 480), top: h * 0.12, bottom: 0 };
  };
  const makeHero = (drift: number): void => {
    const p = portrait();
    heroFree.x = ring.x + (p ? 10 : 30);
    heroFree.y = ring.y - 6;
    heroFree.z = -20;
    heroFree.nx = p ? 0 : -0.05;
    heroFree.ny = p ? 0 : 0.05;
    heroFree.span = (p ? 230 : 250) * (1 + Math.sin(drift * 0.15) * 0.03);
    heroFree.yaw = (22 + Math.sin(drift * 0.2) * 4) * DEG;
    heroFree.pitch = (-6 + Math.sin(drift * 0.17 + 1) * 1.5) * DEG;
    toFullScreen(hero, heroFree, core, freeInsets());
  };

  let t = 0;
  let caught = false;
  let finished = false;
  const rocket = { x: from.x, y: from.y, angle: from.angle, z: 0, roll: 0, thrust: 0 };

  const pose = (): void => {
    const u = easeInOut(t / T_GLIDE);
    rocket.x = from.x + (bay.x - from.x) * u;
    rocket.y = from.y + (bay.y - from.y) * u;
    rocket.angle = from.angle + turn * smoothstep(0, 0.7, t / T_GLIDE);
    rocket.roll = calm ? 0 : Math.sin(Math.min(1, t / T_GLIDE) * Math.PI) * 0.3;
    rocket.thrust = t < T_GLIDE ? smoothstep(0.55, 0.75, t / T_GLIDE) * (1 - smoothstep(0.92, 1, t / T_GLIDE)) * 0.6 : 0;
    if (t >= T_GLIDE && !caught) {
      caught = true;
      ctx.pulse();
      ctx.bus.emit('dock:caught', {});
    }
  };

  const frame = (): void => {
    makeHero(Math.max(0, t - END));
    follow.x = rocket.x;
    follow.y = rocket.y;
    follow.z = 0;
    follow.nx = 0;
    follow.ny = -0.05;
    follow.span = 60 + 60 * smoothstep(0, T_GLIDE, t);
    follow.yaw = 30 * DEG;
    follow.pitch = 2 * DEG;
    if (t < T_GLIDE * 0.5) mixShot(out, start, follow, easeInOut(t / (T_GLIDE * 0.5)));
    else mixShot(out, follow, hero, easeInOut((t - T_GLIDE * 0.5) / (END - T_GLIDE * 0.5)));
    if (calm) copyShot(out, hero);
    placeCamera(core, out);
  };

  let drift = 0;
  const afterglow = (dt: number): void => {
    drift += calm ? 0 : dt;
    makeHero(drift);
    copyShot(out, hero);
    placeCamera(core, out);
  };

  return {
    update(dt) {
      if (finished) return true;
      t = Math.min(END, t + Math.max(0, dt));
      pose();
      frame();
      ctx.setRocket(rocket);
      if (t >= END) {
        finished = true;
        dockLink.afterglow = afterglow;
      }
      return finished;
    },
    skip() {
      if (finished || t >= END) return;
      t = END;
      pose();
      frame();
      ctx.setRocket(rocket);
    },
  };
}
