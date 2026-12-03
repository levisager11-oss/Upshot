/**
 * The docking: the payoff of the whole route. Plays once, the first time the rocket crosses
 * 10 km in the air.
 *
 *   1. Time slows: the rocket flares, nose swinging up, while the camera pushes in.
 *   2. It drops (or climbs) straight into the open claw, braking on its engine at the end.
 *   3. The claw snaps shut: a clunk, a kick of the camera, the rocket bounces in the grip.
 *   4. The arm swings it in beside the big rocket, upright.
 *   5. Hero shot: the camera settles low, the little rocket docked on the huge one under the
 *      aurora. A slow drift keeps it alive behind the ending screen.
 *
 * Everything is a function of the time since the start (plus a little state for the camera
 * kick), so skip() can jump to the end in one step. The sequence drives the camera itself; the
 * rig notices and leaves it alone while in 'dock' mode. With "Reduce motion": no push-ins,
 * kicks or bounces, a cut instead of the fast drop, and a camera that barely moves.
 */
import * as THREE from 'three';
import { angleDiff, clamp01, smoothstep } from '../core/math';
import type { Insets } from '../core/types';
import type { DockingContext, Sequence } from '../render/contracts';
import { dockLink } from './link';
import { copyShot, mixShot, placeCamera, readShot, shot, toFullScreen } from './shots';

const DEG = Math.PI / 180;
const UPRIGHT = Math.PI / 2;

const easeInOut = (u: number): number => {
  const t = clamp01(u);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
};
const easeOut = (u: number): number => 1 - Math.pow(1 - clamp01(u), 3);
/** Ends a little past 1 and settles back: the nose swinging up overshoots a touch. */
const backOut = (u: number): number => {
  const t = clamp01(u) - 1;
  const s = 1.4;
  return 1 + (s + 1) * t * t * t + s * t * t;
};

