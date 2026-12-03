/**
 * The parts of the input that are pure arithmetic, kept free of the DOM so they can be tested.
 */

/** Keys (KeyboardEvent.code) that pull the nose up. The rocket flies right, so "back" pulls up. */
export const KEYS_UP: readonly string[] = ['ArrowUp', 'KeyW', 'ArrowLeft', 'KeyA'];
export const KEYS_DOWN: readonly string[] = ['ArrowDown', 'KeyS', 'ArrowRight', 'KeyD'];
export const KEYS_BOOST: readonly string[] = ['Space', 'ShiftLeft', 'ShiftRight', 'KeyX'];

/** Seconds the keyboard tilt takes to drop from full to 0 when the key is let go (or reversed). */
export const TILT_RAMP = 0.08;
/**
 * Pressing a key builds up tilt over this long, so a short tap is a small nudge of a few degrees
 * and a held key turns at full rate. Letting go stops within TILT_RAMP.
 */
export const TILT_RAMP_IN = 0.25;
/** Touch tilt pad: pixels of thumb travel that do nothing, and that give full tilt. */
export const THUMB_DEAD = 6;
export const THUMB_FULL = 60;
/** Mouse aim: closer than this to the rocket, the pointer keeps the last angle. */
export const AIM_DEAD = 14;
/** Touch zones start this far below the top edge (the HUD lives up there). */
export const TOUCH_TOP = 96;
/** Mouse events that arrive this soon after a touch are the browser's imitations. */
export const FAKE_MOUSE_MS = 900;

const has = (keys: ReadonlySet<string>, list: readonly string[]): boolean => {
  for (const k of list) if (keys.has(k)) return true;
  return false;
};

/** What the held keys ask for: tilt -1, 0 or 1 (both directions cancel out) and boost. */
export function keyIntent(keys: ReadonlySet<string>): { tilt: number; boost: boolean } {
  return { tilt: (has(keys, KEYS_UP) ? 1 : 0) - (has(keys, KEYS_DOWN) ? 1 : 0), boost: has(keys, KEYS_BOOST) };
}

/** Moves `current` toward `target` at the rate that covers 0→1 in `ramp` seconds. */
export function rampTilt(current: number, target: number, dt: number, ramp = TILT_RAMP): number {
  const step = ramp > 0 ? Math.max(0, dt) / ramp : Infinity;
  if (Math.abs(target - current) <= step) return target;
  return current + Math.sign(target - current) * step;
}

/** Key tilt: builds up slowly while a key pushes it further (TILT_RAMP_IN), drops quickly otherwise (TILT_RAMP). */
export function keyRamp(current: number, target: number, dt: number): number {
  const pushing = target !== 0 && current * target >= 0 && Math.abs(target) > Math.abs(current);
  return rampTilt(current, target, dt, pushing ? TILT_RAMP_IN : TILT_RAMP);
}

/**
 * The nose angle (rad, counter-clockwise, 0 = flying right) that points from the rocket's spot on
 * screen to the pointer. Screen y grows downward, so it is flipped. Null when the pointer is too
 * close to the rocket to say.
 */
export function aimAngle(ox: number, oy: number, px: number, py: number, dead = AIM_DEAD): number | null {
  const dx = px - ox;
  const dy = oy - py;
  if (dx * dx + dy * dy < dead * dead) return null;
  return Math.atan2(dy, dx);
}

/**
 * Tilt from how far the thumb has slid from where it landed (pixels, up = positive): nothing
 * inside the dead zone, full tilt at `full`, an S-curve in between so small slides steer gently.
 */
export function thumbTilt(up: number, dead = THUMB_DEAD, full = THUMB_FULL): number {
  const a = Math.abs(up);
  if (a <= dead) return 0;
  const t = Math.min(1, (a - dead) / (full - dead));
  return Math.sign(up) * t * t * (3 - 2 * t);
}

/**
 * Where the neutral point of the tilt pad has to be so the thumb is never further than `full`
 * from it: sliding past full tilt drags the neutral point along, so turning back answers at once.
 */
export function dragAnchor(anchor: number, y: number, full = THUMB_FULL): number {
  if (y < anchor - full) return y + full;
  if (y > anchor + full) return y - full;
  return anchor;
}

export type Zone = 'tilt' | 'boost' | null;

/** Which touch control a finger landing at (x, y) belongs to on a screen `width` wide. */
export function touchZone(x: number, y: number, width: number, top = TOUCH_TOP): Zone {
  if (y < top) return null;
  return x < width / 2 ? 'tilt' : 'boost';
}

export type DeviceKind = 'keyboard' | 'mouse' | 'touch';

/**
 * Tells which device a pointer event comes from. Browsers send imitation mouse events right
 * after touches; those are not a mouse (returns null: ignore the event).
 */
export function pointerDevice(pointerType: string, now: number, lastTouch: number): DeviceKind | null {
  if (pointerType === 'mouse') return now - lastTouch < FAKE_MOUSE_MS ? null : 'mouse';
  return 'touch'; // touch and pen
}
