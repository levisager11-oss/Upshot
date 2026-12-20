/**
 * Space (2.0): everything above the edge of space on a flight through the Sky Gate. Star coins and
 * fuel cells to grab, satellites to tag by flying close, and rocks to dodge. Laid out stretch by
 * stretch from the flight's seed like the pickup field, and pure (no Three.js, runs in tests).
 * update() does not allocate once the stretches around the rocket exist.
 */
import { GATE_X, SPACE_TOP, SPACE_Y, STATION_X, STATION_Y } from '../core/constants';
import { createRng, smoothstep } from '../core/math';
import type { FlightState, LivePickup, PickupHit } from '../core/types';
import {
  FUEL_PER_CELL,
  KEEP_BEHIND,
  MAKE_AHEAD,
  PULL_SPEED_EXTRA,
  PULL_SPEED_FACTOR,
  ROCK_RADIUS,
  SAT_REACH,
  SPACE_CLEAR,
  SPACE_COIN_CHANCE,
  SPACE_FUEL_CHANCE,
  SPACE_ROCKS,
  SPACE_SAT_CHANCE,
  SPACE_STRETCH,
  SPACE_THIN,
  SPACE_THIN_AT,
  STAR_COIN_VALUE,
  STATION_CLEAR,
  TOUCH_REACH,
} from '../data/patterns';
import { ROCKET_RADIUS } from '../data/tuning';
import { shapeOffset } from './pickups';

/** A rock or a satellite. */
export interface SpaceObject {
  id: number;
  kind: 'rock' | 'sat';
  x: number;
  y: number;
  /** Size (m): a rock's radius; a satellite's span is about twice this. */
  r: number;
  /** 0..1, for the look (shape, spin). */
  seed: number;
  /** A rock that was hit, or a satellite that was tagged. */
  done: boolean;
}

export interface OrbitHits {
  pickups: PickupHit[];
  rocks: SpaceObject[];
  sats: SpaceObject[];
}

export interface OrbitField {
  update(state: FlightState, dt: number, magnet: number): OrbitHits;
  /** Star coins and fuel cells between x0 and x1 not taken yet. May reuse its array. */
  visible(x0: number, x1: number): readonly LivePickup[];
  /** Rocks and satellites between x0 and x1. May reuse its array. */
  objects(x0: number, x1: number): readonly SpaceObject[];
  /** Every item of one stretch (tests). */
  stretch(index: number): { pickups: readonly LivePickup[]; objects: readonly SpaceObject[] };
}

interface Item extends LivePickup {
  pulled: boolean;
}

interface Stretch {
  items: Item[];
  objects: SpaceObject[];
}

/** 1 up to the station, thinning to SPACE_THIN by SPACE_THIN_AT. */
export function spaceDensity(x: number): number {
  return 1 - (1 - SPACE_THIN) * smoothstep(STATION_X, SPACE_THIN_AT, x);
}

/** Rocks per stretch: few before the station, more after it. */
export function rockCount(x: number): number {
  return SPACE_ROCKS[0] + (SPACE_ROCKS[1] - SPACE_ROCKS[0]) * smoothstep(STATION_X, SPACE_THIN_AT, x);
}

const LOW = SPACE_Y + 120;

/**
 * The lane most of space is laid along: a slow wave through the station's ring, so following the
 * star coins leads there, and the rocks crowd around it. Pure, for the tests and the HUD.
 */
export function corridorY(x: number): number {
  const y = STATION_Y + 380 * Math.sin(((x - STATION_X) / 5200) * Math.PI * 2);
  return Math.min(SPACE_TOP - 250, Math.max(SPACE_Y + 250, y));
}

