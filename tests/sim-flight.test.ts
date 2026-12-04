import { describe, expect, it } from 'vitest';
import { CEILING, LAYER_HIGH, SIM_DT } from '../src/core/constants';
import type { Terrain } from '../src/core/contracts';
import { createRng } from '../src/core/math';
import type { FlightInput, FlightState, Levels, RocketStats, SimEvent } from '../src/core/types';
import { FREE_ALPHA, MAX_SPEED } from '../src/data/tuning';
import { datan, datan2, dcos, dpow, dsin } from '../src/sim/contact';
import { createEconomy } from '../src/sim/economy';
import { airDensity, createFlightSim, enginePowerAt } from '../src/sim/flight';

const eco = createEconomy();
const levels = (n: number): Levels => ({ catapult: n, engine: n, tank: n, wings: n, fins: n, hull: n, magnet: n, value: n });
const STARTER = eco.statsFor('tincan', levels(0));
const TOP = eco.statsFor('tincan', levels(10));
const NONE: FlightInput = { tilt: 0, boost: false, aim: null };

const flat = (surface: 'land' | 'water' = 'land'): Terrain => ({ groundHeight: () => 0, surfaceAt: () => surface });
/** Rolling land with lakes where it dips to sea level. */
const hills: Terrain = {
  groundHeight: (x) => Math.max(0, 22 * Math.sin(x / 160)),
  surfaceAt: (x) => (22 * Math.sin(x / 160) <= 0 ? 'water' : 'land'),
};

function sim(stats: RocketStats, o: { speed: number; angle: number; y?: number; x?: number; terrain?: Terrain }) {
  return createFlightSim({
    stats,
    terrain: o.terrain ?? flat(),
    launch: { power: 1, angle: o.angle, speed: o.speed, perfectPower: false, perfectAngle: false },
    startX: o.x ?? 0,
    startY: o.y ?? 10,
  });
}

/** Flies until the flight ends (or `max` seconds), with input from `pilot`; returns all events. */
function fly(f: ReturnType<typeof sim>, pilot: (s: FlightState) => FlightInput = () => NONE, max = 600): SimEvent[] {
  const events: SimEvent[] = [];
  for (let i = 0; i < max * 60 && !f.state.ended; i++) {
    f.step(SIM_DT, pilot(f.state));
    events.push(...f.drainEvents());
  }
  return events;
}

describe('deterministic maths', () => {
  it('matches Math closely', () => {
    for (let x = -20; x <= 20; x += 0.0137) {
      expect(Math.abs(dsin(x) - Math.sin(x))).toBeLessThan(1e-8);
      expect(Math.abs(dcos(x) - Math.cos(x))).toBeLessThan(1e-8);
      expect(Math.abs(datan(x) - Math.atan(x))).toBeLessThan(1e-9);
      expect(Math.abs(datan2(x, 1.3 - x) - Math.atan2(x, 1.3 - x))).toBeLessThan(1e-9);
    }
    for (const [b, e] of [[0.3, 0.75], [2.5, 1.4], [0.12, 0.75], [1, 0.3]] as const) {
      expect(dpow(b, e) / Math.pow(b, e)).toBeCloseTo(1, 3);
    }
  });
});

