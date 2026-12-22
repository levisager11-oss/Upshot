/** Texts of the in-flight screens: HUD, launch bars, hints, results and pause. */
import type { Device, EndReason } from '../core/types';
import { L } from './lang';

export const HUD = L({
  en: {
    pause: 'Pause',
    speedUnit: 'm/s',
    fuelLow: 'LOW',
    fuelEmpty: 'EMPTY',
    /** Beyond: "Coast in 840 m". */
    nextIn: (region: string, metres: string) => `${region} in ${metres}`,
    /** Orbit: "Station in 2.4 km". */
    stationIn: (metres: string) => `Station in ${metres}`,
    gateAhead: (metres: string) => `Sky Gate in ${metres}`,
    space: 'Space',
    deepOrbit: 'Deep orbit',
  },
  de: {
    pause: 'Pause',
    speedUnit: 'm/s',
    fuelLow: 'WENIG',
    fuelEmpty: 'LEER',
    nextIn: (region: string, metres: string) => `${region} in ${metres}`,
    stationIn: (metres: string) => `Station in ${metres}`,
    gateAhead: (metres: string) => `Himmelstor in ${metres}`,
    space: 'All',
    deepOrbit: 'Tiefer Orbit',
  },
});

export const CALLOUT = L({
  en: {
    skip: 'Skip!',
    skipN: (n: number) => `Skip ×${n}`,
    tumble: 'Tumble!',
    chain: (n: number) => `Ring ×${n}`,
    chainEnd: (n: number) => `Chain ×${n}!`,
    firstRegion: 'New place!',
    record: 'New record!',
    ceiling: 'Top of the sky!',
    achievement: 'Achievement!',
    fuelEmpty: 'Out of fuel: glide!',
    fuelGot: '+Fuel',
    gate: 'Sky Gate!',
    gateAim: 'Through the ring!',
    space: 'Space!',
    reentry: 'Re-entry!',
    rock: 'Rock!',
    shield: 'Shield!',
    satellite: (n: number) => (n > 1 ? `Satellite ×${n}` : 'Satellite!'),
    station: 'Pit stop!',
    stationNear: 'Into the ring!',
    chute: 'Parachute!',
    booster: 'Booster!',
    spareDrop: 'Spare tank off!',
    mission: 'Mission done!',
  },
  de: {
    skip: 'Hüpfer!',
    skipN: (n: number) => `Hüpfer ×${n}`,
    tumble: 'Überschlag!',
    chain: (n: number) => `Ring ×${n}`,
    chainEnd: (n: number) => `Kette ×${n}!`,
    firstRegion: 'Neuer Ort!',
    record: 'Neuer Rekord!',
    ceiling: 'Oben am Himmel!',
    achievement: 'Erfolg!',
    fuelEmpty: 'Tank leer: gleiten!',
    fuelGot: '+Treibstoff',
    gate: 'Himmelstor!',
    gateAim: 'Durch den Ring!',
    space: 'Im All!',
    reentry: 'Wiedereintritt!',
    rock: 'Felsen!',
    shield: 'Schild!',
    satellite: (n: number) => (n > 1 ? `Satellit ×${n}` : 'Satellit!'),
    station: 'Boxenstopp!',
    stationNear: 'Ab in den Ring!',
    chute: 'Fallschirm!',
    booster: 'Zusatzrakete!',
    spareDrop: 'Reservetank ab!',
    mission: 'Mission erledigt!',
  },
});

/** The word for "do the thing" on each device. */
const DO: Record<Device, string> = L({
  en: { touch: 'Tap', mouse: 'Click', keyboard: 'Press Space' },
  de: { touch: 'Tippe', mouse: 'Klicke', keyboard: 'Drück die Leertaste' },
});

