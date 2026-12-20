// Pickups: layout from patterns, fairness, collecting, the ring chain and memory.
import { describe, expect, it } from 'vitest';
import { layerAt, RING_CHAIN_WINDOW, SIM_DT } from '../src/core/constants';
import type { FlightState, LivePickup, PickupHit } from '../src/core/types';
import { BIG_COIN_VALUE, FUEL_PER_CAN, MIN_COINS_PER_STRETCH, RING_COINS, STRETCH } from '../src/data/patterns';
import { createPickupField, ringPush } from '../src/sim/pickups';
import type { PickupFieldImpl } from '../src/sim/pickups';
import { createWorld } from '../src/sim/world';

const world = createWorld();

function stateAt(x: number, y: number, vx = 0, vy = 0): FlightState {
  return {
    t: 0, x, y, vx, vy, angle: Math.atan2(vy, vx), speed: Math.hypot(vx, vy), fuel: 5, fuelCapacity: 5,
    boosting: false, enginePower: 1, grounded: false, tumbling: false, layer: layerAt(y), skips: 0,
    maxY: y, maxSpeed: 0, ended: false, endReason: null,
    orbit: false, inSpace: false, stun: 0, booster: 0, spare: 0, chuteUsed: false, waterSkips: 0, boosted: false,
  };
}

/** Pickups of stretches [from, to) of a field (as plain data). */
function layout(f: PickupFieldImpl, from: number, to: number): LivePickup[] {
  const all: LivePickup[] = [];
  for (let k = from; k < to; k++) for (const p of f.stretchItems(k)) all.push({ ...p });
  return all;
}

/** Flies a straight line from a to b at `speed`, calling update every step. Returns the hits. */
function fly(f: PickupFieldImpl, s: FlightState, bx: number, by: number, speed: number, magnet = 0): PickupHit[] {
  const out: PickupHit[] = [];
  const dx = bx - s.x;
  const dy = by - s.y;
  const len = Math.hypot(dx, dy);
  const steps = Math.max(1, Math.ceil(len / (speed * SIM_DT)));
  s.vx = (dx / len) * speed;
  s.vy = (dy / len) * speed;
  s.speed = speed;
  const x0 = s.x;
  const y0 = s.y;
  for (let i = 1; i <= steps; i++) {
    s.x = x0 + (dx * i) / steps;
    s.y = y0 + (dy * i) / steps;
    for (const h of f.update(s, SIM_DT, magnet)) out.push({ ...h });
  }
  return out;
}

/** Waits in place for `seconds`. */
function hover(f: PickupFieldImpl, s: FlightState, seconds: number): void {
  for (let t = 0; t < seconds; t += SIM_DT) f.update(s, SIM_DT, 0);
}

/** The first ring chain of at least `min` rings in the middle layer after x. */
function findChain(f: PickupFieldImpl, min: number, fromStretch = 0): LivePickup[] {
  for (let k = fromStretch; k < 100; k++) {
    const groups = new Map<number, LivePickup[]>();
    for (const p of f.stretchItems(k)) if (p.kind === 'ring' && layerAt(p.y) === 'mid') {
      const g = groups.get(p.group) ?? [];
      g.push(p);
      groups.set(p.group, g);
    }
    for (const g of groups.values()) if (g.length >= min) return g.sort((a, b) => a.order - b.order);
  }
  throw new Error('no chain');
}

