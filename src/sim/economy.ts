/**
 * The economy: turns the save (body + upgrade levels) into the rocket's numbers, prices every
 * level, and works out what a flight pays. Pure functions; the numbers live in
 * src/data/upgrades.ts and src/data/rockets.ts.
 *
 * The shop service on top of it changes the save (buy, unlock, switch) and announces it.
 */
import { BODIES, MAX_FITTED, MAX_LEVEL, PARTS, REGION_ORDER, TRACKS } from '../core/constants';
import type { Bus, Economy, SaveStore, ShopService, TrackEffect } from '../core/contracts';
import type { BodyId, Levels, PartId, Payout, RegionId, RocketStats, SaveData, TrackId } from '../core/types';
import { AFTERBURNER_BURN, AFTERBURNER_THRUST, FLOATS_LAND, FLOATS_WATER_KEEP, PART_DEFS, SHIELD_SKIP_ANGLE, SPARE_SHARE } from '../data/parts';
import { ROCKETS, type BodyStat, type Need } from '../data/rockets';
import { areaBonus, missionsOf } from './missions';
import {
  BASE_DRAG,
  BASE_GRAVITY,
  BEST_BONUS_COINS,
  BEST_COINS_PER_METRE,
  DISTANCE_COINS_PER_METRE,
  PERFECT_TAP_COINS,
  PRICE_GROWTH,
  REGION_BONUS_COINS,
  STATION_BONUS_COINS,
  STAT_LIMITS,
  TRACK_DEFS,
  TRACK_GAIN_RATIO,
  type TrackStat,
} from '../data/upgrades';

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

/** A level as a whole number in 0..MAX_LEVEL, whatever comes in. */
export function cleanLevel(level: number): number {
  return Number.isFinite(level) ? clamp(Math.floor(level), 0, MAX_LEVEL) : 0;
}

/**
 * 0..1: how far along a track `level` is. Each level adds TRACK_GAIN_RATIO times what the level
 * before added, so early levels feel big.
 */
export function trackShare(level: number): number {
  const l = cleanLevel(level);
  const r = TRACK_GAIN_RATIO;
  return r === 1 ? l / MAX_LEVEL : (1 - Math.pow(r, l)) / (1 - Math.pow(r, MAX_LEVEL));
}

/** Which track moves each stat (drag and gravity: none, the body alone). */
const STAT_TRACK = {} as Record<TrackStat, TrackId>;
for (const track of TRACKS) {
  for (const stat of Object.keys(TRACK_DEFS[track].stats) as TrackStat[]) STAT_TRACK[stat] = track;
}

/** Rounds a price to a friendly number: whole coins below 100, fives below 1000, tens above. */
function roundPrice(p: number): number {
  const step = p < 100 ? 1 : p < 1000 ? 5 : 10;
  return Math.round(p / step) * step;
}

function isBody(id: unknown): id is BodyId {
  return typeof id === 'string' && (BODIES as readonly string[]).includes(id);
}

function isPart(id: unknown): id is PartId {
  return typeof id === 'string' && (PARTS as readonly string[]).includes(id);
}

/** Has the save got as far as `need` asks? */
export function needMet(need: Need, save: SaveData): boolean {
  if (need === null) return true;
  if (need === 'docked') return save.docked;
  if (need === 'orbit') return save.orbit;
  return REGION_ORDER.indexOf(need) <= save.farthest;
}

