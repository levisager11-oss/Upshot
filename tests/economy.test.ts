import { describe, expect, it } from 'vitest';
import { BODIES, MAX_LEVEL, TRACKS } from '../src/core/constants';
import { createBus } from '../src/core/events';
import type { SaveStore } from '../src/core/contracts';
import type { BodyId, FlightSummary, Levels, RocketStats, SaveData, TrackId } from '../src/core/types';
import { STAT_LIMITS } from '../src/data/upgrades';
import { freshSave } from '../src/save/save';
import { createEconomy, createShop } from '../src/sim/economy';

const eco = createEconomy();
const zero = (): Levels => ({ ...freshSave().levels });
const all = (n: number): Levels => Object.fromEntries(TRACKS.map((t) => [t, n])) as Levels;
const at = (track: TrackId, n: number): Levels => ({ ...zero(), [track]: n });

/** The stats each track moves (up = better). */
const MOVES: Record<TrackId, (keyof RocketStats)[]> = {
  catapult: ['launchSpeed'],
  engine: ['thrust'],
  tank: ['fuelCapacity'],
  wings: ['lift'],
  fins: ['turnRate', 'stability'],
  hull: ['skipKeep', 'waterKeep', 'skipAngle'],
  magnet: ['magnet'],
  value: ['coinValue'],
};
const NUMERIC = Object.keys(STAT_LIMITS) as (keyof typeof STAT_LIMITS)[];

describe('tracks', () => {
  it('starter body spans the planned ranges', () => {
    const lo = eco.statsFor('tincan', zero());
    const hi = eco.statsFor('tincan', all(MAX_LEVEL));
    expect(lo.launchSpeed).toBeCloseTo(45); expect(hi.launchSpeed).toBeCloseTo(135);
    expect(lo.thrust).toBeCloseTo(14); expect(hi.thrust).toBeCloseTo(40);
    expect(lo.fuelCapacity).toBeCloseTo(2); expect(hi.fuelCapacity).toBeCloseTo(10);
    expect(lo.lift).toBeCloseTo(1); expect(hi.lift).toBeCloseTo(3);
    expect(lo.turnRate).toBeCloseTo(1.6); expect(hi.turnRate).toBeCloseTo(3.1);
    expect(lo.skipKeep).toBeCloseTo(0.55); expect(hi.skipKeep).toBeCloseTo(0.75);
    expect(lo.waterKeep).toBeCloseTo(0.7); expect(hi.waterKeep).toBeCloseTo(0.9);
    expect(lo.skipAngle).toBeCloseTo(0.3); expect(hi.skipAngle).toBeCloseTo(0.5);
    expect(lo.magnet).toBeCloseTo(2); expect(hi.magnet).toBeCloseTo(16);
    expect(lo.coinValue).toBeCloseTo(1); expect(hi.coinValue).toBeCloseTo(2.5);
    expect(lo.drag).toBe(1); expect(lo.gravity).toBe(1);
  });

  it('every stat moves the right way with its track, and only its track', () => {
    for (const body of BODIES) {
      for (const track of TRACKS) {
        for (let l = 0; l < MAX_LEVEL; l++) {
          const a = eco.statsFor(body, at(track, l));
          const b = eco.statsFor(body, at(track, l + 1));
          for (const stat of NUMERIC) {
            if (MOVES[track].includes(stat)) {
              // Clamped stats may sit at their limit; otherwise they must rise.
              if (a[stat] < STAT_LIMITS[stat].max) expect(b[stat], `${body} ${track} ${stat} ${l}`).toBeGreaterThan(a[stat]);
              else expect(b[stat]).toBe(a[stat]);
            } else expect(b[stat], `${body} ${track} ${stat}`).toBe(a[stat]);
          }
        }
      }
    }
  });

  it('early levels give more than late ones', () => {
    for (const track of TRACKS) {
      const stat = MOVES[track][0]!;
      const v = (l: number): number => eco.statsFor('tincan', at(track, l))[stat] as number;
      const first = v(1) - v(0);
      const last = v(10) - v(9);
      expect(first).toBeGreaterThan(last * 1.5);
      for (let l = 1; l < MAX_LEVEL; l++) expect(v(l + 1) - v(l)).toBeLessThan(v(l) - v(l - 1) + 1e-9);
    }
  });

  it('stays inside sane bounds for every body and every level mix', () => {
    let seed = 7;
    const rnd = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const mixes: Levels[] = [zero(), all(MAX_LEVEL)];
    for (let i = 0; i < 300; i++) mixes.push(Object.fromEntries(TRACKS.map((t) => [t, Math.floor(rnd() * 11)])) as Levels);
    for (const body of BODIES) {
      for (const levels of mixes) {
        const s = eco.statsFor(body, levels);
        expect(s.body).toBe(body);
        for (const stat of NUMERIC) {
          expect(Number.isFinite(s[stat])).toBe(true);
          expect(s[stat]).toBeGreaterThanOrEqual(STAT_LIMITS[stat].min);
          expect(s[stat]).toBeLessThanOrEqual(STAT_LIMITS[stat].max);
        }
        expect(s.skipKeep).toBeLessThan(1);
        expect(s.waterKeep).toBeLessThan(1);
        expect(s.stability).toBeLessThanOrEqual(1);
      }
    }
  });

  it('copes with junk levels', () => {
    const s = eco.statsFor('tincan', { ...zero(), catapult: 99, engine: -3, tank: NaN });
    expect(s.launchSpeed).toBeCloseTo(135);
    expect(s.thrust).toBeCloseTo(14);
    expect(s.fuelCapacity).toBeCloseTo(2);
  });
});