describe('flight', () => {
  it('glides clearly farther with the nose a little above the path than a throw without lift', () => {
    for (const stats of [STARTER, TOP]) {
      const launch = { speed: stats.launchSpeed * 1.1, angle: (40 * Math.PI) / 180 };
      const ballistic = sim({ ...stats, lift: 0 }, launch);
      fly(ballistic);
      const glider = sim(stats, launch);
      fly(glider, (s) => {
        const path = Math.atan2(s.vy, s.vx);
        return { tilt: 0, boost: false, aim: s.vy < 0 ? path + 0.15 : path };
      });
      expect(glider.state.ended && ballistic.state.ended).toBe(true);
      // The starter is too slow to hold itself up, so its wings help a little; a built-up rocket glides far.
      expect(glider.state.x).toBeGreaterThan(ballistic.state.x * (stats === STARTER ? 1.08 : 1.5));
      expect(glider.state.t).toBeGreaterThan(ballistic.state.t);
    }
  });

  it('stalls when the nose is pulled far too high', () => {
    const level = sim(TOP, { speed: 60, angle: 0, y: 300 });
    const stalled = sim(TOP, { speed: 60, angle: 0, y: 300 });
    for (let i = 0; i < 180; i++) {
      level.step(SIM_DT, { tilt: 0, boost: false, aim: Math.atan2(level.state.vy, level.state.vx) + 0.08 });
      stalled.step(SIM_DT, { tilt: 0, boost: false, aim: 1.4 });
    }
    // A stall bleeds energy (speed and height) far faster than a glide, and the path drops away from the nose.
    const energy = (st: FlightState): number => st.speed * st.speed / 2 + 13 * st.y;
    const start = 60 * 60 / 2 + 13 * 300;
    expect(start - energy(stalled.state)).toBeGreaterThan((start - energy(level.state)) * 1.5);
    expect(stalled.state.angle - Math.atan2(stalled.state.vy, stalled.state.vx)).toBeGreaterThan(0.6);
  });

  it('dives to gain speed', () => {
    const f = sim(STARTER, { speed: 30, angle: -0.6, y: 400 });
    for (let i = 0; i < 180; i++) f.step(SIM_DT, { tilt: 0, boost: false, aim: -0.6 });
    expect(f.state.speed).toBeGreaterThan(45);
  });

  it('has thick air low and clearly thinner air above the high layer', () => {
    expect(airDensity(0)).toBe(1);
    expect(airDensity(LAYER_HIGH + 1)).toBeLessThan(0.6);
    expect(airDensity(CEILING)).toBeLessThan(0.3);
    for (let y = 0; y < 2000; y += 10) expect(airDensity(y + 10)).toBeLessThanOrEqual(airDensity(y));
  });

  it('fades the engine to exactly zero at the ceiling', () => {
    expect(enginePowerAt(0)).toBe(1);
    expect(enginePowerAt(LAYER_HIGH)).toBe(1);
    expect(enginePowerAt((LAYER_HIGH + CEILING) / 2)).toBeCloseTo(0.5, 12);
    expect(enginePowerAt(CEILING)).toBe(0);
    expect(enginePowerAt(CEILING + 500)).toBe(0);
    // Boosting above the ceiling changes nothing but the fuel.
    const a = sim(TOP, { speed: 80, angle: 0.3, y: CEILING + 20 });
    const b = sim(TOP, { speed: 80, angle: 0.3, y: CEILING + 20 });
    for (let i = 0; i < 60; i++) {
      a.step(SIM_DT, { tilt: 0, boost: true, aim: 0.3 });
      b.step(SIM_DT, { tilt: 0, boost: false, aim: 0.3 });
    }
    expect(a.state.enginePower).toBe(0);
    expect(a.state.vx).toBe(b.state.vx);
    expect(a.state.vy).toBe(b.state.vy);
    expect(a.state.fuel).toBeLessThan(b.state.fuel);
  });

  it('gains more speed from the same boost in thin air than in thick air', () => {
    const noWeight = { ...TOP, gravity: 0, lift: 0 };
    const gain = (y: number): number => {
      const f = sim(noWeight, { speed: 60, angle: 0, y });
      for (let i = 0; i < 360; i++) f.step(SIM_DT, { tilt: 0, boost: true, aim: 0 });
      expect(f.state.enginePower).toBe(1);
      return f.state.speed - 60;
    };
    expect(gain(LAYER_HIGH - 5)).toBeGreaterThan(gain(30) * 1.1);
  });

  it('turns the nose with tilt and toward an aim, and holds it near the flight path and follows the path when it falls away', () => {
    const f = sim(STARTER, { speed: 50, angle: 0, y: 300 });
    f.step(0.25, { tilt: 1, boost: false, aim: null });
    expect(f.state.angle).toBeCloseTo(STARTER.turnRate * 0.25, 6);
    f.step(0.1, { tilt: 0, boost: false, aim: -1 });
    expect(f.state.angle).toBeCloseTo(STARTER.turnRate * 0.15, 6);
    f.step(0.05, { tilt: -1, boost: false, aim: null });
    const gap = (): number => Math.abs(f.state.angle - Math.atan2(f.state.vy, f.state.vx));
    const put = f.state.angle;
    const before = gap();
    for (let i = 0; i < 6; i++) f.step(SIM_DT, NONE);
    // Near the flight path the nose stays exactly where the player put it …
    expect(before).toBeLessThan(FREE_ALPHA);
    expect(f.state.angle).toBe(put);
    // … and when the path falls away under it, it follows, never much further off than the free angle.
    for (let i = 0; i < 240; i++) {
      f.step(SIM_DT, NONE);
      if (!f.state.grounded) expect(gap()).toBeLessThan(FREE_ALPHA + 0.06);
    }
    expect(f.state.angle).toBeLessThan(put);
  });

  it('steers the same through the mouse as through full tilt: no way of steering turns faster', () => {
    const keys = sim(STARTER, { speed: 50, angle: 0, y: 300 });
    const mouse = sim(STARTER, { speed: 50, angle: 0, y: 300 });
    for (let i = 0; i < 12; i++) {
      keys.step(SIM_DT, { tilt: 1, boost: false, aim: null });
      mouse.step(SIM_DT, { tilt: 0, boost: false, aim: 1.2 });
    }
    expect(mouse.state.angle).toBeCloseTo(keys.state.angle, 6);
  });

  it('runs out of fuel, says so once, and glides on', () => {
    const f = sim(STARTER, { speed: 45, angle: 0.5 });
    const events = fly(f, () => ({ tilt: 0, boost: true, aim: 0.5 }), 600);
    expect(events.filter((e) => e.type === 'fuelEmpty').length).toBe(1);
    expect(events.filter((e) => e.type === 'boost').map((e) => (e as { on: boolean }).on)).toEqual([true, false]);
    expect(f.state.fuel).toBe(0);
    expect(f.state.ended).toBe(true);
  });

  it('reports layer changes', () => {
    const f = sim(TOP, { speed: 120, angle: 1, y: 140 });
    const events = fly(f, (s) => ({ tilt: 0, boost: s.t < 3, aim: s.t < 3 ? 1 : null }));
    const layers = events.filter((e) => e.type === 'layer');
    expect(layers[0]).toEqual({ type: 'layer', from: 'low', to: 'mid' });
    expect(layers[1]).toEqual({ type: 'layer', from: 'mid', to: 'high' });
    expect(layers.at(-1)).toMatchObject({ to: 'low' });
  });

  it('never fills the tank past its size, and pushes along the flight direction', () => {
    const f = sim(STARTER, { speed: 40, angle: 0.4, y: 200 });
    f.step(0.5, { tilt: 0, boost: true, aim: null });
    f.addFuel(100);
    expect(f.state.fuel).toBe(STARTER.fuelCapacity);
    const dir = Math.atan2(f.state.vy, f.state.vx);
    const before = f.state.speed;
    f.push(20);
    expect(f.state.speed).toBeCloseTo(before + 20, 9);
    expect(Math.atan2(f.state.vy, f.state.vx)).toBeCloseTo(dir, 9);
    f.push(1e6);
    expect(f.state.speed).toBeLessThanOrEqual(MAX_SPEED);
  });

  it('ends at once when told to', () => {
    const f = sim(STARTER, { speed: 40, angle: 0.4 });
    f.step(SIM_DT, { tilt: 0, boost: true, aim: null });
    f.drainEvents();
    f.end('docked');
    expect(f.state.ended).toBe(true);
    expect(f.state.endReason).toBe('docked');
    expect(f.drainEvents()).toEqual([{ type: 'boost', on: false }]);
    const x = f.state.x;
    f.step(SIM_DT, NONE);
    expect(f.state.x).toBe(x);
  });
});