describe('layout', () => {
  it('is the same for the same seed and differs between seeds', () => {
    const a = layout(createPickupField(world, 42), 0, 30);
    const b = layout(createPickupField(world, 42), 0, 30);
    const c = layout(createPickupField(world, 43), 0, 30);
    expect(a.length).toBeGreaterThan(500);
    expect(a).toEqual(b);
    expect(JSON.stringify(a)).not.toBe(JSON.stringify(c));
    // The order stretches are made in does not matter.
    const d = createPickupField(world, 42);
    d.stretchItems(20);
    d.stretchItems(3);
    expect(layout(d, 0, 30)).toEqual(a);
  });

  it('keeps away from the catapult and the ground', () => {
    for (let seed = 1; seed <= 10; seed++) {
      for (const p of layout(createPickupField(world, seed), 0, 100)) {
        expect(p.x).toBeGreaterThanOrEqual(80);
        expect(p.y - world.groundHeight(p.x)).toBeGreaterThanOrEqual(12 - 1e-9);
        expect(p.y).toBeLessThan(950);
      }
    }
  });

  it('puts most coins low, most fuel and rings in the middle, few but valuable pickups high', () => {
    const count: Record<string, number> = {};
    let all = 0;
    const SEEDS = 12;
    for (let seed = 1; seed <= SEEDS; seed++) {
      for (const p of layout(createPickupField(world, seed), 0, 10000 / STRETCH)) {
        const key = `${p.kind}-${layerAt(p.y)}`;
        count[key] = (count[key] ?? 0) + 1;
        all++;
        if (p.value > 1) expect(layerAt(p.y)).toBe('high');
        if (layerAt(p.y) === 'high' && p.kind === 'coin') expect(p.value).toBe(BIG_COIN_VALUE);
        if (p.kind === 'ring') { expect(p.radius).toBeGreaterThanOrEqual(9); expect(p.radius).toBeLessThanOrEqual(10); }
      }
    }
    const c = (k: string): number => count[k] ?? 0;
    const coins = c('coin-low') + c('coin-mid') + c('coin-high');
    const fuel = c('fuel-low') + c('fuel-mid') + c('fuel-high');
    const rings = c('ring-low') + c('ring-mid') + c('ring-high');
    const high = c('coin-high') + c('fuel-high') + c('ring-high');
    expect(c('coin-low') / coins).toBeGreaterThan(0.7);
    expect(c('fuel-mid') / fuel).toBeGreaterThan(0.6);
    expect(c('ring-mid') / rings).toBeGreaterThan(0.7);
    expect(c('ring-low')).toBe(0);
    expect(high / all).toBeLessThan(0.1);
    expect(c('coin-high')).toBeGreaterThan(c('fuel-high'));
    // Per 10 km on average: plenty to collect.
    expect(coins / SEEDS).toBeGreaterThan(500);
    expect(fuel / SEEDS).toBeGreaterThan(30);
    expect(rings / SEEDS).toBeGreaterThan(30);
    // Some low arcs lead up into the middle layer.
    expect(c('coin-mid')).toBeGreaterThan(0);
  });

  it('gives the coast long low coin lines over the water', () => {
    const low = (from: number, to: number): number => {
      let n = 0;
      let all = 0;
      for (let seed = 1; seed <= 10; seed++) {
        for (const p of layout(createPickupField(world, seed), Math.floor(from / STRETCH), Math.floor(to / STRETCH))) {
          if (p.kind !== 'coin') continue;
          all++;
          if (p.y - world.groundHeight(p.x) < 30) n++;
        }
      }
      return n / all;
    };
    expect(low(1600, 2800)).toBeGreaterThan(low(5200, 6800) + 0.15);
  });

  it('chains rings along gentle curves that can be followed in time', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const groups = new Map<number, LivePickup[]>();
      for (const p of layout(createPickupField(world, seed), 0, 25)) if (p.kind === 'ring' && layerAt(p.y) === 'mid') {
        groups.set(p.group, [...(groups.get(p.group) ?? []), p]);
      }
      for (const g of groups.values()) {
        expect(g.length).toBeGreaterThanOrEqual(3);
        expect(g.length).toBeLessThanOrEqual(6);
        g.sort((a, b) => a.order - b.order);
        for (let i = 1; i < g.length; i++) {
          const dx = g[i]!.x - g[i - 1]!.x;
          const dy = g[i]!.y - g[i - 1]!.y;
          expect(dx).toBeGreaterThan(20);
          // Reachable at 60 m/s inside the window, with room to spare.
          expect(Math.hypot(dx, dy) / 60).toBeLessThan(RING_CHAIN_WINDOW * 0.6);
          // Modest steering: under 20° from ring to ring.
          expect(Math.abs(dy / dx)).toBeLessThan(Math.tan((20 * Math.PI) / 180));
        }
      }
    }
  });

  it('is fair: every 400 m has a fuel can and a minimum of coins (30 seeds, 20 km)', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const f = createPickupField(world, seed * 7919);
      for (let k = 0; k < 20000 / STRETCH; k++) {
        const items = f.stretchItems(k);
        const fuel = items.filter((p) => p.kind === 'fuel').length;
        const coins = items.filter((p) => p.kind === 'coin').length;
        expect(fuel).toBeGreaterThanOrEqual(1);
        expect(coins).toBeGreaterThanOrEqual(Math.ceil(MIN_COINS_PER_STRETCH * world.pickupDensity(k * STRETCH + STRETCH / 2)));
        for (const p of items) {
          expect(p.x).toBeGreaterThanOrEqual(k * STRETCH);
          expect(p.x).toBeLessThan((k + 1) * STRETCH);
        }
      }
    }
  });

  it('thins out in Beyond', () => {
    let near = 0;
    let far = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const f = createPickupField(world, seed);
      for (let k = 0; k < 25; k++) near += f.stretchItems(k).length;
      for (let k = 150; k < 175; k++) far += f.stretchItems(k).length; // 60 to 70 km
    }
    expect(far / near).toBeLessThan(0.45);
    expect(far / near).toBeGreaterThan(0.15);
  });
});

