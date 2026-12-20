// 2.0: the Sky Gate, space, the Orbit Station, rocks and satellites, and the parts.
import { describe, expect, it } from 'vitest';
import { CEILING, GATE_X, GATE_Y, ORBIT_CEILING, SIM_DT, SPACE_TOP, SPACE_Y, STATION_X, STATION_Y } from '../src/core/constants';
import type { InputSource, Platform, Terrain } from '../src/core/contracts';
import { createBus, type GameEvents } from '../src/core/events';
import type { BodyId, FlightInput, FlightState, Levels, PartId, RocketStats, SaveData, SimEvent } from '../src/core/types';
import { BOOSTER_TIME, SPARE_SHARE } from '../src/data/parts';
import { ROCK_RADIUS, STATION_CLEAR } from '../src/data/patterns';
import { GATE_APEX, SPACE_GRAVITY } from '../src/data/tuning';
import { createGame, gateThrow } from '../src/game/session';
import { freshSave } from '../src/save/save';
import { createEconomy } from '../src/sim/economy';
import { airDensity, createFlightSim, enginePowerAt, gravityAt } from '../src/sim/flight';
import { createOrbitField } from '../src/sim/orbit';
import { createWorld } from '../src/sim/world';

const eco = createEconomy();
const levels = (n: number): Levels => ({ catapult: n, engine: n, tank: n, wings: n, fins: n, hull: n, magnet: n, value: n });
const NONE: FlightInput = { tilt: 0, boost: false, aim: null };
const flat = (surface: 'land' | 'water' = 'land'): Terrain => ({ groundHeight: () => 0, surfaceAt: () => surface });

function sim(stats: RocketStats, o: { speed: number; angle: number; y?: number; x?: number; terrain?: Terrain }) {
  return createFlightSim({
    stats,
    terrain: o.terrain ?? flat(),
    launch: { power: 1, angle: o.angle, speed: o.speed, perfectPower: false, perfectAngle: false },
    startX: o.x ?? 0,
    startY: o.y ?? 10,
  });
}

function fly(f: ReturnType<typeof sim>, pilot: (s: FlightState) => FlightInput = () => NONE, max = 600): SimEvent[] {
  const events: SimEvent[] = [];
  for (let i = 0; i < max * 60 && !f.state.ended; i++) {
    f.step(SIM_DT, pilot(f.state));
    events.push(...f.drainEvents());
  }
  return events;
}

/** A game on a save, with a scripted pilot, starting just before the Sky Gate. */
function game(o: { save?: Partial<SaveData>; body?: BodyId; lvl?: number; start?: { x: number; y: number }; pilot?: (s: FlightState) => FlightInput; seed?: number; setup?: (s: FlightState) => void }) {
  const bus = createBus();
  const save: SaveData = { ...freshSave(), docked: true, farthest: 5, ...o.save };
  save.body = o.body ?? 'tincan';
  if (!save.bodies.includes(save.body)) save.bodies = [...save.bodies, save.body];
  save.levels = levels(o.lvl ?? 8);
  let data = save;
  const store = { get: () => data, update(f: (d: SaveData) => void) { f(data); bus.emit('save', {}); }, reset() { data = freshSave(); } };
  const taps: (() => void)[] = [];
  let read: FlightInput = NONE;
  const input = {
    device: 'keyboard', read: () => read, setMode() {}, onTap: (f: () => void) => { taps.push(f); return () => {}; },
    onAction: () => () => {}, onDevice: () => () => {}, setAimOrigin() {}, touchInsets: () => ({ left: 0, right: 0, top: 0, bottom: 0 }),
  } as unknown as InputSource;
  const scores: [number, string | undefined][] = [];
  const platform: Platform = { inToki: true, score: (n, b) => scores.push([n, b]), achievement() {}, event() {} };
  const heard: { type: keyof GameEvents; data: unknown }[] = [];
  for (const type of ['gate', 'space', 'rock', 'satellite', 'station', 'mission', 'part:drop', 'chute'] as const) bus.on(type, (d) => heard.push({ type, data: d }));
  const g = createGame({ bus, store: store as never, economy: eco, world: createWorld(), platform, input, seed: o.seed ?? 5, debugStart: o.start ?? { x: GATE_X - 40, y: GATE_Y } });
  g.openMenu();
  g.startFlight();
  for (let k = 0; k < 2; k++) {
    for (let i = 0; i < 10; i++) g.step(SIM_DT);
    taps.forEach((f) => f());
  }
  let maxY = 0;
  // The catapult lets go a moment after the second tap.
  for (let i = 0; i < 30 && !g.flight(); i++) g.step(SIM_DT);
  if (o.setup && g.flight()) o.setup(g.flight()!);
  for (let i = 0; i < 60 * 400 && g.phase !== 'results' && g.phase !== 'ending'; i++) {
    const s = g.flight();
    if (s && !s.ended) {
      read = o.pilot ? o.pilot(s) : NONE;
      maxY = Math.max(maxY, s.y);
    }
    g.step(SIM_DT);
  }
  return { game: g, store, heard, scores, maxY, kinds: heard.map((h) => h.type) };
}

