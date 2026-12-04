/**
 * The pickups of one flight: laid out from the hand-made patterns in data/patterns.ts, stretch by
 * stretch as the rocket advances, and dropped behind it. Each stretch has its own generator forked
 * from the flight's seed, so the layout never depends on the order stretches are made in.
 * update() runs every simulation step and does not allocate once the stretches around the rocket exist.
 */
import { DOCK_X, LAYERS, RING_CHAIN_WINDOW } from '../core/constants';
import type { PickupField } from '../core/contracts';
import { createRng, smoothstep } from '../core/math';
import type { Rng } from '../core/math';
import type { FlightState, LayerId, LivePickup, PickupHit, RegionSpan } from '../core/types';
import {
  FAIR_FUEL_HEIGHT,
  BEYOND_FUEL,
  FUEL_PER_CAN,
  GROUND_CLEARANCE,
  KEEP_BEHIND,
  LOW_TOP,
  MAKE_AHEAD,
  MAX_PATTERN_LENGTH,
  MIN_COINS_PER_STRETCH,
  MIN_FUEL_PER_STRETCH,
  PATTERNS,
  PULL_SPEED_EXTRA,
  PULL_SPEED_FACTOR,
  REGION_MIX,
  RING_PUSH,
  RING_PUSH_MAX,
  RING_PUSH_SPEED,
  RING_COINS,
  RING_CURVE_SLOPE,
  RING_PUSH_PER_CHAIN,
  RING_RADIUS,
  START_CLEAR,
  STRETCH,
  STRETCH_END_MARGIN,
  TOUCH_REACH,
} from '../data/patterns';
import type { PatternDef, PatternId, PatternShape } from '../data/patterns';

/** What the pickup field needs from the world. */
export interface PickupWorld {
  regionAt(x: number): RegionSpan;
  groundHeight(x: number): number;
  pickupDensity(x: number): number;
}

interface Item extends LivePickup {
  /** Caught by the magnet: flies toward the rocket until collected. */
  pulled: boolean;
}

interface Stretch {
  index: number;
  items: Item[];
}

/** The field plus a look inside, for tests and debugging. */
export interface PickupFieldImpl extends PickupField {
  /** Stretches held in memory right now, and pickups in them. */
  stats(): { stretches: number; items: number };
  /** Every pickup (taken or not) of stretch `index`, making it if needed (tests). */
  stretchItems(index: number): readonly LivePickup[];
}

/** Height offset of item t (0..1) of a pattern shape, for a shape span of `rise`. */
export function shapeOffset(shape: PatternShape, t: number, rise: number): number {
  switch (shape) {
    case 'line': return 0;
    case 'arc': return rise * Math.sin(Math.PI * t);
    case 'wave': return rise * 0.5 * (1 - Math.cos(4 * Math.PI * t));
    case 'stairs': return (rise * Math.min(3, Math.floor(t * 4))) / 3;
    case 'climb': return rise * t * t * (3 - 2 * t);
    case 'dive': return rise * (1 - t);
    case 'curve': return rise * Math.sin((t * Math.PI) / 2);
  }
}

const EMPTY: number[] = [];
Object.freeze(EMPTY);

