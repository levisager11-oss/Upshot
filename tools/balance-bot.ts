/**
 * The balance bot: a headless simulated player that plays whole careers of Upshot from a fresh
 * save, through the real game session (src/game/session.ts), the real flight physics, the real
 * pickup field and the real economy and shop. Only the hands are fake: a tapper that taps the
 * launch bars with a skill-dependent timing error, and a pilot that tilts and boosts.
 *
 *   npx tsx tools/balance-bot.ts [--seeds 20] [--skill mid|low|high|all] [--verbose]
 *                                [--flights 120] [--beyond 10] [--checks]
 *
 * Everything the tests need is exported; the command line part runs only when this file is the
 * program that was started.
 */
import { BODIES, DOCK_X, MAX_LEVEL, SIM_DT, START_HEIGHT, START_X, TRACKS } from '../src/core/constants';
import type { Economy, InputSource, PickupField, Platform, SaveStore, ShopService, World } from '../src/core/contracts';
import { createBus } from '../src/core/events';
import { createRng, type Rng } from '../src/core/math';
import type {
  BodyId,
  FlightInput,
  FlightResult,
  FlightState,
  LayerId,
  Levels,
  RocketStats,
  SaveData,
  TrackId,
} from '../src/core/types';
import { DRAG_BASE, DRAG_INDUCED, DRAG_K, GRAVITY, LIFT_DENSITY_EXP, LIFT_K, LIFT_SPEED_KNEE, STALL_ALPHA, WING_GLIDE } from '../src/data/tuning';
import { DISTANCE_COINS_PER_METRE } from '../src/data/upgrades';
import { airDensity, createFlightSim } from '../src/sim/flight';
import { launchSpeedFor } from '../src/sim/launch';
import { createGame, type Game } from '../src/game/session';
import { freshSave } from '../src/save/save';
import { createEconomy, createShop } from '../src/sim/economy';
import { createWorld } from '../src/sim/world';

/* ───────────── Skill ───────────── */

export type Skill = 'low' | 'mid' | 'high';
export const SKILL_LIST: readonly Skill[] = ['low', 'mid', 'high'];

/** How good the hands are. Every number is in seconds, radians or plain shares. */
export interface SkillDef {
  /** Spread (standard deviation, s) of a tap around the moment the marker is in the perfect zone. */
  tapSd: number;
  /** Seconds between two decisions (the input is held in between). */
  react: number;
  /** Random wobble of the nose (rad, slowly drifting). */
  wobble: number;
  /** The speed this pilot glides at, as a multiple of the best glide speed: a range, picked per flight. */
  pace: readonly [number, number];
  /** How firmly it corrects speed (path angle per share of speed off its pace). */
  hold: number;
  /** How far ahead (s of flight) the pilot notices pickups, and the share of chances it takes. */
  look: number;
  grab: number;
  /** How much path change (rad) it will make to reach a pickup. */
  reach: number;
  /** Seconds before touchdown the pilot starts flattening out, and the path angle it aims for (rad, below level). */
  flareT: number;
  flareAngle: readonly [number, number];
  /** Chance per flight that the pilot forgets to flatten out at all. */
  flareMiss: number;
  /** Climb angle while boosting (rad). */
  climb: number;
  /** Chance per flight of heading for water to touch down on when it is near. */
  water: number;
}

export const SKILLS: Record<Skill, SkillDef> = {
  low: {
    tapSd: 0.09, react: 0.26, wobble: 0.06, pace: [0.75, 1.7], hold: 0.35, look: 1.3, grab: 0.5, reach: 0.1,
    flareT: 0.8, flareAngle: [0.1, 0.32], flareMiss: 0.3, climb: 0.8, water: 0,
  },
  mid: {
    tapSd: 0.055, react: 0.17, wobble: 0.035, pace: [0.95, 1.4], hold: 0.7, look: 2.2, grab: 0.75, reach: 0.16,
    flareT: 1.3, flareAngle: [0.05, 0.16], flareMiss: 0.12, climb: 0.6, water: 0.3,
  },
  high: {
    tapSd: 0.028, react: 0.1, wobble: 0.015, pace: [1.0, 1.25], hold: 1, look: 3, grab: 0.95, reach: 0.22,
    flareT: 1.8, flareAngle: [0.03, 0.09], flareMiss: 0.02, climb: 0.5, water: 0.8,
  },
};

/* ───────────── Pilot style ───────────── */

export type LayerPref = LayerId;

/** What kind of player flies. `abuse` pilots try to break one mechanic on purpose. */
export interface Style {
  layer: LayerPref;
  /** Steers toward pickups at all. */
  pickups: boolean;
  /** Flattens out before touching down. */
  flare: boolean;
  /** Tries to break something: endless skipping, ring hunting, fuel farming, nose pumping, hugging the ground. */
  abuse?: 'skip' | 'rings' | 'fuel' | 'pump' | null;
  /** Leaves flights this long (s) as if a person gave up (protects the tools from endless flights). */
  maxTime?: number;
}

export const DEFAULT_STYLE: Style = { layer: 'mid', pickups: true, flare: true };

/** Height bands (m above sea level) each layer preference cruises in. */
export const BANDS: Record<LayerPref, readonly [number, number]> = {
  low: [40, 120],
  mid: [220, 420],
  high: [560, 900],
};

/* ───────────── Maths the pilot uses ───────────── */

const atan2 = Math.atan2;
const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

/** Lift coefficient of the best glide (below the lift knee) for these stats. */
function bestCl(stats: RocketStats): number {
  const induced = DRAG_INDUCED * Math.pow(Math.max(0.01, stats.lift), 2 - 2 * WING_GLIDE);
  return Math.min(1, Math.sqrt(DRAG_BASE / induced));
}