describe('collecting', () => {
  it('counts a ring chain up inside the window and reports it once when it runs out', () => {
    const f = createPickupField(world, 5);
    const chain = findChain(f, 3);
    const s = stateAt(chain[0]!.x - 150, chain[0]!.y);
    f.update(s, SIM_DT, 0);
    const got: PickupHit[] = [];
    for (const r of chain) got.push(...fly(f, s, r.x + 1, r.y, 120).filter((h) => h.pickup.kind === 'ring'));
    expect(got.map((h) => h.chain)).toEqual(chain.map((_, i) => i + 1));
    expect(got.map((h) => h.coins)).toEqual(chain.map((_, i) => (i + 1) * RING_COINS));
    for (let i = 1; i < got.length; i++) expect(got[i]!.speed).toBeGreaterThan(got[i - 1]!.speed);
    expect(got[0]!.speed).toBeCloseTo(ringPush(1, 120), 9);
    expect(f.chain).toBe(chain.length);
    expect(f.bestChain).toBe(chain.length);
    expect(f.chainTime).toBeGreaterThan(0);
    expect(f.drainEndedChains()).toEqual([]);
    hover(f, s, RING_CHAIN_WINDOW + 0.1);
    expect(f.chain).toBe(0);
    expect(f.drainEndedChains()).toEqual([chain.length]);
    expect(f.drainEndedChains()).toEqual([]);
    expect(f.bestChain).toBe(chain.length);
  });

  it('ends the chain when the next ring is missed in time', () => {
    const f = createPickupField(world, 9);
    const chain = findChain(f, 3);
    const s = stateAt(chain[0]!.x - 50, chain[0]!.y);
    f.update(s, SIM_DT, 0);
    expect(fly(f, s, chain[0]!.x + 1, chain[0]!.y, 100).some((h) => h.pickup.kind === 'ring' && h.chain === 1)).toBe(true);
    // Far too slow to the next ring: the window closes on the way.
    const hits = fly(f, s, chain[1]!.x + 1, chain[1]!.y, 15).filter((h) => h.pickup.kind === 'ring');
    expect(hits.map((h) => h.chain)).toEqual([1]);
    expect(f.drainEndedChains()).toEqual([1]);
    expect(f.chain).toBe(1);
  });

  it('collects a ring a very fast rocket (400 m/s) flies through, and not one it passes beside', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const f = createPickupField(world, seed);
      const ring = findChain(f, 3)[0]!;
      const s = stateAt(ring.x - 300 + seed * 0.37, ring.y + 3);
      f.update(s, SIM_DT, 0);
      const hits = fly(f, s, ring.x + 300, ring.y - 3, 400);
      expect(hits.some((h) => h.pickup.id === ring.id)).toBe(true);
    }
    const f = createPickupField(world, 3);
    const ring = findChain(f, 3)[0]!;
    const s = stateAt(ring.x - 200, ring.y + ring.radius + 2);
    f.update(s, SIM_DT, 0);
    expect(fly(f, s, ring.x + 200, ring.y + ring.radius + 2, 400).some((h) => h.pickup.id === ring.id)).toBe(false);
  });

  it('picks up coins and fuel it touches, even at 400 m/s, with the right rewards', () => {
    const f = createPickupField(world, 11);
    const items = layout(f, 1, 2);
    const coin = items.find((p) => p.kind === 'coin')!;
    const fuel = items.find((p) => p.kind === 'fuel')!;
    let s = stateAt(coin.x - 100, coin.y + 2);
    f.update(s, SIM_DT, 0);
    const a = fly(f, s, coin.x + 100, coin.y + 2, 400);
    expect(a.find((h) => h.pickup.id === coin.id)?.coins).toBe(coin.value);
    s = stateAt(fuel.x - 100, fuel.y);
    const g = createPickupField(world, 11);
    g.update(s, SIM_DT, 0);
    const b = fly(g, s, fuel.x + 100, fuel.y - 3, 400);
    const hit = b.find((h) => h.pickup.id === fuel.id)!;
    expect(hit.fuel).toBe(FUEL_PER_CAN);
    expect(hit.coins).toBe(0);
  });

  it('pulls coins in with the magnet, and a bigger magnet reaches farther', () => {
    const collectedFrom = (magnet: number, distance: number): boolean => {
      const f = createPickupField(world, 21);
      const coin = layout(f, 2, 3).find((p) => p.kind === 'coin' && p.value === 1)!;
      // Hover below the coin, out of touch reach.
      const s = stateAt(coin.x, coin.y - distance);
      let got = false;
      for (let i = 0; i < 90; i++) if (f.update(s, SIM_DT, magnet).some((h) => h.pickup.id === coin.id)) got = true;
      return got;
    };
    expect(collectedFrom(0, 12)).toBe(false);
    expect(collectedFrom(4.5, 4.5)).toBe(true); // touch reach
    expect(collectedFrom(10, 12)).toBe(false);
    expect(collectedFrom(14, 12)).toBe(true);
    expect(collectedFrom(14, 25)).toBe(false);
    expect(collectedFrom(30, 25)).toBe(true);
  });

  it('lets pulled coins catch up with a fast rocket', () => {
    const f = createPickupField(world, 31);
    const coin = layout(f, 3, 4).find((p) => p.kind === 'coin')!;
    const s = stateAt(coin.x - 20, coin.y - 14);
    f.update(s, SIM_DT, 0);
    const hits = fly(f, s, coin.x + 300, coin.y - 14, 250, 16);
    expect(hits.some((h) => h.pickup.id === coin.id)).toBe(true);
  });

  it('lists only untaken pickups in range for drawing', () => {
    const f = createPickupField(world, 2);
    const v = f.visible(0, 1500);
    expect(v.length).toBeGreaterThan(50);
    for (const p of v) { expect(p.taken).toBe(false); expect(p.x).toBeGreaterThanOrEqual(0); expect(p.x).toBeLessThanOrEqual(1500); }
    const coin = v.find((p) => p.kind === 'coin')!;
    const s = stateAt(coin.x - 30, coin.y);
    f.update(s, SIM_DT, 0);
    fly(f, s, coin.x + 30, coin.y, 100);
    expect(f.visible(0, 1500).some((p) => p.id === coin.id)).toBe(false);
  });
});

describe('memory', () => {
  it('stays bounded over a 60 km flight', () => {
    const f = createPickupField(world, 77);
    const s = stateAt(0, 14, 150, 0);
    s.speed = 150;
    let most = 0;
    let mostItems = 0;
    let collected = 0;
    let rings = 0;
    for (let t = 0; s.x < 60000; t += SIM_DT) {
      s.x += 150 * SIM_DT;
      s.y = 300 + 250 * Math.sin(t * 0.2);
      for (const h of f.update(s, SIM_DT, 10)) { collected += h.coins; if (h.pickup.kind === 'ring') rings++; }
      f.visible(s.x - 200, s.x + 1500);
      f.drainEndedChains();
      const st = f.stats();
      most = Math.max(most, st.stretches);
      mostItems = Math.max(mostItems, st.items);
    }
    expect(most).toBeLessThanOrEqual(8);
    expect(mostItems).toBeLessThan(800);
    expect(collected).toBeGreaterThan(50);
    expect(rings).toBeGreaterThanOrEqual(0);
    // Dropped stretches are not made again when asked for.
    expect(f.visible(0, 5000).length).toBe(0);
  });
});