describe('bodies', () => {
  const lv = all(5);
  const tin = eco.statsFor('tincan', lv);
  const s = (b: BodyId): RocketStats => eco.statsFor(b, lv);

  it('Kite: much more lift, lighter, weak engine', () => {
    expect(s('kite').lift).toBeGreaterThan(tin.lift * 1.4);
    expect(s('kite').gravity).toBeLessThan(tin.gravity);
    expect(s('kite').thrust).toBeLessThan(tin.thrust);
  });
  it('Dart: strong engine, big tank, little lift, heavy', () => {
    expect(s('dart').thrust).toBeGreaterThan(tin.thrust * 1.2);
    expect(s('dart').fuelCapacity).toBeGreaterThan(tin.fuelCapacity * 1.2);
    expect(s('dart').lift).toBeLessThan(tin.lift * 0.8);
    expect(s('dart').gravity).toBeGreaterThan(tin.gravity);
  });
  it('Pebble: skips far better, average otherwise', () => {
    expect(s('pebble').skipKeep).toBeGreaterThan(tin.skipKeep + 0.08);
    expect(s('pebble').waterKeep).toBeGreaterThan(tin.waterKeep + 0.03);
    expect(s('pebble').skipAngle).toBeGreaterThan(tin.skipAngle * 1.25);
    for (const k of ['launchSpeed', 'thrust', 'fuelCapacity', 'lift', 'drag', 'gravity', 'turnRate', 'magnet', 'coinValue'] as const) {
      expect(s('pebble')[k]).toBe(tin[k]);
    }
  });
  it('Anvil: huge tank, strong engine, heavy, slow off the catapult', () => {
    expect(s('anvil').fuelCapacity).toBeGreaterThan(tin.fuelCapacity * 1.5);
    expect(s('anvil').fuelCapacity).toBeGreaterThan(s('dart').fuelCapacity);
    expect(s('anvil').thrust).toBeGreaterThan(tin.thrust * 1.2);
    expect(s('anvil').gravity).toBeGreaterThan(s('dart').gravity);
    expect(s('anvil').launchSpeed).toBeLessThan(tin.launchSpeed);
  });
  it('unlock rules', () => {
    expect(eco.body('tincan')).toEqual({ id: 'tincan', cost: 0, needsRegion: null, needs: null });
    expect(eco.body('comet').needs).toBe('docked');
    expect(eco.body('shuttle').needs).toBe('orbit');
    expect(eco.body('kite').needsRegion).toBe('coast');
    expect(eco.body('dart').needsRegion).toBe('desert');
    expect(eco.body('pebble').needsRegion).toBe('mountains');
    expect(eco.body('anvil').needsRegion).toBe('city');
    const costs = BODIES.map((b) => eco.body(b).cost);
    for (let i = 1; i < costs.length; i++) expect(costs[i]).toBeGreaterThan(costs[i - 1]!);
  });
  it('coin value is the same for every body', () => {
    for (const b of BODIES) expect(s(b).coinValue).toBe(tin.coinValue);
  });
});

