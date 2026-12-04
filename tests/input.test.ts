// The pure parts of the input (src/input/logic.ts).
import { describe, expect, it } from 'vitest';
import {
  FAKE_MOUSE_MS,
  THUMB_DEAD,
  THUMB_FULL,
  TILT_RAMP,
  TILT_RAMP_IN,
  keyRamp,
  aimAngle,
  dragAnchor,
  keyIntent,
  pointerDevice,
  rampTilt,
  thumbTilt,
  touchZone,
} from '../src/input/logic';

const keys = (...codes: string[]): Set<string> => new Set(codes);

describe('keys to tilt and boost', () => {
  it('pulls the nose up with Up, W, Left and A', () => {
    for (const k of ['ArrowUp', 'KeyW', 'ArrowLeft', 'KeyA']) expect(keyIntent(keys(k)).tilt).toBe(1);
  });
  it('pushes the nose down with Down, S, Right and D', () => {
    for (const k of ['ArrowDown', 'KeyS', 'ArrowRight', 'KeyD']) expect(keyIntent(keys(k)).tilt).toBe(-1);
  });
  it('cancels out when both directions are held, and two keys for one side do not add up', () => {
    expect(keyIntent(keys('KeyW', 'KeyS')).tilt).toBe(0);
    expect(keyIntent(keys('KeyW', 'ArrowUp')).tilt).toBe(1);
  });
  it('boosts with Space, Shift and X', () => {
    for (const k of ['Space', 'ShiftLeft', 'ShiftRight', 'KeyX']) expect(keyIntent(keys(k)).boost).toBe(true);
    expect(keyIntent(keys('KeyW')).boost).toBe(false);
    expect(keyIntent(keys())).toEqual({ tilt: 0, boost: false });
  });
});

describe('tilt ramp', () => {
  it('reaches full tilt after about 80 ms, not at once', () => {
    let t = 0;
    t = rampTilt(t, 1, 1 / 120);
    expect(t).toBeGreaterThan(0);
    expect(t).toBeLessThan(0.2);
    for (let i = 0; i < 9; i++) t = rampTilt(t, 1, 1 / 120);
    expect(t).toBe(1);
    expect(TILT_RAMP).toBeCloseTo(0.08);
  });
  it('a short tap gives a small correction', () => {
    expect(rampTilt(0, -1, 0.02)).toBeCloseTo(-0.25);
  });
  it('lets go and turns around at the same rate, and never overshoots', () => {
    expect(rampTilt(1, 0, 0.04)).toBeCloseTo(0.5);
    expect(rampTilt(1, -1, 0.08)).toBeCloseTo(0);
    expect(rampTilt(0.95, 1, 0.05)).toBe(1);
    expect(rampTilt(0.3, 0.3, 0)).toBe(0.3);
  });

  it('key tilt builds up slowly and lets go quickly, so a tap is a nudge', () => {
    // A 60 ms tap at 120 Hz, then release: the tilt never gets far and is gone at once.
    let t = 0;
    let area = 0;
    for (let i = 0; i < 7; i++) { t = keyRamp(t, 1, 1 / 120); area += t / 120; }
    expect(t).toBeLessThan(0.3);
    for (let i = 0; i < 12; i++) { t = keyRamp(t, 0, 1 / 120); area += t / 120; }
    expect(t).toBe(0);
    // Worth less than 0.02 s of full tilt: a couple of degrees.
    expect(area).toBeLessThan(0.02);
    // Held, it reaches full tilt after TILT_RAMP_IN.
    for (let i = 0; i < 31; i++) t = keyRamp(t, 1, 1 / 120);
    expect(t).toBe(1);
    expect(TILT_RAMP_IN).toBeGreaterThan(TILT_RAMP);
    // Reversing drops the old tilt quickly first.
    expect(keyRamp(1, -1, 0.04)).toBeCloseTo(0.5);
  });
});

describe('mouse aim', () => {
  it('points from the rocket to the pointer with screen y flipped', () => {
    expect(aimAngle(100, 100, 200, 100)).toBeCloseTo(0); // right
    expect(aimAngle(100, 100, 100, 0)).toBeCloseTo(Math.PI / 2); // above on screen = nose up
    expect(aimAngle(100, 100, 100, 200)).toBeCloseTo(-Math.PI / 2); // below = nose down
    expect(aimAngle(100, 100, 200, 0)).toBeCloseTo(Math.PI / 4);
    expect(Math.abs(aimAngle(100, 100, 0, 100) ?? 0)).toBeCloseTo(Math.PI);
  });
  it('says nothing when the pointer sits on the rocket', () => {
    expect(aimAngle(100, 100, 105, 103)).toBeNull();
  });
});

describe('thumb on the tilt pad', () => {
  it('does nothing inside the dead zone', () => {
    expect(thumbTilt(0)).toBe(0);
    expect(thumbTilt(THUMB_DEAD)).toBe(0);
    expect(thumbTilt(-THUMB_DEAD)).toBe(0);
  });
  it('gives full tilt at about 60 px, up = nose up', () => {
    expect(THUMB_FULL).toBe(60);
    expect(thumbTilt(60)).toBe(1);
    expect(thumbTilt(-60)).toBe(-1);
    expect(thumbTilt(200)).toBe(1);
  });
  it('is smooth and rising in between', () => {
    let last = 0;
    for (let d = THUMB_DEAD + 1; d <= THUMB_FULL; d++) {
      const t = thumbTilt(d);
      expect(t).toBeGreaterThan(last);
      expect(t - last).toBeLessThan(0.05);
      last = t;
    }
    expect(thumbTilt(33)).toBeCloseTo(0.5, 1);
    expect(thumbTilt(-20)).toBeCloseTo(-thumbTilt(20));
  });
  it('drags its neutral point along when the thumb slides past full tilt', () => {
    expect(dragAnchor(300, 280)).toBe(300);
    expect(dragAnchor(300, 200)).toBe(260); // 100 px up: neutral follows to 60 px below
    expect(dragAnchor(300, 390)).toBe(330);
    // So turning back answers at once: from the dragged anchor 20 px down is already a down-tilt.
    expect(thumbTilt(260 - 220)).toBeGreaterThan(0);
  });
  it('splits the screen into tilt (left) and boost (right) below the top strip', () => {
    expect(touchZone(50, 500, 390)).toBe('tilt');
    expect(touchZone(300, 500, 390)).toBe('boost');
    expect(touchZone(300, 40, 390)).toBeNull();
    expect(touchZone(50, 95, 390)).toBeNull();
    expect(touchZone(50, 140, 390, 150)).toBeNull();
  });
});

describe('device switching', () => {
  it('knows touch and pen as touch and a real mouse as mouse', () => {
    expect(pointerDevice('touch', 5000, -Infinity)).toBe('touch');
    expect(pointerDevice('pen', 5000, -Infinity)).toBe('touch');
    expect(pointerDevice('mouse', 5000, -Infinity)).toBe('mouse');
  });
  it('does not mistake the mouse events after a touch for a mouse', () => {
    expect(pointerDevice('mouse', 5000, 4800)).toBeNull();
    expect(pointerDevice('mouse', 5000 + FAKE_MOUSE_MS, 5000)).toBe('mouse');
  });
});