export function createEconomy(): Economy {
  const statsFor = (bodyId: BodyId, levels: Levels, fitted: readonly PartId[] = []): RocketStats => {
    const body = isBody(bodyId) ? bodyId : 'tincan';
    const mul = ROCKETS[body].mul;
    const parts = fitted.filter((p, i) => isPart(p) && fitted.indexOf(p) === i).slice(0, MAX_FITTED);
    const has = (p: PartId): boolean => parts.includes(p);
    const value = (stat: BodyStat): number => {
      let base: number;
      if (stat === 'drag') base = BASE_DRAG;
      else if (stat === 'gravity') base = BASE_GRAVITY;
      else {
        const track = STAT_TRACK[stat];
        const range = TRACK_DEFS[track].stats[stat]!;
        base = range.from + (range.to - range.from) * trackShare(levels?.[track] ?? 0);
      }
      const lim = STAT_LIMITS[stat];
      return clamp(base * (mul[stat] ?? 1), lim.min, lim.max);
    };
    const stats: RocketStats = {
      body,
      launchSpeed: value('launchSpeed'),
      thrust: value('thrust'),
      fuelCapacity: value('fuelCapacity'),
      lift: value('lift'),
      drag: value('drag'),
      gravity: value('gravity'),
      turnRate: value('turnRate'),
      stability: value('stability'),
      skipKeep: value('skipKeep'),
      waterKeep: value('waterKeep'),
      skipFuel: ROCKETS[body].skipFuel ?? 0,
      skipAngle: value('skipAngle'),
      magnet: value('magnet'),
      coinValue: value('coinValue'),
      thinAir: ROCKETS[body].thinAir ?? 0,
      burn: 1,
      spaceBurn: ROCKETS[body].spaceBurn ?? 1,
      parts,
    };
    // Parts change the numbers a little; what they really do happens in flight (src/sim/flight.ts).
    if (has('afterburner')) {
      stats.thrust = clamp(stats.thrust * AFTERBURNER_THRUST, STAT_LIMITS.thrust.min, STAT_LIMITS.thrust.max * AFTERBURNER_THRUST);
      stats.burn = AFTERBURNER_BURN;
    }
    if (has('floats')) {
      stats.waterKeep = Math.max(stats.waterKeep, FLOATS_WATER_KEEP);
      stats.skipKeep = clamp(stats.skipKeep * FLOATS_LAND, STAT_LIMITS.skipKeep.min, STAT_LIMITS.skipKeep.max);
    }
    if (has('shield')) stats.skipAngle = clamp(stats.skipAngle * SHIELD_SKIP_ANGLE, STAT_LIMITS.skipAngle.min, STAT_LIMITS.skipAngle.max);
    if (has('sparetank')) stats.fuelCapacity *= 1 + SPARE_SHARE;
    return stats;
  };

  const upgradeCost = (track: TrackId, level: number): number | null => {
    const def = TRACK_DEFS[track];
    if (!def || !Number.isFinite(level) || level < 0) return null;
    const l = Math.floor(level);
    if (l >= MAX_LEVEL) return null;
    return roundPrice(def.basePrice * Math.pow(PRICE_GROWTH, l));
  };

  const trackEffect = (track: TrackId, level: number, body: BodyId): TrackEffect => {
    const l = cleanLevel(level);
    const levels = { [track]: l } as Levels;
    const s = statsFor(body, levels);
    // "×" values are shown against the starter rocket without upgrades.
    const base = statsFor('tincan', {} as Levels);
    const times = (v: number, b: number): string => `×${(v / b).toFixed(1)}`;
    let text: string;
    switch (track) {
      case 'catapult': text = `${Math.round(s.launchSpeed)} m/s`; break;
      case 'engine': text = times(s.thrust, base.thrust); break;
      case 'tank': text = `${s.fuelCapacity.toFixed(1)} s`; break;
      case 'wings': text = times(s.lift, base.lift); break;
      case 'fins': text = times(s.turnRate, base.turnRate); break;
      case 'hull': text = `${Math.round(s.skipKeep * 100)}%`; break;
      case 'magnet': text = `${Math.round(s.magnet)} m`; break;
      case 'value': text = `×${s.coinValue.toFixed(1)}`; break;
      default: text = `${l}`;
    }
    return { text, share: trackShare(l) };
  };

  return {
    statsFor,
    stats: (save) => statsFor(save.body, save.levels, save.fitted),
    upgradeCost,
    trackEffect,
    body: (id) => {
      const def = ROCKETS[id];
      return { id, cost: def.cost, needsRegion: def.needsRegion, needs: def.needs ?? null };
    },
    part: (id) => ({ id, cost: PART_DEFS[id].cost, needs: PART_DEFS[id].needs }),
    payout(summary, before): Payout {
      const m = statsFor(before.body, before.levels).coinValue;
      const coins = (n: number): number => Math.max(0, Math.round(n * m));
      const collected = coins(summary.coinsCollected);
      const distance = Math.max(0, Math.floor(summary.distance * DISTANCE_COINS_PER_METRE * m));
      const perfect = coins(clamp(summary.perfects, 0, 2) * PERFECT_TAP_COINS);
      const best =
        summary.distance > before.best
          ? coins(BEST_BONUS_COINS + (summary.distance - before.best) * BEST_COINS_PER_METRE)
          : 0;
      const regions: Payout['regions'] = [];
      const seen = new Set<RegionId>();
      for (const region of summary.regions) {
        const idx = REGION_ORDER.indexOf(region);
        if (idx <= before.farthest || idx > summary.farthestIndex || seen.has(region)) continue;
        seen.add(region);
        regions.push({ region, coins: coins(REGION_BONUS_COINS[region]) });
      }
      regions.sort((a, b) => REGION_ORDER.indexOf(a.region) - REGION_ORDER.indexOf(b.region));
      // Missions and area bonuses are not multiplied by the coin value: they are fixed rewards.
      const done = missionsOf(summary, before);
      const missions = done.missions.map((d) => ({ id: d.id, coins: d.coins }));
      const areas = done.areas.map((area) => ({ area, coins: areaBonus(area) }));
      const station = summary.endReason === 'station' && !before.station ? STATION_BONUS_COINS : 0;
      const total =
        collected + distance + perfect + best + station +
        regions.reduce((a, r) => a + r.coins, 0) + missions.reduce((a, r) => a + r.coins, 0) + areas.reduce((a, r) => a + r.coins, 0);
      return { collected, distance, perfect, best, regions, missions, areas, station, total };
    },
  };
}

