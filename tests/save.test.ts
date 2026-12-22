import { afterEach, describe, expect, it } from 'vitest';
import { BODIES, MAX_LEVEL, SAVE_KEY, TRACKS } from '../src/core/constants';
import { createBus } from '../src/core/events';
import type { SaveData } from '../src/core/types';
import { cleanSave, createSaveStore, freshSave, MAX_LIST } from '../src/save/save';

class MemoryStorage {
  map = new Map<string, string>();
  failWrites = false;
  get length() { return this.map.size; }
  clear() { this.map.clear(); }
  key(i: number) { return [...this.map.keys()][i] ?? null; }
  getItem(k: string) { return this.map.get(k) ?? null; }
  setItem(k: string, v: string) {
    if (this.failWrites) throw new Error('QuotaExceededError');
    this.map.set(k, String(v));
  }
  removeItem(k: string) { this.map.delete(k); }
}

const g = globalThis as { localStorage?: unknown };
function useStorage(s: unknown): void {
  Object.defineProperty(globalThis, 'localStorage', { value: s, configurable: true, writable: true });
}
afterEach(() => { delete g.localStorage; });

/** Checks every rule a save must keep. */
function expectValid(s: SaveData): void {
  expect(s.v).toBe(2);
  expect(Number.isFinite(s.coins) && s.coins >= 0 && Number.isInteger(s.coins)).toBe(true);
  for (const t of TRACKS) expect(Number.isInteger(s.levels[t]) && s.levels[t] >= 0 && s.levels[t] <= MAX_LEVEL).toBe(true);
  expect(Object.keys(s.levels).sort()).toEqual([...TRACKS].sort());
  expect(s.bodies).toContain('tincan');
  for (const b of s.bodies) expect(BODIES).toContain(b);
  expect(new Set(s.bodies).size).toBe(s.bodies.length);
  expect(s.bodies).toContain(s.body);
  expect(Number.isFinite(s.best) && s.best >= 0).toBe(true);
  expect(Number.isInteger(s.farthest) && s.farthest >= 0 && s.farthest <= 5).toBe(true);
  expect(typeof s.docked).toBe('boolean');
  for (const list of [s.achievements, s.hints]) {
    expect(Array.isArray(list)).toBe(true);
    expect(list.length).toBeLessThanOrEqual(MAX_LIST);
    expect(new Set(list).size).toBe(list.length);
    for (const x of list) expect(typeof x).toBe('string');
  }
  expect(s.settings.music).toBeGreaterThanOrEqual(0); expect(s.settings.music).toBeLessThanOrEqual(1);
  expect(s.settings.sfx).toBeGreaterThanOrEqual(0); expect(s.settings.sfx).toBeLessThanOrEqual(1);
  expect(['auto', 'low', 'medium', 'high']).toContain(s.settings.quality);
  expect(typeof s.settings.reduceMotion).toBe('boolean');
  for (const v of Object.values(s.stats)) expect(Number.isFinite(v) && v >= 0).toBe(true);
  expect(Object.keys(s).sort()).toEqual(Object.keys(freshSave()).sort());
}

