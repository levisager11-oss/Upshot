/**
 * The game's conductor: owns the phase (menu, shop, launch, flight, results, ending) and runs a
 * flight from the first tap to the coins landing in the save. It talks to the other parts only
 * through their contracts and announces everything on the bus.
 */
import { DOCK_X, START_HEIGHT, START_X } from '../core/constants';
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
import type { FlightInput, FlightResult, FlightState, FlightSummary, Insets, Phase, RegionId, SaveData } from '../core/types';
import { createFlightSim } from '../sim/flight';
import { createLaunch } from '../sim/launch';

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
    const stats = economy.stats(store.get());
    const from = deps.debugStart;
    sim = createFlightSim({ stats, terrain: world, launch: shot, startX: from?.x ?? START_X, startY: from?.y ?? startY() });
    field = world.createPickupField(seed);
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
    const summary: FlightSummary = {
      seed,
      body: store.get().body,
      distance: docked ? DOCK_X : Math.max(0, Math.floor(state.x)),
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
    };
    const before: SaveData = structuredClone(store.get());
    const payout = economy.payout(summary, before);
    const firstDock = docked && !before.docked;
    result = { summary, payout, newBest: summary.distance > before.best, previousBest: before.best, firstDock };
    store.update((d) => {
      d.coins += payout.total;
      d.best = Math.max(d.best, summary.distance);
      d.farthest = Math.max(d.farthest, summary.farthestIndex);
      d.docked = d.docked || docked;
      d.stats.flights += 1;
      d.stats.totalDistance += summary.distance;
      d.stats.totalCoins += payout.total;
      d.stats.perfectStreak = summary.perfects === 2 ? d.stats.perfectStreak + 1 : 0;
    });
    platform.score(summary.distance);
    // The list of the rocket that was flown (ids as on Toki: tincan, kite, dart, pebble, anvil).
    platform.score(summary.distance, summary.body);
    if (docked) bus.emit('docked', { first: firstDock });
    bus.emit('flight:end', result);
    if (firstDock) setPhase('ending');
    else resultsIn = RESULTS_DELAY;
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
    sim.step(dt, phase === 'flight' ? input.read() : NO_INPUT);

    for (const ev of sim.drainEvents()) {
      if (ev.type === 'boost') bus.emit('boost', { on: ev.on });
      else if (ev.type === 'fuelEmpty') bus.emit('fuel:empty', {});
      else if (ev.type === 'layer') {
        if (ev.to === 'high') reachedHigh = true;
        bus.emit('layer', { from: ev.from, to: ev.to });
      } else if (ev.type === 'skip') bus.emit('skip', ev);
      else if (ev.type === 'tumble') bus.emit('tumble', ev);
      else bus.emit('touch', ev);
    }

    const stats = economy.stats(store.get());
    for (const hit of field.update(s, dt, stats.magnet)) {
      coins += hit.coins;
      if (hit.pickup.kind === 'fuel') fuelCans += 1;
      if (hit.pickup.kind === 'ring') rings += 1;
      if (hit.fuel > 0) sim.addFuel(hit.fuel);
      if (hit.speed > 0) sim.push(hit.speed);
      bus.emit('pickup', { kind: hit.pickup.kind, x: hit.pickup.x, y: hit.pickup.y, coins: hit.coins, worth: hit.coins * stats.coinValue, fuel: hit.fuel, speed: hit.speed, chain: hit.chain });
    }
    for (const length of field.drainEndedChains()) bus.emit('chain:end', { length });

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
