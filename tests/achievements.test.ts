import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BODIES, MAX_LEVEL, PARTS, REGION_ORDER, ROUTE, TRACKS } from '../src/core/constants';
import type { Bus, SaveStore } from '../src/core/contracts';
import { createBus } from '../src/core/events';
import type { FlightResult, FlightSummary, RegionId } from '../src/core/types';
import { ACH, ACHIEVEMENTS } from '../src/data/achievements';
import { MISSIONS } from '../src/data/missions';
import { startAchievements } from '../src/platform/achievements';
import { createPlatform } from '../src/platform/toki';
import { createSaveStore, freshSave } from '../src/save/save';
import { createEconomy, createShop } from '../src/sim/economy';

class MemoryStorage {
  map = new Map<string, string>();
  getItem(k: string) { return this.map.get(k) ?? null; }
  setItem(k: string, v: string) { this.map.set(k, v); }
  removeItem(k: string) { this.map.delete(k); }
}

let storage: MemoryStorage;
beforeEach(() => {
  storage = new MemoryStorage();
  Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true, writable: true });
});
afterEach(() => { delete (globalThis as { localStorage?: unknown }).localStorage; });

interface Harness {
  bus: Bus;
  store: SaveStore;
  /** Ids the platform received, in order. */
  sent: string[];
  events: string[];
  /** `achievement` events on the bus. */
  fired: string[];
}

/** Starts the game's parts on the shared storage, like a page load. */
function boot(): Harness {
  const bus = createBus();
  const store = createSaveStore(bus);
  const h: Harness = { bus, store, sent: [], events: [], fired: [] };
  bus.on('achievement', ({ id }) => h.fired.push(id));
  startAchievements({
    bus, store,
    platform: { inToki: true, score() {}, achievement: (id) => h.sent.push(id), event: (n) => h.events.push(n) },
  });
  return h;
}

function span(id: RegionId, lap = 0) {
  const r = ROUTE.find((x) => x.id === id)!;
  return { id, index: REGION_ORDER.indexOf(id), start: r.start, end: r.end, lap };
}

function summary(over: Partial<FlightSummary> = {}): FlightSummary {
  return {
    seed: 1, body: 'tincan', distance: 300, duration: 10, coinsCollected: 0, fuelCans: 0, rings: 0, bestChain: 0,
    skips: 0, maxHeight: 50, maxSpeed: 60, perfects: 0, regions: ['meadows'], farthestIndex: 0, reachedHigh: false,
    endReason: 'stopped', waterSkips: 0, endRegion: 'meadows', endSurface: 'land', boosted: true, gate: false, spaceDistance: 0, cleanSpace: 0, station: false, satellites: 0, rocks: 0, parts: [], ...over,
  };
}

/** What the session does at the end of a flight: save first, then announce. */
function endFlight(h: Harness, over: Partial<FlightSummary> = {}): void {
  const s = summary(over);
  const before = h.store.get();
  const result: FlightResult = {
    summary: s, payout: { collected: 0, distance: 0, perfect: 0, best: 0, regions: [], missions: [], areas: [], station: 0, total: 0 },
    newBest: s.distance > before.best, previousBest: before.best, firstDock: s.endReason === 'docked' && !before.docked, firstStation: false,
  };
  h.store.update((d) => {
    d.best = Math.max(d.best, s.distance);
    d.farthest = Math.max(d.farthest, s.farthestIndex);
    d.docked = d.docked || s.endReason === 'docked';
    d.stats.flights += 1;
    d.stats.perfectStreak = s.perfects === 2 ? d.stats.perfectStreak + 1 : 0;
  });
  if (s.endReason === 'docked') h.bus.emit('docked', { first: result.firstDock });
  h.bus.emit('flight:end', result);
}

const fire = (h: Harness, perfects: number): void =>
  h.bus.emit('launch:fire', { power: 1, angle: 0.6, speed: 80, perfects });
const pickup = (h: Harness, coins: number, chain = 0): void =>
  h.bus.emit('pickup', { kind: chain ? 'ring' : 'coin', x: 0, y: 0, coins, worth: coins, fuel: 0, speed: 0, chain });

interface Case {
  id: string;
  /** Steps that come close but must not earn it. */
  almost?: (h: Harness) => void;
  /** The step that earns it (the achievement must fire during this step). */
  earn: (h: Harness) => void;
}

const regionCase = (region: RegionId, id: string): Case => ({
  id,
  almost: (h) => {
    fire(h, 0);
    // The same region in Beyond (lap 1) does not count, nor does the region before.
    const prev = REGION_ORDER[REGION_ORDER.indexOf(region) - 1]!;
    if (prev !== 'meadows') h.bus.emit('region', { span: span(prev), first: false });
  },
  earn: (h) => h.bus.emit('region', { span: span(region), first: true }),
});