describe('ground contact', () => {
  /** First contact of a touchdown from just above the ground, and the speed right after it. */
  function touchdownAt(stats: RocketStats, speed: number, angle: number, terrain: Terrain = flat()) {
    const f = sim(stats, { speed, angle, y: 0.3, terrain });
    for (let i = 0; i < 600; i++) {
      f.step(SIM_DT, { tilt: 0, boost: false, aim: angle });
      const ev = f.drainEvents().find((e) => e.type === 'skip' || e.type === 'tumble' || e.type === 'touch');
      if (ev) return { ev, after: f.state.speed, f };
    }
    throw new Error('never touched down');
  }

  it('skips off a flat fast touchdown, and keeps more speed on water than on land', () => {
    const land = touchdownAt(STARTER, 40, -0.1, flat('land'));
    const water = touchdownAt(STARTER, 40, -0.1, flat('water'));
    expect(land.ev).toMatchObject({ type: 'skip', surface: 'land', count: 1 });
    expect(water.ev).toMatchObject({ type: 'skip', surface: 'water', count: 1 });
    expect(land.f.state.skips).toBe(1);
    expect(land.f.state.vy).toBeGreaterThan(0);
    expect(land.f.state.grounded).toBe(false);
    expect(water.after).toBeGreaterThan(land.after);
    expect(land.after / (land.ev as { speed: number }).speed).toBeCloseTo(STARTER.skipKeep, 2);
    expect(water.after / (water.ev as { speed: number }).speed).toBeCloseTo(STARTER.waterKeep, 2);
  });

  it('makes every skip a little weaker than the one before', () => {
    const f = sim(TOP, { speed: 90, angle: -0.08, y: 0.3, terrain: flat('water') });
    const kept: number[] = [];
    for (let i = 0; i < 60 * 60 && !f.state.ended; i++) {
      const before = f.state.speed;
      f.step(SIM_DT, NONE);
      for (const e of f.drainEvents()) if (e.type === 'skip') kept.push(f.state.speed / before);
    }
    expect(kept.length).toBeGreaterThanOrEqual(3);
    for (let i = 1; i < kept.length; i++) expect(kept[i]!).toBeLessThan(kept[i - 1]!);
    expect(f.state.skips).toBe(kept.length);
    expect(f.state.ended).toBe(true);
  });

  it('tumbles after a steep fast touchdown and rolls to a stop quickly', () => {
    const { ev, f } = touchdownAt(STARTER, 40, -0.9);
    expect(ev.type).toBe('tumble');
    expect(f.state.tumbling).toBe(true);
    const x = f.state.x;
    const t = f.state.t;
    fly(f, () => ({ tilt: 0, boost: true, aim: 0.8 }));
    expect(f.state.endReason).toBe('tumbled');
    expect(f.state.t - t).toBeLessThan(3);
    expect(f.state.x - x).toBeLessThan(40);
  });

  it('slides to a stop after a slow touchdown, saying touch once', () => {
    const { ev, f } = touchdownAt(STARTER, 10, -0.1);
    expect(ev.type).toBe('touch');
    expect(f.state.grounded).toBe(true);
    const events = fly(f);
    expect(events.some((e) => e.type === 'touch' || e.type === 'skip' || e.type === 'tumble')).toBe(false);
    expect(f.state.endReason).toBe('stopped');
    expect(f.state.speed).toBeLessThan(1);
  });

  it('a sliding rocket lifts off again with the nose up and some boost', () => {
    const { f } = touchdownAt(TOP, 12, -0.05);
    expect(f.state.grounded).toBe(true);
    let maxY = 0;
    for (let i = 0; i < 240; i++) {
      f.step(SIM_DT, { tilt: 0, boost: true, aim: 1 });
      maxY = Math.max(maxY, f.state.y);
    }
    expect(f.state.ended).toBe(false);
    expect(maxY).toBeGreaterThan(5);
  });

  it('follows sloped ground', () => {
    const f = sim(STARTER, { speed: 20, angle: -0.1, x: 160 * 1.2, y: hills.groundHeight(160 * 1.2) + 0.2, terrain: hills });
    fly(f);
    expect(f.state.ended).toBe(true);
    expect(f.state.y).toBeCloseTo(hills.groundHeight(f.state.x), 6);
  });
});