describe('save', () => {
  it('survives a reload', () => {
    const storage = new MemoryStorage();
    useStorage(storage);
    const bus = createBus();
    let saves = 0;
    bus.on('save', () => saves++);
    const a = createSaveStore(bus);
    expect(a.get()).toEqual(freshSave());
    a.update((d) => {
      d.coins = 321; d.levels.engine = 4; d.bodies.push('kite'); d.body = 'kite'; d.best = 2345.5;
      d.farthest = 2; d.achievements.push('reach-coast'); d.hints.push('tilt'); d.settings.music = 0.2;
      d.stats.flights = 7;
    });
    expect(saves).toBe(1);
    expect(storage.getItem(SAVE_KEY)).toBeTruthy();
    const b = createSaveStore(createBus());
    expect(b.get()).toEqual(a.get());
    expectValid(b.get());
  });

  it('reset keeps the settings', () => {
    useStorage(new MemoryStorage());
    const store = createSaveStore(createBus());
    store.update((d) => { d.coins = 50; d.settings.sfx = 0.1; d.settings.quality = 'low'; });
    store.reset();
    expect(store.get().coins).toBe(0);
    expect(store.get().settings).toEqual({ ...freshSave().settings, sfx: 0.1, quality: 'low' });
    expect(createSaveStore(createBus()).get().settings.sfx).toBe(0.1);
  });

  it('works without storage at all', () => {
    delete g.localStorage;
    const store = createSaveStore(createBus());
    expect(store.get()).toEqual(freshSave());
    store.update((d) => { d.coins = 5; });
    expect(store.get().coins).toBe(5);
  });

  it('works when touching storage throws (private mode)', () => {
    Object.defineProperty(globalThis, 'localStorage', { get() { throw new Error('SecurityError'); }, configurable: true });
    const store = createSaveStore(createBus());
    expect(() => store.update((d) => { d.coins = 5; })).not.toThrow();
    expect(store.get().coins).toBe(5);
  });

  it('keeps playing when writes throw', () => {
    const storage = new MemoryStorage();
    useStorage(storage);
    const bus = createBus();
    let saves = 0;
    bus.on('save', () => saves++);
    const store = createSaveStore(bus);
    storage.failWrites = true;
    expect(() => store.update((d) => { d.coins = 9; })).not.toThrow();
    expect(() => store.reset()).not.toThrow();
    expect(saves).toBe(2);
  });

  it('broken JSON and wrong top-level types start fresh', () => {
    for (const raw of ['{not json', '', 'null', '42', '"text"', '[1,2]', 'true']) {
      const storage = new MemoryStorage();
      storage.setItem(SAVE_KEY, raw);
      useStorage(storage);
      const s = createSaveStore(createBus()).get();
      expect(s).toEqual(freshSave());
    }
  });

  it('cleans garbage field by field and keeps what is good', () => {
    const s = cleanSave({
      v: 1, coins: -50, best: 'far', farthest: 99, docked: 'yes',
      levels: { catapult: 15, engine: -2, tank: 3.7, wings: 'x', fins: null, hull: Infinity, magnet: NaN, value: 4, rocket: 9 },
      bodies: ['kite', 'kite', 'ufo', 7, 'anvil'], body: 'ufo',
      achievements: ['a', 'a', 5, '', 'b', 'x'.repeat(500)], hints: 'tilt',
      settings: { music: 3, sfx: -1, quality: 'ultra', reduceMotion: 1 },
      stats: { flights: -1, totalDistance: 1e300, totalCoins: 'many' },
      extra: { anything: true },
    });
    expectValid(s);
    expect(s.coins).toBe(0);
    expect(s.levels).toEqual({ catapult: 10, engine: 0, tank: 3, wings: 0, fins: 0, hull: 0, magnet: 0, value: 4 });
    expect(s.bodies).toEqual(['tincan', 'kite', 'anvil']);
    expect(s.body).toBe('tincan');
    expect(s.farthest).toBe(5);
    expect(s.docked).toBe(false);
    expect(s.achievements).toEqual(['a', 'b']);
    expect(s.hints).toEqual([]);
    expect(s.settings).toEqual({ music: 1, sfx: 0, quality: 'auto', reduceMotion: false, vibrate: true, saver: false, language: 'auto' });
    expect('extra' in s).toBe(false);
  });

  it('caps long lists and keeps a body that is owned', () => {
    const many = Array.from({ length: 500 }, (_, i) => `id-${i}`);
    const s = cleanSave({ v: 1, achievements: many, hints: [...many, ...many], bodies: ['pebble'], body: 'pebble', docked: true, farthest: 1 });
    expectValid(s);
    expect(s.achievements).toHaveLength(MAX_LIST);
    expect(s.bodies).toEqual(['tincan', 'pebble']);
    expect(s.body).toBe('pebble');
    expect(s.farthest).toBe(5);
  });

  it('survives random garbage', () => {
    let seed = 3;
    const rnd = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const junk = (depth: number): unknown => {
      const r = rnd();
      if (depth > 2 || r < 0.2) return [NaN, -1, 1e99, 'x', null, true, 3.3, undefined][Math.floor(rnd() * 8)];
      if (r < 0.5) return Array.from({ length: Math.floor(rnd() * 5) }, () => junk(depth + 1));
      const keys = [...Object.keys(freshSave()), 'music', 'sfx', 'catapult', 'engine', 'flights', 'zzz'];
      return Object.fromEntries(keys.filter(() => rnd() < 0.6).map((k) => [k, junk(depth + 1)]));
    };
    for (let i = 0; i < 500; i++) expectValid(cleanSave(junk(0)));
  });

  it('loads a save without a version and one from a future version', () => {
    const old = cleanSave({ coins: 40, levels: { engine: 2 } });
    expect(old.coins).toBe(40);
    expect(old.levels.engine).toBe(2);
    expect(old.v).toBe(2);
    const storage = new MemoryStorage();
    storage.setItem(SAVE_KEY, JSON.stringify({ ...freshSave(), v: 7, coins: 900, levels: { ...freshSave().levels, wings: 6 }, newThing: [1, 2] }));
    useStorage(storage);
    const store = createSaveStore(createBus());
    expectValid(store.get());
    expect(store.get().coins).toBe(900);
    expect(store.get().levels.wings).toBe(6);
  });
  it('keeps the battery saver with the other settings; older saves start without it', () => {
    expect(freshSave().settings.saver).toBe(false);
    const old = cleanSave({ v: 2, settings: { music: 0.2, sfx: 0.5, quality: 'high', reduceMotion: false, language: 'de' } });
    expect(old.settings).toEqual({ music: 0.2, sfx: 0.5, quality: 'high', reduceMotion: false, vibrate: true, saver: false, language: 'de' });
    expect(cleanSave({ v: 2, settings: { saver: 'yes' } }).settings.saver).toBe(false);
    const storage = new MemoryStorage();
    useStorage(storage);
    const store = createSaveStore(createBus());
    store.update((d) => { d.settings.saver = true; });
    expect(createSaveStore(createBus()).get().settings.saver).toBe(true);
    // The player's own graphics choice is kept while the saver is on.
    expect(createSaveStore(createBus()).get().settings.quality).toBe('auto');
    store.reset();
    expect(createSaveStore(createBus()).get().settings.saver).toBe(true);
  });
});