export function createShop(store: SaveStore, economy: Economy, bus: Bus): ShopService {
  const regionReached = (region: RegionId | null): boolean =>
    region === null || REGION_ORDER.indexOf(region) <= store.get().farthest;

  const shop: ShopService = {
    upgradeState(track) {
      const s = store.get();
      const cost = economy.upgradeCost(track, s.levels[track]);
      return cost === null ? 'max' : s.coins >= cost ? 'ok' : 'poor';
    },
    buyUpgrade(track) {
      if (!(TRACKS as readonly string[]).includes(track)) return false;
      const cost = economy.upgradeCost(track, store.get().levels[track]);
      if (cost === null || store.get().coins < cost) return false;
      store.update((d) => {
        d.coins -= cost;
        d.levels[track] += 1;
      });
      bus.emit('purchase', { kind: 'upgrade', track, level: store.get().levels[track], cost });
      return true;
    },
    bodyState(body) {
      const s = store.get();
      if (s.body === body) return 'selected';
      if (s.bodies.includes(body)) return 'owned';
      if (!isBody(body)) return 'locked';
      const info = economy.body(body);
      if (!regionReached(info.needsRegion) || !needMet(info.needs, s)) return 'locked';
      return s.coins >= info.cost ? 'ok' : 'poor';
    },
    buyBody(body) {
      if (shop.bodyState(body) !== 'ok') return false;
      const cost = economy.body(body).cost;
      store.update((d) => {
        d.coins -= cost;
        if (!d.bodies.includes(body)) d.bodies.push(body);
        d.body = body;
      });
      bus.emit('purchase', { kind: 'body', body, cost });
      bus.emit('body:select', { body });
      return true;
    },
    selectBody(body) {
      const s = store.get();
      if (!s.bodies.includes(body) || s.body === body) return false;
      store.update((d) => {
        d.body = body;
      });
      bus.emit('body:select', { body });
      return true;
    },
    partState(part) {
      const s = store.get();
      if (!isPart(part)) return 'locked';
      if (s.fitted.includes(part)) return 'fitted';
      if (s.parts.includes(part)) return 'owned';
      const info = economy.part(part);
      if (!needMet(info.needs, s)) return 'locked';
      return s.coins >= info.cost ? 'ok' : 'poor';
    },
    buyPart(part) {
      if (shop.partState(part) !== 'ok') return false;
      const cost = economy.part(part).cost;
      store.update((d) => {
        d.coins -= cost;
        if (!d.parts.includes(part)) d.parts.push(part);
        d.parts.sort((a, b) => PARTS.indexOf(a) - PARTS.indexOf(b));
      });
      bus.emit('purchase', { kind: 'part', part, cost });
      shop.fitPart(part);
      return true;
    },
    fitPart(part) {
      const s = store.get();
      if (!s.parts.includes(part) || s.fitted.includes(part)) return false;
      store.update((d) => {
        d.fitted.push(part);
        // Full: the part fitted longest ago comes off.
        while (d.fitted.length > MAX_FITTED) d.fitted.shift();
      });
      bus.emit('part:fit', { part, on: true });
      return true;
    },
    unfitPart(part) {
      if (!store.get().fitted.includes(part)) return false;
      store.update((d) => {
        d.fitted = d.fitted.filter((p) => p !== part);
      });
      bus.emit('part:fit', { part, on: false });
      return true;
    },
  };
  return shop;
}