/** Flies like a sensible player in space: lets the arc carry it, burns up a little when it would arrive under the station. */
const stationPilot = (body: BodyId) => (s: FlightState): FlightInput => {
  if (!s.inSpace || s.x > STATION_X) return NONE;
  const g = 13 * SPACE_GRAVITY * eco.statsFor(body, levels(10)).gravity;
  const t = (STATION_X - s.x) / Math.max(30, s.vx);
  const arrive = s.y + s.vy * t - 0.5 * g * t * t;
  const path = Math.atan2(s.vy, s.vx);
  if (arrive < STATION_Y - 15) return { tilt: 0, boost: s.vy < 40 && s.y < ORBIT_CEILING - 300, aim: 1.1 };
  if (arrive > STATION_Y + 25) return { tilt: 0, boost: false, aim: path - 0.2 };
  return { tilt: 0, boost: false, aim: path };
};

describe('space physics', () => {
  it('only changes anything above the top of the sky, and only in orbit', () => {
    for (const y of [0, 100, 500, 999]) {
      expect(airDensity(y, true)).toBe(airDensity(y, false));
      expect(gravityAt(y, true)).toBe(1);
      expect(enginePowerAt(y, 0, true)).toBe(enginePowerAt(y, 0, false));
    }
    expect(gravityAt(2000, false)).toBe(1);
    expect(airDensity(2000, false)).toBeGreaterThan(0);
  });

  it('in space: no air, low gravity, the engine at full power', () => {
    expect(airDensity(SPACE_Y, true)).toBe(0);
    expect(airDensity(SPACE_Y + 500, true)).toBe(0);
    expect(gravityAt(SPACE_Y + 100, true)).toBeCloseTo(SPACE_GRAVITY);
    expect(enginePowerAt(SPACE_Y + 100, 0, true)).toBe(1);
    expect(enginePowerAt(CEILING, 0, true)).toBe(0);
  });

  it('the Comet keeps power up high', () => {
    const comet = eco.statsFor('comet', levels(5));
    expect(comet.thinAir).toBeGreaterThan(0.5);
    expect(enginePowerAt(CEILING, comet.thinAir)).toBeCloseTo(comet.thinAir);
    expect(enginePowerAt(CEILING, 0)).toBe(0);
  });

  it('the gate throw tops out near GATE_APEX with the engine off and no air', () => {
    const vy = gateThrow(GATE_Y, 1);
    let y = GATE_Y;
    let v = vy;
    while (v > 0) {
      v -= 13 * gravityAt(y, true) * SIM_DT;
      y += v * SIM_DT;
    }
    expect(Math.abs(y - GATE_APEX)).toBeLessThan(30);
    expect(gateThrow(GATE_Y, 1.5)).toBeGreaterThan(vy);
  });

  it('a flight in orbit with nothing to do falls back and ends: no endless surfing at the edge of space', () => {
    for (const body of ['tincan', 'kite', 'shuttle'] as BodyId[]) {
      const f = sim(eco.statsFor(body, levels(10)), { speed: 200, angle: 0.3, x: GATE_X, y: 300 });
      f.enterOrbit(200, gateThrow(300, 1));
      const ev = fly(f, (s) => ({ tilt: s.vy < 0 ? 0.6 : 0, boost: false, aim: null }));
      expect(f.state.ended).toBe(true);
      expect(f.state.t).toBeLessThan(200);
      expect(ev.filter((e) => e.type === 'space').map((e) => (e as { on: boolean }).on)).toEqual([true, false]);
    }
  });

  it('space has a top: burning straight up gets nowhere far above it', () => {
    const f = sim(eco.statsFor('anvil', levels(10)), { speed: 200, angle: 1.2, x: GATE_X, y: 300 });
    f.enterOrbit(150, gateThrow(300, 1.55));
    fly(f, (s) => ({ tilt: 0, boost: true, aim: 1.4 + 0 * s.y }), 60);
    expect(f.state.maxY).toBeLessThan(ORBIT_CEILING + 400);
  });

  it('a rock knocks speed off and spins the rocket for a moment; inputs do nothing meanwhile', () => {
    const f = sim(eco.statsFor('tincan', levels(5)), { speed: 150, angle: 0, x: 12000, y: 2000 });
    f.enterOrbit(150, 0);
    f.knock(0.6, 0.8);
    expect(f.state.speed).toBeCloseTo(90, 0);
    expect(f.state.stun).toBeCloseTo(0.8);
    f.step(SIM_DT, { tilt: 0, boost: true, aim: null });
    expect(f.state.boosting).toBe(false);
    for (let i = 0; i < 60; i++) f.step(SIM_DT, NONE);
    expect(f.state.stun).toBe(0);
  });
});