export function createOrbitField(seed: number): OrbitField {
  const root = createRng(seed ^ 0x5a17e);
  const stretches = new Map<number, Stretch>();
  let floorIndex = 0;
  let rocketX = 0;
  let hasPrev = false;
  let px = 0;
  let py = 0;
  const hits: OrbitHits = { pickups: [], rocks: [], sats: [] };
  const hitPool: PickupHit[] = [];
  const outPickups: LivePickup[] = [];
  const outObjects: SpaceObject[] = [];
  const first = Math.floor((GATE_X + SPACE_CLEAR) / SPACE_STRETCH);

  const make = (k: number): Stretch => {
    const s: Stretch = { items: [], objects: [] };
    if (k < first) return s;
    const rng = root.fork(k);
    const x0 = k * SPACE_STRETCH;
    const x1 = x0 + SPACE_STRETCH;
    const density = spaceDensity(x0);
    let serial = 0;
    // Everything is laid along the lane (corridorY): star coins on it, rocks around it.
    const lane = (x: number, spread: number): number => Math.min(SPACE_TOP, Math.max(LOW, corridorY(x) + rng.range(-spread, spread)));
    const coins = (cx: number): void => {
      const n = rng.int(7, 11);
      const shape = (['line', 'arc', 'wave', 'climb', 'dive'] as const)[rng.int(0, 4)]!;
      const rise = rng.range(25, 70) * (shape === 'dive' ? 1 : rng.chance(0.5) ? 1 : -1);
      const cy = lane(cx, 110);
      for (let i = 0; i < n; i++) {
        const t = n > 1 ? i / (n - 1) : 0;
        s.items.push({ id: k * 1000 + serial++, kind: 'coin', x: cx + i * 12, y: cy + shapeOffset(shape, t, rise), value: STAR_COIN_VALUE, taken: false, group: -1, order: -1, radius: 0, pulled: false });
      }
    };
    if (rng.chance(SPACE_COIN_CHANCE * density)) coins(x0 + rng.range(10, 70));
    if (rng.chance(0.45 * density)) coins(x0 + rng.range(200, 260));
    if (rng.chance(SPACE_FUEL_CHANCE * density)) {
      const fx = x0 + rng.range(150, 190);
      s.items.push({ id: k * 1000 + serial++, kind: 'fuel', x: fx, y: lane(fx, 160), value: 0, taken: false, group: -1, order: -1, radius: 0, pulled: false });
    }
    const nearStation = Math.abs(x0 + SPACE_STRETCH / 2 - STATION_X) < STATION_CLEAR;
    if (!nearStation) {
      const want = rockCount(x0);
      const n = Math.floor(want) + (rng.chance(want - Math.floor(want)) ? 1 : 0);
      for (let i = 0; i < n; i++) {
        const r = rng.range(ROCK_RADIUS[0], ROCK_RADIUS[1]);
        let x = x0 + rng.range(20, SPACE_STRETCH - 20);
        let y = rng.chance(0.8) ? lane(x, 360) : rng.range(SPACE_Y + 40, SPACE_TOP);
        // Keep the coins and the fuel cell clear: push the rock up or down out of the way.
        for (const it of s.items) {
          if (Math.abs(it.x - x) < r + 14 && Math.abs(it.y - y) < r + 14) y += (y > it.y ? 1 : -1) * (r + 30);
        }
        if (y < SPACE_Y + 20) y = SPACE_Y + 20 + r;
        if (x > x1 - 10) x = x1 - 10;
        s.objects.push({ id: k * 1000 + serial++, kind: 'rock', x, y, r, seed: rng.next(), done: false });
      }
    }
    if (rng.chance(SPACE_SAT_CHANCE)) {
      const sx = x0 + rng.range(40, SPACE_STRETCH - 40);
      s.objects.push({ id: k * 1000 + serial++, kind: 'sat', x: sx, y: lane(sx, 230), r: 8, seed: rng.next(), done: false });
    }
    return s;
  };

  const get = (k: number): Stretch | null => {
    if (k < floorIndex || k < 0) return null;
    let s = stretches.get(k);
    if (!s) {
      s = make(k);
      stretches.set(k, s);
    }
    return s;
  };

  const pickupHit = (p: Item, coins: number, fuel: number): void => {
    p.taken = true;
    p.pulled = false;
    let h = hitPool[hits.pickups.length];
    if (!h) {
      h = { pickup: p, coins: 0, fuel: 0, speed: 0, chain: 0 };
      hitPool.push(h);
    }
    h.pickup = p;
    h.coins = coins;
    h.fuel = fuel;
    h.speed = 0;
    h.chain = 0;
    hits.pickups.push(h);
  };

  return {
    update(state, dt, magnet) {
      hits.pickups.length = 0;
      hits.rocks.length = 0;
      hits.sats.length = 0;
      const x = state.x;
      const y = state.y;
      if (!hasPrev) {
        px = x;
        py = y;
        hasPrev = true;
      }
      rocketX = x;
      const behind = Math.floor((x - KEEP_BEHIND) / SPACE_STRETCH);
      if (behind > floorIndex) {
        for (let k = floorIndex; k < behind; k++) stretches.delete(k);
        floorIndex = behind;
      }
      // Nothing to do far below space (the field is made only once the rocket gets close).
      if (y < SPACE_Y - 200 && py < SPACE_Y - 200) {
        px = x;
        py = y;
        return hits;
      }
      const ahead = Math.floor((x + MAKE_AHEAD) / SPACE_STRETCH);
      for (let k = Math.max(0, Math.floor(x / SPACE_STRETCH)); k <= ahead; k++) get(k);

      const sx = x - px;
      const sy = y - py;
      const len2 = sx * sx + sy * sy;
      const pull = Math.max(0, magnet);
      const pullSpeed = state.speed * PULL_SPEED_FACTOR + PULL_SPEED_EXTRA;
      const reach = Math.max(pull + TOUCH_REACH, ROCK_RADIUS[1] + ROCKET_RADIUS, SAT_REACH + pull) + 2;
      /** Squared distance from (qx, qy) to the rocket's path since the last step. */
      const pathDist2 = (qx: number, qy: number): number => {
        const ax = qx - px;
        const ay = qy - py;
        if (len2 <= 0) return ax * ax + ay * ay;
        let t = (ax * sx + ay * sy) / len2;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const ex = ax - sx * t;
        const ey = ay - sy * t;
        return ex * ex + ey * ey;
      };
      const lo = Math.floor((Math.min(px, x) - reach) / SPACE_STRETCH);
      const hi = Math.floor((Math.max(px, x) + reach) / SPACE_STRETCH);
      for (let k = lo; k <= hi; k++) {
        const s = stretches.get(k);
        if (!s) continue;
        for (const p of s.items) {
          if (p.taken) continue;
          let dx = p.x - x;
          let dy = p.y - y;
          if (!p.pulled && dx * dx + dy * dy <= pull * pull) p.pulled = true;
          if (p.pulled) {
            const d = Math.sqrt(dx * dx + dy * dy);
            const move = pullSpeed * dt;
            if (d <= move) {
              p.x = x;
              p.y = y;
            } else {
              p.x -= (dx / d) * move;
              p.y -= (dy / d) * move;
            }
            dx = p.x - x;
            dy = p.y - y;
          }
          if (pathDist2(p.x, p.y) > TOUCH_REACH * TOUCH_REACH) continue;
          if (p.kind === 'fuel') pickupHit(p, 0, FUEL_PER_CELL);
          else pickupHit(p, p.value, 0);
        }
        for (const o of s.objects) {
          if (o.done) continue;
          if (o.kind === 'rock') {
            const r = o.r + ROCKET_RADIUS;
            if (pathDist2(o.x, o.y) <= r * r) {
              o.done = true;
              hits.rocks.push(o);
            }
          } else {
            const r = SAT_REACH + pull * 0.5;
            if (pathDist2(o.x, o.y) <= r * r) {
              o.done = true;
              hits.sats.push(o);
            }
          }
        }
      }
      px = x;
      py = y;
      return hits;
    },
    visible(x0, x1) {
      outPickups.length = 0;
      const limit = Math.floor((rocketX + MAKE_AHEAD + 3 * SPACE_STRETCH) / SPACE_STRETCH);
      const lo = Math.max(floorIndex, Math.floor(x0 / SPACE_STRETCH));
      const hi = Math.min(limit, Math.floor(x1 / SPACE_STRETCH));
      for (let k = lo; k <= hi; k++) {
        const s = get(k);
        if (!s) continue;
        for (const p of s.items) if (!p.taken && p.x >= x0 && p.x <= x1) outPickups.push(p);
      }
      return outPickups;
    },
    objects(x0, x1) {
      outObjects.length = 0;
      const limit = Math.floor((rocketX + MAKE_AHEAD + 3 * SPACE_STRETCH) / SPACE_STRETCH);
      const lo = Math.max(floorIndex, Math.floor((x0 - 40) / SPACE_STRETCH));
      const hi = Math.min(limit, Math.floor((x1 + 40) / SPACE_STRETCH));
      for (let k = lo; k <= hi; k++) {
        const s = get(k);
        if (!s) continue;
        for (const o of s.objects) if (o.x >= x0 - o.r && o.x <= x1 + o.r && !(o.kind === 'rock' && o.done)) outObjects.push(o);
      }
      return outObjects;
    },
    stretch(index) {
      const s = get(index) ?? { items: [], objects: [] };
      return { pickups: s.items, objects: s.objects };
    },
  };
}
