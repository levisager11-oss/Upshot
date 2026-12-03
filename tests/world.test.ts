// The world: regions on the route and in Beyond, the ground and its water, pickup density.
import { describe, expect, it } from 'vitest';
import { DOCK_X, REGION_ORDER, ROUTE } from '../src/core/constants';
import type { RegionId } from '../src/core/types';
import { LAP_LENGTH } from '../src/data/regions';
import { createWorld } from '../src/sim/world';

const world = createWorld();
const MAX_SLOPE = Math.tan((12 * Math.PI) / 180);

function lapOrder(w: ReturnType<typeof createWorld>, lap: number): { id: RegionId; start: number; end: number }[] {
  const out: { id: RegionId; start: number; end: number }[] = [];
  let x = lap * LAP_LENGTH + 0.5;
  while (x < (lap + 1) * LAP_LENGTH) {
    const s = w.regionAt(x);
    out.push({ id: s.id, start: s.start, end: s.end });
    x = s.end + 0.5;
  }
  return out;
}

describe('regions', () => {
  it('follow the route table up to the dock', () => {
    ROUTE.forEach((r, i) => {
      for (const x of [r.start, (r.start + r.end) / 2, r.end - 0.01]) {
        const s = world.regionAt(x);
        expect(s.id).toBe(r.id);
        expect(s.index).toBe(i);
        expect(s.start).toBe(r.start);
        expect(s.end).toBe(r.end);
        expect(s.lap).toBe(0);
      }
    });
    expect(world.regionAt(-500).id).toBe('meadows');
    expect(world.regionAt(-1).lap).toBe(0);
    expect(world.regionAt(DOCK_X).lap).toBe(1);
  });

  it('repeat in Beyond as shuffled laps of all six with their route lengths', () => {
    const length = (id: RegionId): number => {
      const r = ROUTE.find((q) => q.id === id)!;
      return r.end - r.start;
    };
    let prevLast: RegionId = 'spaceport';
    const orders = new Set<string>();
    for (let lap = 1; lap <= 40; lap++) {
      const order = lapOrder(world, lap);
      expect(order.map((s) => s.id).sort()).toEqual([...REGION_ORDER].sort());
      expect(order[0]!.start).toBe(lap * LAP_LENGTH);
      expect(order[order.length - 1]!.end).toBe((lap + 1) * LAP_LENGTH);
      for (let i = 0; i < order.length; i++) {
        expect(order[i]!.end - order[i]!.start).toBe(length(order[i]!.id));
        if (i > 0) expect(order[i]!.start).toBe(order[i - 1]!.end);
      }
      expect(order[0]!.id).not.toBe(prevLast);
      prevLast = order[order.length - 1]!.id;
      orders.add(order.map((s) => s.id).join(','));
      expect(world.regionAt(lap * LAP_LENGTH + 10).lap).toBe(lap);
    }
    // Mixed, not one fixed order.
    expect(orders.size).toBeGreaterThan(10);
  });

  it('are the same in two worlds, whatever order they are asked in', () => {
    const a = createWorld();
    const b = createWorld();
    b.regionAt(123456); // ask a far lap first
    for (let lap = 0; lap <= 20; lap++) expect(lapOrder(a, lap)).toEqual(lapOrder(b, lap));
    for (let x = -100; x < 60000; x += 37) expect(a.groundHeight(x)).toBe(b.groundHeight(x));
  });
});