export const LAUNCH = L({
  en: {
    power: 'Power',
    angle: 'Angle',
    setPower: (d: Device) => `${DO[d]} to set power`,
    setAngle: (d: Device) => `${DO[d]} to set the angle`,
    perfect: 'PERFECT!',
    good: 'Nice!',
    ready: 'Fire!',
    missions: 'Missions',
  },
  de: {
    power: 'Kraft',
    angle: 'Winkel',
    setPower: (d: Device) => (d === 'keyboard' ? 'Leertaste: Kraft wählen' : `${DO[d]} für die Kraft`),
    setAngle: (d: Device) => (d === 'keyboard' ? 'Leertaste: Winkel wählen' : `${DO[d]} für den Winkel`),
    perfect: 'PERFEKT!',
    good: 'Gut!',
    ready: 'Feuer!',
    missions: 'Missionen',
  },
});

export const HINTS: Record<string, (d: Device) => string> = L<Record<string, (d: Device) => string>>({
  en: {
    power: (d: Device) => `${DO[d]} when the marker is in the gold zone`,
    angle: (d: Device) => `${DO[d]} again to pick the angle`,
    tilt: (d: Device) => (d === 'touch' ? 'Slide your left thumb up or down to tilt' : d === 'mouse' ? 'Point with the mouse to aim the nose' : 'Use ↑ ↓ or W S to tilt the nose'),
    boost: (d: Device) => (d === 'touch' ? 'Hold the right side to boost' : d === 'mouse' ? 'Hold the mouse button to boost' : 'Hold Space to boost'),
    fuel: () => 'Fuel is low: grab the red cans',
    mid: () => 'Middle air: more fuel cans and rings',
    high: () => 'High air is fast, but the engine fades',
    skip: () => 'Come in flat and fast to skip',
    gate: () => 'The Sky Gate is open: fly through the big ring!',
    space: () => 'Space: no air, low gravity. Point the nose and boost to steer',
    rocks: () => 'Dodge the rocks, fly close to satellites',
  },
  de: {
    power: (d: Device) => (d === 'keyboard' ? 'Leertaste, wenn der Zeiger im goldenen Feld ist' : `${DO[d]}, wenn der Zeiger im goldenen Feld ist`),
    angle: (d: Device) => (d === 'keyboard' ? 'Nochmal Leertaste für den Winkel' : `${DO[d]} nochmal für den Winkel`),
    tilt: (d: Device) => (d === 'touch' ? 'Schieb den linken Daumen hoch oder runter zum Neigen' : d === 'mouse' ? 'Zeig mit der Maus, wohin die Nase soll' : 'Mit ↑ ↓ oder W S neigst du die Nase'),
    boost: (d: Device) => (d === 'touch' ? 'Halte rechts gedrückt für Schub' : d === 'mouse' ? 'Halte die Maustaste für Schub' : 'Halte die Leertaste für Schub'),
    fuel: () => 'Wenig Treibstoff: schnapp dir die roten Kanister',
    mid: () => 'Mittlere Luft: mehr Kanister und Ringe',
    high: () => 'Oben ist es schnell, aber das Triebwerk lässt nach',
    skip: () => 'Flach und schnell landen, dann hüpfst du',
    gate: () => 'Das Himmelstor ist offen: flieg durch den grossen Ring!',
    space: () => 'Im All: keine Luft, wenig Schwerkraft. Nase ausrichten und Schub geben',
    rocks: () => 'Weich den Felsen aus, flieg nah an Satelliten vorbei',
  },
});