const CASES: Case[] = [
  regionCase('coast', ACH.coast),
  regionCase('desert', ACH.desert),
  regionCase('mountains', ACH.mountains),
  regionCase('city', ACH.city),
  {
    id: ACH.docked,
    almost: (h) => endFlight(h, { distance: 9990, farthestIndex: 5, regions: ['meadows', 'spaceport'] }),
    earn: (h) => endFlight(h, { distance: 10000, farthestIndex: 5, endReason: 'docked' }),
  },
  {
    id: ACH.firstPurchase,
    almost: (h) => { createShop(h.store, createEconomy(), h.bus).buyUpgrade('engine'); },
    earn: (h) => {
      h.store.update((d) => { d.coins = 100; });
      expect(createShop(h.store, createEconomy(), h.bus).buyUpgrade('magnet')).toBe(true);
    },
  },
  {
    id: ACH.perfectLaunch,
    almost: (h) => { fire(h, 1); endFlight(h, { perfects: 1 }); },
    earn: (h) => fire(h, 2),
  },
  {
    id: ACH.perfectStreak,
    almost: (h) => {
      fire(h, 2); endFlight(h, { perfects: 2 });
      fire(h, 1); endFlight(h, { perfects: 1 });
      fire(h, 2); endFlight(h, { perfects: 2 });
      fire(h, 2); endFlight(h, { perfects: 2 });
    },
    earn: (h) => fire(h, 2),
  },
  {
    id: ACH.chain5,
    almost: (h) => { fire(h, 0); for (let c = 1; c <= 4; c++) pickup(h, 1, c); },
    earn: (h) => pickup(h, 1, 5),
  },
  {
    id: ACH.chain10,
    almost: (h) => { fire(h, 0); for (let c = 1; c <= 9; c++) pickup(h, 1, c); },
    earn: (h) => pickup(h, 1, 10),
  },
  {
    id: ACH.coins100,
    almost: (h) => {
      fire(h, 0); for (let i = 0; i < 60; i++) pickup(h, 1); endFlight(h, { coinsCollected: 60 });
      fire(h, 0); for (let i = 0; i < 49; i++) pickup(h, 2);
    },
    earn: (h) => pickup(h, 2),
  },
  {
    id: ACH.skips5,
    almost: (h) => { fire(h, 0); for (let c = 1; c <= 4; c++) h.bus.emit('skip', { x: 0, y: 0, speed: 30, surface: 'water', count: c }); },
    earn: (h) => h.bus.emit('skip', { x: 0, y: 0, speed: 30, surface: 'water', count: 5 }),
  },
  {
    id: ACH.high,
    almost: (h) => { fire(h, 0); h.bus.emit('layer', { from: 'low', to: 'mid' }); },
    earn: (h) => h.bus.emit('layer', { from: 'mid', to: 'high' }),
  },
  {
    id: ACH.trackMax,
    almost: (h) => h.store.update((d) => { for (const t of TRACKS) d.levels[t] = MAX_LEVEL - 1; d.coins = 1e6; }),
    earn: (h) => { createShop(h.store, createEconomy(), h.bus).buyUpgrade('tank'); },
  },
  {
    id: ACH.allTracksMax,
    almost: (h) => h.store.update((d) => { for (const t of TRACKS) d.levels[t] = MAX_LEVEL; d.levels.value = MAX_LEVEL - 1; d.coins = 1e6; }),
    earn: (h) => { createShop(h.store, createEconomy(), h.bus).buyUpgrade('value'); },
  },
  {
    id: ACH.allRockets,
    almost: (h) => h.store.update((d) => { d.bodies = ['tincan', 'kite', 'dart', 'pebble']; d.body = 'tincan'; d.farthest = 4; d.coins = 1e6; }),
    earn: (h) => {
      createShop(h.store, createEconomy(), h.bus).buyBody('anvil');
      expect(h.store.get().bodies).toContain('anvil');
    },
  },
  {
    id: ACH.far20,
    almost: (h) => endFlight(h, { distance: 19999 }),
    earn: (h) => endFlight(h, { distance: 20000 }),
  },
  {
    id: ACH.far30,
    almost: (h) => endFlight(h, { distance: 29999 }),
    earn: (h) => endFlight(h, { distance: 30400 }),
  },
  // 2.0
  {
    id: ACH.firstMission,
    almost: (h) => endFlight(h, { distance: 100 }),
    earn: (h) => h.bus.emit('mission', { id: 'meadows-dist' }),
  },
  {
    id: ACH.areaDone,
    almost: (h) => h.store.update((d) => { d.missions = ['meadows-dist', 'meadows-coins', 'meadows-perfect', 'coast-skips']; }),
    earn: (h) => h.store.update((d) => { if (!d.missions.includes('meadows-height')) d.missions.push('meadows-height'); }),
  },
  {
    id: ACH.allMissions,
    almost: (h) => h.store.update((d) => { d.missions = MISSIONS.slice(1).map((m) => m.id); }),
    earn: (h) => h.store.update((d) => { d.missions = MISSIONS.map((m) => m.id); }),
  },
  {
    id: ACH.firstPart,
    almost: (h) => { createShop(h.store, createEconomy(), h.bus).buyPart('booster'); },
    earn: (h) => {
      h.store.update((d) => { d.coins = 1e5; });
      const part = PARTS.find((p) => !h.store.get().parts.includes(p) && p !== 'shield' && p !== 'solar')!;
      h.store.update((d) => { d.farthest = 5; });
      expect(createShop(h.store, createEconomy(), h.bus).buyPart(part)).toBe(true);
    },
  },
  {
    id: ACH.allParts,
    almost: (h) => h.store.update((d) => { d.parts = PARTS.slice(0, -1); }),
    earn: (h) => h.store.update((d) => { d.parts = [...PARTS]; }),
  },
  {
    id: ACH.gate,
    almost: (h) => endFlight(h, { distance: 9600, farthestIndex: 5 }),
    earn: (h) => h.bus.emit('gate', { x: 9500, y: 230 }),
  },
  {
    id: ACH.space,
    almost: (h) => h.bus.emit('space', { on: false }),
    earn: (h) => h.bus.emit('space', { on: true }),
  },
  {
    id: ACH.sats5,
    almost: (h) => { for (let n = 1; n <= 4; n++) h.bus.emit('satellite', { x: 0, y: 0, n, coins: 25 }); },
    earn: (h) => h.bus.emit('satellite', { x: 0, y: 0, n: 5, coins: 25 }),
  },
  {
    id: ACH.rockDodger,
    almost: (h) => endFlight(h, { cleanSpace: 4999, spaceDistance: 6000 }),
    earn: (h) => endFlight(h, { cleanSpace: 5000, spaceDistance: 6000 }),
  },
  {
    id: ACH.station,
    almost: (h) => endFlight(h, { distance: 16900, gate: true }),
    earn: (h) => endFlight(h, { distance: 17000, gate: true, endReason: 'station' }),
  },
  {
    id: ACH.fleet,
    almost: (h) => h.store.update((d) => { d.bodies = BODIES.filter((b) => b !== 'shuttle'); d.body = 'tincan'; d.farthest = 5; d.docked = true; d.orbit = true; d.coins = 1e6; }),
    earn: (h) => {
      createShop(h.store, createEconomy(), h.bus).buyBody('shuttle');
      expect(h.store.get().bodies).toContain('shuttle');
    },
  },
  {
    id: ACH.far50,
    almost: (h) => endFlight(h, { distance: 49999 }),
    earn: (h) => endFlight(h, { distance: 50000 }),
  },
];

