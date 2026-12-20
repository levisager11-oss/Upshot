/**
 * Mission logic (2.0): which areas are open, which missions count, how far a flight got on each,
 * and which ones a finished flight completes. Pure: everything comes from the save and a tally of
 * the flight (the final FlightSummary, or the session's running count while flying).
 */
import { AREAS, REGION_ORDER } from '../core/constants';
import type { AreaId, FlightSummary, SaveData } from '../core/types';
import { AREA_BONUS, MISSIONS, SHOWN_MISSIONS, type MissionDef } from '../data/missions';

/** What a mission looks at. `ended`: the flight is over (only then can a landing count). */
export type MissionTally = Pick<
  FlightSummary,
  | 'distance' | 'coinsCollected' | 'skips' | 'waterSkips' | 'bestChain' | 'fuelCans' | 'perfects' | 'maxHeight'
  | 'maxSpeed' | 'duration' | 'endRegion' | 'endSurface' | 'boosted' | 'endReason' | 'gate' | 'spaceDistance' | 'satellites' | 'station'
> & { ended: boolean };

/** Is an area's list open? `farthest`: route index reached (0..5); `docked`: Beyond open. */
export function areaOpen(area: AreaId, farthest: number, docked: boolean): boolean {
  if (area === 'orbit') return docked;
  return REGION_ORDER.indexOf(area) <= farthest;
}

/** How far a flight got toward a mission: a number to compare with `goal`. */
export function missionValue(m: MissionDef, t: MissionTally): number {
  switch (m.kind) {
    case 'dist': return t.distance;
    case 'coins': return t.coinsCollected;
    case 'skips': return t.skips;
    case 'waterSkips': return t.waterSkips;
    case 'chain': return t.bestChain;
    case 'fuel': return t.fuelCans;
    case 'perfect': return t.perfects >= 2 ? 1 : 0;
    case 'height': return t.maxHeight;
    case 'speed': return t.maxSpeed;
    case 'time': return t.duration;
    case 'land': return t.ended && t.endReason !== 'docked' && t.endReason !== 'station' && t.endRegion === m.region ? 1 : 0;
    case 'landWater': return t.ended && t.endReason !== 'docked' && t.endReason !== 'station' && t.endSurface === 'water' ? 1 : 0;
    case 'glide': return t.boosted ? 0 : t.distance;
    case 'docked': return t.endReason === 'docked' ? 1 : 0;
    case 'gate': return t.gate ? 1 : 0;
    case 'space': return t.spaceDistance;
    case 'sats': return t.satellites;
    case 'station': return t.station ? 1 : 0;
  }
}

export const missionDone = (m: MissionDef, t: MissionTally): boolean => missionValue(m, t) >= m.goal;

/** Missions of open areas the save has not finished yet, in list order. */
export function openMissions(save: SaveData, farthest = save.farthest, docked = save.docked): MissionDef[] {
  return MISSIONS.filter((m) => !save.missions.includes(m.id) && areaOpen(m.area, farthest, docked));
}

/** The few missions to show before a flight: the first unfinished ones of the open areas. */
export function currentMissions(save: SaveData, n = SHOWN_MISSIONS): MissionDef[] {
  return openMissions(save).slice(0, n);
}

export interface MissionOutcome {
  missions: MissionDef[];
  /** Areas whose list this flight completed. */
  areas: AreaId[];
}

/**
 * What a finished flight completes. Areas the flight itself reached count already, so reaching the
 * coast and landing in the sea on the same flight does both.
 */
export function missionsOf(summary: FlightSummary, before: SaveData): MissionOutcome {
  const farthest = Math.max(before.farthest, summary.farthestIndex);
  const docked = before.docked || summary.endReason === 'docked';
  const tally: MissionTally = { ...summary, ended: true };
  const missions = openMissions(before, farthest, docked).filter((m) => missionDone(m, tally));
  const done = new Set([...before.missions, ...missions.map((m) => m.id)]);
  const areas = AREAS.filter((a) => {
    const list = MISSIONS.filter((m) => m.area === a);
    return list.some((m) => missions.includes(m)) && list.every((m) => done.has(m.id));
  });
  return { missions, areas };
}

export function areaProgress(save: SaveData, area: AreaId): { done: number; total: number } {
  const list = MISSIONS.filter((m) => m.area === area);
  return { done: list.filter((m) => save.missions.includes(m.id)).length, total: list.length };
}

export const areaBonus = (area: AreaId): number => AREA_BONUS[area];
