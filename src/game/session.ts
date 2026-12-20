/**
 * The game's conductor: owns the phase (menu, shop, launch, flight, results, ending) and runs a
 * flight from the first tap to the coins landing in the save. It talks to the other parts only
 * through their contracts and announces everything on the bus.
 */
import { DOCK_X, GATE_RADIUS, GATE_X, GATE_Y, START_HEIGHT, START_X, STATION_RADIUS, STATION_X, STATION_Y } from '../core/constants';
import type {
  Bus,
  Economy,
  FlightSim,
  GameApi,
  InputSource,
  LaunchSim,
  PickupField,
  Platform,
  SaveStore,
  World,
} from '../core/contracts';
import type { FlightInput, FlightResult, FlightState, FlightSummary, Insets, Phase, RegionId, RocketStats, SaveData } from '../core/types';
import { MISSIONS, type MissionDef } from '../data/missions';
import { SCOOP_CAN, SCOOP_RING_FUEL, SHIELD_ROCK_KEEP } from '../data/parts';
import { SAT_COINS, SAT_FUEL } from '../data/patterns';
import { GATE_APEX, GATE_VX_MAX, GATE_VX_MIN, GRAVITY, ROCK_KEEP, ROCK_STUN } from '../data/tuning';
import { createFlightSim, gravityAt } from '../sim/flight';
import { createLaunch } from '../sim/launch';
import { areaOpen, missionDone, type MissionTally } from '../sim/missions';
import { createOrbitField, type OrbitField, type SpaceObject } from '../sim/orbit';

/** The Sky Gate's throw: upward speed that would carry the rocket from y to GATE_APEX with the engine off and no air. */
export function gateThrow(y: number, weight: number): number {
  let need = 0;
  const step = 10;
  for (let h = y; h < GATE_APEX; h += step) need += GRAVITY * weight * gravityAt(h + step / 2, true) * Math.min(step, GATE_APEX - h);
  return Math.sqrt(2 * Math.max(0, need));
}

/**
 * The Orbit Station's docking beam: within this far (m, along x) before its ring and this far above
 * or below it, the rocket is pulled gently toward the ring's height (at most BEAM_PULL m/s²).
 */
const BEAM_REACH = 500;
const BEAM_SPAN = 170;
const BEAM_PULL = 22;
/** Pit stop at the Orbit Station (after the first docking): a full tank and this push (m/s). */
const STATION_PUSH = 25;
/** Pit stop coins (before the coin value). */
const STATION_COINS = 40;

export interface GameDeps {
  bus: Bus;
  store: SaveStore;
  economy: Economy;
  world: World;
  platform: Platform;
  input: InputSource;
  /** Set by the 3D view once it exists. */
  project?: (x: number, y: number) => { x: number; y: number } | null;
  setInsets?: (insets: Insets) => void;
  /** Fixed seed for tests; otherwise every flight gets a new one. */
  seed?: number;
  /** Testing only: flights begin here instead of at the catapult (?x=5200&y=300 in the address). */
  debugStart?: { x: number; y: number };
}

export interface Game extends GameApi {
  /** Space on this flight: star coins, fuel cells, rocks and satellites (null before the flight). */
  orbitField(): OrbitField | null;
  /** Advances the game by one fixed step. */
  step(dt: number): void;
  /** The rocket's position one step ago, for smooth drawing between steps. */
  readonly previous: { x: number; y: number; angle: number };
  /** Seconds until the catapult lets go after the second tap (0 when not waiting). */
  readonly fireIn: number;
  /** The view hooks these up after it is created. */
  deps: GameDeps;
}

/** Seconds between the second tap and the catapult letting go, and between landing and the results. */
const FIRE_DELAY = 0.3;
const RESULTS_DELAY = 1.1;

const NO_INPUT: FlightInput = { tilt: 0, boost: false, aim: null };

