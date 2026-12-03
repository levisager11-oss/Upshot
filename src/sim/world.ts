/**
 * The world: which region lies where (the route, then Beyond's shuffled laps), the ground and its
 * water, and the pickups of each flight. Pure and deterministic; createWorld(): World is the contract.
 */
import { REGION_ORDER, ROUTE } from '../core/constants';
import type { World } from '../core/contracts';
import { createRng, hash2 } from '../core/math';
import type { RegionSpan } from '../core/types';
import { DENSITY_FLOOR, DENSITY_FLOOR_AT, DENSITY_FULL_UNTIL, LAP_LENGTH, LAP_SHUFFLE_SALT } from '../data/regions';
import { createPickupField, densityAt } from './pickups';
import { createTerrain } from './terrain';
import type { Layout } from './terrain';

/** Length of each region (the same in every lap), by route index. */
const LENGTHS: readonly number[] = ROUTE.map((r) => r.end - r.start);

/**
 * The order of route indices in a lap. Lap 0 is the route; every later lap is a shuffle that depends
 * only on the lap number and never starts with the region the lap before ended with.
 */
function createLapOrders(): (lap: number) => readonly number[] {
  const orders: number[][] = [REGION_ORDER.map((_, i) => i)];
  return (lap) => {
    while (orders.length <= lap) {
      const n = orders.length;
      const rng = createRng(hash2(n, LAP_SHUFFLE_SALT));
      const order = REGION_ORDER.map((_, i) => i);
      for (let i = order.length - 1; i > 0; i--) {
        const j = rng.int(0, i);
        [order[i], order[j]] = [order[j]!, order[i]!];
      }
      const prevLast = orders[n - 1]![order.length - 1]!;
      if (order[0] === prevLast) {
        const j = rng.int(1, order.length - 1);
        [order[0], order[j]] = [order[j]!, order[0]!];
      }
      orders.push(order);
    }
    return orders[lap]!;
  };
}

export function createWorld(): World {
  const orderOf = createLapOrders();
  /** The six spans of each lap, made once and reused (regionAt never allocates after that). */
  const laps: RegionSpan[][] = [];
  const lapSpans = (lap: number): RegionSpan[] => {
    let spans = laps[lap];
    if (!spans) {
      spans = [];
      let x = lap * LAP_LENGTH;
      for (const index of orderOf(lap)) {
        const length = LENGTHS[index]!;
        spans.push(Object.freeze({ id: REGION_ORDER[index]!, index, start: x, end: x + length, lap }) as RegionSpan);
        x += length;
      }
      laps[lap] = spans;
    }
    return spans;
  };

  const regionAt = (x: number): RegionSpan => {
    if (!(x > 0)) return lapSpans(0)[0]!;
    const lap = Math.floor(x / LAP_LENGTH);
    const spans = lapSpans(lap);
    for (let i = 0; i < spans.length - 1; i++) if (x < spans[i]!.end) return spans[i]!;
    return spans[spans.length - 1]!;
  };

  const position = (span: RegionSpan): number => lapSpans(span.lap).indexOf(span);
  const layout: Layout = {
    spanAt: regionAt,
    before(span) {
      const i = position(span);
      if (i > 0) return lapSpans(span.lap)[i - 1]!;
      if (span.lap === 0) return null;
      const prev = lapSpans(span.lap - 1);
      return prev[prev.length - 1]!;
    },
    after(span) {
      const i = position(span);
      const spans = lapSpans(span.lap);
      return i < spans.length - 1 ? spans[i + 1]! : lapSpans(span.lap + 1)[0]!;
    },
  };

  const terrain = createTerrain(layout);
  const pickupDensity = (x: number): number => densityAt(x, DENSITY_FULL_UNTIL, DENSITY_FLOOR_AT, DENSITY_FLOOR);

  const world: World = {
    regionAt,
    groundHeight: terrain.groundHeight,
    surfaceAt: terrain.surfaceAt,
    pickupDensity,
    createPickupField: (seed) => createPickupField(world, seed),
  };
  return world;
}
