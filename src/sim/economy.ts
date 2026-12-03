// STAND-IN (package 3 replaces this file). Keeps the contracts: createEconomy(): Economy and
// createShop(store, economy, bus): ShopService.
import { MAX_LEVEL, REGION_ORDER } from '../core/constants';
import type { Bus, Economy, SaveStore, ShopService } from '../core/contracts';
import type { BodyId, RegionId, RocketStats } from '../core/types';

const BODY: Record<BodyId, { cost: number; needsRegion: RegionId | null }> = {
  tincan: { cost: 0, needsRegion: null },
  kite: { cost: 1500, needsRegion: 'coast' },
  dart: { cost: 4000, needsRegion: 'desert' },
  pebble: { cost: 9000, needsRegion: 'mountains' },
  anvil: { cost: 18000, needsRegion: 'city' },
};

export function createEconomy(): Economy {
  const statsFor: Economy['statsFor'] = (body, l): RocketStats => ({
    body,
    launchSpeed: 45 + l.catapult * 9,
    thrust: 14 + l.engine * 2.5,
    fuelCapacity: 2 + l.tank * 0.8,
    lift: 1 + l.wings * 0.15,
    drag: 1,
    gravity: 1,
    turnRate: 1.6 + l.fins * 0.15,
    stability: 0.4,
    skipKeep: 0.55 + l.hull * 0.02,
    waterKeep: 0.7 + l.hull * 0.02,
    skipAngle: 0.3 + l.hull * 0.02,
    magnet: 2 + l.magnet * 1.5,
    coinValue: 1 + l.value * 0.2,
  });
  return {
    statsFor,
    stats: (save) => statsFor(save.body, save.levels),
    upgradeCost: (_track, level) => (level >= MAX_LEVEL ? null : Math.round(40 * Math.pow(1.55, level))),
    trackEffect: (_track, level) => ({ text: `Level ${level}`, share: level / MAX_LEVEL }),
    body: (id) => ({ id, ...BODY[id] }),
    payout(summary, before) {
      const m = 1 + before.levels.value * 0.2;
      const collected = Math.round(summary.coinsCollected * m);
      const distance = Math.round((summary.distance / 10) * m);
      const best = summary.distance > before.best ? Math.round(10 * m) : 0;
      const regions = summary.regions
        .filter((r) => REGION_ORDER.indexOf(r) > before.farthest)
        .map((region) => ({ region, coins: Math.round(100 * m) }));
      const perfect = Math.round(summary.perfects * 5 * m);
      return { collected, distance, perfect, best, regions, total: collected + distance + perfect + best + regions.reduce((a, r) => a + r.coins, 0) };
    },
  };
}

export function createShop(store: SaveStore, economy: Economy, bus: Bus): ShopService {
  const shop: ShopService = {
    upgradeState(track) {
      const s = store.get();
      const cost = economy.upgradeCost(track, s.levels[track]);
      return cost === null ? 'max' : s.coins >= cost ? 'ok' : 'poor';
    },
    buyUpgrade(track) {
      if (shop.upgradeState(track) !== 'ok') return false;
      const cost = economy.upgradeCost(track, store.get().levels[track])!;
      store.update((d) => { d.coins -= cost; d.levels[track] += 1; });
      bus.emit('purchase', { kind: 'upgrade', track, level: store.get().levels[track], cost });
      return true;
    },
    bodyState(body) {
      const s = store.get();
      if (s.body === body) return 'selected';
      if (s.bodies.includes(body)) return 'owned';
      const info = economy.body(body);
      if (info.needsRegion && REGION_ORDER.indexOf(info.needsRegion) > s.farthest) return 'locked';
      return s.coins >= info.cost ? 'ok' : 'poor';
    },
    buyBody(body) {
      if (shop.bodyState(body) !== 'ok') return false;
      const cost = economy.body(body).cost;
      store.update((d) => { d.coins -= cost; d.bodies.push(body); d.body = body; });
      bus.emit('purchase', { kind: 'body', body, cost });
      bus.emit('body:select', { body });
      return true;
    },
    selectBody(body) {
      if (!store.get().bodies.includes(body) || store.get().body === body) return false;
      store.update((d) => { d.body = body; });
      bus.emit('body:select', { body });
      return true;
    },
  };
  return shop;
}
