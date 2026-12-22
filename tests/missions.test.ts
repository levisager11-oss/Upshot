// 2.0: mission lists per area, their rewards, and the save's move to version 2.
import { describe, expect, it } from 'vitest';
import { AREAS } from '../src/core/constants';
import type { FlightSummary, SaveData } from '../src/core/types';
import { AREA_BONUS, MISSIONS } from '../src/data/missions';
import { cleanSave, freshSave } from '../src/save/save';
import { createEconomy } from '../src/sim/economy';
import { areaOpen, currentMissions, missionsOf } from '../src/sim/missions';
import { missionText } from '../src/strings/missions';

const eco = createEconomy();

function summary(over: Partial<FlightSummary> = {}): FlightSummary {
  return {
    seed: 1, body: 'tincan', distance: 150, duration: 10, coinsCollected: 5, fuelCans: 0, rings: 0, bestChain: 0, skips: 0,
    maxHeight: 40, maxSpeed: 50, perfects: 0, regions: ['meadows'], farthestIndex: 0, reachedHigh: false, endReason: 'stopped',
    waterSkips: 0, endRegion: 'meadows', endSurface: 'land', boosted: true, gate: false, spaceDistance: 0, cleanSpace: 0,
    station: false, satellites: 0, rocks: 0, parts: [], ...over,
  };
}

describe('mission data', () => {
  it('has four missions per area, unique ids, a text for each, rewards growing area by area', () => {
    expect(new Set(MISSIONS.map((m) => m.id)).size).toBe(MISSIONS.length);
    for (const a of AREAS) expect(MISSIONS.filter((m) => m.area === a)).toHaveLength(4);
    for (const m of MISSIONS) expect(missionText(m).length).toBeGreaterThan(5);
    const avg = AREAS.map((a) => MISSIONS.filter((m) => m.area === a).reduce((s, m) => s + m.coins, 0));
    for (let i = 1; i < avg.length; i++) expect(avg[i]).toBeGreaterThan(avg[i - 1]!);
    for (let i = 1; i < AREAS.length; i++) expect(AREA_BONUS[AREAS[i]!]).toBeGreaterThan(AREA_BONUS[AREAS[i - 1]!]);
  });

  it('opens the Meadows from the start, regions when reached, Orbit with the docking', () => {
    expect(areaOpen('meadows', 0, false)).toBe(true);
    expect(areaOpen('coast', 0, false)).toBe(false);
    expect(areaOpen('coast', 1, false)).toBe(true);
    expect(areaOpen('orbit', 5, false)).toBe(false);
    expect(areaOpen('orbit', 5, true)).toBe(true);
  });

  it('shows the first unfinished missions of the open areas', () => {
    const s = freshSave();
    expect(currentMissions(s).map((m) => m.id)).toEqual(['meadows-dist', 'meadows-coins', 'meadows-perfect']);
    s.missions = ['meadows-dist', 'meadows-coins', 'meadows-perfect', 'meadows-height'];
    expect(currentMissions(s)).toEqual([]);
    s.farthest = 1;
    expect(currentMissions(s).map((m) => m.area)).toEqual(['coast', 'coast', 'coast']);
  });
});

describe('finishing missions', () => {
  it('a first flight of 350 m finishes "Fly 300 m"; done ones never pay twice', () => {
    const before = freshSave();
    const p = eco.payout(summary({ distance: 350 }), before);
    expect(p.missions).toEqual([{ id: 'meadows-dist', coins: 40 }]);
    before.missions = ['meadows-dist'];
    expect(eco.payout(summary({ distance: 350 }), before).missions).toEqual([]);
  });

  it('missions of an area reached on this very flight count already', () => {
    const done = missionsOf(summary({ distance: 1500, farthestIndex: 1, endRegion: 'coast', endSurface: 'water', regions: ['meadows', 'coast'] }), freshSave());
    expect(done.missions.map((m) => m.id)).toContain('coast-land');
  });

  it('a landing counts only when the flight ends there; a glide only without the engine', () => {
    const s = { ...freshSave(), farthest: 2 };
    expect(missionsOf(summary({ distance: 3500, endRegion: 'desert' }), s).missions.map((m) => m.id)).toContain('desert-land');
    expect(missionsOf(summary({ distance: 1600, boosted: true }), s).missions.map((m) => m.id)).not.toContain('desert-glide');
    expect(missionsOf(summary({ distance: 1600, boosted: false }), s).missions.map((m) => m.id)).toContain('desert-glide');
  });

  it('the last mission of an area pays its bonus', () => {
    const before: SaveData = { ...freshSave(), missions: ['meadows-dist', 'meadows-coins', 'meadows-perfect'] };
    const p = eco.payout(summary({ maxHeight: 200 }), before);
    expect(p.missions.map((m) => m.id)).toEqual(['meadows-height']);
    expect(p.areas).toEqual([{ area: 'meadows', coins: AREA_BONUS.meadows }]);
    expect(p.total).toBe(p.collected + p.distance + p.perfect + p.best + 50 + AREA_BONUS.meadows);
  });

  it('orbit missions only once docked', () => {
    const s = { ...freshSave(), farthest: 5 };
    const flight = summary({ distance: 12000, gate: true, spaceDistance: 2500, satellites: 3 });
    expect(missionsOf(flight, s).missions.filter((m) => m.area === 'orbit')).toEqual([]);
    expect(missionsOf(flight, { ...s, docked: true }).missions.map((m) => m.id)).toEqual(expect.arrayContaining(['orbit-gate', 'orbit-space', 'orbit-sats']));
  });
});

describe('save version 2', () => {
  it('a 1.0 save keeps everything and gets credit for what it clearly did', () => {
    const old = {
      v: 1, coins: 5000, best: 10000, farthest: 5, docked: true, bodies: ['tincan', 'kite'], body: 'kite',
      levels: { catapult: 5, engine: 4, tank: 3, wings: 2, fins: 1, hull: 0, magnet: 6, value: 7 },
      achievements: ['reach-coast'], hints: ['tilt'], settings: { music: 0.3, sfx: 0.4, quality: 'low', reduceMotion: true },
      stats: { flights: 40, totalDistance: 123456, totalCoins: 99999, perfectStreak: 1 },
    };
    const s = cleanSave(old);
    expect(s.v).toBe(2);
    expect(s.coins).toBe(5000);
    expect(s.body).toBe('kite');
    expect(s.levels.value).toBe(7);
    expect(s.settings).toEqual({ music: 0.3, sfx: 0.4, quality: 'low', reduceMotion: true, vibrate: true, saver: false, language: 'auto' });
    expect(s.parts).toEqual([]);
    expect(s.fitted).toEqual([]);
    expect(s.orbit).toBe(false);
    expect(s.missions).toEqual(expect.arrayContaining(['meadows-dist', 'meadows-height', 'spaceport-dist', 'spaceport-dock']));
  });

  it('cleans parts, fitted parts and missions', () => {
    const s = cleanSave({ ...freshSave(), parts: ['chute', 'chute', 'laser', 'booster'], fitted: ['laser', 'booster', 'floats', 'chute'], missions: ['meadows-dist', 'nope', 'meadows-dist'], orbit: true, station: true, docked: false });
    expect(s.parts).toEqual(['booster', 'chute']);
    expect(s.fitted).toEqual(['booster', 'chute']);
    expect(s.missions).toEqual(['meadows-dist']);
    // Orbit and the station need the docking first.
    expect(s.orbit).toBe(false);
    expect(s.station).toBe(false);
  });
});
