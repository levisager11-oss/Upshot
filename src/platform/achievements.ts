/**
 * Watches the bus and the save and hands out the 30 achievements (src/data/achievements.ts).
 * The first time one is earned its id goes into save.achievements, Toki hears about it and
 * `achievement` is announced. Earned ones are re-sent to Toki on start (Toki keeps each once, so
 * this is free, and it carries over badges earned while playing outside Toki).
 *
 * Also sends the stats events for Toki's stats page (the list is in README.md).
 */
import { AREAS, BODIES, FIRST_BODIES, MAX_LEVEL, PARTS, REGION_ORDER, TRACKS } from '../core/constants';
import type { Bus, Platform, SaveStore } from '../core/contracts';
import type { RegionId, SaveData } from '../core/types';
import {
  ACH,
  CHAIN_GOALS,
  CLEAN_SPACE_GOAL,
  COINS_GOAL,
  DISTANCE_GOALS,
  PERFECT_STREAK_GOAL,
  SATS_GOAL,
  SKIPS_GOAL,
} from '../data/achievements';
import { MISSIONS } from '../data/missions';
import { areaProgress } from '../sim/missions';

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
    if (FIRST_BODIES.every((b) => s.bodies.includes(b))) award(ACH.allRockets);
    if (BODIES.every((b) => s.bodies.includes(b))) award(ACH.fleet);
    if (s.best >= DISTANCE_GOALS.far) award(ACH.far20);
    if (s.best >= DISTANCE_GOALS.farther) award(ACH.far30);
    if (s.best >= DISTANCE_GOALS.farthest) award(ACH.far50);
    if (s.missions.length > 0) award(ACH.firstMission);
    if (AREAS.some((a) => { const p = areaProgress(s, a); return p.done === p.total; })) award(ACH.areaDone);
    if (MISSIONS.every((m) => s.missions.includes(m.id))) award(ACH.allMissions);
    if (s.fitted.length > 0) award(ACH.firstPart);
    if (PARTS.every((p) => s.parts.includes(p))) award(ACH.allParts);
    if (s.orbit) award(ACH.gate);
    if (s.station) award(ACH.station);
  };

  /** Stats moments that would otherwise be sent many times a minute: once per visit is plenty. */
  const said = new Set<string>();
  const once = (name: string): void => {
    if (said.has(name)) return;
    said.add(name);
    platform.event(name);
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

  bus.on('purchase', (p) => {
    award(ACH.firstPurchase);
    once('shop-buy');
    if (p.kind === 'body') once('new-rocket');
  });
  bus.on('part:fit', ({ on }) => {
    if (!on) return;
    award(ACH.firstPart);
    once('part-fitted');
  });
  bus.on('mission', () => {
    award(ACH.firstMission);
    once('mission-done');
  });
  bus.on('gate', () => {
    award(ACH.gate);
    once('gate');
  });
  bus.on('space', ({ on }) => {
    if (!on) return;
    award(ACH.space);
    once('space');
  });
  bus.on('satellite', ({ n }) => {
    if (n >= SATS_GOAL) award(ACH.sats5);
  });
  bus.on('station', ({ first }) => {
    if (first) award(ACH.station);
    once('station');
  });
  bus.on('boost', ({ on }) => { if (on) once('boost'); });

  bus.on('launch:fire', ({ perfects }) => {
    once('launch');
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
    once('skip');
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
    if (summary.distance >= DISTANCE_GOALS.farthest) award(ACH.far50);
    if (summary.endReason === 'docked') award(ACH.docked);
    if (summary.gate) award(ACH.gate);
    if (summary.spaceDistance > 0) award(ACH.space);
    if (summary.satellites >= SATS_GOAL) award(ACH.sats5);
    if (summary.cleanSpace >= CLEAN_SPACE_GOAL) award(ACH.rockDodger);
    if (summary.endReason === 'station') award(ACH.station);
    if (payout.areas.length > 0) once('area-done');
    checkSave(store.get());
    flightCoins = 0;
    platform.event('flight');
  });

  // Re-send what this save has earned, then catch up on anything the save already qualifies for.
  for (const id of store.get().achievements) platform.achievement(id);
  checkSave(store.get());
  once('game-start');
}