describe('ground', () => {
  // Sample every metre from -100 m to 60 km once and check everything on it.
  const FROM = -100;
  const TO = 60000;
  const heights = new Float64Array(TO - FROM + 1);
  const water = new Uint8Array(TO - FROM + 1);
  for (let x = FROM; x <= TO; x++) {
    heights[x - FROM] = world.groundHeight(x);
    water[x - FROM] = world.surfaceAt(x) === 'water' ? 1 : 0;
  }
  const h = (x: number): number => heights[x - FROM]!;
  const wet = (x: number): boolean => water[x - FROM] === 1;

  it('is exactly 0 on water and within limits on land', () => {
    // Distance to the nearest water, for the "away from the shore" check.
    const near = new Float64Array(heights.length).fill(Infinity);
    let last = -Infinity;
    for (let i = 0; i < heights.length; i++) {
      if (water[i]) last = i;
      near[i] = i - last;
    }
    last = Infinity;
    for (let i = heights.length - 1; i >= 0; i--) {
      if (water[i]) last = i;
      near[i] = Math.min(near[i]!, last - i);
    }
    let bad = 0;
    for (let i = 0; i < heights.length; i++) {
      const g = heights[i]!;
      if (water[i]) { if (g !== 0) bad++; continue; }
      if (!(g > 0 && g <= 25)) bad++;
      if (near[i]! > 220 && g < 1) bad++;
    }
    expect(bad).toBe(0);
  });

  it('is flat around the catapult and around the dock in every lap', () => {
    const pad = h(0);
    for (let x = -80; x <= 40; x++) expect(h(x)).toBe(pad);
    for (let lap = 1; lap * LAP_LENGTH + 120 <= TO; lap++) {
      const c = lap * LAP_LENGTH;
      for (let x = c - 120; x <= c + 120; x++) expect(h(x)).toBe(pad);
    }
    expect(world.surfaceAt(0)).toBe('land');
  });

  it('never slopes more than 12 degrees and has no jumps', () => {
    let worst = 0;
    for (let x = FROM + 1; x <= TO; x++) worst = Math.max(worst, Math.abs(h(x) - h(x - 1)));
    expect(worst).toBeLessThan(MAX_SLOPE);
    // Continuous between the samples too.
    for (let x = 0; x < 20000; x += 0.37) {
      expect(Math.abs(world.groundHeight(x + 0.05) - world.groundHeight(x))).toBeLessThan(0.05 * MAX_SLOPE + 1e-9);
    }
  });

  const share = (from: number, to: number): number => {
    let n = 0;
    for (let x = from; x < to; x++) n += wet(x) ? 1 : 0;
    return n / (to - from);
  };
  const islands = (from: number, to: number): number => {
    let n = 0;
    for (let x = from + 1; x < to; x++) if (wet(x - 1) && !wet(x)) n++;
    return n;
  };

  it('makes the coast mostly open sea with a beach, a few islands and a shore', () => {
    for (let lap = 0; lap < 6; lap++) {
      const coast = lapOrder(world, lap).find((s) => s.id === 'coast')!;
      expect(share(coast.start, coast.end)).toBeGreaterThan(0.55);
      expect(wet(coast.start + 50)).toBe(false); // beach
      expect(wet(coast.end - 50)).toBe(false); // shore before the next region
      const count = islands(coast.start, coast.end);
      expect(count).toBeGreaterThanOrEqual(3); // 3 islands, then the far shore
      expect(count).toBeLessThanOrEqual(5);
    }
  });

  it('has a little water elsewhere where it fits, and none at the spaceport', () => {
    for (let lap = 0; lap < 6; lap++) {
      for (const s of lapOrder(world, lap)) {
        const w = share(s.start, s.end);
        if (s.id === 'meadows' || s.id === 'city') { expect(w).toBeGreaterThan(0); expect(w).toBeLessThan(0.15); }
        if (s.id === 'spaceport' || s.id === 'mountains' || s.id === 'desert') expect(w).toBe(0);
      }
    }
  });

  it('gives each region its own character, and Beyond laps vary it', () => {
    const mean = (from: number, to: number): number => {
      let sum = 0;
      for (let x = from; x < to; x++) sum += h(x);
      return sum / (to - from);
    };
    const r = (id: RegionId): { start: number; end: number } => ROUTE.find((q) => q.id === id)!;
    const m = (id: RegionId): number => mean(r(id).start + 250, r(id).end - 250);
    expect(m('mountains')).toBeGreaterThan(m('meadows') + 3);
    expect(m('mountains')).toBeGreaterThan(m('city'));
    expect(m('desert')).toBeGreaterThan(m('coast'));
    // The same region in two different laps is not a copy.
    const a = lapOrder(world, 1).find((s) => s.id === 'mountains')!;
    const b = lapOrder(world, 2).find((s) => s.id === 'mountains')!;
    let diff = 0;
    for (let i = 300; i < 1700; i += 10) diff += Math.abs(h(a.start + i) - h(b.start + i));
    expect(diff / 140).toBeGreaterThan(1);
  });
});

describe('pickup density', () => {
  it('is 1 on the route and 0.25 from 50 km on, falling smoothly between', () => {
    for (let x = -100; x <= DOCK_X; x += 50) expect(world.pickupDensity(x)).toBe(1);
    for (const x of [50000, 50001, 70000, 1e6]) expect(world.pickupDensity(x)).toBeCloseTo(0.25, 10);
    let prev = 1;
    for (let x = DOCK_X; x <= 50000; x += 10) {
      const d = world.pickupDensity(x);
      expect(d).toBeLessThanOrEqual(prev + 1e-12);
      expect(prev - d).toBeLessThan(0.001);
      prev = d;
    }
  });
});
