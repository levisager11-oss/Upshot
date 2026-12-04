/**
 * Watches the bus and the save and hands out the 18 achievements (src/data/achievements.ts).
 * The first time one is earned its id goes into save.achievements, Toki hears about it and
 * `achievement` is announced. Earned ones are re-sent to Toki on start (Toki keeps each once, so
 * this is free, and it carries over badges earned while playing outside Toki).
 *
 * Also sends the stats events for Toki's stats page: `flight`, `region-<id>`, `docked`.
 */
import { MAX_LEVEL, REGION_ORDER, TRACKS, BODIES } from '../core/constants';
import type { Bus, Platform, SaveStore } from '../core/contracts';
import type { RegionId, SaveData } from '../core/types';
import {
  ACH,
  CHAIN_GOALS,
  COINS_GOAL,
  DISTANCE_GOALS,
  PERFECT_STREAK_GOAL,
  SKIPS_GOAL,
} from '../data/achievements';

/** Route regions with an achievement, and the id it unlocks. */
const REGION_ACH: Partial<Record<RegionId, string>> = {
  coast: ACH.coast,
  desert: ACH.desert,
  mountains: ACH.mountains,
  city: ACH.city,
};

export function startAchievements(deps: { bus: Bus; store: SaveStore; platform: Platform }): void {
  const { bus, store, platform } = deps;
  let earned = new Set(store.get().achievements);
  /** >0 while this module writes the save, so its own `save` event is not checked again. */
  let writing = 0;
  // Counted during a flight.
  let flightCoins = 0;

  const award = (id: string): void => {
    if (earned.has(id)) return;
    earned.add(id);
    writing += 1;
    try {
      store.update((d) => {
        if (!d.achievements.includes(id)) d.achievements.push(id);
      });
    } finally {
      writing -= 1;
    }
    platform.achievement(id);
    bus.emit('achievement', { id });
  };

  /** Everything that can be read from the save alone. */
  const checkSave = (s: SaveData): void => {
    for (const [region, id] of Object.entries(REGION_ACH)) {
      if (s.farthest >= REGION_ORDER.indexOf(region as RegionId)) award(id);
    }
    if (s.docked) award(ACH.docked);
    if (s.stats.perfectStreak >= 1) award(ACH.perfectLaunch);
    if (s.stats.perfectStreak >= PERFECT_STREAK_GOAL) award(ACH.perfectStreak);
    if (TRACKS.some((t) => s.levels[t] >= MAX_LEVEL)) award(ACH.trackMax);
    if (TRACKS.every((t) => s.levels[t] >= MAX_LEVEL)) award(ACH.allTracksMax);
    if (BODIES.every((b) => s.bodies.includes(b))) award(ACH.allRockets);
    if (s.best >= DISTANCE_GOALS.far) award(ACH.far20);
    if (s.best >= DISTANCE_GOALS.farther) award(ACH.far30);
  };

  bus.on('save', () => {
    if (writing > 0) return;
    const s = store.get();
    // After a reset the list is empty again: what is earned follows the save.
    earned = new Set(s.achievements);
    checkSave(s);
  });

  bus.on('region', ({ span, first }) => {
    if (span.lap === 0) {
      const id = REGION_ACH[span.id];
      if (id) award(id);
    }
    if (first) platform.event(`region-${span.id}`);
  });

  bus.on('docked', () => {
    award(ACH.docked);
    platform.event('docked');
  });

  bus.on('purchase', () => award(ACH.firstPurchase));

  bus.on('launch:fire', ({ perfects }) => {
    flightCoins = 0;
    if (perfects >= 2) {
      award(ACH.perfectLaunch);
      // The streak in the save counts the launches before this one (it is updated at flight end).
      if (store.get().stats.perfectStreak + 1 >= PERFECT_STREAK_GOAL) award(ACH.perfectStreak);
    }
  });

  bus.on('pickup', ({ worth, chain }) => {
    // Counted as the flight's coin counter shows them (with the rocket's coin value).
    flightCoins += worth;
    if (Math.round(flightCoins) >= COINS_GOAL) award(ACH.coins100);
    if (chain >= CHAIN_GOALS.small) award(ACH.chain5);
    if (chain >= CHAIN_GOALS.big) award(ACH.chain10);
  });

  bus.on('skip', ({ count }) => {
    if (count >= SKIPS_GOAL) award(ACH.skips5);
  });

  bus.on('layer', ({ to }) => {
    if (to === 'high') award(ACH.high);
  });

  bus.on('flight:end', ({ summary, payout }) => {
    // The same checks once more from the summary, in case an event was missed.
    if (summary.perfects >= 2) award(ACH.perfectLaunch);
    if (payout.collected >= COINS_GOAL) award(ACH.coins100);
    if (summary.bestChain >= CHAIN_GOALS.small) award(ACH.chain5);
    if (summary.bestChain >= CHAIN_GOALS.big) award(ACH.chain10);
    if (summary.skips >= SKIPS_GOAL) award(ACH.skips5);
    if (summary.reachedHigh) award(ACH.high);
    if (summary.distance >= DISTANCE_GOALS.far) award(ACH.far20);
    if (summary.distance >= DISTANCE_GOALS.farther) award(ACH.far30);
    if (summary.endReason === 'docked') award(ACH.docked);
    checkSave(store.get());
    flightCoins = 0;
    platform.event('flight');
  });

  // Re-send what this save has earned, then catch up on anything the save already qualifies for.
  for (const id of store.get().achievements) platform.achievement(id);
  checkSave(store.get());
}
