import { describe, expect, it } from 'vitest';
import { clearance, createGroundPoser, type GroundInput, type GroundShape } from '../src/render/groundPose';

const shape: GroundShape = { half: 6, belly: 1.4 };
const DT = 1 / 60;
const base: GroundInput = { x: 0, y: 0, angle: 0, ground: 0, slope: 0, grounded: false, tumbling: false, ended: false };

/** A tumble like the physics makes one: it slows by 10 m/s² plus 0.6 of its speed, then ends. */
function tumble(v0: number, startAngle: number, slope = 0, seconds = 6) {
  const p = createGroundPoser();
  let x = 0;
  let v = v0;
  let ended = false;
  let turned = 0;
  let last = startAngle;
  let lowest = Infinity;
  let restingAt = -1;
  let after = { y: 0, angle: 0 };
  let distance = 0;
  for (let i = 0; i < seconds * 60; i++) {
    if (!ended) {
      v = Math.max(0, v - (10 + 0.6 * v) * DT);
      x += v * DT;
      distance = x;
      if (v < 0.9) ended = true;
    }
    const ground = x * Math.tan(slope);
    const r = p.update(DT, { ...base, x, y: ground, angle: startAngle, ground, slope, grounded: true, tumbling: true, ended }, shape);
    turned += r.angle - last;
    last = r.angle;
    lowest = Math.min(lowest, r.y - ground - clearance(r.angle - slope, shape));
    if (r.resting && restingAt < 0) restingAt = i / 60;
    after = { y: r.y - ground, angle: r.angle };
  }
  return { turned, lowest, restingAt, after, distance };
}

describe('the rocket on the ground (picture only)', () => {
  it('high in the air it is drawn where it is', () => {
    const p = createGroundPoser();
    const r = p.update(DT, { ...base, y: 200, angle: 0.4 }, shape);
    expect(r.y).toBe(200);
    expect(r.angle).toBe(0.4);
  });

  it('leaving the catapult nothing moves it', () => {
    const p = createGroundPoser();
    for (let i = 0; i < 30; i++) {
      const y = 6 + i * 0.5;
      expect(p.update(DT, { ...base, x: i, y, angle: 0.8 }, shape).y).toBeCloseTo(y, 6);
    }
  });

  it('coming down, it is lifted smoothly until it just touches, never sinking in or moving up', () => {
    const p = createGroundPoser();
    const angle = -0.5;
    const need = clearance(angle, shape);
    p.update(DT, { ...base, y: 60, angle }, shape);
    let lastDrawn = Infinity;
    for (let y = 60; y >= 0; y -= 0.25) {
      const r = p.update(DT, { ...base, y, angle }, shape);
      expect(r.y).toBeLessThanOrEqual(lastDrawn + 1e-9);
      expect(r.y).toBeGreaterThanOrEqual(need - 0.4);
      lastDrawn = r.y;
    }
    expect(lastDrawn).toBeCloseTo(need, 0);
  });

  it('sliding, it rests on its belly along the slope', () => {
    const p = createGroundPoser();
    let r = p.update(DT, { ...base, y: 3, ground: 3, slope: 0.1, angle: 0.1, grounded: true }, shape);
    for (let i = 0; i < 30; i++) r = p.update(DT, { ...base, x: i, y: 3, ground: 3, slope: 0.1, angle: 0.1, grounded: true }, shape);
    expect(r.y).toBeCloseTo(3 + shape.belly, 3);
    expect(r.angle).toBe(0.1);
  });

  for (const [v0, start] of [[27, -1.2], [14, -0.9], [8, -1.45], [5, -0.4], [40, -1.5]] as const) {
    it(`a tumble from ${v0} m/s rolls forwards as far as it travels, then lies flat and still`, () => {
      const t = tumble(v0, start);
      // Forwards (nose down), and about half a turn per length travelled, not a spin on the spot.
      // (A slow, shallow one just drops its tail and lies down.)
      if (v0 >= 8) expect(t.turned).toBeLessThan(0);
      else expect(Math.abs(t.turned)).toBeLessThan(Math.PI / 2);
      const rolled = (t.distance * Math.PI) / (2 * shape.half);
      expect(-t.turned).toBeLessThan(rolled * 1.2 + Math.PI);
      // Never through the ground.
      expect(t.lowest).toBeGreaterThan(-1e-6);
      // It comes to rest soon, flat on its belly, and stays.
      expect(t.restingAt).toBeGreaterThan(0);
      expect(t.restingAt).toBeLessThan(4.5);
      expect(Math.abs(Math.sin(t.after.angle))).toBeLessThan(1e-6);
      expect(t.after.y).toBeCloseTo(shape.belly, 6);
    });
  }

  it('on a slope it comes to rest along the slope', () => {
    const t = tumble(20, -1.1, 0.15);
    expect(t.restingAt).toBeGreaterThan(0);
    expect(Math.abs(Math.sin(t.after.angle - 0.15))).toBeLessThan(1e-6);
  });

  it('a new flight starts clean', () => {
    const p = createGroundPoser();
    for (let i = 0; i < 200; i++) p.update(DT, { ...base, x: 0, grounded: true, tumbling: true, ended: true, angle: -1 }, shape);
    p.reset();
    const r = p.update(DT, { ...base, y: 300, angle: 0.7 }, shape);
    expect(r.angle).toBe(0.7);
    expect(r.resting).toBe(false);
    expect(r.y).toBe(300);
  });
});