describe('prices and effects', () => {
  it('rise strictly by about 1.55× and are null at the top', () => {
    const bases = new Set<number>();
    for (const t of TRACKS) {
      bases.add(eco.upgradeCost(t, 0)!);
      for (let l = 0; l < MAX_LEVEL; l++) {
        const c = eco.upgradeCost(t, l)!;
        expect(Number.isInteger(c)).toBe(true);
        expect(c).toBeGreaterThan(0);
        if (l > 0) {
          const prev = eco.upgradeCost(t, l - 1)!;
          expect(c).toBeGreaterThan(prev);
          expect(c / prev).toBeGreaterThan(1.4);
          expect(c / prev).toBeLessThan(1.7);
        }
      }
      expect(eco.upgradeCost(t, MAX_LEVEL)).toBeNull();
      expect(eco.upgradeCost(t, MAX_LEVEL + 3)).toBeNull();
    }
    expect(bases.size).toBeGreaterThan(4);
  });

  it('gives a short text and a share for every level', () => {
    for (const body of BODIES) {
      for (const t of TRACKS) {
        let prev = -1;
        for (let l = 0; l <= MAX_LEVEL; l++) {
          const e = eco.trackEffect(t, l, body);
          expect(e.text.length).toBeGreaterThan(0);
          expect(e.text.length).toBeLessThanOrEqual(8);
          expect(e.share).toBeGreaterThan(prev);
          prev = e.share;
        }
        expect(eco.trackEffect(t, 0, body).share).toBe(0);
        expect(eco.trackEffect(t, MAX_LEVEL, body).share).toBeCloseTo(1);
      }
    }
    expect(eco.trackEffect('catapult', 0, 'tincan').text).toBe('45 m/s');
    expect(eco.trackEffect('tank', 10, 'tincan').text).toBe('10.0 s');
    expect(eco.trackEffect('value', 10, 'tincan').text).toBe('×2.5');
    expect(eco.trackEffect('magnet', 0, 'tincan').text).toBe('2 m');
  });
});

function summary(over: Partial<FlightSummary> = {}): FlightSummary {
  return {
    seed: 1, body: 'tincan', distance: 150, duration: 10, coinsCollected: 5, fuelCans: 0, rings: 0,
    bestChain: 0, skips: 0, maxHeight: 40, maxSpeed: 50, perfects: 0, regions: ['meadows'],
    farthestIndex: 0, reachedHigh: false, endReason: 'stopped', waterSkips: 0, endRegion: 'meadows', endSurface: 'land', boosted: true, gate: false, spaceDistance: 0, cleanSpace: 0, station: false, satellites: 0, rocks: 0, parts: [], ...over,
  };
}

describe('payout', () => {
  it('parts add up to the total, all integers', () => {
    const before = freshSave();
    before.levels.value = 4;
    const p = eco.payout(summary({ distance: 5555, coinsCollected: 77, perfects: 2, regions: ['meadows', 'coast', 'desert', 'mountains'], farthestIndex: 3 }), before);
    const parts = [p.collected, p.distance, p.perfect, p.best, p.station, ...p.regions.map((r) => r.coins), ...p.missions.map((m) => m.coins), ...p.areas.map((a) => a.coins)];
    for (const v of [...parts, p.total]) expect(Number.isInteger(v)).toBe(true);
    expect(p.total).toBe(parts.reduce((a, b) => a + b, 0));
    expect(p.regions.map((r) => r.region)).toEqual(['coast', 'desert', 'mountains']);
    expect(p.regions[1]!.coins).toBeGreaterThan(p.regions[0]!.coins);
    expect(p.regions[2]!.coins).toBeGreaterThan(p.regions[1]!.coins);
    expect(p.perfect).toBeGreaterThan(0);
    // Coin value multiplies everything.
    const plain = eco.payout(summary({ distance: 5555, coinsCollected: 77, perfects: 2, regions: ['meadows', 'coast', 'desert', 'mountains'], farthestIndex: 3 }), freshSave());
    expect(p.collected).toBeGreaterThan(plain.collected);
    expect(p.distance).toBeGreaterThan(plain.distance);
  });

  it('pays 3.5 coins per 100 m at the start', () => {
    expect(eco.payout(summary({ distance: 1234, coinsCollected: 0 }), { ...freshSave(), best: 99999 }).distance).toBe(43);
  });

  it('one-time bonuses are paid once', () => {
    const save: SaveData = freshSave();
    const s = summary({ distance: 1500, regions: ['meadows', 'coast'], farthestIndex: 1 });
    const first = eco.payout(s, save);
    expect(first.best).toBeGreaterThan(0);
    expect(first.regions).toHaveLength(1);
    // What the session writes after the flight.
    save.best = 1500;
    save.farthest = 1;
    const again = eco.payout(s, save);
    expect(again.best).toBe(0);
    expect(again.regions).toEqual([]);
    expect(again.total).toBe(first.total - first.best - first.regions[0]!.coins);
  });

  it('no region bonus in Beyond, and none for the start region', () => {
    const save = { ...freshSave(), farthest: 5, docked: true, best: 30000 };
    const p = eco.payout(summary({ distance: 12000, regions: ['spaceport', 'desert', 'coast'], farthestIndex: 5 }), save);
    expect(p.regions).toEqual([]);
    expect(eco.payout(summary(), freshSave()).regions).toEqual([]);
  });

  it('a 150 m first flight with 5 coins buys at least one upgrade', () => {
    const p = eco.payout(summary({ distance: 150, coinsCollected: 5 }), freshSave());
    const cheapest = Math.min(...TRACKS.map((t) => eco.upgradeCost(t, 0)!));
    expect(p.total).toBeGreaterThanOrEqual(cheapest);
  });
});

