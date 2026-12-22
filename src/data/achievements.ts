/**
 * The 30 achievements (18 from 1.0, 12 for 2.0's missions, parts and orbit). toki.json lists the same ones (a test keeps them equal), and
 * src/platform/achievements.ts decides when each is earned.
 */

export interface AchievementDef {
  /** What toki.achievement() is called with: letters, digits, "_", "-", "." only, at most 32. */
  id: string;
  /** At most 40 characters. */
  name: string;
  /** One line, at most 120 characters. */
  description: string;
  /** One emoji. */
  icon: string;
  /** German texts for Toki's pages („…“ quotes, "ss" instead of "ß"). */
  name_de: string;
  description_de: string;
}

/** Ids, so the code that awards them cannot misspell one. */
export const ACH = {
  coast: 'reach-coast',
  desert: 'reach-desert',
  mountains: 'reach-mountains',
  city: 'reach-city',
  docked: 'dock-spaceport',
  firstPurchase: 'first-purchase',
  perfectLaunch: 'perfect-launch',
  perfectStreak: 'perfect-streak-3',
  chain5: 'ring-chain-5',
  chain10: 'ring-chain-10',
  coins100: 'coins-100',
  skips5: 'skips-5',
  high: 'high-layer',
  trackMax: 'track-maxed',
  allTracksMax: 'all-tracks-maxed',
  allRockets: 'all-rockets',
  far20: 'fly-20km',
  far30: 'fly-30km',
  // 2.0
  firstMission: 'first-mission',
  areaDone: 'missions-area',
  allMissions: 'missions-all',
  firstPart: 'first-part',
  allParts: 'all-parts',
  gate: 'sky-gate',
  space: 'reach-space',
  sats5: 'satellites-5',
  rockDodger: 'rock-dodger',
  station: 'reach-station',
  fleet: 'full-fleet',
  far50: 'fly-50km',
} as const;