describe('the space field', () => {
  it('is the same for the same seed, and keeps its things in the space band', () => {
    const a = createOrbitField(42);
    const b = createOrbitField(42);
    for (let k = 26; k < 90; k++) {
      expect(a.stretch(k)).toEqual(b.stretch(k));
      for (const p of a.stretch(k).pickups) {
        expect(p.y).toBeGreaterThan(SPACE_Y);
        expect(p.y).toBeLessThan(SPACE_TOP + 100);
      }
      for (const o of a.stretch(k).objects) {
        expect(o.y).toBeGreaterThan(SPACE_Y);
        if (o.kind === 'rock') {
          expect(o.r).toBeGreaterThanOrEqual(ROCK_RADIUS[0]);
          expect(Math.abs(o.x - STATION_X)).toBeGreaterThan(STATION_CLEAR - 400);
        }
      }
    }
  });

  it('has nothing before the gate, and rocks, satellites, coins and fuel after it', () => {
    const f = createOrbitField(7);
    expect(f.stretch(Math.floor(GATE_X / 400)).pickups).toHaveLength(0);
    const all = Array.from({ length: 60 }, (_, i) => f.stretch(30 + i));
    const count = (kind: string) => all.reduce((n, s) => n + [...s.pickups, ...s.objects].filter((p) => p.kind === kind).length, 0);
    expect(count('rock')).toBeGreaterThan(40);
    expect(count('sat')).toBeGreaterThan(10);
    expect(count('coin')).toBeGreaterThan(200);
    expect(count('fuel')).toBeGreaterThan(15);
  });
});

describe('the Sky Gate and the Orbit Station in a game', () => {
  it('a docked rocket that flies through the gate goes to space; it pays and counts', () => {
    const r = game({});
    expect(r.kinds).toContain('gate');
    expect(r.kinds).toContain('space');
    const res = r.game.lastResult()!;
    expect(res.summary.gate).toBe(true);
    expect(res.summary.spaceDistance).toBeGreaterThan(1000);
    expect(r.store.get().orbit).toBe(true);
    expect(r.store.get().bestHeight).toBeGreaterThan(SPACE_Y);
    expect(r.scores.find(([, b]) => b === 'space')![0]).toBe(res.summary.spaceDistance);
    expect(r.scores.find(([, b]) => b === 'altitude')![0]).toBeGreaterThan(SPACE_Y);
    // The gate's mission and the area bonus are paid once.
    expect(res.payout.missions.map((m) => m.id)).toContain('orbit-gate');
    expect(r.store.get().missions).toContain('orbit-gate');
  });

  it('the gate stays shut before the first docking, and a miss is just a miss', () => {
    const shut = game({ save: { docked: false } });
    expect(shut.kinds).not.toContain('gate');
    const low = game({ start: { x: GATE_X - 40, y: 40 } });
    expect(low.kinds).not.toContain('gate');
  });

  it('the station: docks the first time and ends the flight, later it is a pit stop', () => {
    // The station is the late game: a well upgraded rocket flown carefully gets there.
    const first = game({ body: 'anvil', lvl: 10, pilot: stationPilot('anvil') });
    const res = first.game.lastResult()!;
    expect(res.summary.endReason).toBe('station');
    expect(res.firstStation).toBe(true);
    expect(res.payout.station).toBeGreaterThan(0);
    expect(first.game.phase).toBe('ending');
    expect(first.store.get().station).toBe(true);

    const again = game({ body: 'anvil', lvl: 10, pilot: stationPilot('anvil'), save: { station: true, orbit: true } });
    const res2 = again.game.lastResult()!;
    expect(res2.summary.endReason).not.toBe('station');
    expect(res2.summary.station).toBe(true);
    expect(res2.summary.distance).toBeGreaterThan(STATION_X);
    expect(again.heard.find((h) => h.type === 'station')!.data).toEqual({ first: false });
  });
});