/** A save store in memory, with the same behaviour as the real one minus storage. */
function memoryStore(save: SaveData, onSave: () => void): SaveStore {
  return { get: () => save, update(fn) { fn(save); onSave(); }, reset() { Object.assign(save, freshSave()); onSave(); } };
}

describe('shop', () => {
  const setup = (change: (s: SaveData) => void = () => {}) => {
    const bus = createBus();
    const save = freshSave();
    change(save);
    const events: string[] = [];
    bus.on('purchase', (p) => events.push(p.kind === 'upgrade' ? `buy ${p.track} ${p.level} ${p.cost}` : p.kind === 'body' ? `body ${p.body} ${p.cost}` : `part ${p.part} ${p.cost}`));
    bus.on('body:select', (p) => events.push(`select ${p.body}`));
    const store = memoryStore(save, () => {});
    return { save, events, shop: createShop(store, eco, bus) };
  };

  it('buys an upgrade when there are coins, and emits purchase', () => {
    const { save, events, shop } = setup((s) => { s.coins = 100; });
    const cost = eco.upgradeCost('engine', 0)!;
    expect(shop.upgradeState('engine')).toBe('ok');
    expect(shop.buyUpgrade('engine')).toBe(true);
    expect(save.levels.engine).toBe(1);
    expect(save.coins).toBe(100 - cost);
    expect(events).toEqual([`buy engine 1 ${cost}`]);
  });

  it('refuses when too poor or at the top, and never goes negative', () => {
    const { save, events, shop } = setup((s) => { s.coins = 10; s.levels.hull = MAX_LEVEL; });
    expect(shop.upgradeState('engine')).toBe('poor');
    expect(shop.buyUpgrade('engine')).toBe(false);
    expect(shop.upgradeState('hull')).toBe('max');
    expect(shop.buyUpgrade('hull')).toBe(false);
    expect(save.coins).toBe(10);
    expect(events).toEqual([]);
    save.coins = 1e7;
    while (shop.buyUpgrade('magnet'));
    expect(save.levels.magnet).toBe(MAX_LEVEL);
    expect(save.coins).toBeGreaterThanOrEqual(0);
  });

  it('bodies: locked before the region, poor without coins, then bought and selected', () => {
    const { save, events, shop } = setup((s) => { s.coins = 5000; });
    expect(shop.bodyState('tincan')).toBe('selected');
    expect(shop.bodyState('kite')).toBe('locked');
    expect(shop.buyBody('kite')).toBe(false);
    save.farthest = 1;
    expect(shop.bodyState('kite')).toBe('ok');
    expect(shop.bodyState('dart')).toBe('locked');
    save.farthest = 2;
    save.coins = 100;
    expect(shop.bodyState('dart')).toBe('poor');
    expect(shop.buyBody('dart')).toBe(false);
    save.coins = 5000;
    expect(shop.buyBody('kite')).toBe(true);
    expect(save.coins).toBe(3200);
    expect(save.bodies).toEqual(['tincan', 'kite']);
    expect(save.body).toBe('kite');
    expect(events).toEqual(['body kite 1800', 'select kite']);
    expect(shop.bodyState('kite')).toBe('selected');
    expect(shop.bodyState('tincan')).toBe('owned');
    expect(shop.buyBody('kite')).toBe(false);
  });

  it('switches between owned bodies for free', () => {
    const { save, events, shop } = setup((s) => { s.bodies = ['tincan', 'pebble']; s.coins = 3; });
    expect(shop.selectBody('anvil')).toBe(false);
    expect(shop.selectBody('tincan')).toBe(false);
    expect(shop.selectBody('pebble')).toBe(true);
    expect(save.body).toBe('pebble');
    expect(save.coins).toBe(3);
    expect(events).toEqual(['select pebble']);
  });
});
