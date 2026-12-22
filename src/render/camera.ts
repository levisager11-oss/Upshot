/**
 * The camera rig. A perspective camera behind and beside the rocket, turned about 25° from a pure
 * side view (camera at +z, looking toward +x and -z), so the route ahead shows.
 *
 * How a shot is made: each mode gives a few numbers, all of them damped so nothing jerks:
 *   anchor   the point the shot is about (the rocket, or a point near it), as an offset from the
 *            rocket, so the camera never lags behind a fast rocket,
 *   nx, ny   where on screen the anchor sits (-1..1), inside the part the UI leaves free,
 *   span     how many metres of the play plane fit across the shorter side of that free part,
 *   yaw, pitch.
 * The camera is then placed so that the anchor lands exactly on (nx, ny) at that span. In flight
 * the anchor is the rocket itself, so it stays where it is put at any speed; the span grows with
 * speed and height (low down it also widens to keep the ground in view; higher up the cloud decks,
 * the haze far below and the darkening sky show the height), and
 * (nx, ny) leave room ahead in the direction of flight.
 *
 * Upright screens: taller framing, rocket left of the middle and above the thumbs. Wide screens: left of centre.
 */
import * as THREE from 'three';
import { DOCK_X } from '../core/constants';
import { clamp, clamp01, damp, lerp, smoothstep } from '../core/math';
import type { Insets } from '../core/types';
import type { CameraMode, CameraRig, FrameInfo, RenderCore } from './contracts';

const DEG = Math.PI / 180;
const YAW = 25 * DEG;
/** Length of a rocket in the world (m), for sizing it on screen. */
const ROCKET_LENGTH = 12;
/** The most the rocket is drawn bigger than life when the camera backs off. */
const HERO_MAX = 1.7;

interface Shot {
  ox: number;
  oy: number;
  nx: number;
  ny: number;
  span: number;
  yaw: number;
  pitch: number;
}

export interface CameraRigExtras {
  /** The current mode, and the span (m) of the last frame. For tests and the docking sequence. */
  readonly mode: CameraMode;
  readonly span: number;
}