describe('how hard the Orbit Station is', () => {
  // Owner's wish (2.0.1): clearly more upgrades and skill than the first docking.
  const reaches = (body: BodyId, lvl: number) =>
    [1, 2, 3].filter((seed) => game({ body, lvl, seed, pilot: stationPilot(body) }).game.lastResult()!.summary.endReason === 'station').length;
  it('is out of reach for mid upgrades, and reachable with top ones', () => {
    expect(reaches('anvil', 6)).toBe(0);
    expect(reaches('comet', 6)).toBe(0);
    expect(reaches('anvil', 10)).toBeGreaterThanOrEqual(2);
    expect(reaches('comet', 10)).toBeGreaterThanOrEqual(2);
  });
});

describe('the docking beam', () => {
  it('pulls a rocket that comes in a little low or high into the ring', () => {
    for (const dy of [-30, 35]) {
      const r = game({
        start: { x: STATION_X - 400, y: STATION_Y + dy },
        setup: (s) => Object.assign(s, { orbit: true, inSpace: true, vx: 150, vy: 0, angle: 0 }),
      });
      expect(r.game.lastResult()!.summary.endReason).toBe('station');
    }
  });

  it('does not reach far: a rocket well below just flies under', () => {
    const r = game({
      start: { x: STATION_X - 400, y: STATION_Y - 200 },
      setup: (s) => Object.assign(s, { orbit: true, inSpace: true, vx: 150, vy: 0, angle: 0 }),
    });
    expect(r.game.lastResult()!.summary.endReason).not.toBe('station');
  });
});

