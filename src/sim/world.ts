// STAND-IN (package 2 replaces this file). Keeps the contract: createWorld(): World.
// Flat ground, water on the coast, a thin sprinkle of pickups.
import { DOCK_X, LAYER_HIGH, LAYER_MID, RING_CHAIN_WINDOW, ROUTE } from '../core/constants';
import type { PickupField, World } from '../core/contracts';
import { createRng } from '../core/math';
import type { LivePickup, PickupHit, RegionSpan } from '../core/types';

export function createWorld(): World {
  const regionAt = (x: number): RegionSpan => {
    const lap = x < DOCK_X ? 0 : Math.floor(x / DOCK_X);
    const local = x < 0 ? 0 : x - lap * DOCK_X;
    const i = Math.max(0, ROUTE.findIndex((r) => local < r.end));
    const r = ROUTE[i]!;
    return { id: r.id, index: i, start: r.start + lap * DOCK_X, end: r.end + lap * DOCK_X, lap };
  };
  const world: World = {
    regionAt,
    groundHeight: () => 0,
    surfaceAt: (x) => (regionAt(x).id === 'coast' ? 'water' : 'land'),
    pickupDensity: (x) => (x < DOCK_X ? 1 : Math.max(0.25, 1 - ((x - DOCK_X) / 40000) * 0.75)),
    createPickupField(seed): PickupField {
      const cells = new Map<number, LivePickup[]>();
      let nextId = 1;
      let chain = 0;
      let chainTime = 0;
      let bestChain = 0;
      let ended: number[] = [];
      const cell = (c: number): LivePickup[] => {
        let list = cells.get(c);
        if (!list) {
          list = [];
          const rng = createRng(seed).fork(c);
          const x0 = c * 100;
          if (x0 >= 60) {
            for (let i = 0; i < 6; i++) list.push({ id: nextId++, kind: 'coin', x: x0 + i * 12, y: 30 + rng.range(0, LAYER_MID - 40), value: 1, taken: false, group: -1, order: -1, radius: 0 });
            if (rng.chance(0.5)) list.push({ id: nextId++, kind: 'fuel', x: x0 + rng.range(0, 100), y: rng.range(LAYER_MID, LAYER_HIGH), value: 0, taken: false, group: -1, order: -1, radius: 0 });
            if (rng.chance(0.4)) list.push({ id: nextId++, kind: 'ring', x: x0 + rng.range(0, 100), y: rng.range(LAYER_MID, LAYER_HIGH), value: 0, taken: false, group: c, order: 0, radius: 9 });
          }
          cells.set(c, list);
        }
        return list;
      };
      const out: LivePickup[] = [];
      return {
        get chain() { return chain; },
        get chainTime() { return chainTime; },
        get bestChain() { return bestChain; },
        update(state, dt, magnet): PickupHit[] {
          const hits: PickupHit[] = [];
          if (chain > 0) {
            chainTime -= dt;
            if (chainTime <= 0) { ended.push(chain); chain = 0; }
          }
          const c0 = Math.floor((state.x - 60) / 100);
          for (let c = c0; c <= c0 + 1; c++) {
            for (const p of cell(c)) {
              if (p.taken) continue;
              const reach = p.kind === 'ring' ? p.radius : 4 + magnet;
              if (Math.hypot(p.x - state.x, p.y - state.y) > reach) continue;
              p.taken = true;
              if (p.kind === 'ring') {
                chain += 1;
                chainTime = RING_CHAIN_WINDOW;
                bestChain = Math.max(bestChain, chain);
                hits.push({ pickup: p, coins: chain, fuel: 0, speed: 12 + chain * 2, chain });
              } else if (p.kind === 'fuel') hits.push({ pickup: p, coins: 0, fuel: 3, speed: 0, chain: 0 });
              else hits.push({ pickup: p, coins: p.value, fuel: 0, speed: 0, chain: 0 });
            }
          }
          return hits;
        },
        visible(x0, x1) {
          out.length = 0;
          for (let c = Math.floor(x0 / 100); c <= Math.floor(x1 / 100); c++) for (const p of cell(c)) if (!p.taken) out.push(p);
          return out;
        },
        drainEndedChains() { const e = ended; ended = []; return e; },
      };
    },
  };
  return world;
}