export function createGame(deps: GameDeps): Game {
  const { bus, store, economy, world, platform, input } = deps;
  let phase: Phase = 'boot';
  let paused = false;
  let launch: LaunchSim | null = null;
  let sim: FlightSim | null = null;
  let field: PickupField | null = null;
  let orbit: OrbitField | null = null;
  let stats: RocketStats | null = null;
  let result: FlightResult | null = null;
  let fireIn = 0;
  let resultsIn = 0;
  let seed = 0;
  let flightCount = 0;
  const insets: Insets = { left: 0, right: 0, top: 0, bottom: 0 };
  const previous = { x: START_X, y: START_HEIGHT, angle: 0.6 };

  // What is counted during a flight.
  let coins = 0;
  let fuelCans = 0;
  let rings = 0;
  let perfects = 0;
  let regions: RegionId[] = [];
  let farthestIndex = 0;
  let regionKey = '';
  let reachedHigh = false;
  let recordSaid = false;
  let bestBefore = 0;
  let farthestBefore = 0;
  // 2.0: orbit and missions.
  let gate = false;
  let station = false;
  let spaceDistance = 0;
  let cleanRun = 0;
  let cleanSpace = 0;
  let satellites = 0;
  let rocks = 0;
  let dockedBefore = false;
  /** Missions not finished before this flight, and the ones this flight has finished so far. */
  let missionsLeft: MissionDef[] = [];
  const missionsNow = new Set<string>();
  let missionClock = 0;
  const tally: MissionTally = {
    distance: 0, coinsCollected: 0, skips: 0, waterSkips: 0, bestChain: 0, fuelCans: 0, perfects: 0, maxHeight: 0, maxSpeed: 0, duration: 0,
    endRegion: 'meadows', endSurface: 'land', boosted: false, endReason: 'stopped', gate: false, spaceDistance: 0, satellites: 0, station: false, ended: false,
  };

  const setPhase = (to: Phase): void => {
    if (to === phase) return;
    const from = phase;
    phase = to;
    input.setMode(to === 'launch' ? 'launch' : to === 'flight' ? 'flight' : 'menu');
    bus.emit('phase', { from, to });
  };

  const setPaused = (value: boolean): void => {
    if (paused === value) return;
    if (value && phase !== 'launch' && phase !== 'flight') return;
    paused = value;
    bus.emit('pause', { paused });
  };

  const startY = (): number => world.groundHeight(START_X) + START_HEIGHT;

  const enterRegion = (x: number): void => {
    const span = world.regionAt(x);
    const key = `${span.lap}:${span.index}:${span.start}`;
    if (key === regionKey) return;
    const start = regionKey === '';
    regionKey = key;
    regions.push(span.id);
    const routeIndex = span.lap === 0 ? span.index : 5;
    const first = routeIndex > Math.max(farthestBefore, farthestIndex);
    farthestIndex = Math.max(farthestIndex, routeIndex);
    if (!start) bus.emit('region', { span, first });
  };

  const fire = (): void => {
    const shot = launch?.result();
    if (!shot) return;
    stats = economy.stats(store.get());
    const from = deps.debugStart;
    sim = createFlightSim({ stats, terrain: world, launch: shot, startX: from?.x ?? START_X, startY: from?.y ?? startY() });
    field = world.createPickupField(seed);
    orbit = createOrbitField(seed);
    previous.x = sim.state.x;
    previous.y = sim.state.y;
    previous.angle = sim.state.angle;
    perfects = (shot.perfectPower ? 1 : 0) + (shot.perfectAngle ? 1 : 0);
    regionKey = '';
    enterRegion(sim.state.x);
    bus.emit('launch:fire', { power: shot.power, angle: shot.angle, speed: shot.speed, perfects });
    setPhase('flight');
  };

  const finish = (state: FlightState): void => {
    const docked = state.endReason === 'docked';
    const atStation = state.endReason === 'station';
    const summary: FlightSummary = {
      seed,
      body: store.get().body,
      distance: docked ? DOCK_X : atStation ? STATION_X : Math.max(0, Math.floor(state.x)),
      duration: state.t,
      coinsCollected: coins,
      fuelCans,
      rings,
      bestChain: field?.bestChain ?? 0,
      skips: state.skips,
      maxHeight: state.maxY,
      maxSpeed: state.maxSpeed,
      perfects,
      regions: [...regions],
      farthestIndex,
      reachedHigh,
      endReason: state.endReason ?? 'stopped',
      waterSkips: state.waterSkips,
      endRegion: world.regionAt(state.x).id,
      endSurface: world.surfaceAt(state.x),
      boosted: state.boosted,
      gate,
      spaceDistance: Math.floor(spaceDistance),
      cleanSpace: Math.floor(Math.max(cleanSpace, cleanRun)),
      station: station || atStation,
      satellites,
      rocks,
      parts: [...(stats?.parts ?? [])],
    };
    const before: SaveData = structuredClone(store.get());
    const payout = economy.payout(summary, before);
    const firstDock = docked && !before.docked;
    const firstStation = atStation && !before.station;
    result = { summary, payout, newBest: summary.distance > before.best, previousBest: before.best, firstDock, firstStation };
    const done = payout.missions.map((m) => m.id);
    store.update((d) => {
      d.coins += payout.total;
      d.best = Math.max(d.best, summary.distance);
      d.farthest = Math.max(d.farthest, summary.farthestIndex);
      d.docked = d.docked || docked;
      d.orbit = d.orbit || gate;
      d.station = d.station || atStation;
      d.bestHeight = Math.max(d.bestHeight, Math.floor(summary.maxHeight));
      for (const id of done) if (!d.missions.includes(id)) d.missions.push(id);
      d.stats.flights += 1;
      d.stats.totalDistance += summary.distance;
      d.stats.totalCoins += payout.total;
      d.stats.perfectStreak = summary.perfects === 2 ? d.stats.perfectStreak + 1 : 0;
    });
    // Missions only known at the end (landings) are announced now too.
    for (const id of done) if (!missionsNow.has(id)) {
      missionsNow.add(id);
      bus.emit('mission', { id });
    }
    platform.score(summary.distance);
    // The list of the rocket that was flown (ids as on Toki: tincan, kite, dart, pebble, anvil, comet, shuttle).
    platform.score(summary.distance, summary.body);
    platform.score(Math.floor(summary.maxHeight), 'altitude');
    if (summary.spaceDistance > 0) platform.score(summary.spaceDistance, 'space');
    if (docked) bus.emit('docked', { first: firstDock });
    if (atStation) bus.emit('station', { first: firstStation });
    bus.emit('flight:end', result);
    if (firstDock || firstStation) setPhase('ending');
    else resultsIn = RESULTS_DELAY;
  };

  /** Missions finished so far on this flight: announced the moment they are done. */
  const checkMissions = (s: FlightState): void => {
    if (missionsLeft.length === 0 || !field) return;
    const farthest = Math.max(farthestBefore, farthestIndex);
    tally.distance = Math.max(0, s.x);
    tally.coinsCollected = coins;
    tally.skips = s.skips;
    tally.waterSkips = s.waterSkips;
    tally.bestChain = field.bestChain;
    tally.fuelCans = fuelCans;
    tally.perfects = perfects;
    tally.maxHeight = s.maxY;
    tally.maxSpeed = s.maxSpeed;
    tally.duration = s.t;
    tally.boosted = s.boosted;
    tally.gate = gate;
    tally.spaceDistance = spaceDistance;
    tally.satellites = satellites;
    tally.station = station;
    for (const m of missionsLeft) {
      if (missionsNow.has(m.id) || !areaOpen(m.area, farthest, dockedBefore)) continue;
      if (missionDone(m, tally)) {
        missionsNow.add(m.id);
        bus.emit('mission', { id: m.id });
      }
    }
  };

  /** The Sky Gate: once docked, flying through it throws the rocket up into space. */
  const throughGate = (s: FlightState, px: number, py: number): void => {
    if (gate || !dockedBefore || !sim || s.orbit) return;
    if (!(px < GATE_X && s.x >= GATE_X)) return;
    const t = (GATE_X - px) / Math.max(1e-6, s.x - px);
    const cy = py + (s.y - py) * t;
    if (Math.abs(cy - GATE_Y) > GATE_RADIUS) return;
    gate = true;
    const vx = Math.min(GATE_VX_MAX, Math.max(GATE_VX_MIN, s.vx));
    sim.enterOrbit(vx, gateThrow(s.y, stats?.gravity ?? 1));
    bus.emit('gate', { x: GATE_X, y: cy });
  };

  /** The Orbit Station's ring: the first time it docks the rocket, later it is a pit stop. */
  const throughStation = (s: FlightState, px: number, py: number, dt: number): void => {
    if (!sim || !s.orbit || station) return;
    const ahead = STATION_X - s.x;
    if (ahead > 0 && ahead < BEAM_REACH && Math.abs(s.y - STATION_Y) < BEAM_SPAN) {
      const a = Math.max(-BEAM_PULL, Math.min(BEAM_PULL, (STATION_Y - s.y) * 0.6 - s.vy * 0.9));
      sim.nudge(0, a * dt);
    }
    if (!(px < STATION_X && s.x >= STATION_X)) return;
    const t = (STATION_X - px) / Math.max(1e-6, s.x - px);
    const cy = py + (s.y - py) * t;
    if (Math.abs(cy - STATION_Y) > STATION_RADIUS) return;
    station = true;
    if (!store.get().station) {
      sim.end('station');
      return;
    }
    sim.fillTank();
    sim.push(STATION_PUSH);
    coins += STATION_COINS;
    bus.emit('station', { first: false });
    bus.emit('pickup', { kind: 'fuel', x: s.x, y: s.y, coins: STATION_COINS, worth: STATION_COINS * (stats?.coinValue ?? 1), fuel: s.fuelCapacity, speed: STATION_PUSH, chain: 0 });
  };

  const hitRock = (o: SpaceObject, s: FlightState): void => {
    if (!sim) return;
    const shield = !!stats?.parts.includes('shield');
    rocks += 1;
    cleanSpace = Math.max(cleanSpace, cleanRun);
    cleanRun = 0;
    sim.knock(shield ? SHIELD_ROCK_KEEP : ROCK_KEEP, shield ? 0 : ROCK_STUN);
    bus.emit('rock', { x: o.x, y: o.y, speed: s.speed, shield });
  };

  const stepFlight = (dt: number): void => {
    if (!sim || !field) return;
    const s = sim.state;
    if (s.ended) {
      if (resultsIn > 0 && (resultsIn -= dt) <= 0) setPhase('results');
      return;
    }
    previous.x = s.x;
    previous.y = s.y;
    previous.angle = s.angle;
    const px = s.x;
    const py = s.y;
    sim.step(dt, phase === 'flight' ? input.read() : NO_INPUT);

    for (const ev of sim.drainEvents()) {
      if (ev.type === 'boost') bus.emit('boost', { on: ev.on });
      else if (ev.type === 'fuelEmpty') bus.emit('fuel:empty', {});
      else if (ev.type === 'layer') {
        if (ev.to === 'high') reachedHigh = true;
        bus.emit('layer', { from: ev.from, to: ev.to });
      } else if (ev.type === 'skip') bus.emit('skip', ev);
      else if (ev.type === 'tumble') bus.emit('tumble', ev);
      else if (ev.type === 'touch') bus.emit('touch', ev);
      else if (ev.type === 'space') bus.emit('space', { on: ev.on });
      else if (ev.type === 'chute') bus.emit('chute', { x: ev.x, y: ev.y });
      else bus.emit('part:drop', { part: ev.part });
    }

    const st = stats ?? economy.stats(store.get());
    const scoop = st.parts.includes('scoop');
    for (const hit of field.update(s, dt, st.magnet)) {
      coins += hit.coins;
      let fuel = hit.fuel;
      if (hit.pickup.kind === 'fuel') {
        fuelCans += 1;
        if (scoop) fuel *= SCOOP_CAN;
      }
      if (hit.pickup.kind === 'ring') {
        rings += 1;
        if (scoop) fuel += SCOOP_RING_FUEL;
      }
      if (fuel > 0) sim.addFuel(fuel);
      if (hit.speed > 0) sim.push(hit.speed);
      bus.emit('pickup', { kind: hit.pickup.kind, x: hit.pickup.x, y: hit.pickup.y, coins: hit.coins, worth: hit.coins * st.coinValue, fuel, speed: hit.speed, chain: hit.chain });
    }
    for (const length of field.drainEndedChains()) bus.emit('chain:end', { length });

    // 2.0: the Sky Gate, space and the Orbit Station.
    if (!s.ended) throughGate(s, px, py);
    if (s.orbit && orbit && !s.ended) {
      const space = orbit.update(s, dt, st.magnet);
      for (const hit of space.pickups) {
        coins += hit.coins;
        if (hit.pickup.kind === 'fuel') fuelCans += 1;
        if (hit.fuel > 0) sim.addFuel(hit.fuel);
        bus.emit('pickup', { kind: hit.pickup.kind, x: hit.pickup.x, y: hit.pickup.y, coins: hit.coins, worth: hit.coins * st.coinValue, fuel: hit.fuel, speed: 0, chain: 0 });
      }
      for (const o of space.sats) {
        satellites += 1;
        coins += SAT_COINS;
        sim.addFuel(SAT_FUEL);
        bus.emit('satellite', { x: o.x, y: o.y, n: satellites, coins: SAT_COINS * st.coinValue });
      }
      for (const o of space.rocks) hitRock(o, s);
      if (s.inSpace && s.x > px) {
        spaceDistance += s.x - px;
        cleanRun += s.x - px;
        if (cleanRun > cleanSpace) cleanSpace = cleanRun;
      }
      throughStation(s, px, py, dt);
    }
    if ((missionClock -= dt) <= 0 || s.ended) {
      missionClock = 0.2;
      checkMissions(s);
    }

    enterRegion(s.x);
    if (!recordSaid && bestBefore > 0 && s.x > bestBefore && !s.grounded) {
      recordSaid = true;
      bus.emit('record', { distance: bestBefore });
    }
    // The spaceport's arm catches a rocket that crosses the line, once (also one that skids across it).
    if (!store.get().docked && s.x >= DOCK_X && !s.ended) sim.end('docked');
    if (s.ended) finish(s);
  };

  input.onTap(() => {
    if (phase !== 'launch' || paused || !launch || fireIn > 0) return;
    const tap = launch.tap();
    if (!tap) return;
    bus.emit('launch:tap', tap);
    if (launch.result()) fireIn = FIRE_DELAY;
  });

  input.onAction((action) => {
    if (action === 'pause') {
      if (paused) setPaused(false);
      else setPaused(true);
    } else if (action === 'retry' && (phase === 'results' || phase === 'menu' || phase === 'shop')) game.startFlight();
  });

  const game: Game = {
    deps,
    previous,
    get fireIn() { return fireIn; },
    orbitField: () => orbit,
    get phase() { return phase; },
    get paused() { return paused; },
    world,
    startFlight() {
      if (phase !== 'menu' && phase !== 'shop' && phase !== 'results' && phase !== 'boot') return;
      const save = store.get();
      flightCount += 1;
      seed = deps.seed !== undefined ? deps.seed + flightCount : (Math.random() * 0xffffffff) >>> 0;
      launch = createLaunch(economy.stats(save), seed);
      sim = null;
      field = null;
      orbit = null;
      stats = null;
      gate = station = false;
      spaceDistance = cleanRun = cleanSpace = 0;
      satellites = rocks = 0;
      dockedBefore = save.docked;
      missionsLeft = MISSIONS.filter((m) => !save.missions.includes(m.id));
      missionsNow.clear();
      missionClock = 0;
      fireIn = 0;
      resultsIn = 0;
      coins = fuelCans = rings = perfects = farthestIndex = 0;
      regions = [];
      regionKey = '';
      reachedHigh = false;
      recordSaid = false;
      bestBefore = save.best;
      farthestBefore = save.farthest;
      paused = false;
      setPhase('launch');
    },
    openShop() {
      if (phase === 'launch' || phase === 'flight' || phase === 'ending') return;
      sim = null;
      field = null;
      orbit = null;
      setPhase('shop');
    },
    openMenu() {
      if (phase === 'ending') return;
      if (paused) { paused = false; bus.emit('pause', { paused: false }); }
      // Leaving in the middle of a flight still counts it: coins, distance and best are kept.
      if (phase === 'flight' && sim && !sim.state.ended) {
        sim.end('stopped');
        finish(sim.state);
        resultsIn = 0;
      }
      launch = null;
      sim = null;
      field = null;
      orbit = null;
      setPhase('menu');
    },
    pause: () => setPaused(true),
    resume: () => setPaused(false),
    endFlight() {
      if (phase !== 'flight' || !sim || sim.state.ended) return;
      if (paused) setPaused(false);
      sim.end('stopped');
      finish(sim.state);
    },
    closeEnding() {
      if (phase === 'ending') setPhase('results');
    },
    launch: () => (phase === 'launch' ? launch : null),
    flight: () => sim?.state ?? null,
    pickups: () => field,
    stats: () => economy.stats(store.get()),
    // What the grabbed coins pay, as the results will show it.
    flightCoins: () => Math.round(coins * economy.stats(store.get()).coinValue),
    lastResult: () => result,
    setInsets(change) {
      Object.assign(insets, change);
      deps.setInsets?.(insets);
    },
    project: (x, y) => deps.project?.(x, y) ?? null,
    step(dt) {
      if (paused) return;
      if (phase === 'launch' && launch) {
        launch.step(dt);
        if (fireIn > 0 && (fireIn -= dt) <= 0) {
          fireIn = 0;
          fire();
        }
      } else if (phase === 'flight') stepFlight(dt);
    },
  };

  // Leaving the tab pauses a flight in progress.
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) setPaused(true);
    });
  }

  return game;
}
