/** What each mission asks, in words (src/data/missions.ts has the numbers). */
import type { RegionId } from '../core/types';
import type { MissionDef } from '../data/missions';
import { L, dec, int } from './lang';

// A number and its unit never part at the end of a row (no-break space).
const km = (m: number): string => (m >= 1000 ? `${dec(m / 1000, m % 1000 === 0 ? 0 : 1)}\u00a0km` : `${int(m)}\u00a0m`);

const LAND_IN: Record<RegionId, string> = L({
  en: { meadows: 'Land in the meadows', coast: 'Land on the coast', desert: 'Land in the desert canyons', mountains: 'Land in the snowy mountains', city: 'Land in the night city', spaceport: 'Land at the spaceport' },
  de: { meadows: 'Lande auf den Wiesen', coast: 'Lande an der Küste', desert: 'Lande in den Wüstenschluchten', mountains: 'Lande in den Schneebergen', city: 'Lande in der Nachtstadt', spaceport: 'Lande am Raumhafen' },
});

const T = L({
  en: {
    dist: (g: number) => `Fly ${km(g)}`,
    coins: (g: number) => `Grab ${g} coins in one flight`,
    skips: (g: number) => `Skip ${g} times in one flight`,
    waterSkips: (g: number) => `Skip off the water ${g} times`,
    chain: (g: number) => `Fly through ${g} rings in a row`,
    fuel: (g: number) => `Grab ${g} fuel cans in one flight`,
    perfect: () => 'Make a perfect launch',
    height: (g: number) => `Climb to ${int(g)} m`,
    speed: (g: number) => `Hit ${g} m/s`,
    time: (g: number) => `Stay up for ${g} seconds`,
    landWater: () => 'Land in the sea',
    glide: (g: number) => `Fly ${km(g)} without the engine`,
    docked: () => 'Dock at the Spaceport',
    gate: () => 'Fly through the Sky Gate',
    space: (g: number) => `Fly ${km(g)} in space`,
    sats: (g: number) => `Tag ${g} satellites in one flight`,
    station: () => 'Reach the Orbit Station',
  },
  de: {
    dist: (g: number) => `Flieg ${km(g)}`,
    coins: (g: number) => `Sammle ${g} Münzen in einem Flug`,
    skips: (g: number) => `Hüpf ${g}-mal in einem Flug`,
    waterSkips: (g: number) => `Hüpf ${g}-mal übers Wasser`,
    chain: (g: number) => `Flieg durch ${g} Ringe am Stück`,
    fuel: (g: number) => `Sammle ${g} Kanister in einem Flug`,
    perfect: () => 'Schaff einen perfekten Start',
    height: (g: number) => `Steig auf ${int(g)} m`,
    speed: (g: number) => `Erreiche ${g} m/s`,
    time: (g: number) => `Bleib ${g} Sekunden in der Luft`,
    landWater: () => 'Lande im Meer',
    glide: (g: number) => `Flieg ${km(g)} ohne Triebwerk`,
    docked: () => 'Dock am Raumhafen an',
    gate: () => 'Flieg durch das Himmelstor',
    space: (g: number) => `Flieg ${km(g)} im All`,
    sats: (g: number) => `Funk ${g} Satelliten in einem Flug an`,
    station: () => 'Erreiche die Orbitalstation',
  },
});

/** "Skip 3 times in one flight". */
export function missionText(m: MissionDef): string {
  if (m.kind === 'land') return LAND_IN[m.region ?? 'meadows'];
  return T[m.kind](m.goal);
}