export function createDocking(ctx: DockingContext): Sequence {
  const { core, spaceport, reduceMotion: calm } = ctx;
  const cam = core.camera;
  ctx.camera.setMode('dock');

  /* Where the claw waits, and where it ends up beside the big rocket. */
  const claw = new THREE.Vector3();
  const docked = new THREE.Vector3();
  const holdPos = new THREE.Vector3();
  const readHold = (out: THREE.Vector3): THREE.Vector3 => {
    spaceport.root.updateMatrixWorld(true);
    return spaceport.hold.getWorldPosition(out);
  };
  spaceport.setDock(1);
  readHold(docked);
  spaceport.setDock(0);
  readHold(claw);

  /* The rocket's path. */
  const from = { ...ctx.from };
  const V0 = calm ? 18 : 40;
  const flareDist = (t: number): number => (V0 * (1 - Math.exp(-3 * t))) / 3;
  const dirX = Math.cos(from.angle);
  const dirY = Math.sin(from.angle);
  const turn = angleDiff(from.angle, UPRIGHT);

  /* Timings (seconds). */
  const T_FLARE = calm ? 1.3 : 1.0;
  const flareEnd = { x: from.x + dirX * flareDist(T_FLARE), y: from.y + dirY * flareDist(T_FLARE) + 5 };
  // Calm: a cut to the claw, and the rocket glides the last few metres in.
  const moveFrom = calm ? { x: claw.x + 4, y: claw.y + Math.sign(flareEnd.y - claw.y || 1) * 16 } : flareEnd;
  const dy = claw.y - moveFrom.y;
  const T_MOVE = calm ? 1.6 : Math.min(2.6, Math.max(0.9, 0.9 + Math.abs(dy) / 300));
  const T_GRIP = calm ? 0.5 : 0.26;
  const T_BEAT = 0.3;
  const T_SWING = calm ? 2.2 : 2.0;
  const T_SETTLE = calm ? 0.7 : 1.0;
  const t1 = T_FLARE;
  const t2 = t1 + T_MOVE;
  const t3 = t2 + T_GRIP;
  const t4 = t3 + T_BEAT;
  const t5 = t4 + T_SWING;
  const END = t5 + T_SETTLE;

  /* Camera shots. */
  const start = readShot(shot(), cam, from.x, from.y, 0);
  const flare = shot();
  const move = shot();
  const grip = shot();
  const hero = shot();
  const wide = shot();
  const heroFree = shot();
  const a = shot();
  const b = shot();
  const out = shot();
  const portrait = (): boolean => core.size.portrait;

  /** The ending screen's panels, measured before it shows; a fair guess until then. */
  const freeInsets = (): Insets => {
    if (dockLink.measured) return dockLink.insets;
    const w = core.size.width;
    const h = core.size.height;
    return portrait() ? { left: 0, right: 0, top: h * 0.14, bottom: h * 0.5 } : { left: 0, right: Math.min(w * 0.5, 480), top: h * 0.12, bottom: 0 };
  };

  /** The hero shot: low, looking up past the little rocket at the big one's nose. */
  const makeHero = (drift: number): void => {
    const p = portrait();
    // Seen from a little to the right and below: the little rocket in front of its claw, the
    // big rocket's nose beside it, the tower and the arm behind, the night sky above.
    heroFree.x = docked.x + (p ? 3.5 : -0.5);
    heroFree.y = docked.y + (p ? 3 : 2);
    heroFree.z = docked.z + 1;
    heroFree.nx = p ? 0 : -0.06;
    heroFree.ny = p ? -0.03 : 0.14;
    heroFree.span = (p ? 22 : 23) * (1 + Math.sin(drift * 0.17) * 0.035);
    heroFree.yaw = ((p ? -17 : -23) + Math.sin(drift * 0.23) * 3.5) * DEG;
    heroFree.pitch = ((p ? -9 : -11.5) + Math.sin(drift * 0.19 + 1) * 1.2) * DEG;
    toFullScreen(hero, heroFree, core, freeInsets());
    // Calm: a still shot on the waiting claw, from which the camera eases slowly into the hero shot.
    copyShot(wide, heroFree);
    wide.x = claw.x - 1;
    wide.y = claw.y + 1;
    wide.z = claw.z;
    wide.nx = 0;
    wide.span = heroFree.span * 1.5;
    wide.yaw = 12 * DEG;
    wide.pitch = -3 * DEG;
    toFullScreen(wide, wide, core, freeInsets());
  };

  /* State. */
  let t = 0;
  let clunked = false;
  let finished = false;
  let kick = 0;
  let kickTime = 0;
  const rocket = { x: from.x, y: from.y, angle: from.angle, z: 0, roll: 0, thrust: 0 };

  /** Poses the arm and the rocket for time t. */
  const pose = (): void => {
    let dock = 0;
    if (t < t1) {
      // 1. Flare: drifting on, slowing, nose swinging up.
      const u = t / T_FLARE;
      const d = flareDist(t);
      rocket.x = from.x + dirX * d;
      rocket.y = from.y + dirY * d + 5 * smoothstep(0, 1, u);
      rocket.angle = from.angle + turn * (calm ? easeInOut(u) : backOut(u));
      rocket.z = 0;
      rocket.roll = calm ? 0 : Math.sin(u * Math.PI) * 0.25;
      rocket.thrust = 0;
    } else if (t < t2) {
      // 2. Straight into the claw: falling then braking on the engine, or climbing then coasting.
      const u = (t - t1) / T_MOVE;
      const s = calm ? easeInOut(u) : easeInOut(u);
      rocket.x = moveFrom.x + (claw.x - moveFrom.x) * smoothstep(0, 1, u);
      rocket.y = moveFrom.y + dy * s;
      rocket.z = 0;
      rocket.roll = 0;
      rocket.angle = UPRIGHT + (calm ? 0 : Math.sin(u * 9) * 0.05 * (1 - u));
      if (dy < -2) rocket.thrust = smoothstep(0.3, 0.5, u) * (1 - smoothstep(0.86, 1, u)) * (calm ? 0.5 : 1);
      else if (dy > 2) rocket.thrust = smoothstep(0, 0.08, u) * (1 - smoothstep(0.45, 0.7, u)) * (calm ? 0.5 : 1);
      else rocket.thrust = 0.25 * (1 - u);
    } else {
      // 3–5. In the claw.
      if (t < t3) dock = 0.35 * Math.pow((t - t2) / T_GRIP, calm ? 1 : 1.6);
      else if (t < t4) dock = 0.35;
      else if (t < t5) dock = 0.35 + 0.65 * ((t - t4) / T_SWING);
      else dock = 1;
      if (t >= t3 && !clunked) {
        clunked = true;
        if (!calm) kick = 1;
        kickTime = 0;
        // The claw shuts: the clunk and the fireworks hang on this.
        ctx.bus.emit('dock:caught', {});
      }
      spaceport.setDock(dock);
      readHold(holdPos);
      const after = Math.max(0, t - t3);
      const bounce = calm ? 0 : -1.1 * Math.exp(-6 * after) * Math.sin(15 * after);
      const wobble = calm ? 0 : 0.08 * Math.exp(-5 * after) * Math.sin(19 * after);
      // Leaning against the swing: back as it starts, forward as it stops, then settling.
      let lean = 0;
      if (!calm) {
        if (t >= t4 && t < t5) lean = 0.1 * Math.sin(((t - t4) / T_SWING) * Math.PI * 2);
        else if (t >= t5) lean = -0.05 * Math.exp(-3 * (t - t5)) * Math.sin(7 * (t - t5));
      }
      rocket.x = holdPos.x;
      rocket.y = holdPos.y + bounce;
      rocket.z = holdPos.z;
      rocket.angle = UPRIGHT + wobble;
      rocket.roll = lean;
      rocket.thrust = 0;
      return;
    }
    spaceport.setDock(dock);
  };

  /** Points the camera for time t. */
  const frame = (dt: number): void => {
    makeHero(Math.max(0, t - END));
    const p = portrait();
    // Flare: push in on the rocket and turn a little to show it in 3D.
    flare.x = rocket.x; flare.y = rocket.y; flare.z = 0;
    flare.nx = 0; flare.ny = p ? -0.12 : -0.08;
    flare.span = p ? 22 : 26;
    flare.yaw = 33 * DEG;
    flare.pitch = 3 * DEG;
    // Move: stay on the rocket; as the claw comes near, take it into the picture too.
    const d = Math.hypot(rocket.x - claw.x, rocket.y - claw.y);
    const near = smoothstep(100, 22, d);
    move.x = rocket.x + (claw.x - rocket.x) * 0.5 * near;
    move.y = rocket.y + (claw.y - rocket.y) * 0.5 * near;
    move.z = 0;
    move.nx = 0;
    move.ny = p ? -0.06 : -0.04;
    move.span = Math.max(p ? 22 : 26, (p ? 22 : 26) + near * (d * 1.5 + 10) * (1 - smoothstep(25, 0, d) * 0.7));
    move.yaw = 30 * DEG;
    move.pitch = (dy < 0 ? 9 : -4) * DEG;
    // Grip: right on the claw.
    grip.x = claw.x - 1; grip.y = claw.y + 0.5; grip.z = 0;
    grip.nx = 0; grip.ny = p ? -0.06 : -0.04;
    grip.span = p ? 24 : 27;
    grip.yaw = 28 * DEG;
    grip.pitch = (dy < 0 ? 7 : -2) * DEG;

    if (calm) {
      if (t < t1) {
        copyShot(a, start);
        a.x = rocket.x; a.y = rocket.y;
        copyShot(b, a);
        b.span = start.span * 0.85;
        mixShot(out, a, b, easeInOut(t / T_FLARE));
      } else {
        // After the cut the camera holds still and eases very slowly into the hero shot.
        mixShot(out, wide, hero, easeInOut((t - t4) / (T_SWING + T_SETTLE)));
      }
    } else if (t < t1 + 0.5) {
      copyShot(a, start);
      a.x = rocket.x; a.y = rocket.y; a.z = 0;
      mixShot(b, a, flare, easeOut(t / (T_FLARE * 0.85)));
      if (t > t1 - 0.1) mixShot(out, b, move, smoothstep(t1 - 0.1, t1 + 0.5, t));
      else copyShot(out, b);
    } else if (t < t2) {
      mixShot(out, move, grip, smoothstep(t2 - 0.35, t2, t));
    } else if (t < t4) {
      copyShot(out, grip);
    } else {
      mixShot(out, grip, hero, easeInOut((t - t4) / (T_SWING + T_SETTLE * 0.6)));
    }

    // The clunk's kick.
    let sx = 0;
    let sy = 0;
    let roll = 0;
    if (kick > 0.001) {
      kickTime += dt;
      const k = kick * kick * out.span * 0.03;
      sx = Math.sin(kickTime * 47) * k + Math.sin(kickTime * 31) * k * 0.5;
      sy = -Math.abs(Math.sin(kickTime * 53)) * k * 1.4;
      roll = Math.sin(kickTime * 37) * kick * 0.015;
      kick *= Math.exp(-7 * dt);
    }
    placeCamera(core, out, sx, sy, roll);
  };

  const apply = (): void => {
    ctx.setRocket(rocket);
  };

  /** After the end: the camera drifts slowly; the ending screen calls this every frame. */
  let drift = 0;
  const afterglow = (dt: number): void => {
    drift += calm ? 0 : dt;
    t = END + drift;
    makeHero(drift);
    copyShot(out, hero);
    placeCamera(core, out);
  };

  const finish = (): void => {
    finished = true;
    kick = 0;
    dockLink.afterglow = afterglow;
  };

  return {
    update(dt) {
      if (finished) return true;
      t = Math.min(END, t + Math.max(0, dt));
      pose();
      frame(dt);
      apply();
      if (t >= END) finish();
      return finished;
    },
    skip() {
      if (finished || t >= END) return;
      t = END;
      if (!clunked) ctx.bus.emit('dock:caught', {});
      clunked = true;
      kick = 0;
      pose();
      frame(0);
      apply();
    },
  };
}