export function createCameraRig(core: RenderCore): CameraRig & CameraRigExtras {
  const cam = core.camera;
  let mode: CameraMode = 'menu';
  const insets: Insets = { left: 0, right: 0, top: 0, bottom: 0 };
  const cur: Shot = { ox: 0, oy: 0, nx: 0, ny: 0, span: 30, yaw: YAW, pitch: 8 * DEG };
  const want: Shot = { ...cur };
  let first = true;
  let lastX = 0;
  let lastY = 0;
  let smoothY = 0;
  let shakeAmount = 0;
  let shakeTime = 0;
  let tension = 0;
  let close = 0;
  let roll = 0;
  /** A knock: where the camera has been pushed to and how fast it moves, on a spring back to 0. */
  const knock = { x: 0, y: 0, zoom: 0, roll: 0 };
  const knockV = { x: 0, y: 0, zoom: 0, roll: 0 };
  const KNOCKS = ['x', 'y', 'zoom', 'roll'] as const;
  let reduceMotion = false;
  let external = false;
  let depth = 30;
  let base = 40;
  let controls = 0;
  let hero = 1;
  const written = new THREE.Vector3();

  const fwd = new THREE.Vector3();
  const right = new THREE.Vector3();
  const up = new THREE.Vector3();
  const anchor = new THREE.Vector3();
  const look = new THREE.Vector3();
  const v = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const UP = new THREE.Vector3(0, 1, 0);

  /**
   * The span (m across the shorter side) at which the rocket has the size it should have on
   * screen: about 20% of a phone's short side, a little less of a big screen's.
   */
  const flightBase = (): number => {
    const shortPx = Math.min(core.size.width, core.size.height);
    return (shortPx * ROCKET_LENGTH) / (52 + 0.07 * shortPx);
  };

  /** The shot each mode wants, from the rocket and the screen. */
  const aim = (frame: FrameInfo): void => {
    const r = frame.rocket;
    const portrait = core.size.portrait;
    const shortPx = Math.min(core.size.width, core.size.height);
    // Bigger screens see more of the world, not just a bigger rocket.
    const screen = clamp(shortPx / 420, 1, 1.6);
    base = flightBase();
    const t = frame.time;
    const drift = reduceMotion ? 0 : 1;
    want.ox = 0;
    want.oy = 0;
    switch (mode) {
      case 'menu': {
        // Beauty shot of the rocket on its catapult, slowly drifting.
        want.yaw = (34 + Math.sin(t * 0.13) * 7 * drift) * DEG;
        want.pitch = (4.5 + Math.sin(t * 0.09) * 1.5 * drift) * DEG;
        want.ox = -5;
        want.oy = -3;
        want.nx = portrait ? -0.1 : 0.1;
        want.ny = portrait ? -0.02 : -0.3;
        want.span = (portrait ? 19.5 : 17) * (1 + Math.sin(t * 0.11) * 0.03 * drift);
        break;
      }
      case 'shop': {
        want.yaw = 32 * DEG;
        want.pitch = 7 * DEG;
        want.ox = 0;
        want.oy = 0;
        want.nx = 0;
        want.ny = 0;
        want.span = 13;
        break;
      }
      case 'launch': {
        // The catapult and the sky it throws into.
        want.yaw = 28 * DEG;
        want.pitch = 6 * DEG;
        want.ox = portrait ? 5 : 9;
        want.oy = portrait ? 9 : -2;
        want.nx = 0;
        want.ny = 0;
        // Winding up draws the camera in; letting go throws it back out (kick).
        want.span = (portrait ? 33 * Math.min(screen, 1.25) : 22) * (1 - (reduceMotion ? 0 : 0.13) * tension);
        break;
      }
      case 'flight':
      case 'results': {
        const ground = frame.world.groundHeight(r.x);
        const above = Math.max(0, r.y - ground);
        const speed = Math.min(r.speed, 400);
        const sp = Math.max(r.speed, 1);
        const sinT = clamp(r.vy / sp, -1, 1);
        const ahead = clamp(r.vx / 25, -1, 1);
        if (mode === 'flight') {
          // Fast: the camera swings a little behind the rocket and backs off, so more of the way
          // ahead shows. The rocket is drawn bigger to make up for it (heroScale).
          const fast = smoothstep(30, 170, speed);
          const faster = smoothstep(200, 380, speed);
          want.yaw = (portrait ? lerp(25, 36, fast) : lerp(25, 30, fast)) * DEG;
          want.pitch = lerp(7, 3, smoothstep(80, 700, above)) * DEG;
          // The thumbs cover the bottom on phones: place the rocket in what is left above them.
          // (Sideways the thumbs are in the corners and the middle stays free, so less is needed.)
          const lift = clamp(controls / core.size.height, 0, 0.5) * (portrait ? 1 : 0.3);
          const ny0 = portrait ? clamp(-0.25 - 0.26 * sinT, -0.6, 0.2) : clamp(-0.1 - 0.3 * sinT, -0.45, 0.3);
          want.nx = (portrait ? -0.42 : -0.36) * ahead;
          want.ny = lift + ny0 * (1 - lift);
          let span = base * (1 + (portrait ? 1 : 0.55) * fast + (portrait ? 0.6 : 0.35) * faster);
          // In space there is no ground to keep in view but rocks to see coming: back off a little.
          span *= 1 + 0.35 * frame.space;
          if (reduceMotion) span = lerp(span, base * 1.5, 0.4);
          // Low down, widen a little so the ground under the rocket stays in the picture.
          const tanY = Math.tan((cam.fov * DEG) / 2);
          const tanShort = portrait ? tanY * core.size.aspect : tanY;
          const below = Math.max(0.2, 1 + want.ny);
          const needed = ((above + 6) / (below * tanY)) * tanShort * 2;
          // (Higher up the ground cannot be kept anyway: the clouds, the haze and the gauge show the height.)
          const keep = 1 - smoothstep(base * 1.3, base * 2.2, needed);
          want.span = Math.max(span, lerp(span, Math.min(needed, base * 1.3), keep));
          if (close > 0) want.span *= 0.76;
          // Soften the bumps of skips: the camera's height follows a little behind.
          want.oy = clamp(smoothY - r.y, -0.06 * want.span, 0.06 * want.span);
        } else {
          // Results: settle around where the rocket stopped, drifting slowly.
          want.yaw = (30 + Math.sin(t * 0.12) * 4 * drift) * DEG;
          want.pitch = lerp(9, 5, smoothstep(80, 700, above)) * DEG;
          want.nx = portrait ? 0 : -0.55;
          // The words fill the top (and upright the card the bottom): the rocket goes in the middle
          // of what is left under them. The words float over the picture, so they do not shrink it.
          const H = core.size.height;
          const free = Math.max(1, H - clamp(insets.bottom, 0, H * 0.7));
          want.ny = insets.top > 0 ? -clamp(insets.top / free, 0.3, 0.85) : portrait ? -0.5 : -0.3;
          want.span = Math.max(34, Math.min(above * 0.8, 200)) * Math.min(screen, 1.3);
          if (insets.top > 0) {
            // A narrow gap: back off until the rocket, lying where it came to rest, fits in it with air around it.
            const gap = Math.max(40, free - insets.top);
            const wide = Math.max(0.2, 1 - clamp(insets.right, 0, core.size.width * 0.7) / core.size.width) * core.size.aspect;
            const fits = (ROCKET_LENGTH * 0.8 * H * Math.min(wide, free / H)) / gap;
            want.span = clamp(fits, want.span, want.span * 1.8);
          }
        }
        break;
      }
      case 'dock': {
        // Rocket and spaceport together.
        const mx = (r.x + DOCK_X) / 2;
        const my = (r.y + 90) / 2;
        want.ox = mx - r.x;
        want.oy = my - r.y;
        want.yaw = 22 * DEG;
        want.pitch = 6 * DEG;
        want.nx = 0;
        want.ny = 0.05;
        want.span = Math.max(300, Math.abs(r.x - DOCK_X) * 1.3 + 80, Math.abs(r.y - 90) * 1.3);
        break;
      }
    }
  };

  const place = (frame: FrameInfo): void => {
    const r = frame.rocket;
    const w = core.size.width;
    const h = core.size.height;
    // The part of the screen the UI leaves free, in NDC.
    // In flight the HUD floats over the picture: the whole screen is the stage.
    const whole = mode === 'flight';
    const L = whole ? 0 : clamp(insets.left, 0, w * 0.7);
    const R = w - (whole ? 0 : clamp(insets.right, 0, w * 0.7));
    const T = whole || mode === 'results' ? 0 : clamp(insets.top, 0, h * 0.7);
    const B = h - (whole ? 0 : clamp(insets.bottom, 0, h * 0.7));
    const fx = Math.max(0.2, (R - L) / w);
    const fy = Math.max(0.2, (B - T) / h);
    const cx = ((L + R) / w) - 1;
    const cy = 1 - ((T + B) / h);
    const tanY = Math.tan((cam.fov * DEG) / 2);
    const tanX = tanY * cam.aspect;
    depth = (cur.span * (1 + knock.zoom)) / (2 * Math.min(fx * tanX, fy * tanY));
    const nx = cx + cur.nx * fx;
    const ny = cy + cur.ny * fy;

    fwd.set(Math.sin(cur.yaw) * Math.cos(cur.pitch), -Math.sin(cur.pitch), -Math.cos(cur.yaw) * Math.cos(cur.pitch));
    right.crossVectors(fwd, UP).normalize();
    up.crossVectors(right, fwd);
    anchor.set(r.x + cur.ox, r.y + cur.oy, 0);
    cam.position.copy(anchor).addScaledVector(fwd, -depth).addScaledVector(right, -(nx + knock.x) * depth * tanX).addScaledVector(up, -(ny + knock.y) * depth * tanY);

    if (shakeAmount > 0.001) {
      const s = shakeAmount * shakeAmount * depth * 0.018;
      cam.position.addScaledVector(right, Math.sin(shakeTime * 47) * s + Math.sin(shakeTime * 31) * s * 0.5);
      cam.position.addScaledVector(up, Math.sin(shakeTime * 53 + 1) * s + Math.sin(shakeTime * 23) * s * 0.4);
    }
    look.copy(cam.position).add(fwd);
    cam.up.copy(UP);
    cam.lookAt(look);
    cam.rotateZ(roll + knock.roll + (shakeAmount > 0.001 ? Math.sin(shakeTime * 37) * shakeAmount * 0.012 : 0));
    cam.near = Math.max(0.5, depth * 0.08);
    cam.far = 9000;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    written.copy(cam.position);

    // Haze that suits the distance: clear around the rocket, deep far away and far below.
    const fog = core.scene.fog as THREE.Fog | null;
    if (fog) {
      const height = Math.max(0, cam.position.y - frame.world.groundHeight(cam.position.x));
      fog.near = depth * 1.2 + 220 + height * 0.5;
      fog.far = fog.near + 1500 + height * 2.2;
      // Scenery is only built so far ahead: the haze must be complete where it ends, or the
      // far end of the world shows (and pops in) on the lower quality levels.
      const reach = core.quality.params.drawDistance + depth;
      if (fog.far > reach) {
        fog.far = reach;
        fog.near = Math.min(fog.near, reach * 0.6);
      }
    }
  };

  const rig: CameraRig & CameraRigExtras = {
    get mode() {
      return mode;
    },
    get span() {
      return cur.span;
    },
    setMode(m) {
      if (m === mode) return;
      mode = m;
      external = false;
    },
    update(frame) {
      const r = frame.rocket;
      reduceMotion = frame.reduceMotion;
      const dt = frame.dt;
      const fov = core.size.portrait ? 50 : 40;
      if (cam.fov !== fov) cam.fov = fov;
      if (cam.aspect !== core.size.aspect) cam.aspect = core.size.aspect;

      // The docking sequence may drive the camera itself: once it does, leave it alone.
      if (mode === 'dock' && !first && cam.position.distanceToSquared(written) > 1e-6) external = true;
      if (external) {
        cam.updateMatrixWorld();
        return;
      }

      // A jump (back to the catapult, a debug start) is a cut, not a swoop.
      const jumped = first || Math.abs(r.x - lastX) > 400 || Math.abs(r.y - lastY) > 300;
      lastX = r.x;
      lastY = r.y;
      smoothY = jumped ? r.y : damp(smoothY, r.y, 7, dt);
      aim(frame);
      if (jumped) Object.assign(cur, want);
      else {
        const rate = reduceMotion ? 1.4 : 2.6;
        cur.ox = damp(cur.ox, want.ox, rate, dt);
        cur.oy = damp(cur.oy, want.oy, mode === 'flight' ? 6 : rate, dt);
        const place = mode === 'flight' ? 1.6 : 3;
        cur.nx = damp(cur.nx, want.nx, place, dt);
        cur.ny = damp(cur.ny, want.ny, place, dt);
        cur.yaw = damp(cur.yaw, want.yaw, rate, dt);
        cur.pitch = damp(cur.pitch, want.pitch, 1.2, dt);
        // Zooming out is quick enough to keep up with a boost, zooming in is gentle.
        cur.span = damp(cur.span, want.span, want.span > cur.span ? (reduceMotion ? 1.2 : 2.2) : close > 0 ? 5 : reduceMotion ? 0.5 : 0.9, dt);
      }
      first = false;
      const wantHero = mode === 'flight' ? clamp(cur.span / base, 1, HERO_MAX) : 1;
      hero = jumped ? wantHero : damp(hero, wantHero, 3, dt);
      shakeTime += dt;
      shakeAmount *= Math.exp(-6 * dt);
      close = mode === 'flight' || mode === 'results' ? Math.max(0, close - dt) : 0;
      // Flat out, everything trembles a little.
      if (mode === 'flight' && r.thrust > 0.3 && !frame.paused) shakeAmount = Math.max(shakeAmount, 0.2 * smoothstep(90, 240, r.speed));
      // The horizon leans into a climb and out of a dive.
      const lean = mode === 'flight' && !r.grounded ? clamp(r.vy / Math.max(r.speed, 40), -1, 1) * clamp(r.vx / 60, 0, 1) * 2.2 * DEG : 0;
      roll = jumped ? 0 : damp(roll, reduceMotion ? 0 : -lean, 2.2, dt);
      const steps = Math.max(1, Math.ceil(dt / 0.012));
      for (const k of KNOCKS) {
        if (reduceMotion || jumped) knock[k] = knockV[k] = 0;
        for (let i = 0; i < steps; i++) {
          knockV[k] += (-90 * knock[k] - 13 * knockV[k]) * (dt / steps);
          knock[k] += knockV[k] * (dt / steps);
        }
      }
      if (reduceMotion) shakeAmount = 0;
      place(frame);
    },
    shake(amount) {
      if (reduceMotion) return;
      shakeAmount = clamp01(Math.max(shakeAmount, amount));
    },
    kick(k) {
      if (reduceMotion) return;
      for (const key of KNOCKS) knockV[key] += k[key] * (key === 'roll' ? 14 : 4);
    },
    closeUp(seconds) {
      if (!reduceMotion) close = seconds;
    },
    setTension(t) {
      tension = clamp01(t);
    },
    setInsets(next) {
      Object.assign(insets, next);
    },
    setControls(bottom) {
      controls = bottom;
    },
    get heroScale() {
      return hero;
    },
    project(x, y) {
      v.set(x, y, 0).applyMatrix4(cam.matrixWorldInverse);
      if (v.z >= -cam.near) return null;
      v.applyMatrix4(cam.projectionMatrix);
      if (v.x < -1.001 || v.x > 1.001 || v.y < -1.001 || v.y > 1.001) return null;
      return { x: (v.x * 0.5 + 0.5) * core.size.width, y: (-v.y * 0.5 + 0.5) * core.size.height };
    },
    visibleRange() {
      // Where the four screen corners' rays meet the play plane z = 0.
      let x0 = Infinity;
      let x1 = -Infinity;
      const p = cam.position;
      for (let i = 0; i < 4; i++) {
        dir.set(i & 1 ? 1 : -1, i & 2 ? 1 : -1, 0.5).unproject(cam).sub(p);
        let x: number;
        if (dir.z < -1e-4 && p.z > 0) {
          const k = -p.z / dir.z;
          x = p.x + dir.x * Math.min(k, 6000);
        } else x = p.x + Math.sign(dir.x || 1) * 3000;
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
      }
      x0 = Math.max(x0, p.x - 3000);
      x1 = Math.min(x1, p.x + 4000);
      const margin = (x1 - x0) * 0.12 + 20;
      return { x0: x0 - margin, x1: x1 + margin };
    },
  };
  // Test handle: browser checks reach the rig through `__upshot.core.cameraRig`.
  Object.defineProperty(core, 'cameraRig', { value: rig, configurable: true });
  return rig;
}