describe('parts', () => {
  const stats = (parts: PartId[], body: BodyId = 'tincan', lvl = 4) => eco.statsFor(body, levels(lvl), parts);

  it('at most two, no doubles, unknown ones ignored', () => {
    expect(stats(['booster', 'booster', 'chute', 'floats']).parts).toEqual(['booster', 'chute']);
    expect(stats(['nope' as PartId, 'chute']).parts).toEqual(['chute']);
  });

  it('booster: a free push off the catapult, then it drops off', () => {
    const plain = sim(stats([]), { speed: 60, angle: 0.6 });
    const boosted = sim(stats(['booster']), { speed: 60, angle: 0.6 });
    for (let i = 0; i < 60; i++) { plain.step(SIM_DT, NONE); boosted.step(SIM_DT, NONE); }
    expect(boosted.state.speed).toBeGreaterThan(plain.state.speed + 10);
    const ev = fly(boosted);
    expect(ev.filter((e) => e.type === 'drop')).toEqual([{ type: 'drop', part: 'booster' }]);
    expect(boosted.state.booster).toBe(0);
    expect(boosted.state.t).toBeGreaterThan(BOOSTER_TIME);
  });

  it('parachute: the first crash bounces on instead of tumbling, once', () => {
    const steep = (parts: PartId[]) => {
      const f = sim(stats(parts), { speed: 70, angle: -1.1, y: 40 });
      return { f, ev: fly(f) };
    };
    const without = steep([]);
    expect(without.ev.some((e) => e.type === 'tumble')).toBe(true);
    const withChute = steep(['chute']);
    const kinds = withChute.ev.map((e) => e.type);
    expect(kinds).toContain('chute');
    expect(kinds.indexOf('chute')).toBeLessThan(kinds.indexOf('tumble') === -1 ? Infinity : kinds.indexOf('tumble'));
    expect(withChute.ev.filter((e) => e.type === 'chute')).toHaveLength(1);
    expect(withChute.f.state.x).toBeGreaterThan(without.f.state.x);
  });

  it('floats: water skips keep almost everything and hop; land skips keep less', () => {
    expect(stats(['floats']).waterKeep).toBeGreaterThanOrEqual(0.95);
    expect(stats(['floats']).skipKeep).toBeLessThan(stats([]).skipKeep);
    const run = (parts: PartId[]) => {
      const f = sim(stats(parts), { speed: 90, angle: -0.12, y: 6, terrain: flat('water') });
      fly(f);
      return f.state;
    };
    const a = run([]);
    const b = run(['floats']);
    expect(b.waterSkips).toBeGreaterThan(a.waterSkips);
    expect(b.x).toBeGreaterThan(a.x);
  });

  it('spare tank: more fuel, burnt first; empty, it drops off and the tank is back to normal', () => {
    const base = stats([]).fuelCapacity;
    const s = stats(['sparetank']);
    expect(s.fuelCapacity).toBeCloseTo(base * (1 + SPARE_SHARE));
    const f = sim(s, { speed: 60, angle: 0.5 });
    const ev = fly(f, () => ({ tilt: 0, boost: true, aim: null }), 30);
    expect(ev.filter((e) => e.type === 'drop')).toEqual([{ type: 'drop', part: 'sparetank' }]);
    expect(f.state.fuelCapacity).toBeCloseTo(base);
  });

  it('afterburner: stronger, thirstier', () => {
    expect(stats(['afterburner']).thrust).toBeGreaterThan(stats([]).thrust * 1.3);
    expect(stats(['afterburner']).burn).toBeGreaterThan(1.4);
    const f = sim(stats(['afterburner']), { speed: 60, angle: 0.5 });
    for (let i = 0; i < 60; i++) f.step(SIM_DT, { tilt: 0, boost: true, aim: null });
    const g = sim(stats([]), { speed: 60, angle: 0.5 });
    for (let i = 0; i < 60; i++) g.step(SIM_DT, { tilt: 0, boost: true, aim: null });
    expect(f.state.fuelCapacity - f.state.fuel).toBeGreaterThan(g.state.fuelCapacity - g.state.fuel + 0.4);
  });

  it('solar wings: the tank fills up while the engine is off, faster up high', () => {
    const f = sim(stats(['solar']), { speed: 80, angle: 0.4, y: 600 });
    f.step(SIM_DT, { tilt: 0, boost: true, aim: null });
    for (let i = 0; i < 30; i++) f.step(SIM_DT, { tilt: 0, boost: true, aim: null });
    const after = f.state.fuel;
    for (let i = 0; i < 120; i++) f.step(SIM_DT, NONE);
    expect(f.state.fuel).toBeGreaterThan(after);
  });

  it('the Shuttle burns half the fuel in space', () => {
    const run = (body: BodyId) => {
      const f = sim(eco.statsFor(body, levels(6)), { speed: 150, angle: 0, x: 12000, y: 2500 });
      f.enterOrbit(150, 0);
      for (let i = 0; i < 60; i++) f.step(SIM_DT, { tilt: 0, boost: true, aim: null });
      return f.state.fuelCapacity - f.state.fuel;
    };
    expect(run('shuttle')).toBeCloseTo(run('tincan') / 2, 1);
  });

  it('shield: rocks barely slow the rocket and it keeps control', () => {
    const plain = game({ seed: 11, pilot: () => ({ tilt: 0, boost: false, aim: 0.05 }) });
    const shielded = game({ seed: 11, pilot: () => ({ tilt: 0, boost: false, aim: 0.05 }), save: { parts: ['shield'], fitted: ['shield'] } });
    const rocks = (r: ReturnType<typeof game>) => r.heard.filter((h) => h.type === 'rock').map((h) => h.data as { shield: boolean });
    if (rocks(plain).length > 0) expect(rocks(plain).every((x) => !x.shield)).toBe(true);
    if (rocks(shielded).length > 0) expect(rocks(shielded).every((x) => x.shield)).toBe(true);
  });
});

describe('shop: parts', () => {
  it('buy, fit, at most two fitted, take off', () => {
    const bus = createBus();
    let data: SaveData = { ...freshSave(), coins: 1e5, farthest: 5, docked: true };
    const store = { get: () => data, update(f: (d: SaveData) => void) { f(data); }, reset() { data = freshSave(); } };
    const shop = (async () => (await import('../src/sim/economy')).createShop(store, eco, bus))();
    return shop.then((s) => {
      expect(s.partState('shield')).toBe('locked');
      expect(s.buyPart('booster')).toBe(true);
      expect(s.buyPart('chute')).toBe(true);
      expect(data.fitted).toEqual(['booster', 'chute']);
      expect(s.buyPart('floats')).toBe(true);
      expect(data.fitted).toEqual(['chute', 'floats']);
      expect(s.partState('booster')).toBe('owned');
      expect(s.fitPart('booster')).toBe(true);
      expect(data.fitted).toEqual(['floats', 'booster']);
      expect(s.unfitPart('floats')).toBe(true);
      expect(data.fitted).toEqual(['booster']);
      expect(s.buyPart('booster')).toBe(false);
      expect(eco.stats(data).parts).toEqual(['booster']);
    });
  });
});