export function createPickupField(world: PickupWorld, seed: number): PickupFieldImpl {
  const root = createRng(seed);
  const stretches = new Map<number, Stretch>();
  const itemPool: Item[] = [];
  const stretchPool: Stretch[] = [];
  /** Stretches below this index were dropped and are never made again. */
  let floorIndex = 0;
  let rocketX = 0;

  let chain = 0;
  let chainTime = 0;
  let bestChain = 0;
  let ended: number[] = EMPTY;

  let hasPrev = false;
  let px = 0;
  let py = 0;

  const hits: PickupHit[] = [];
  const hitPool: PickupHit[] = [];
  const out: LivePickup[] = [];
  /** Low-layer intervals placed in the stretch being made: [from, to, from, to, …]. */
  const lowSpans: number[] = [];

  /* ───────────── Making a stretch ───────────── */

  const newItem = (): Item => {
    const it = itemPool.pop();
    if (it) return it;
    return { id: 0, kind: 'coin', x: 0, y: 0, value: 0, taken: false, group: -1, order: -1, radius: 0, pulled: false };
  };

  const pickPattern = (rng: Rng, layer: LayerId, x: number): PatternId => {
    const list = REGION_MIX[world.regionAt(x).id][layer].patterns;
    let total = 0;
    for (const [, w] of list) total += w;
    let r = rng.next() * total;
    for (const [id, w] of list) {
      r -= w;
      if (r < 0) return id;
    }
    return list[list.length - 1]![0];
  };

  const maxGround = (x0: number, x1: number): number => {
    let m = 0;
    for (let x = x0 - 6; x < x1 + 6; x += 6) m = Math.max(m, world.groundHeight(x));
    return Math.max(m, world.groundHeight(x1 + 6));
  };

  const make = (k: number): Stretch => {
    const s: Stretch = stretchPool.pop() ?? { index: k, items: [] };
    s.index = k;
    s.items.length = 0;
    const x0 = k * STRETCH;
    const x1 = x0 + STRETCH;
    const start = Math.max(x0, START_CLEAR);
    if (start >= x1 - STRETCH_END_MARGIN) return s;
    const rng = root.fork(k);
    const density = world.pickupDensity((x0 + x1) / 2);
    let serial = 0;
    let groups = 0;
    lowSpans.length = 0;

    const emit = (def: PatternDef, x: number, n: number, spacing: number, base: number, rise: number, low: boolean): void => {
      const group = def.kind === 'ring' ? k * 16 + groups++ : -1;
      const radius = def.kind === 'ring' ? rng.range(RING_RADIUS[0], RING_RADIUS[1]) : 0;
      for (let i = 0; i < n; i++) {
        const t = n > 1 ? i / (n - 1) : 0;
        const ix = x + i * spacing;
        const it = newItem();
        it.id = k * 1000 + serial++;
        it.kind = def.kind;
        it.x = ix;
        it.y = Math.max(base + shapeOffset(def.shape, t, rise), world.groundHeight(ix) + GROUND_CLEARANCE);
        it.value = def.kind === 'coin' ? def.value : 0;
        it.taken = false;
        it.pulled = false;
        it.group = group;
        it.order = def.kind === 'ring' ? i : -1;
        it.radius = radius;
        s.items.push(it);
      }
      if (low) lowSpans.push(x, x + (n - 1) * spacing);
    };

    for (let li = 0; li < LAYERS.length; li++) {
      const layer = LAYERS[li]!.id;
      let cursor = start + rng.range(0, REGION_MIX[world.regionAt(start).id][layer].gap[0]);
      for (;;) {
        const mix = REGION_MIX[world.regionAt(cursor).id][layer];
        const def: PatternDef = PATTERNS[pickPattern(rng, layer, cursor)];
        const n = rng.int(def.count[0], def.count[1]);
        let spacing = rng.range(def.spacing[0], def.spacing[1]);
        if (n > 1 && (n - 1) * spacing > MAX_PATTERN_LENGTH) spacing = MAX_PATTERN_LENGTH / (n - 1);
        const length = n > 1 ? (n - 1) * spacing : 0;
        const height = rng.range(def.height[0], def.height[1]);
        let rise = rng.range(def.rise[0], def.rise[1]);
        if (def.shape === 'curve') {
          // The curve is steepest at its start (rise · π/2 over its length).
          const most = (RING_CURVE_SLOPE * length) / (Math.PI / 2);
          rise = Math.max(-most, Math.min(most, rise));
        }
        const placed = rng.chance(density);
        if (cursor + length > x1 - STRETCH_END_MARGIN) break;
        if (placed) {
          let base = height;
          if (layer === 'low') {
            const ground = maxGround(cursor, cursor + length);
            base = ground + height;
            const top = base + Math.max(0, rise);
            if (!def.leavesLayer && top > LOW_TOP) base = Math.max(ground + GROUND_CLEARANCE + 3, base - (top - LOW_TOP));
          }
          emit(def, cursor, n, spacing, base, rise, layer === 'low');
        }
        cursor += length + rng.range(mix.gap[0], mix.gap[1]);
      }
    }

    // Fairness: every stretch has fuel and a minimum of coins.
    let fuel = 0;
    let coins = 0;
    for (const it of s.items) {
      if (it.kind === 'fuel') fuel++;
      else if (it.kind === 'coin') coins++;
    }
    for (let f = fuel; f < MIN_FUEL_PER_STRETCH; f++) {
      const x = start + rng.range(0.15, 0.85) * (x1 - STRETCH_END_MARGIN - start);
      emit(PATTERNS.fuel, x, 1, 0, rng.range(FAIR_FUEL_HEIGHT[0], FAIR_FUEL_HEIGHT[1]), 0, false);
    }
    const need = Math.ceil(MIN_COINS_PER_STRETCH * density) - coins;
    if (need > 0) {
      // A plain coin line in the widest free gap of the low layer.
      let gapFrom = start;
      let gapLen = 0;
      let cursor = start;
      const ends = lowSpans.length;
      // lowSpans are in order of x within the stretch.
      for (let i = 0; i <= ends; i += 2) {
        const next = i < ends ? lowSpans[i]! - 20 : x1 - STRETCH_END_MARGIN;
        if (next - cursor > gapLen) { gapLen = next - cursor; gapFrom = cursor; }
        if (i < ends) cursor = Math.max(cursor, lowSpans[i + 1]! + 20);
      }
      const spacing = need > 1 ? Math.min(10, Math.max(4, gapLen / (need - 1))) : 0;
      const length = (need - 1) * spacing;
      const x = gapFrom + Math.max(0, (gapLen - length) / 2);
      const ground = maxGround(x, x + length);
      emit(PATTERNS.coinLine, Math.min(x, x1 - STRETCH_END_MARGIN - length), need, spacing, ground + rng.range(20, 40), 0, true);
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

  const drop = (k: number): void => {
    const s = stretches.get(k);
    if (!s) return;
    for (const it of s.items) itemPool.push(it);
    s.items.length = 0;
    stretchPool.push(s);
    stretches.delete(k);
  };

  /* ───────────── Collecting ───────────── */

  const hit = (p: Item, coins: number, fuel: number, speed: number, chainLen: number): void => {
    p.taken = true;
    p.pulled = false;
    let h = hitPool[hits.length];
    if (!h) {
      h = { pickup: p, coins: 0, fuel: 0, speed: 0, chain: 0 };
      hitPool.push(h);
    }
    h.pickup = p;
    h.coins = coins;
    h.fuel = fuel;
    h.speed = speed;
    h.chain = chainLen;
    hits.push(h);
  };

  const update = (state: FlightState, dt: number, magnet: number): PickupHit[] => {
    hits.length = 0;
    const x = state.x;
    const y = state.y;
    if (!hasPrev) {
      px = x;
      py = y;
      hasPrev = true;
    }
    rocketX = x;

    // Keep the stretches around the rocket; drop the ones far behind.
    const behind = Math.floor((x - KEEP_BEHIND) / STRETCH);
    if (behind > floorIndex) {
      for (let k = floorIndex; k < behind; k++) drop(k);
      floorIndex = behind;
    }
    const ahead = Math.floor((x + MAKE_AHEAD) / STRETCH);
    for (let k = Math.max(0, Math.floor(x / STRETCH)); k <= ahead; k++) get(k);

    // The chain's clock.
    if (chain > 0) {
      chainTime -= dt;
      if (chainTime <= 0) {
        if (ended === EMPTY) ended = [];
        ended.push(chain);
        chain = 0;
        chainTime = 0;
      }
    }

    const sx = x - px;
    const sy = y - py;
    const segLen2 = sx * sx + sy * sy;
    const pull = Math.max(0, magnet);
    const pullSpeed = state.speed * PULL_SPEED_FACTOR + PULL_SPEED_EXTRA;
    const reach = pull + TOUCH_REACH + 2;
    const lo = Math.floor((Math.min(px, x) - reach) / STRETCH);
    const hi = Math.floor((Math.max(px, x) + reach) / STRETCH);
    for (let k = lo; k <= hi; k++) {
      const s = stretches.get(k);
      if (!s) continue;
      const items = s.items;
      for (let i = 0; i < items.length; i++) {
        const p = items[i]!;
        if (p.taken) continue;
        if (p.kind === 'ring') {
          // Crossed the ring's plane (x = p.x) inside its opening since the last step?
          const a = px - p.x;
          const b = x - p.x;
          if (sx === 0 || (a > 0 && b > 0) || (a < 0 && b < 0) || (a === 0 && b === 0)) continue;
          const t = a / (a - b);
          const cy = py + sy * t;
          if (Math.abs(cy - p.y) > p.radius) continue;
          chain = chain > 0 ? chain + 1 : 1;
          chainTime = RING_CHAIN_WINDOW;
          if (chain > bestChain) bestChain = chain;
          hit(p, chain * RING_COINS, 0, ringPush(chain, state.speed), chain);
          continue;
        }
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
        // Closest distance from the pickup to the rocket's path since the last step.
        let d2: number;
        if (segLen2 > 0) {
          const qx = p.x - px;
          const qy = p.y - py;
          let t = (qx * sx + qy * sy) / segLen2;
          t = t < 0 ? 0 : t > 1 ? 1 : t;
          const ex = qx - sx * t;
          const ey = qy - sy * t;
          d2 = ex * ex + ey * ey;
        } else d2 = dx * dx + dy * dy;
        if (d2 > TOUCH_REACH * TOUCH_REACH) continue;
        if (p.kind === 'fuel') hit(p, 0, p.x >= DOCK_X ? FUEL_PER_CAN * BEYOND_FUEL : FUEL_PER_CAN, 0, 0);
        else hit(p, p.value, 0, 0, 0);
      }
    }
    px = x;
    py = y;
    return hits;
  };

  const field: PickupFieldImpl = {
    get chain() { return chain; },
    get chainTime() { return chainTime; },
    get bestChain() { return bestChain; },
    update,
    visible(x0, x1) {
      out.length = 0;
      // Do not make stretches far beyond what the rocket will reach soon.
      const limit = Math.floor((rocketX + MAKE_AHEAD + 3 * STRETCH) / STRETCH);
      const lo = Math.max(floorIndex, Math.floor((x0 - STRETCH / 2) / STRETCH));
      const hi = Math.min(limit, Math.floor((x1 + STRETCH / 2) / STRETCH));
      for (let k = lo; k <= hi; k++) {
        const s = get(k);
        if (!s) continue;
        for (const p of s.items) if (!p.taken && p.x >= x0 && p.x <= x1) out.push(p);
      }
      return out;
    },
    drainEndedChains() {
      if (ended.length === 0) return EMPTY;
      const e = ended;
      ended = EMPTY;
      return e;
    },
    stats() {
      let items = 0;
      for (const s of stretches.values()) items += s.items.length;
      return { stretches: stretches.size, items };
    },
    stretchItems(index) {
      return get(index)?.items ?? EMPTY_ITEMS;
    },
  };
  return field;
}

const EMPTY_ITEMS: readonly LivePickup[] = [];

/**
 * A ring's push (m/s) for the chain length so far and the rocket's speed. Up to RING_PUSH_SPEED
 * it is the full push; above it the push shrinks so that every ring adds the same energy
 * (speed × push stays put): a fast rocket cannot feed itself on rings for ever.
 */
export function ringPush(chain: number, speed: number): number {
  const push = Math.min(RING_PUSH_MAX, RING_PUSH + (Math.max(1, chain) - 1) * RING_PUSH_PER_CHAIN);
  return speed > RING_PUSH_SPEED ? (push * RING_PUSH_SPEED) / speed : push;
}

/** pickupDensity: 1 up to `full`, easing down to `floor` at `floorAt`, flat after. */
export function densityAt(x: number, full: number, floorAt: number, floor: number): number {
  return 1 - (1 - floor) * smoothstep(full, floorAt, x);
}