/** The angle of attack (rad) of the best glide, for these stats. */
export function bestGlideAlpha(stats: RocketStats): number {
  // The steady-state optimum, a little higher: a real glide is never quite steady.
  return bestCl(stats) * STALL_ALPHA * 1.25;
}

/** Speed (m/s) of the best glide at height y, and the glide ratio there. */
export function bestGlide(stats: RocketStats, y: number): { speed: number; ratio: number } {
  const rho = airDensity(y);
  const cl = bestCl(stats);
  const g = GRAVITY * stats.gravity;
  const liftPer = LIFT_K * stats.lift * Math.pow(rho, LIFT_DENSITY_EXP) * cl;
  let speed = Math.sqrt(g / liftPer);
  if (speed > LIFT_SPEED_KNEE) speed = g / (liftPer * LIFT_SPEED_KNEE);
  const induced = DRAG_INDUCED * Math.pow(Math.max(0.01, stats.lift), 2 - 2 * WING_GLIDE);
  const drag = DRAG_K * stats.drag * rho * speed * speed * (DRAG_BASE + induced * cl * cl);
  return { speed, ratio: g / Math.max(1e-6, drag) };
}

/** Angle of attack (rad) that makes `load` times the rocket's weight in lift at this height and speed. */
export function alphaFor(stats: RocketStats, y: number, speed: number, load: number): number {
  const v = Math.max(5, speed);
  const knee = v < LIFT_SPEED_KNEE ? v : LIFT_SPEED_KNEE;
  const cl = (load * GRAVITY * stats.gravity) / (LIFT_K * stats.lift * Math.pow(airDensity(y), LIFT_DENSITY_EXP) * v * knee);
  return Math.min(1, cl) * STALL_ALPHA;
}

/* ───────────── The pilot ───────────── */

export interface PilotContext {
  state: FlightState;
  stats: RocketStats;
  world: World;
  field: PickupField | null;
}

export type Pilot = (ctx: PilotContext) => FlightInput;

/**
 * A believable pilot: boosts to climb into its layer, then glides holding a speed a little
 * above the best glide speed (nose down when slow, up when fast), steers a little toward pickups
 * it notices, and flattens out before touching down. Its hands are as good as its skill.
 */
/**
 * The same skill flown calmly, as a person imagines a flight when weighing an upgrade: no wobble,
 * the middle of its pace and flare, no forgotten flare.
 */
export function calm(skill: Skill): SkillDef {
  const sk = SKILLS[skill];
  const mid = (r: readonly [number, number]): readonly [number, number] => [(r[0] + r[1]) / 2, (r[0] + r[1]) / 2];
  return { ...sk, wobble: 0, pace: mid(sk.pace), flareAngle: mid(sk.flareAngle), flareMiss: 0, grab: 1, water: 0 };
}

/**
 * How far ahead of the rocket the flight camera shows (m): about 70 m on an upright phone at
 * gliding speed, up to about 140 m at high speed.
 */
export function viewAhead(speed: number): number {
  return Math.min(140, Math.max(70, 70 + (speed - 50) * 0.7));
}