/** Numbers the achievements ask for. */
export const PERFECT_STREAK_GOAL = 3;
export const CHAIN_GOALS = { small: 5, big: 10 } as const;
export const COINS_GOAL = 100;
export const SKIPS_GOAL = 5;
export const DISTANCE_GOALS = { far: 20000, farther: 30000, farthest: 50000 } as const;
export const SATS_GOAL = 5;
/** Metres in space without hitting a rock. */
export const CLEAN_SPACE_GOAL = 5000;

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  {
    id: ACH.coast,
    name: 'Sea breeze',
    description: 'Reach the coast.',
    icon: '🏖️',
    name_de: 'Meeresbrise',
    description_de: 'Erreiche die Küste.',
  },
  {
    id: ACH.desert,
    name: 'Dune hopper',
    description: 'Reach the desert.',
    icon: '🏜️',
    name_de: 'Dünenhüpfer',
    description_de: 'Erreiche die Wüste.',
  },
  {
    id: ACH.mountains,
    name: 'Peak performance',
    description: 'Reach the mountains.',
    icon: '🏔️',
    name_de: 'Gipfelstürmer',
    description_de: 'Erreiche die Berge.',
  },
  {
    id: ACH.city,
    name: 'City lights',
    description: 'Reach the city at night.',
    icon: '🌃',
    name_de: 'Lichter der Stadt',
    description_de: 'Erreiche die Stadt bei Nacht.',
  },
  {
    id: ACH.docked,
    name: 'Docked!',
    description: 'Get caught by the arm of the spaceport, 10 km from the catapult.',
    icon: '🚀',
    name_de: 'Angedockt!',
    description_de: 'Lass dich vom Arm des Raumhafens fangen, 10 km vom Katapult entfernt.',
  },
  {
    id: ACH.firstPurchase,
    name: 'Fresh parts',
    description: 'Buy your first upgrade or rocket in the workshop.',
    icon: '🛒',
    name_de: 'Neue Teile',
    description_de: 'Kauf dein erstes Upgrade oder deine erste Rakete in der Werkstatt.',
  },
  {
    id: ACH.perfectLaunch,
    name: 'Bullseye',
    description: 'Stop both launch bars in the perfect zone.',
    icon: '🎯',
    name_de: 'Volltreffer',
    description_de: 'Stopp beide Startbalken im perfekten Bereich.',
  },
  {
    id: ACH.perfectStreak,
    name: 'Hat trick',
    description: 'Make three perfect launches in a row.',
    icon: '🔥',
    name_de: 'Hattrick',
    description_de: 'Schaff drei perfekte Starts hintereinander.',
  },
  {
    id: ACH.chain5,
    name: 'Ring chain',
    description: 'Fly through 5 boost rings in one chain.',
    icon: '💫',
    name_de: 'Ringkette',
    description_de: 'Flieg in einer Kette durch 5 Schubringe.',
  },
  {
    id: ACH.chain10,
    name: 'Ring master',
    description: 'Fly through 10 boost rings in one chain.',
    icon: '🌀',
    name_de: 'Ringmeister',
    description_de: 'Flieg in einer Kette durch 10 Schubringe.',
  },
  {
    id: ACH.coins100,
    name: 'Pocket money',
    description: 'Collect 100 coins in one flight.',
    icon: '💰',
    name_de: 'Taschengeld',
    description_de: 'Sammle 100 Münzen in einem Flug.',
  },
  {
    id: ACH.skips5,
    name: 'Stone skipper',
    description: 'Skip off the ground or the sea 5 times in one flight.',
    icon: '🌊',
    name_de: 'Hüpfender Stein',
    description_de: 'Spring in einem Flug 5-mal vom Boden oder vom Meer ab.',
  },
  {
    id: ACH.high,
    name: 'Thin air',
    description: 'Climb into the high layer, above 450 m.',
    icon: '🌌',
    name_de: 'Dünne Luft',
    description_de: 'Steig in die oberste Schicht, über 450 m.',
  },
  {
    id: ACH.trackMax,
    name: 'Fully tuned',
    description: 'Upgrade one part of your rocket to level 10.',
    icon: '⭐',
    name_de: 'Voll aufgerüstet',
    description_de: 'Bring ein Teil deiner Rakete auf Stufe 10.',
  },
  {
    id: ACH.allTracksMax,
    name: 'Masterpiece',
    description: 'Upgrade every part of your rocket to level 10.',
    icon: '🏆',
    name_de: 'Meisterwerk',
    description_de: 'Bring jedes Teil deiner Rakete auf Stufe 10.',
  },
  {
    id: ACH.allRockets,
    name: 'Full hangar',
    description: 'Own the first five rockets, from the Tin Can to the Anvil.',
    icon: '🧰',
    name_de: 'Voller Hangar',
    description_de: 'Besitze die ersten fünf Raketen, von der Blechdose bis zum Amboss.',
  },
  {
    id: ACH.far20,
    name: 'Way out there',
    description: 'Fly 20 km in one flight.',
    icon: '🛰️',
    name_de: 'Weit draussen',
    description_de: 'Flieg 20 km in einem Flug.',
  },
  {
    id: ACH.far30,
    name: 'Far, far away',
    description: 'Fly 30 km in one flight.',
    icon: '🌠',
    name_de: 'Ganz weit weg',
    description_de: 'Flieg 30 km in einem Flug.',
  },
  {
    id: ACH.firstMission,
    name: 'Mission accomplished',
    description: 'Finish your first mission.',
    icon: '📋',
    name_de: 'Mission erfüllt',
    description_de: 'Erledige deine erste Mission.',
  },
  {
    id: ACH.areaDone,
    name: 'Clean sweep',
    description: 'Finish every mission of one area.',
    icon: '🗂️',
    name_de: 'Alles erledigt',
    description_de: 'Erledige alle Missionen eines Gebiets.',
  },
  {
    id: ACH.allMissions,
    name: 'Mission master',
    description: 'Finish all 28 missions, from the Meadows to Orbit.',
    icon: '🎖️',
    name_de: 'Missionsmeister',
    description_de: 'Erledige alle 28 Missionen, von den Wiesen bis in den Orbit.',
  },
  {
    id: ACH.firstPart,
    name: 'Bolted on',
    description: 'Fit your first part to a rocket.',
    icon: '🔩',
    name_de: 'Angeschraubt',
    description_de: 'Bau dein erstes Teil an eine Rakete.',
  },
  {
    id: ACH.allParts,
    name: 'Spare parts',
    description: 'Own all eight parts.',
    icon: '🧩',
    name_de: 'Ersatzteillager',
    description_de: 'Besitze alle acht Teile.',
  },
  {
    id: ACH.gate,
    name: 'Through the gate',
    description: 'Fly through the Sky Gate at the spaceport.',
    icon: '💠',
    name_de: 'Durchs Tor',
    description_de: 'Flieg durch das Himmelstor am Raumhafen.',
  },
  {
    id: ACH.space,
    name: 'Lift-off',
    description: 'Climb into space, 1,600 m up.',
    icon: '🌍',
    name_de: 'Ab ins All',
    description_de: 'Steig ins All, 1600 m hoch.',
  },
  {
    id: ACH.sats5,
    name: 'Satellite spotter',
    description: 'Tag 5 satellites in one flight.',
    icon: '📡',
    name_de: 'Satellitenjäger',
    description_de: 'Funk in einem Flug 5 Satelliten an.',
  },
  {
    id: ACH.rockDodger,
    name: 'Rock dodger',
    description: 'Fly 5 km in space without hitting a rock.',
    icon: '☄️',
    name_de: 'Felsenflitzer',
    description_de: 'Flieg 5 km im All, ohne einen Felsen zu treffen.',
  },
  {
    id: ACH.station,
    name: 'Welcome aboard',
    description: 'Dock at the Orbit Station.',
    icon: '🪐',
    name_de: 'Willkommen an Bord',
    description_de: 'Dock an der Orbitalstation an.',
  },
  {
    id: ACH.fleet,
    name: 'Full fleet',
    description: 'Own all seven rockets.',
    icon: '🛩️',
    name_de: 'Volle Flotte',
    description_de: 'Besitze alle sieben Raketen.',
  },
  {
    id: ACH.far50,
    name: 'Lost in space',
    description: 'Fly 50 km in one flight.',
    icon: '✨',
    name_de: 'Verloren im All',
    description_de: 'Flieg 50 km in einem Flug.',
  },
];
