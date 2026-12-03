// STAND-IN (package 3 replaces this file). Keeps the contract: createSaveStore(bus): SaveStore.
import { SAVE_KEY } from '../core/constants';
import type { Bus, SaveStore } from '../core/contracts';
import type { SaveData } from '../core/types';

export function freshSave(): SaveData {
  return {
    v: 1,
    coins: 0,
    levels: { catapult: 0, engine: 0, tank: 0, wings: 0, fins: 0, hull: 0, magnet: 0, value: 0 },
    bodies: ['tincan'],
    body: 'tincan',
    best: 0,
    farthest: 0,
    docked: false,
    achievements: [],
    hints: [],
    settings: { music: 0.6, sfx: 0.8, quality: 'auto', reduceMotion: false },
    stats: { flights: 0, totalDistance: 0, totalCoins: 0, perfectStreak: 0 },
  };
}

export function createSaveStore(bus: Bus): SaveStore {
  let data = freshSave();
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) data = { ...data, ...(JSON.parse(raw) as SaveData) };
  } catch { /* no storage, or a broken save: start fresh */ }
  const write = (): void => {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); } catch { /* no storage */ }
    bus.emit('save', {});
  };
  return {
    get: () => data,
    update(change) { change(data); write(); },
    reset() { data = { ...freshSave(), settings: data.settings }; write(); },
  };
}
