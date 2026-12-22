/**
 * The save: one versioned JSON entry in localStorage (Toki copies it by itself).
 *
 * Loading never throws and always ends in a valid save: missing storage (private mode, blocked
 * cookies), broken JSON, wrong types, unknown fields and out-of-range values are cleaned up
 * field by field, so one bad value never costs the rest of the progress. Storage that throws on
 * write is ignored: the game goes on with the save in memory.
 */
import { BODIES, MAX_FITTED, MAX_LEVEL, PARTS, REGION_ORDER, SAVE_KEY, TRACKS } from '../core/constants';
import type { Bus, SaveStore } from '../core/contracts';
import type { BodyId, Levels, PartId, QualitySetting, SaveData, SaveStats, Settings } from '../core/types';
import { MISSIONS } from '../data/missions';

/** The version this code writes. Older saves are brought up to it by MIGRATIONS. */
export const SAVE_VERSION = 2;
/** Longest list of achievement ids or hint ids kept, and the longest id. */
export const MAX_LIST = 64;
export const MAX_ID_LENGTH = 64;
/** Coins and distances above this are treated as broken data. */
const MAX_NUMBER = 1e12;
const QUALITY: readonly QualitySetting[] = ['auto', 'low', 'medium', 'high'];
const LANGUAGES: readonly Settings['language'][] = ['auto', 'en', 'de'];
const MISSION_IDS: ReadonlySet<string> = new Set(MISSIONS.map((m) => m.id));
const LAST_REGION = REGION_ORDER.length - 1;

export function freshSave(): SaveData {
  return {
    v: 2,
    coins: 0,
    levels: { catapult: 0, engine: 0, tank: 0, wings: 0, fins: 0, hull: 0, magnet: 0, value: 0 },
    bodies: ['tincan'],
    body: 'tincan',
    best: 0,
    farthest: 0,
    docked: false,
    achievements: [],
    hints: [],
    settings: { music: 0.6, sfx: 0.8, quality: 'auto', reduceMotion: false, vibrate: true, saver: false, language: 'auto' },
    stats: { flights: 0, totalDistance: 0, totalCoins: 0, perfectStreak: 0 },
    parts: [],
    fitted: [],
    missions: [],
    orbit: false,
    station: false,
    bestHeight: 0,
  };
}

type Raw = Record<string, unknown>;
const isObj = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Steps from one version to the next: MIGRATIONS[n] turns a version-n save into version n+1.
 * Add one here whenever SaveData changes shape, and raise SAVE_VERSION.
 */
const MIGRATIONS: Record<number, (raw: Raw) => Raw> = {
  // Saves written before versions existed (no `v`) have the version-1 shape.
  0: (raw) => ({ ...raw, v: 1 }),
  // 2.0 adds parts, missions, orbit and the language setting. Missions the save has clearly done
  // already count as done (the areas it has passed through, docking), so a veteran does not
  // start the Meadows list from scratch; the rest it earns by flying.
  1: (raw) => {
    const farthest = typeof raw.farthest === 'number' ? raw.farthest : 0;
    const docked = raw.docked === true;
    const best = typeof raw.best === 'number' ? raw.best : 0;
    const done: string[] = [];
    if (best >= 300) done.push('meadows-dist');
    if (farthest >= 1) done.push('meadows-height');
    if (best >= 9000) done.push('spaceport-dist');
    if (docked) done.push('spaceport-dock');
    return { ...raw, v: 2, parts: [], fitted: [], missions: done, orbit: false, station: false, bestHeight: 0 };
  },
};

function migrate(raw: Raw): Raw {
  let v = typeof raw.v === 'number' && Number.isFinite(raw.v) ? Math.floor(raw.v) : 0;
  let out = raw;
  while (v < SAVE_VERSION) {
    const step = MIGRATIONS[v];
    out = step ? step(out) : { ...out };
    v += 1;
  }
  // A save from a newer game (v > SAVE_VERSION): keep whatever this version understands.
  return out;
}

/** A finite number in [min, max], or `fallback`. */
function num(v: unknown, fallback: number, min: number, max: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback;
  return v < min ? min : v > max ? max : v;
}
const int = (v: unknown, fallback: number, min: number, max: number): number => Math.floor(num(v, fallback, min, max));
const bool = (v: unknown, fallback: boolean): boolean => (typeof v === 'boolean' ? v : fallback);

function idList(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  const out: string[] = [];
  for (const item of v) {
    if (typeof item !== 'string' || item.length === 0 || item.length > MAX_ID_LENGTH || out.includes(item)) continue;
    out.push(item);
    if (out.length >= MAX_LIST) break;
  }
  return out;
}

