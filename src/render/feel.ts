/**
 * How the game feels, apart from how it plays: the camera is knocked and punched, the rocket
 * stretches when it is thrown and squashes when it bounces, phones buzz, and a crash runs in slow
 * motion for a moment. Nothing here touches the simulation: the rocket is out of the player's
 * hands in a crash, so slowing the clock there changes neither distance nor coins.
 */
import type { Bus, SaveStore } from '../core/contracts';
import type { CameraRig } from './contracts';

export interface Feel {
  /** How fast the game's clock runs right now (1 = normal). dt: real seconds since the last frame. */
  pace(dt: number): number;
  /** How much the rocket is stretched (+) or squashed (-) along its length, around 0. */
  readonly stretch: number;
  update(dt: number): void;
}

/** The crash: this slow, for this long, and this long to pick up speed again (real seconds). */
const CRASH_PACE = 0.28;
const CRASH_HOLD = 0.42;
const CRASH_EASE = 0.5;

export function createFeel(bus: Bus, store: SaveStore, camera: CameraRig): Feel {
  let slow = 0;
  let stretch = 0;
  let speed = 0;
  const calm = (): boolean => store.get().settings.reduceMotion;
  const buzz = (pattern: number | number[]): void => {
    if (!store.get().settings.vibrate) return;
    try { navigator.vibrate?.(pattern); } catch { /* not allowed here */ }
  };
  const push = (v: number): void => { if (!calm()) speed += v; };

  bus.on('launch:tap', (e) => buzz(e.perfect ? [14, 40, 22] : 12));
  bus.on('launch:fire', (e) => {
    const k = 0.5 + 0.5 * e.power;
    camera.shake(0.55 * k);
    camera.kick({ x: -0.5 * k, y: -0.3 * k, zoom: 0.9 * k, roll: 0.05 });
    push(3.2 * k);
    buzz([50, 20, 30]);
  });
  bus.on('boost', (e) => {
    if (!e.on) return;
    camera.kick({ x: -0.16, y: 0, zoom: 0.35, roll: 0 });
    push(1.2);
  });
  bus.on('pickup', (e) => {
    if (e.kind === 'ring') {
      camera.kick({ x: -0.14, y: 0, zoom: -0.75, roll: 0.02 });
      push(1.9);
      buzz(18);
    } else if (e.kind === 'fuel') {
      push(0.8);
      buzz(14);
    }
  });
  bus.on('skip', (e) => {
    const k = Math.min(1, 0.35 + e.speed / 170);
    camera.shake(Math.min(0.6, e.speed / 200));
    camera.kick({ x: 0, y: -0.75 * k, zoom: -0.2 * k, roll: -0.03 * k });
    push(-2.6 * k);
    buzz(Math.round(16 + 24 * k));
  });
  bus.on('touch', () => {
    camera.kick({ x: 0, y: -0.3, zoom: 0, roll: 0 });
    push(-1.2);
    buzz(16);
  });
  bus.on('tumble', (e) => {
    const k = Math.min(1, 0.4 + e.speed / 150);
    camera.shake(0.9);
    camera.kick({ x: 0.3 * k, y: -0.9 * k, zoom: 0, roll: -0.09 * k });
    push(-3 * k);
    buzz([70, 40, 45]);
    if (!calm()) {
      slow = CRASH_HOLD + CRASH_EASE;
      camera.closeUp(CRASH_HOLD + CRASH_EASE + 0.5);
    }
  });
  bus.on('rock', (e) => {
    camera.shake(e.shield ? 0.35 : 0.8);
    camera.kick({ x: 0.4, y: 0.1, zoom: -0.2, roll: 0.05 });
    push(-2.4);
    buzz(e.shield ? 25 : [55, 30, 25]);
  });
  bus.on('gate', () => {
    camera.shake(0.6);
    camera.kick({ x: 0, y: -0.7, zoom: 0.9, roll: 0.04 });
    push(3);
    buzz([30, 30, 70]);
  });
  bus.on('chute', () => {
    camera.kick({ x: 0, y: 0.5, zoom: 0, roll: 0 });
    push(-1.6);
    buzz(25);
  });
  bus.on('dock:caught', () => buzz([30, 50, 60]));
  bus.on('phase', ({ to }) => { if (to !== 'flight' && to !== 'results') slow = 0; });

  return {
    pace(dt) {
      if (slow <= 0) return 1;
      slow = Math.max(0, slow - dt);
      const k = slow > CRASH_EASE ? 1 : slow / CRASH_EASE;
      return 1 - (1 - CRASH_PACE) * k * k * (3 - 2 * k);
    },
    get stretch() {
      return stretch;
    },
    update(dt) {
      // A spring in small steps, so that a slow frame does not blow it up.
      const n = Math.max(1, Math.ceil(dt / 0.01));
      for (let i = 0; i < n; i++) {
        const h = dt / n;
        speed += (-190 * stretch - 13 * speed) * h;
        stretch += speed * h;
      }
      stretch = Math.max(-0.24, Math.min(0.3, stretch));
    },
  };
}