describe('robustness', () => {
  const randomInput = (seed: number) => {
    const rng = createRng(seed);
    let input: FlightInput = NONE;
    return (i: number): FlightInput => {
      if (i % 30 === 0) {
        const mode = rng.next();
        input = {
          tilt: mode < 0.5 ? rng.range(-1, 1) : 0,
          boost: rng.chance(0.6),
          aim: mode > 0.75 ? rng.range(-2, 2) : null,
        };
      }
      return input;
    };
  };

  const run = (stats: RocketStats, seed: number, record?: number[]) => {
    const rng = createRng(seed + 1000);
    const f = sim(stats, { speed: stats.launchSpeed * rng.range(0.45, 1.1), angle: rng.range(0.35, 1.22), terrain: hills });
    const input = randomInput(seed);
    let fuelGoneAt = -1;
    for (let i = 0; i < 60 * 600; i++) {
      // The world's pickups: fuel cans and ring pushes during the first minute.
      if (i < 3600 && i % 97 === 0 && rng.chance(0.3)) f.addFuel(3);
      if (i < 3600 && i % 89 === 0 && rng.chance(0.3)) f.push(rng.range(10, 30));
      f.step(SIM_DT, input(i));
      f.drainEvents();
      const s = f.state;
      for (const v of [s.x, s.y, s.vx, s.vy, s.angle, s.speed, s.fuel, s.maxY, s.maxSpeed, s.t]) expect(Number.isFinite(v)).toBe(true);
      expect(s.speed).toBeLessThanOrEqual(MAX_SPEED + 1e-9);
      expect(s.y).toBeGreaterThanOrEqual(hills.groundHeight(s.x) - 1e-6);
      if (record) record.push(s.x, s.y, s.vx, s.vy, s.angle, s.fuel);
      if (s.fuel === 0 && fuelGoneAt < 0 && i >= 3600) fuelGoneAt = s.t;
      if (s.ended) break;
    }
    return f.state;
  };

  it('gives bit-identical flights for identical inputs', () => {
    const a: number[] = [];
    const b: number[] = [];
    run(TOP, 77, a);
    run(TOP, 77, b);
    expect(a.length).toBeGreaterThan(600);
    expect(a.length).toBe(b.length);
    for (let i = 0; i < a.length; i++) if (!Object.is(a[i], b[i])) throw new Error(`differs at ${i}`);
  });

  it('never breaks over 10 minutes of random input, with every stat at both ends of its range', () => {
    const ends: [keyof RocketStats, number, number][] = [
      ['launchSpeed', 45, 135],
      ['thrust', 14, 40],
      ['fuelCapacity', 2, 10],
      ['lift', 1, 2.5],
      ['drag', 0.6, 1.4],
      ['gravity', 0.7, 1.6],
      ['turnRate', 1.6, 3.1],
      ['stability', 0, 1],
      ['skipKeep', 0.4, 0.85],
      ['waterKeep', 0.6, 0.95],
      ['skipAngle', 0.2, 0.7],
    ];
    const pick = createRng(5);
    for (let k = 0; k < 24; k++) {
      const stats = { ...STARTER };
      for (const [key, lo, hi] of ends) (stats as unknown as Record<string, number>)[key] = k === 0 ? lo : k === 1 ? hi : pick.chance(0.5) ? lo : hi;
      const s = run(stats, k);
      expect(s.ended).toBe(true);
    }
  });
});