describe('achievements', () => {
  it('has a test case for each of the 30', () => {
    expect(ACHIEVEMENTS).toHaveLength(30);
    expect(CASES.map((c) => c.id).sort()).toEqual(ACHIEVEMENTS.map((a) => a.id).sort());
  });

  for (const c of CASES) {
    it(`${c.id}: fires at the right moment, once, and survives a reload`, () => {
      const h = boot();
      c.almost?.(h);
      expect(h.fired).not.toContain(c.id);
      expect(h.sent).not.toContain(c.id);
      c.earn(h);
      expect(h.fired.filter((x) => x === c.id)).toHaveLength(1);
      expect(h.sent.filter((x) => x === c.id)).toHaveLength(1);
      expect(h.store.get().achievements).toContain(c.id);
      // Earning it again does nothing.
      c.earn(h);
      expect(h.fired.filter((x) => x === c.id)).toHaveLength(1);
      // Reload: re-sent to the platform, never announced again.
      const again = boot();
      expect(again.sent).toContain(c.id);
      expect(again.fired).not.toContain(c.id);
      c.almost?.(again);
      c.earn(again);
      expect(again.fired).not.toContain(c.id);
      expect(again.store.get().achievements.filter((x) => x === c.id)).toHaveLength(1);
    });
  }

  it('re-sends every earned id on start, and nothing new for a fresh save', () => {
    const h = boot();
    expect(h.sent).toEqual([]);
    expect(h.fired).toEqual([]);
    h.store.update((d) => { d.achievements = [ACH.coast, ACH.skips5]; d.farthest = 1; });
    const again = boot();
    expect(again.sent).toEqual([ACH.coast, ACH.skips5]);
    expect(again.fired).toEqual([]);
  });

  it('catches up on achievements an older save already qualifies for', () => {
    storage.setItem('upshot.save.v1', JSON.stringify({ ...freshSave(), farthest: 2, bodies: [...BODIES] }));
    const h = boot();
    expect(h.fired.sort()).toEqual([ACH.allRockets, ACH.fleet, ACH.coast, ACH.desert].sort());
  });

  it('a progress reset lets them be earned again', () => {
    const h = boot();
    fire(h, 2);
    expect(h.fired).toEqual([ACH.perfectLaunch]);
    h.store.reset();
    expect(h.store.get().achievements).toEqual([]);
    fire(h, 2);
    expect(h.fired).toEqual([ACH.perfectLaunch, ACH.perfectLaunch]);
  });

  it('sends stats events: game-start, launch, flight, region-<id> the first time, docked', () => {
    const h = boot();
    fire(h, 0);
    h.bus.emit('region', { span: span('coast'), first: true });
    h.bus.emit('region', { span: span('coast', 1), first: false });
    endFlight(h, { regions: ['meadows', 'coast'], farthestIndex: 1, distance: 1500 });
    fire(h, 0);
    h.bus.emit('region', { span: span('coast'), first: false });
    h.bus.emit('region', { span: span('spaceport'), first: true });
    endFlight(h, { endReason: 'docked', distance: 10000, farthestIndex: 5 });
    expect(h.events).toEqual(['game-start', 'launch', 'region-coast', 'flight', 'region-spaceport', 'docked', 'flight']);
  });

  it('keeps to at most 20 stats moment names, each from the README list', () => {
    const h = boot();
    fire(h, 2);
    h.bus.emit('boost', { on: true });
    h.bus.emit('skip', { x: 0, y: 0, speed: 30, surface: 'water', count: 1 });
    h.bus.emit('mission', { id: 'meadows-dist' });
    h.bus.emit('gate', { x: 9500, y: 230 });
    h.bus.emit('space', { on: true });
    h.bus.emit('station', { first: true });
    h.store.update((d) => { d.coins = 1e6; d.farthest = 5; });
    const shop = createShop(h.store, createEconomy(), h.bus);
    shop.buyPart('booster');
    shop.buyBody('kite');
    for (const r of REGION_ORDER.slice(1)) h.bus.emit('region', { span: span(r), first: true });
    const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
    const names = new Set(h.events);
    expect(names.size).toBeLessThanOrEqual(20);
    for (const n of names) expect(readme).toContain(`\`${n}\``);
    // Each name once per visit.
    expect(h.events.length).toBe(names.size);
  });
});