const isBody = (v: unknown): v is BodyId => typeof v === 'string' && (BODIES as readonly string[]).includes(v);
const isPart = (v: unknown): v is PartId => typeof v === 'string' && (PARTS as readonly string[]).includes(v);

function partList(v: unknown, allowed: (p: PartId) => boolean = () => true): PartId[] {
  if (!Array.isArray(v)) return [];
  const out: PartId[] = [];
  for (const p of v) if (isPart(p) && allowed(p) && !out.includes(p)) out.push(p);
  return out;
}

/** Turns anything into a valid save. Never throws. */
export function cleanSave(input: unknown): SaveData {
  const fresh = freshSave();
  if (!isObj(input)) return fresh;
  const raw = migrate(input);

  const levels = { ...fresh.levels } as Levels;
  const rawLevels = isObj(raw.levels) ? raw.levels : {};
  for (const t of TRACKS) levels[t] = int(rawLevels[t], 0, 0, MAX_LEVEL);

  const bodies: BodyId[] = ['tincan'];
  if (Array.isArray(raw.bodies)) for (const b of raw.bodies) if (isBody(b) && !bodies.includes(b)) bodies.push(b);
  // Keep the order of BODIES so the hangar and the save agree.
  bodies.sort((a, b) => BODIES.indexOf(a) - BODIES.indexOf(b));
  const body = isBody(raw.body) && bodies.includes(raw.body) ? raw.body : 'tincan';

  const docked = bool(raw.docked, false);
  const farthest = docked ? LAST_REGION : int(raw.farthest, 0, 0, LAST_REGION);

  const rs = isObj(raw.settings) ? raw.settings : {};
  const settings: Settings = {
    music: num(rs.music, fresh.settings.music, 0, 1),
    sfx: num(rs.sfx, fresh.settings.sfx, 0, 1),
    quality: QUALITY.includes(rs.quality as QualitySetting) ? (rs.quality as QualitySetting) : fresh.settings.quality,
    reduceMotion: bool(rs.reduceMotion, fresh.settings.reduceMotion),
    // 3.0: older saves have no vibration setting: on.
    vibrate: bool(rs.vibrate, fresh.settings.vibrate),
    // 2.0.2: older saves have no battery saver: off.
    saver: bool(rs.saver, fresh.settings.saver),
    language: LANGUAGES.includes(rs.language as Settings['language']) ? (rs.language as Settings['language']) : fresh.settings.language,
  };

  const st = isObj(raw.stats) ? raw.stats : {};
  const stats: SaveStats = {
    flights: int(st.flights, 0, 0, MAX_NUMBER),
    totalDistance: num(st.totalDistance, 0, 0, MAX_NUMBER),
    totalCoins: int(st.totalCoins, 0, 0, MAX_NUMBER),
    perfectStreak: int(st.perfectStreak, 0, 0, MAX_NUMBER),
  };

  const parts = partList(raw.parts).sort((a, b) => PARTS.indexOf(a) - PARTS.indexOf(b));
  const fitted = partList(raw.fitted, (p) => parts.includes(p)).slice(-MAX_FITTED);
  const missions = idList(raw.missions).filter((id) => MISSION_IDS.has(id));
  const orbit = docked && bool(raw.orbit, false);

  return {
    v: 2,
    coins: int(raw.coins, 0, 0, MAX_NUMBER),
    levels,
    bodies,
    body,
    best: num(raw.best, 0, 0, MAX_NUMBER),
    farthest,
    docked,
    achievements: idList(raw.achievements),
    hints: idList(raw.hints),
    settings,
    stats,
    parts,
    fitted,
    missions,
    orbit,
    station: orbit && bool(raw.station, false),
    bestHeight: num(raw.bestHeight, 0, 0, MAX_NUMBER),
  };
}

/** localStorage, or null where there is none or touching it throws (private mode, sandboxes). */
function storage(): Storage | null {
  try {
    const s = (globalThis as { localStorage?: Storage }).localStorage;
    return s && typeof s.getItem === 'function' ? s : null;
  } catch {
    return null;
  }
}

/** Reads the stored save (a fresh one when there is none or it cannot be read). */
export function loadSave(): SaveData {
  try {
    const raw = storage()?.getItem(SAVE_KEY);
    return raw ? cleanSave(JSON.parse(raw)) : freshSave();
  } catch {
    return freshSave();
  }
}

export function createSaveStore(bus: Bus): SaveStore {
  let data = loadSave();
  const write = (): void => {
    try {
      storage()?.setItem(SAVE_KEY, JSON.stringify(data));
    } catch {
      /* full or blocked storage: keep playing with the save in memory */
    }
    bus.emit('save', {});
  };
  return {
    get: () => data,
    update(change) {
      change(data);
      write();
    },
    reset() {
      data = { ...freshSave(), settings: { ...data.settings } };
      write();
    },
  };
}