export function createPilot(skillId: Skill | SkillDef, style: Style, rng: Rng): Pilot {
  const sk = typeof skillId === 'string' ? SKILLS[skillId] : skillId;
  const band = BANDS[style.layer];
  const pace = rng.range(sk.pace[0], sk.pace[1]);
  // The nose a pilot holds for gliding: flying at `pace` times the best speed needs 1/pace² the lift.
  const trimShare = 1 / (pace * pace);
  const flareAngle = rng.range(sk.flareAngle[0], sk.flareAngle[1]);
  const flares = style.flare && !rng.chance(sk.flareMiss);
  const seeksWater = rng.chance(sk.water);
  const out: FlightInput = { tilt: 0, boost: false, aim: null };
  let next = 0;
  let wobble = 0;
  let target: { x: number; y: number; kind: string } | null = null;
  /** A pickup the pilot chose to leave alone stays left alone (it does not re-roll every tick). */
  const skipped = new Set<number>();
  const maxAlpha = STALL_ALPHA * 0.95;

  return ({ state: s, stats, world, field }) => {
    if (s.t < next) return out;
    next = s.t + sk.react;
    wobble = wobble * 0.6 + rng.range(-1, 1) * sk.wobble;
    const speed = s.speed;
    const path = speed > 0.5 ? atan2(s.vy, s.vx) : s.angle;
    const ground = world.groundHeight(s.x);
    const h = s.y - ground;
    const glide = bestGlide(stats, s.y);
    const pace0 = glide.speed * pace;
    // The nose a pilot holds: its glide trim when slow, and when fast only what carries the
    // weight (holding the horizon instead of zooming up).
    const trim = Math.min(bestGlideAlpha(stats) * trimShare, alphaFor(stats, s.y, speed, Math.max(0.3, Math.cos(path))));
    const fuel = s.fuel > 0.05;

    if (style.abuse === 'pump') {
      // Swings the nose up and down hard, hoping to pump energy out of the air.
      out.aim = Math.floor(s.t / 0.6) % 2 === 0 ? 1 : -0.6;
      out.boost = false;
      return out;
    }

    // Where the rocket wants to go: a path angle (rad).
    let boost = false;
    // Gliding: the nose sits at the pilot's trim; only when far too slow or too fast does it
    // push the nose down or pull it up (null = just hold the trim).
    let gamma: number | null = null;
    const glidePath = -Math.atan(1 / Math.max(1, glide.ratio));
    const off = (speed - pace0) / pace0;
    if (off < -0.35 || off > 0.8 || path > glidePath + 0.3 || path < glidePath - 0.45) {
      // Well off a steady glide (slow, very fast, climbing after the boost, or diving): steer the
      // path back toward it, a little lower when slow and a little higher when fast.
      gamma = glidePath + clamp(off * sk.hold, -0.3, s.y < band[1] ? 0.2 : 0);
    }
    if (fuel && s.y < band[1]) {
      boost = true;
      if (s.y < band[0]) {
        // Climb, but flatter while slow so a weak engine does not stall.
        gamma = speed < glide.speed * 0.8 ? 0.12 : sk.climb;
      } else gamma = 0.02;
    } else if (s.y > band[1] + 30) gamma = Math.min(gamma ?? path, -0.1);
    // Near the ground a pilot does not dive for speed.
    if (gamma !== null) gamma = Math.max(gamma, -clamp((h - 15) / 120, 0.04, 0.9));
    if (style.abuse === 'skip') {
      // Stays as low and flat as it can, to skip along the ground for ever.
      boost = fuel;
      gamma = h > 5 ? -0.04 : 0.02;
    }

    // Pickups: steer a little toward one ahead that is worth it and within reach.
    if (style.pickups && field && h > 12 && speed > glide.speed * 0.75) {
      if (target && target.x - s.x < 2) target = null;
      if (!target) {
        // Never past what the camera shows ahead: a person only steers for what is on screen.
        const ahead = Math.min(viewAhead(speed), Math.max(40, speed * sk.look));
        let best = 0;
        for (const p of field.visible(s.x + 8, s.x + ahead)) {
          if (skipped.has(p.id)) continue;
          const dx = p.x - s.x;
          const dy = p.y - s.y;
          const need = atan2(dy, dx);
          // Measured against where the pilot is heading anyway (its climb while climbing).
          const turn = need - (boost && gamma !== null ? gamma : path);
          // Pickups far outside its layer only count when they lie on the way there.
          if ((p.y < band[0] - 40 && p.y < s.y) || (p.y > band[1] + 60 && p.y > s.y)) continue;
          const reach = style.abuse ? sk.reach * 1.6 : sk.reach;
          if (Math.abs(turn) > reach) continue;
          // Climbing to it costs speed: only with speed to spare. Never into the ground.
          if (dy > 0 && dy > ((speed * speed) / (2 * GRAVITY)) * 0.35) continue;
          if (p.y - world.groundHeight(p.x) < 10) continue;
          let worthIt: number;
          if (p.kind === 'ring') worthIt = style.abuse === 'rings' ? 40 : 8;
          else if (p.kind === 'fuel') worthIt = s.fuel < s.fuelCapacity - 1 ? (style.abuse === 'fuel' ? 50 : 10) : 1;
          else worthIt = p.value;
          const score = worthIt / (1 + dx / 60) / (1 + Math.abs(turn) * 4);
          if (score > best) {
            if (!rng.chance(sk.grab)) {
              skipped.add(p.id);
              continue;
            }
            best = score;
            target = { x: p.x, y: p.y, kind: p.kind };
          }
        }
      }
      if (target) {
        const need = atan2(target.y - s.y, target.x - s.x);
        // Rings are aimed at their middle; coins and fuel only need to come within reach.
        const ref = boost && gamma !== null ? gamma : path;
        gamma = ref + clamp(need - ref, -sk.reach * 1.3, sk.reach * 1.3);
      }
    } else target = null;

    // Coming down: flatten out for a skip (over water if it is close and the pilot thinks of it).
    const sinkTime = s.vy < -0.5 ? h / -s.vy : Infinity;
    if (flares && !boost && style.abuse !== 'skip') {
      // Rounds out as the ground comes up: the path flattens with the time left to the ground,
      // reaching its flare angle right at touchdown, so speed is not bled off early.
      const flare = sinkTime < sk.flareT || h < 8;
      if (seeksWater && !flare && sinkTime < sk.flareT * 3 && world.surfaceAt(s.x) !== 'water') {
        // Stretch the glide a little if water is just ahead.
        const reachX = s.x + s.vx * sinkTime * 1.4;
        if (world.surfaceAt(reachX) === 'water') gamma = path + 0.03;
      }
      if (flare) {
        gamma = -Math.max(flareAngle, Math.min(-path, h / Math.max(10, speed * 0.9)));
        target = null;
      }
    }

    let aim: number;
    if (boost) aim = clamp((gamma ?? path) + trim * 0.5, path - maxAlpha, path + maxAlpha);
    else if (gamma === null) aim = path + trim;
    else aim = path + clamp(trim + (gamma - path) * 1.4, -maxAlpha, maxAlpha);
    out.aim = aim + wobble;
    out.boost = boost;
    return out;
  };
}

/* ───────────── How good is the pilot's glide? ───────────── */

const FLAT: { groundHeight(x: number): number; surfaceAt(x: number): 'land' } = { groundHeight: () => 0, surfaceAt: () => 'land' };

/**
 * Glides from `from` metres down to `to` metres without fuel or pickups, and returns the distance
 * covered. With `alpha` the nose is held exactly that far above the path (the textbook way); without
 * it the skill's pilot flies.
 */