describe('platform', () => {
  afterEach(() => { delete (globalThis as { toki?: unknown }).toki; });

  it('does nothing outside Toki', () => {
    const p = createPlatform();
    expect(() => { p.score(100); p.achievement('reach-coast'); p.event('flight'); }).not.toThrow();
  });

  it('passes calls to window.toki and swallows its errors', () => {
    const calls: string[] = [];
    (globalThis as { toki?: unknown }).toki = {
      score: (n: number) => calls.push(`score ${n}`),
      achievement: (id: string) => calls.push(`ach ${id}`),
      event: () => { throw new Error('boom'); },
    };
    const p = createPlatform();
    p.score(1234.9);
    p.score(NaN);
    p.achievement('reach-coast');
    p.achievement('not valid!');
    expect(() => p.event('flight')).not.toThrow();
    expect(calls).toEqual(['score 1234', 'ach reach-coast']);
  });
});

describe('toki.json', () => {
  const toki = JSON.parse(readFileSync(new URL('../toki.json', import.meta.url), 'utf8')) as {
    achievements: Record<string, string>[];
  };
  const graphemes = (s: string): number => [...new Intl.Segmenter('en', { granularity: 'grapheme' }).segment(s)].length;

  it('lists exactly the achievements of the game', () => {
    expect(toki.achievements).toEqual(
      ACHIEVEMENTS.map((a) => ({ id: a.id, name: a.name, name_de: a.name_de, description: a.description, description_de: a.description_de, icon: a.icon })),
    );
  });

  it('keeps Toki’s limits and the house rules for texts', () => {
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length);
    expect(ACHIEVEMENTS.length).toBeLessThanOrEqual(30);
    for (const a of ACHIEVEMENTS) {
      expect(a.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(a.id.length).toBeLessThanOrEqual(32);
      for (const name of [a.name, a.name_de]) {
        expect(name.length).toBeGreaterThan(0);
        expect(name.length).toBeLessThanOrEqual(40);
      }
      for (const d of [a.description, a.description_de]) {
        expect(d.length).toBeGreaterThan(0);
        expect(d.length).toBeLessThanOrEqual(120);
        expect(d).not.toMatch(/[\r\n]/);
      }
      expect(graphemes(a.icon)).toBe(1);
      expect(a.icon).toMatch(/\p{Extended_Pictographic}/u);
      for (const de of [a.name_de, a.description_de]) {
        expect(de).not.toContain('ß');
        expect(de).not.toMatch(/["”]/);
        expect(de.split('„').length).toBe(de.split('“').length);
      }
    }
  });
});