export const RESULTS = L({
  en: {
    headline: {
      tumbled: ['Tumble time!', 'What a wipeout!', 'Crash-tastic!'],
      stopped: ['Nice slide!', 'Smooth landing!', 'Touchdown!'],
      docked: ['Docked!', 'Made it!', 'Bullseye!'],
      station: ['Welcome aboard!', 'Station reached!', 'Out of this world!'],
    } satisfies Record<EndReason, string[]>,
    newBest: 'NEW BEST',
    beatBy: (metres: string) => `+${metres} on your best`,
    lines: {
      collected: 'Coins grabbed',
      distance: 'Distance',
      perfect: 'Perfect launch',
      best: 'Best bonus',
      region: (name: string) => `First time: ${name}`,
      regions: (n: number) => `${n} new places`,
      mission: (text: string) => `✓ ${text}`,
      missions: (n: number) => `${n} missions done`,
      area: (name: string) => `All ${name} missions!`,
      station: 'Orbit Station reached',
    },
    total: 'Total',
    toNext: (metres: string, place: string) => `${metres} to the ${place}`,
    toSpaceport: (metres: string) => `${metres} to the Spaceport`,
    beyond: 'Beyond',
    flyAgain: 'Fly again',
    shop: 'Workshop',
    menu: 'Menu',
    missions: 'Missions',
    shopBadge: (n: number) => `${n} upgrade${n === 1 ? '' : 's'} ready`,
    shopHint: 'Spend your coins on upgrades!',
    nextMission: 'Next mission',
    // Captions of the pictures from the flight.
    story: {
      launch: 'Lift-off!',
      peak: (h: string): string => `${h} up!`,
      end: { tumbled: 'Ouch!', stopped: 'Phew!', docked: 'Hooray!', station: 'Hooray!' } satisfies Record<EndReason, string>,
    },
  },
  de: {
    headline: {
      tumbled: ['Überschlag!', 'Was für ein Crash!', 'Bruchlandung!'],
      stopped: ['Schön gerutscht!', 'Sanfte Landung!', 'Gelandet!'],
      docked: ['Angedockt!', 'Geschafft!', 'Volltreffer!'],
      station: ['Willkommen an Bord!', 'Station erreicht!', 'Nicht von dieser Welt!'],
    } satisfies Record<EndReason, string[]>,
    newBest: 'NEUER REKORD',
    beatBy: (metres: string) => `+${metres} über deinem Rekord`,
    lines: {
      collected: 'Münzen gesammelt',
      distance: 'Strecke',
      perfect: 'Perfekter Start',
      best: 'Rekordbonus',
      region: (name: string) => `Zum ersten Mal: ${name}`,
      regions: (n: number) => `${n} neue Orte`,
      mission: (text: string) => `✓ ${text}`,
      missions: (n: number) => `${n} Missionen erledigt`,
      area: (name: string) => `Alle Missionen: ${name}!`,
      station: 'Orbitalstation erreicht',
    },
    total: 'Summe',
    toNext: (metres: string, place: string) => `${place} in ${metres}`,
    toSpaceport: (metres: string) => `Raumhafen in ${metres}`,
    beyond: 'Jenseits',
    flyAgain: 'Nochmal!',
    shop: 'Werkstatt',
    menu: 'Menü',
    missions: 'Missionen',
    shopBadge: (n: number) => (n === 1 ? '1 Upgrade bereit' : `${n} Upgrades bereit`),
    shopHint: 'Gib deine Münzen für Upgrades aus!',
    nextMission: 'Nächste Mission',
    story: {
      launch: 'Und ab!',
      peak: (h: string): string => `${h} hoch!`,
      end: { tumbled: 'Autsch!', stopped: 'Uff!', docked: 'Hurra!', station: 'Hurra!' } satisfies Record<EndReason, string>,
    },
  },
});

export const PAUSE = L({
  en: {
    title: 'Paused',
    meanwhile: (d: string): string => `Meanwhile, ${d} from home …`,
    resume: 'Resume',
    giveUp: 'End flight',
    settings: 'Settings',
    howto: 'How to play',
    menu: 'Menu',
    keys: 'Esc or P to resume',
  },
  de: {
    title: 'Pause',
    meanwhile: (d: string): string => `Währenddessen, ${d} von zu Hause …`,
    resume: 'Weiter',
    giveUp: 'Flug beenden',
    settings: 'Einstellungen',
    howto: 'Anleitung',
    menu: 'Menü',
    keys: 'Esc oder P: weiter',
  },
});

/** The sound words of the comic, drawn into the picture (render/vfx/words.ts). */
export const WORDS = L({
  en: { launch: 'WHOOSH!', skip: 'BOING!', splash: 'SPLASH!', crash: 'CRASH!', rock: 'BONK!', chain: 'ZOOM!', gate: 'WOW!', snap: 'CLICK!', chute: 'FLOP!' },
  de: { launch: 'WUSCH!', skip: 'BOING!', splash: 'PLATSCH!', crash: 'KRACH!', rock: 'KLONK!', chain: 'ZISCH!', gate: 'WOW!', snap: 'KLICK!', chute: 'FLUPP!' },
});