export function glideDistance(stats: RocketStats, skill: Skill | null, opts: { alpha?: number; seed?: number; from?: number; to?: number } = {}): { distance: number; time: number } {
  const from = opts.from ?? 700;
  const to = opts.to ?? 200;
  const g = bestGlide(stats, from);
  const st = { ...stats, fuelCapacity: 0 };
  const sim = createFlightSim({
    stats: st, terrain: FLAT,
    launch: { power: 1, angle: -0.15, speed: g.speed, perfectPower: false, perfectAngle: false },
    startX: 0, startY: from,
  });
  const pilot = skill ? createPilot(skill, { layer: 'high', pickups: false, flare: false }, createRng(opts.seed ?? 1)) : null;
  const w = world();
  const s = sim.state;
  const input: FlightInput = { tilt: 0, boost: false, aim: 0 };
  while (s.y > to && s.t < 1000 && !s.ended) {
    if (pilot) sim.step(SIM_DT, pilot({ state: s, stats: st, world: w, field: null }));
    else {
      input.aim = Math.atan2(s.vy, s.vx) + (opts.alpha ?? 0);
      sim.step(SIM_DT, input);
    }
  }
  return { distance: s.x, time: s.t };
}

/** The best glide over a sweep of steady angles of attack. */
export function bestGlideDistance(stats: RocketStats, from = 700, to = 200): { distance: number; time: number; alpha: number } {
  let best = { distance: 0, time: 0, alpha: 0 };
  for (let a = 0; a <= 0.3; a += 0.005) {
    const r = glideDistance(stats, null, { alpha: a, from, to });
    if (r.distance > best.distance) best = { ...r, alpha: a };
  }
  return best;
}

/* ───────────── Tapping the launch bars ───────────── */

/** Seconds into a swing (period = there and back) when the marker first passes `value` going up. */
function riseTime(value: number, period: number): number {
  return (value * period) / 2;
}

/* ───────────── One flight through the real session ───────────── */

export interface FlightRecord {
  /** 1-based flight number in the career. */
  n: number;
  result: FlightResult;
  body: BodyId;
  levels: Levels;
  /** Seconds in the air (from the catapult to the stop). */
  duration: number;
  /** Seconds spent in each layer. */
  layerTime: Record<LayerId, number>;
  /** Skips by surface. */
  skipsLand: number;
  skipsWater: number;
  tumbled: boolean;
  /** Distance flown after the first touchdown. */
  afterTouch: number;
  /** Flight was cut off by the time limit (an endless flight). */
  timedOut: boolean;
  perfects: number;
}

export interface Harness {
  game: Game;
  store: SaveStore;
  shop: ShopService;
  economy: Economy;
  world: World;
  /** Taps the launch bars and flies one flight to its end. */
  fly(skill: Skill, style: Style, rng: Rng): FlightRecord;
}

const PLATFORM: Platform = { inToki: false, score() {}, achievement() {}, event() {} };

let sharedWorld: World | null = null;
let sharedEconomy: Economy | null = null;
export function world(): World {
  return (sharedWorld ??= createWorld());
}
export function economy(): Economy {
  return (sharedEconomy ??= createEconomy());
}

/** A save store that only lives in memory. */
function memoryStore(save: SaveData): SaveStore {
  let data = save;
  return {
    get: () => data,
    update: (change) => change(data),
    reset: () => {
      data = freshSave();
    },
  };
}

export function createHarness(save: SaveData = freshSave(), seed = 1): Harness {
  const bus = createBus();
  const store = memoryStore(save);
  const eco = economy();
  const w = world();
  let tapFn: (() => void) | null = null;
  let current: FlightInput = { tilt: 0, boost: false, aim: null };
  const input: InputSource = {
    device: 'mouse',
    read: () => current,
    setMode() {},
    onTap(fn) {
      tapFn = fn;
      return () => {};
    },
    onAction: () => () => {},
    onDevice: () => () => {},
    setAimOrigin() {},
    touchInsets: () => ({ left: 0, right: 0, top: 0, bottom: 0 }),
  };
  const game = createGame({ bus, store, economy: eco, world: w, platform: PLATFORM, input, seed });
  const shop = createShop(store, eco, bus);
  let flights = 0;

  let skipsLand = 0;
  let skipsWater = 0;
  let tumbled = false;
  let touchX = -1;
  bus.on('skip', (e) => {
    if (e.surface === 'water') skipsWater++;
    else skipsLand++;
    if (touchX < 0) touchX = e.x;
  });
  bus.on('tumble', (e) => {
    tumbled = true;
    if (touchX < 0) touchX = e.x;
  });
  bus.on('touch', (e) => {
    if (touchX < 0) touchX = e.x;
  });

  const fly = (skillId: Skill, style: Style, rng: Rng): FlightRecord => {
    const sk = SKILLS[skillId];
    flights++;
    skipsLand = skipsWater = 0;
    tumbled = false;
    touchX = -1;
    current = { tilt: 0, boost: false, aim: null };
    if (game.phase === 'ending') game.closeEnding();
    game.startFlight();
    const launch = game.launch()!;
    const zoneP = launch.state.powerZone.center;
    const zoneA = launch.state.angleZone.center;
    // A person waits for the marker to come up into the zone and taps, a little early or late.
    const tapP = Math.max(0.05, riseTime(zoneP, 1.5) + rng.range(-1, 1) * 0 + gauss(rng) * sk.tapSd);
    const tapA = Math.max(0.05, riseTime(zoneA, 1.7) + gauss(rng) * sk.tapSd);
    let t = 0;
    while (game.launch()?.state.stage === 'power') {
      game.step(SIM_DT);
      t += SIM_DT;
      if (t >= tapP) tapFn?.();
    }
    t = 0;
    while (game.launch()?.state.stage === 'angle') {
      game.step(SIM_DT);
      t += SIM_DT;
      if (t >= tapA) tapFn?.();
    }
    const perfects = (launch.state.perfectPower ? 1 : 0) + (launch.state.perfectAngle ? 1 : 0);
    while (game.phase === 'launch') game.step(SIM_DT);
    const pilot = createPilot(skillId, style, rng.fork(77));
    const layerTime: Record<LayerId, number> = { low: 0, mid: 0, high: 0 };
    const maxTime = style.maxTime ?? 900;
    let timedOut = false;
    const stats = game.stats();
    while (game.phase === 'flight') {
      const s = game.flight()!;
      if (s.ended) {
        game.step(SIM_DT);
        continue;
      }
      if (s.t > maxTime) {
        timedOut = true;
        game.endFlight();
        break;
      }
      current = pilot({ state: s, stats, world: w, field: game.pickups() });
      layerTime[s.layer] += SIM_DT;
      game.step(SIM_DT);
    }
    if (game.phase === 'ending') game.closeEnding();
    const result = game.lastResult()!;
    const save = store.get();
    return {
      n: flights,
      result,
      body: result.summary.body,
      levels: { ...save.levels },
      duration: result.summary.duration,
      layerTime,
      skipsLand,
      skipsWater,
      tumbled,
      afterTouch: touchX < 0 ? 0 : result.summary.distance - touchX,
      timedOut,
      perfects,
    };
  };

  return { game, store, shop, economy: eco, world: w, fly };
}

