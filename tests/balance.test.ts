// Balance locked in with the headless player from tools/balance-bot.ts (fixed seeds, so the
// numbers are exact repeats). Each whole career takes several seconds, so each has its own test.
import { describe, expect, it } from 'vitest';
import { TRACKS } from '../src/core/constants';
import type { BodyId, Levels } from '../src/core/types';
import { flyWith, makeSave, runCareer, type Career, type FlightRecord, type Skill, type Style } from '../tools/balance-bot';

const HIGH: Style = { layer: 'high', pickups: true, flare: true, maxTime: 400 };
const LOW: Style = { layer: 'low', pickups: true, flare: true, maxTime: 400 };
const SEEDS = [1, 2, 3, 4, 5, 6];
/** One level of one track is a small step, so that comparison needs more flights to show through the luck of single flights. */
const MANY_SEEDS = Array.from({ length: 16 }, (_, i) => i + 1);

function flights(levels: Partial<Levels> | number, body: BodyId, style: Style, o: { docked?: boolean; skill?: Skill; seeds?: readonly number[] } = {}): FlightRecord[] {
  return (o.seeds ?? SEEDS).map((s) => flyWith(makeSave(levels, body, { docked: o.docked ?? false }), o.skill ?? 'mid', style, 900 + s));
}
const mean = (list: FlightRecord[], f: (r: FlightRecord) => number): number => list.reduce((a, r) => a + f(r), 0) / list.length;
const distance = (r: FlightRecord): number => r.result.summary.distance;

function checkCareer(c: Career): void {
  // Docking after 30 to 50 flights for a middling player.
  expect(c.dockAt).not.toBeNull();
  expect(c.dockAt!).toBeGreaterThanOrEqual(30);
  expect(c.dockAt!).toBeLessThanOrEqual(50);
  // The coast (1.2 km) within the first few flights.
  expect(c.regionAt[1]!).toBeLessThanOrEqual(7);
  // Something to buy at least every third flight.
  expect(c.longestDry).toBeLessThan(3);
  // The starter's first flight, nothing bought yet.
  const first = c.flights[0]!.result.summary.distance;
  expect(first).toBeGreaterThan(150);
  expect(first).toBeLessThan(400);
}

describe('a whole career (mid skill)', () => {
  for (const seed of [10, 16]) {
    it(`seed ${seed}: coast early, docking after 30 to 50 flights`, () => {
      checkCareer(runCareer({ seed, skill: 'mid', maxFlights: 60 }));
    }, 120000); // a whole career is simulated: slow machines need well over half a minute
  }
});

describe('single flights', () => {
  it('the first flight of the starter goes 150 to 400 m', () => {
    for (const r of flights(0, 'tincan', { layer: 'mid', pickups: true, flare: true })) {
      expect(distance(r)).toBeGreaterThan(150);
      expect(distance(r)).toBeLessThan(400);
    }
  });

  it('a flight to the dock takes at most about 100 s with any body', () => {
    for (const body of ['tincan', 'kite', 'dart', 'pebble', 'anvil'] as const) {
      for (const r of flights(10, body, HIGH)) if (distance(r) >= 10000) expect(r.duration).toBeLessThan(105);
    }
  });

  it('nothing is endless or breaks the game, even for pilots abusing one thing', () => {
    for (const abuse of ['skip', 'rings', 'fuel', 'pump'] as const) {
      for (const r of flights(10, 'anvil', { layer: 'mid', pickups: true, flare: true, abuse, maxTime: 600 }, { docked: true, skill: 'high' })) {
        // Past the spaceport the big fuel cans carry a pilot who grabs every one a long way, but
        // they thin out, so every flight still ends.
        expect(r.timedOut).toBe(false);
        expect(r.duration).toBeLessThan(300);
        expect(distance(r)).toBeLessThan(60000);
      }
    }
  });
});

describe('bodies', () => {
  it('each body is the best choice somewhere', () => {
    // Early (when the coast opens it): the kite glides farthest.
    const early = Object.fromEntries((['tincan', 'kite', 'dart'] as const).map((b) => [b, mean(flights(2, b, HIGH), distance)]));
    expect(early.kite!).toBeGreaterThan(early.tincan! * 1.05);
    expect(early.kite!).toBeGreaterThan(early.dart!);
    // Mid game: the dart is the most distance per coin.
    const tin4 = mean(flights(4, 'tincan', HIGH), distance);
    const dart4 = mean(flights(4, 'dart', HIGH), distance);
    const anvil4 = mean(flights(4, 'anvil', HIGH), distance);
    expect(dart4).toBeGreaterThan(tin4 * 1.2);
    expect((dart4 - tin4) / 4000).toBeGreaterThan((anvil4 - tin4) / 10000);
    // Late on the route: the anvil goes farthest. (Past the spaceport, luck with the big fuel cans decides more than the body.)
    const late = Object.fromEntries((['tincan', 'kite', 'dart', 'pebble', 'anvil'] as const).map((b) => [b, mean(flights(7, b, HIGH, { docked: true }), distance)]));
    for (const b of ['tincan', 'kite', 'dart', 'pebble'] as const) expect(late.anvil!).toBeGreaterThan(late[b]!);
    // Low along the ground: the pebble skips more and farther.
    const tinLow = flights(5, 'tincan', LOW);
    const pebLow = flights(5, 'pebble', LOW);
    const skips = (r: FlightRecord): number => r.skipsLand + r.skipsWater;
    expect(mean(pebLow, skips)).toBeGreaterThan(mean(tinLow, skips));
    expect(mean(pebLow, (r) => r.afterTouch)).toBeGreaterThan(mean(tinLow, (r) => r.afterTouch) * 1.2);
    // And every skip puts fuel back, so it flies clearly farther down there.
    expect(mean(pebLow, distance)).toBeGreaterThan(mean(tinLow, distance) * 1.3);
  });
});

describe('tracks', () => {
  it('the top level of every track helps (taking it away costs something)', () => {
    const base = Object.fromEntries(TRACKS.map((t) => [t, 6])) as unknown as Levels;
    const measure = (levels: Levels) => {
      const list = flights(levels, 'tincan', HIGH, { seeds: MANY_SEEDS });
      return {
        distance: mean(list, distance),
        // What coin value multiplies (missions pay fixed rewards).
        income: mean(list, (r) => r.result.payout.total - r.result.payout.missions.reduce((a, m) => a + m.coins, 0) - r.result.payout.areas.reduce((a, m) => a + m.coins, 0)),
        coins: mean(list, (r) => r.result.summary.coinsCollected),
        afterTouch: mean(list, (r) => r.afterTouch),
      };
    };
    const all = measure(base);
    const without = Object.fromEntries(TRACKS.map((t) => [t, measure({ ...base, [t]: 5 })]));
    // Each track loses on what it is for.
    for (const t of ['catapult', 'engine', 'tank', 'wings'] as const) expect(without[t]!.distance).toBeLessThan(all.distance * 0.995);
    expect(without.hull!.afterTouch).toBeLessThan(all.afterTouch * 0.9);
    expect(without.fins!.afterTouch).toBeLessThan(all.afterTouch);
    expect(without.magnet!.coins).toBeLessThan(all.coins);
    expect(without.value!.income).toBeLessThan(all.income * 0.95);
  });
});