/** Standard normal from the seeded generator. */
export function gauss(rng: Rng): number {
  const u = Math.max(1e-9, rng.next());
  const v = rng.next();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/** A save with the given levels and body (all bodies owned), for experiments and tests. */
export function makeSave(levels: Partial<Levels> | number, body: BodyId = 'tincan', extra: Partial<SaveData> = {}): SaveData {
  const s = freshSave();
  for (const t of TRACKS) s.levels[t] = typeof levels === 'number' ? levels : levels[t] ?? 0;
  s.bodies = [...BODIES];
  s.body = body;
  s.best = 1e9;
  s.farthest = 5;
  return { ...s, ...extra };
}

/** Flies one flight with the given save, skill and style; the save is not changed. */
export function flyWith(save: SaveData, skill: Skill, style: Style, seed: number): FlightRecord {
  const h = createHarness(structuredClone(save), seed);
  return h.fly(skill, style, createRng(seed * 7919 + 13));
}


/* ───────────── A quick flight for the shopper's estimates ───────────── */

export interface QuickResult {
  distance: number;
  /** Raw coins picked up. */
  coins: number;
  duration: number;
  /** Coins the flight pays without one-time bonuses (collected and distance, coin value applied). */
  income: number;
}

/**
 * A flight straight on the flight sim and pickup field, without the session: what a player
 * imagines when they weigh an upgrade. Same physics and pickups, a fixed good launch.
 */
export function quickFlight(stats: RocketStats, docked: boolean, skill: Skill, style: Style, seed: number): QuickResult {
  const w = world();
  const rng = createRng(seed * 31 + 7);
  const sk = SKILLS[skill];
  // A typical launch for this skill: on the zones, with its usual share of perfect taps (in expectation).
  const share = perfectShare(sk.tapSd);
  const perfects = share * 2;
  const power = 0.85;
  const angle = (40 * Math.PI) / 180;
  const launch = { power, angle, speed: launchSpeedFor(stats, power, perfects), perfectPower: false, perfectAngle: false };
  const startY = w.groundHeight(START_X) + START_HEIGHT;
  const sim = createFlightSim({ stats, terrain: w, launch, startX: START_X, startY });
  const field = w.createPickupField(seed);
  const pilot = createPilot(calm(skill), style, rng.fork(77));
  const maxTime = style.maxTime ?? 600;
  let coins = 0;
  const s = sim.state;
  while (!s.ended && s.t < maxTime) {
    sim.step(SIM_DT, pilot({ state: s, stats, world: w, field }));
    for (const hit of field.update(s, SIM_DT, stats.magnet)) {
      coins += hit.coins;
      if (hit.fuel > 0) sim.addFuel(hit.fuel);
      if (hit.speed > 0) sim.push(hit.speed);
    }
    if (!docked && s.x >= DOCK_X && !s.grounded) break;
  }
  const distance = !docked && s.x >= DOCK_X ? DOCK_X : Math.max(0, Math.floor(s.x));
  const income = Math.round(coins * stats.coinValue) + Math.floor(distance * DISTANCE_COINS_PER_METRE * stats.coinValue);
  return { distance, coins, duration: s.t, income };
}

/** Share of taps that land in a perfect zone for a timing spread (s): zone ± 0.04 of a bar swinging at about 1.25 per second. */
export function perfectShare(tapSd: number): number {
  // P(|N(0, sd)| < 0.032 s) by a short erf series.
  const z = 0.032 / (tapSd * Math.SQRT2);
  const t = 1 / (1 + 0.3275911 * z);
  const erf = 1 - (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t) * Math.exp(-z * z);
  return erf;
}

/* ───────────── The shopper ───────────── */

export interface Purchase {
  /** Flight number before which it was bought. */
  before: number;
  what: TrackId | BodyId;
  level: number;
  cost: number;
}

export interface Plan {
  layer: LayerPref;
  body: BodyId;
  /** Estimated distance and income of the plan's next flight. */
  distance: number;
  income: number;
}

export const EVAL_SEEDS = [11, 23, 37];

/** What a flight with these stats is worth to the player: farther first, coins second. */
function worth(r: { distance: number; income: number }): number {
  return r.distance + r.income * 4;
}

export interface Shopper {
  /** Shops between flights: buys what it thinks is best, picks body and layer. Returns what it bought. */
  visit(before: number): Purchase[];
  plan(): Plan;
}

export function createShopper(h: Harness, skill: Skill, rng: Rng, opts: { layers?: readonly LayerPref[] } = {}): Shopper {
  const layers = opts.layers ?? (['low', 'mid', 'high'] as const);
  const cache = new Map<string, { distance: number; income: number }>();
  let plan: Plan = { layer: layers[0]!, body: 'tincan', distance: 0, income: 0 };

  const estimate = (body: BodyId, levels: Levels, layer: LayerPref): { distance: number; income: number } => {
    const save = h.store.get();
    const key = `${body}|${TRACKS.map((t) => levels[t]).join('')}|${layer}|${save.docked ? 1 : 0}`;
    const hit = cache.get(key);
    if (hit) return hit;
    const stats = h.economy.statsFor(body, levels);
    let distance = 0;
    let income = 0;
    for (const seed of EVAL_SEEDS) {
      // Flown on past the dock, so "how much farther" still shows near 10 km.
      const r = quickFlight(stats, true, skill, { layer, pickups: true, flare: true }, seed);
      distance += r.distance / EVAL_SEEDS.length;
      income += r.income / EVAL_SEEDS.length;
    }
    const out = { distance, income };
    cache.set(key, out);
    return out;
  };

  /** The best layer and its estimate for a body and levels. */
  const bestLayer = (body: BodyId, levels: Levels): { layer: LayerPref; distance: number; income: number } => {
    let best = { layer: layers[0]!, distance: 0, income: 0 };
    let bestW = -1;
    for (const layer of layers) {
      const e = estimate(body, levels, layer);
      if (worth(e) > bestW) {
        bestW = worth(e);
        best = { layer, ...e };
      }
    }
    return best;
  };

  const choose = (): void => {
    const save = h.store.get();
    let best: Plan = plan;
    let bestW = -1;
    for (const body of save.bodies) {
      const e = bestLayer(body, save.levels);
      if (worth(e) > bestW) {
        bestW = worth(e);
        best = { body, layer: e.layer, distance: e.distance, income: e.income };
      }
    }
    plan = best;
    if (save.body !== best.body) h.shop.selectBody(best.body);
  };

  const visit = (before: number): Purchase[] => {
    const bought: Purchase[] = [];
    choose();
    for (let guard = 0; guard < 40; guard++) {
      const save = h.store.get();
      const base = worth(plan);
      // Every next level and every body for sale, scored by gain per coin.
      let bestScore = 0;
      let bestBuy: { what: TrackId | BodyId; cost: number; body: boolean } | null = null;
      let saveFor: { what: BodyId; cost: number; score: number } | null = null;
      for (const track of TRACKS) {
        const cost = h.economy.upgradeCost(track, save.levels[track]);
        if (cost === null) continue;
        const levels = { ...save.levels, [track]: save.levels[track] + 1 };
        const e = estimate(plan.body, levels, plan.layer);
        // A little credit for any level: a person expects every upgrade to help some.
        const gain = Math.max(0, worth(e) - base) + base * 0.01;
        const score = gain / cost;
        if (save.coins >= cost && score > bestScore) {
          bestScore = score;
          bestBuy = { what: track, cost, body: false };
        }
      }
      for (const body of BODIES) {
        const state = h.shop.bodyState(body);
        if (state !== 'ok' && state !== 'poor') continue;
        const cost = h.economy.body(body).cost;
        const e = bestLayer(body, save.levels);
        const gain = worth(e) - base;
        if (gain <= 0) continue;
        const score = gain / cost;
        if (state === 'ok' && score > bestScore) {
          bestScore = score;
          bestBuy = { what: body, cost, body: true };
        } else if (state === 'poor' && (!saveFor || score > saveFor.score)) saveFor = { what: body, cost, score };
      }
      // Saving up: when a body is clearly the better deal and not too far off, keep the coins.
      if (saveFor && saveFor.score > bestScore * 1.2 && saveFor.cost - save.coins < Math.max(1, plan.income) * 4) break;
      if (!bestBuy) break;
      if (bestBuy.body) h.shop.buyBody(bestBuy.what as BodyId);
      else h.shop.buyUpgrade(bestBuy.what as TrackId);
      const level = bestBuy.body ? 1 : h.store.get().levels[bestBuy.what as TrackId];
      bought.push({ before, what: bestBuy.what, level, cost: bestBuy.cost });
      choose();
    }
    // Small randomness a person has: now and then a different layer is tried.
    if (rng.chance(0.05)) plan = { ...plan, layer: layers[rng.int(0, layers.length - 1)]! };
    return bought;
  };

  return { visit, plan: () => plan };
}

/* ───────────── A whole career ───────────── */

/** Seconds a person spends per shop visit and per launch, on top of the flights themselves. */
export const SHOP_SECONDS = 20;
export const LAUNCH_SECONDS = 6;

export interface CareerOptions {
  seed: number;
  skill: Skill;
  /** Stop after this many flights at most. */
  maxFlights?: number;
  /** Flights to keep playing after the first docking. */
  afterDock?: number;
  /** Layers the player is willing to fly in (all by default). */
  layers?: readonly LayerPref[];
  /** Pilot overrides (for example no pickups). */
  style?: Partial<Style>;
}

export interface Career {
  seed: number;
  skill: Skill;
  flights: FlightRecord[];
  purchases: Purchase[];
  /** Flight number that first reached each route region (index 0..5), or null. */
  regionAt: (number | null)[];
  /** Play time (s) up to and including each flight. */
  timeAt: number[];
  dockAt: number | null;
  dockTime: number | null;
  /** Share of all upgrade and body coins spent when docking (0..1). */
  boughtAtDock: number | null;
  /** Share of all upgrade levels and bodies (counted, not by price) owned when docking (0..1). */
  itemsAtDock: number | null;
  /** Longest stretch of flights with nothing affordable to buy. */
  longestDry: number;
  /** Layer and body flown per flight. */
  layers: LayerPref[];
}

/** Coins for every upgrade level and every body. */
export function totalPrice(eco: Economy = economy()): number {
  let sum = 0;
  for (const t of TRACKS) for (let l = 0; l < MAX_LEVEL; l++) sum += eco.upgradeCost(t, l) ?? 0;
  for (const b of BODIES) sum += eco.body(b).cost;
  return sum;
}

export function spent(save: SaveData, eco: Economy = economy()): number {
  let sum = 0;
  for (const t of TRACKS) for (let l = 0; l < save.levels[t]; l++) sum += eco.upgradeCost(t, l) ?? 0;
  for (const b of save.bodies) sum += eco.body(b).cost;
  return sum;
}

/** Share of every upgrade level and body (counted) that the save owns (0..1). */
export function ownedItems(save: SaveData): number {
  let n = save.bodies.length - 1;
  for (const t of TRACKS) n += save.levels[t];
  return n / (TRACKS.length * MAX_LEVEL + BODIES.length - 1);
}

/** Is any upgrade or body affordable right now? */
function anythingAffordable(h: Harness): boolean {
  for (const t of TRACKS) if (h.shop.upgradeState(t) === 'ok') return true;
  for (const b of BODIES) if (h.shop.bodyState(b) === 'ok') return true;
  return false;
}

export function runCareer(o: CareerOptions): Career {
  const h = createHarness(freshSave(), o.seed * 1000);
  const rng = createRng(o.seed * 2654435761);
  const shopper = createShopper(h, o.skill, rng.fork(5), { layers: o.layers });
  const total = totalPrice(h.economy);
  const c: Career = {
    seed: o.seed, skill: o.skill, flights: [], purchases: [], regionAt: [0, null, null, null, null, null], timeAt: [],
    dockAt: null, dockTime: null, boughtAtDock: null, itemsAtDock: null, longestDry: 0, layers: [],
  };
  let time = 0;
  let dry = 0;
  const max = o.maxFlights ?? 150;
  for (let n = 1; n <= max; n++) {
    if (n > 1) {
      const bought = shopper.visit(n);
      if (bought.length > 0) time += SHOP_SECONDS;
      c.purchases.push(...bought);
      // Dry stretch: flights in a row where nothing at all could be bought.
      if (bought.length === 0 && !anythingAffordable(h)) dry++;
      else dry = 0;
      c.longestDry = Math.max(c.longestDry, dry);
    } else shopper.visit(n);
    const plan = shopper.plan();
    const style: Style = { ...DEFAULT_STYLE, layer: plan.layer, ...o.style };
    const rec = h.fly(o.skill, style, rng.fork(1000 + n));
    time += rec.duration + LAUNCH_SECONDS;
    c.flights.push(rec);
    c.layers.push(plan.layer);
    c.timeAt.push(time);
    const far = h.store.get().farthest;
    for (let i = 1; i <= far; i++) if (c.regionAt[i] === null) c.regionAt[i] = n;
    if (c.dockAt === null && h.store.get().docked) {
      c.dockAt = n;
      c.dockTime = time;
      c.boughtAtDock = spent(h.store.get(), h.economy) / total;
      c.itemsAtDock = ownedItems(h.store.get());
    }
    if (c.dockAt !== null && n - c.dockAt >= (o.afterDock ?? 0)) break;
  }
  return c;
}

/* ───────────── Reports ───────────── */

/** Flights and minutes to each region and to docking, per career. */
export interface CareerSummary {
  seed: number;
  skill: Skill;
  /** Flight number first reaching coast … spaceport (index 1..5), then docking (index 6). */
  flights: (number | null)[];
  minutes: (number | null)[];
  firstFlight: number;
  boughtAtDock: number | null;
  itemsAtDock: number | null;
  longestDry: number;
  /** Share of the flight income (collected + distance) that came from coins grabbed. */
  coinShare: number;
}

export function summarize(c: Career): CareerSummary {
  const at = (n: number | null): number | null => (n === null ? null : +(c.timeAt[n - 1]! / 60).toFixed(1));
  const flights = [...c.regionAt.slice(1), c.dockAt].map((n) => n ?? null);
  const minutes = flights.map(at);
  const pays = c.flights.map((f) => f.result.payout);
  const coins = pays.reduce((a, p) => a + p.collected, 0);
  const all = pays.reduce((a, p) => a + p.collected + p.distance, 0);
  return {
    seed: c.seed, skill: c.skill, flights: [null, ...flights].slice(1), minutes, firstFlight: c.flights[0]?.result.summary.distance ?? 0,
    boughtAtDock: c.boughtAtDock, itemsAtDock: c.itemsAtDock, longestDry: c.longestDry, coinShare: all > 0 ? coins / all : 0,
  };
}

function stat(values: (number | null)[]): string {
  const v = values.filter((x): x is number => x !== null);
  if (v.length === 0) return '-';
  v.sort((a, b) => a - b);
  const mean = v.reduce((a, b) => a + b, 0) / v.length;
  const miss = values.length - v.length;
  return `${mean.toFixed(1)} (${v[0]}..${v[v.length - 1]})${miss ? ` +${miss} never` : ''}`;
}

/** Runs of the same value: "tincan 1-5, kite 6-19, …". */
function spans(list: string[]): string {
  const out: string[] = [];
  let start = 0;
  for (let i = 1; i <= list.length; i++) {
    if (i === list.length || list[i] !== list[start]) {
      out.push(`${list[start]} ${start + 1}${i - 1 > start ? `-${i}` : ''}`);
      start = i;
    }
  }
  return out.join(', ');
}

export function printCareer(c: Career, verbose: boolean, log: (s: string) => void = console.log): void {
  const s = summarize(c);
  const names = ['coast', 'desert', 'mountains', 'city', 'spaceport', 'dock'];
  log(`career ${c.skill} seed ${c.seed}: ` + names.map((n, i) => `${n} #${s.flights[i] ?? '-'} (${s.minutes[i] ?? '-'} min)`).join(', '));
  log(`  first flight ${s.firstFlight} m; bought at dock ${s.itemsAtDock === null ? '-' : Math.round(s.itemsAtDock * 100)}% of items, ${s.boughtAtDock === null ? '-' : Math.round(s.boughtAtDock * 100)}% of coins; longest stretch with nothing to buy ${s.longestDry} flights; coins grabbed ${Math.round(s.coinShare * 100)}% of income`);
  const per: string[] = [];
  for (let i = 0; i < c.flights.length; i += 5) {
    const chunk = c.flights.slice(i, i + 5);
    const avg = chunk.reduce((a, f) => a + f.result.payout.total, 0) / chunk.length;
    const dist = chunk.reduce((a, f) => a + f.result.summary.distance, 0) / chunk.length;
    const dur = chunk.reduce((a, f) => a + f.duration, 0) / chunk.length;
    per.push(`${i + 1}-${i + chunk.length}: ${Math.round(avg)} coins, ${(dist / 1000).toFixed(1)} km, ${Math.round(dur)} s`);
  }
  log(`  per 5 flights: ${per.join(' | ')}`);
  log(`  bodies: ${spans(c.flights.map((f) => f.body))}`);
  log(`  layers: ${spans(c.layers)}`);
  const bought = new Map<number, string[]>();
  for (const p of c.purchases) bought.set(p.before, [...(bought.get(p.before) ?? []), `${p.what}${BODIES.includes(p.what as BodyId) ? '' : ' ' + p.level}`]);
  log(`  bought: ${[...bought].map(([n, list]) => `#${n} ${list.join(', ')}`).join('; ')}`);
  if (verbose) {
    for (const f of c.flights) {
      const sm = f.result.summary;
      const p = f.result.payout;
      log(
        `    #${String(f.n).padStart(3)} ${f.body.padEnd(6)} ${c.layers[f.n - 1]!.padEnd(4)} ${String(sm.distance).padStart(6)} m ${f.duration.toFixed(0).padStart(4)} s` +
          `  coins ${String(sm.coinsCollected).padStart(4)} fuel ${sm.fuelCans} rings ${sm.rings} (chain ${sm.bestChain}) skips ${f.skipsLand}+${f.skipsWater}${f.tumbled ? ' tumbled' : ''}` +
          `  pays ${p.total} (grabbed ${p.collected}, distance ${p.distance}, best ${p.best}, regions ${p.regions.reduce((a, r) => a + r.coins, 0)})`,
      );
    }
  }
}

export function printSummary(list: CareerSummary[], log: (s: string) => void = console.log): void {
  const names = ['coast', 'desert', 'mountains', 'city', 'spaceport', 'dock'];
  const skill = list[0]?.skill ?? '';
  log(`summary ${skill} over ${list.length} careers (mean (min..max)):`);
  names.forEach((n, i) => log(`  ${n.padEnd(10)} flight ${stat(list.map((s) => s.flights[i] ?? null)).padEnd(24)} minutes ${stat(list.map((s) => s.minutes[i] ?? null))}`));
  log(`  first flight m ${stat(list.map((s) => s.firstFlight))}`);
  log(`  bought at dock: items ${stat(list.map((s) => (s.itemsAtDock === null ? null : Math.round(s.itemsAtDock * 100))))} %, coins ${stat(list.map((s) => (s.boughtAtDock === null ? null : Math.round(s.boughtAtDock * 100))))} %`);
  log(`  longest stretch with nothing to buy ${stat(list.map((s) => s.longestDry))}; coins grabbed ${stat(list.map((s) => Math.round(s.coinShare * 100)))} % of income`);
}

/* ───────────── Command line ───────────── */

function main(argv: string[]): void {
  const arg = (name: string, fallback: string): string => {
    const i = argv.indexOf(`--${name}`);
    return i >= 0 && i + 1 < argv.length ? argv[i + 1]! : fallback;
  };
  const seeds = Number(arg('seeds', '20'));
  const skillArg = arg('skill', 'mid');
  const verbose = argv.includes('--verbose');
  const maxFlights = Number(arg('flights', '120'));
  const afterDock = Number(arg('beyond', '0'));
  const skills: Skill[] = skillArg === 'all' ? [...SKILL_LIST] : [skillArg as Skill];
  for (const skill of skills) {
    const list: CareerSummary[] = [];
    for (let seed = 1; seed <= seeds; seed++) {
      const c = runCareer({ seed, skill, maxFlights, afterDock });
      printCareer(c, verbose);
      list.push(summarize(c));
    }
    printSummary(list);
  }
}

const started = typeof process !== 'undefined' && process.argv[1] ? process.argv[1].replace(/\\/g, '/') : '';
if (started.endsWith('tools/balance-bot.ts') || started.endsWith('tools/balance-bot')) main(process.argv.slice(2));
