/**
 * Shared types of Upshot. Everything here is plain data: no Three.js, no DOM.
 * Units: metres, seconds, radians. x = distance along the route, y = height above sea level.
 * Angles: 0 = nose pointing along +x (forward), positive = nose up.
 */

export type LayerId = 'low' | 'mid' | 'high';
export type RegionId = 'meadows' | 'coast' | 'desert' | 'mountains' | 'city' | 'spaceport';
export type SurfaceKind = 'land' | 'water';
export type TrackId = 'catapult' | 'engine' | 'tank' | 'wings' | 'fins' | 'hull' | 'magnet' | 'value';
export type BodyId = 'tincan' | 'kite' | 'dart' | 'pebble' | 'anvil' | 'comet' | 'shuttle';
/** Bolt-on parts (2.0): bought once, up to MAX_FITTED fitted at a time, each changes how a flight plays. */
export type PartId = 'booster' | 'chute' | 'floats' | 'sparetank' | 'afterburner' | 'scoop' | 'solar' | 'shield';
/** The areas that have a mission list: the six route regions and orbit. */
export type AreaId = RegionId | 'orbit';
export type PickupKind = 'coin' | 'fuel' | 'ring';
export type Phase = 'boot' | 'menu' | 'shop' | 'launch' | 'flight' | 'results' | 'ending';
export type Device = 'keyboard' | 'mouse' | 'touch';
export type QualityLevel = 'low' | 'medium' | 'high';
export type QualitySetting = 'auto' | QualityLevel;
export type EndReason = 'stopped' | 'tumbled' | 'docked' | 'station';

/** Upgrade levels per track, 0 (nothing bought) to MAX_LEVEL. */
export type Levels = Record<TrackId, number>;

/** One stretch of the world that belongs to a region. */
export interface RegionSpan {
  id: RegionId;
  /** 0..5: position of the region on the original route (meadows = 0 … spaceport = 5). */
  index: number;
  /** Where this stretch starts and ends, in metres. */
  start: number;
  end: number;
  /** 0 on the route to the spaceport, 1 and up for each repeat in Beyond. */
  lap: number;
}

/** The numbers a rocket flies with. Derived from the save (body + levels) by the economy. */
export interface RocketStats {
  body: BodyId;
  /** Speed off the catapult at full power, before the perfect bonus (m/s). */
  launchSpeed: number;
  /** Acceleration along the nose while boosting at full engine power (m/s²). */
  thrust: number;
  /** Fuel is measured in seconds of boosting. */
  fuelCapacity: number;
  /** Lift multiplier (1 = starter rocket without upgrades). */
  lift: number;
  /** Drag multiplier (1 = starter); lower is slipperier. */
  drag: number;
  /** Weight multiplier on gravity (1 = starter). */
  gravity: number;
  /** How fast the nose turns at full tilt (rad/s). */
  turnRate: number;
  /** 0..1: how strongly the nose settles into the flight direction without input. */
  stability: number;
  /** 0..1: share of speed kept on a skip off land. */
  skipKeep: number;
  /** 0..1: share of speed kept on a skip off water. */
  waterKeep: number;
  /** Seconds of fuel a skip puts back in the tank (0 for most bodies; each skip gives a little less). */
  skipFuel: number;
  /** Steepest impact angle that still skips (rad, between flight path and ground). */
  skipAngle: number;
  /** Pickup reach (m). */
  magnet: number;
  /** Multiplier on all coin income. */
  coinValue: number;
  /** Share of engine power kept at the top of the sky (0 = it fades to nothing, as for most bodies). */
  thinAir: number;
  /** Fuel burnt per second of boost (1 = normal; the afterburner burns faster). */
  burn: number;
  /** Extra multiplier on the burn while in space (the Shuttle burns half). */
  spaceBurn: number;
  /** The parts fitted for this flight. */
  parts: readonly PartId[];
}

/** What the player does in flight. */
export interface FlightInput {
  /** -1..1, positive pulls the nose up. Ignored while `aim` is set. */
  tilt: number;
  boost: boolean;
  /** Mouse play: the angle the nose should turn to (rad), or null. */
  aim: number | null;
}

export type LaunchStage = 'power' | 'angle' | 'done';

export interface LaunchState {
  stage: LaunchStage;
  /** Position of the power bar's marker, 0..1 (swings back and forth until tapped). */
  power: number;
  /** Position of the angle needle, 0..1 (0 = ANGLE_MIN, 1 = ANGLE_MAX). */
  angle: number;
  /** Centre and width (both 0..1) of the perfect zone on each bar. */
  powerZone: { center: number; width: number };
  angleZone: { center: number; width: number };
  /** Set once the bar was tapped. */
  perfectPower: boolean | null;
  perfectAngle: boolean | null;
}

export interface LaunchResult {
  /** 0..1 as tapped. */
  power: number;
  /** Launch angle in radians. */
  angle: number;
  /** Speed off the catapult in m/s, perfect bonus included. */
  speed: number;
  perfectPower: boolean;
  perfectAngle: boolean;
}

export interface FlightState {
  /** Seconds since the catapult fired. */
  t: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Nose angle (rad). */
  angle: number;
  speed: number;
  /** Seconds of boost left, and the tank's size. */
  fuel: number;
  fuelCapacity: number;
  /** True while the engine is burning this step. */
  boosting: boolean;
  /** 0..1: engine power at this height (1 below the high layer, 0 at the ceiling). */
  enginePower: number;
  /** Touching the ground (skidding, sliding or stopped). */
  grounded: boolean;
  /** Lost control after a steep hit; rolls to a stop. */
  tumbling: boolean;
  layer: LayerId;
  /** Skips so far. */
  skips: number;
  /** Highest point and top speed so far. */
  maxY: number;
  maxSpeed: number;
  ended: boolean;
  endReason: EndReason | null;
  /** Thrown up by the Sky Gate on this flight: no top of the sky, space above SPACE_Y. */
  orbit: boolean;
  /** Above SPACE_Y right now (only possible in orbit). */
  inSpace: boolean;
  /** Seconds the rocket still spins out of control after hitting a rock. */
  stun: number;
  /** Seconds the booster part still pushes (0 = none or burnt out). */
  booster: number;
  /** Seconds of fuel in the spare tank that is still strapped on (0 = none or dropped). */
  spare: number;
  /** The parachute part has saved a landing on this flight. */
  chuteUsed: boolean;
  /** Skips off the water so far. */
  waterSkips: number;
  /** The engine was used at all. */
  boosted: boolean;
}

/** Things the flight physics report. Read with FlightSim.drainEvents(). */
export type SimEvent =
  | { type: 'boost'; on: boolean }
  | { type: 'fuelEmpty' }
  | { type: 'layer'; from: LayerId; to: LayerId }
  | { type: 'skip'; x: number; y: number; speed: number; surface: SurfaceKind; count: number }
  | { type: 'tumble'; x: number; y: number; speed: number; surface: SurfaceKind }
  | { type: 'touch'; x: number; y: number; speed: number; surface: SurfaceKind }
  | { type: 'space'; on: boolean }
  | { type: 'chute'; x: number; y: number }
  | { type: 'drop'; part: 'booster' | 'sparetank' };

/** A pickup that exists near the rocket right now. */
export interface LivePickup {
  id: number;
  kind: PickupKind;
  /** Current position (coins drift toward the rocket inside magnet reach). */
  x: number;
  y: number;
  /** Coins: how many it is worth (1, or more for the big ones high up). */
  value: number;
  taken: boolean;
  /** Rings: which chain it belongs to and its place in it (0-based). -1 otherwise. */
  group: number;
  order: number;
  /** Rings: radius of the opening (m). */
  radius: number;
}

export interface PickupHit {
  pickup: LivePickup;
  /** What picking it up gives. */
  coins: number;
  /** Seconds of fuel. */
  fuel: number;
  /** Speed added along the flight direction (m/s). */
  speed: number;
  /** Rings: length of the running chain including this ring (1 = first). 0 otherwise. */
  chain: number;
}

/** Everything that happened in one flight. */
export interface FlightSummary {
  seed: number;
  body: BodyId;
  /** Metres from the catapult where the rocket stopped (or 10 km when it docked). */
  distance: number;
  duration: number;
  /** Raw coins picked up, before the coin value multiplier. */
  coinsCollected: number;
  fuelCans: number;
  rings: number;
  bestChain: number;
  skips: number;
  maxHeight: number;
  maxSpeed: number;
  /** 0, 1 or 2 perfect taps at launch. */
  perfects: number;
  /** Regions entered on this flight, in order (always starts with where the catapult stands). */
  regions: RegionId[];
  /** Farthest route index (0..5) reached, or 5 once past the spaceport. */
  farthestIndex: number;
  reachedHigh: boolean;
  endReason: EndReason;
  /** Skips off the water. */
  waterSkips: number;
  /** Where the flight ended. */
  endRegion: RegionId;
  endSurface: SurfaceKind;
  /** The engine was used at all. */
  boosted: boolean;
  /** Flew through the Sky Gate. */
  gate: boolean;
  /** Metres flown (along x) above SPACE_Y. */
  spaceDistance: number;
  /** Longest stretch flown in space without hitting a rock (m). */
  cleanSpace: number;
  /** Reached the Orbit Station (docked the first time, or passed through its ring). */
  station: boolean;
  satellites: number;
  rocks: number;
  /** Parts fitted on this flight. */
  parts: PartId[];
}

/** How the coins of a flight add up. All values are already multiplied by coin value. */
export interface Payout {
  collected: number;
  distance: number;
  perfect: number;
  /** One-time bonus for a new personal best (0 if none). */
  best: number;
  /** One-time bonuses for regions reached for the first time. */
  regions: { region: RegionId; coins: number }[];
  /** Missions finished on this flight, and the bonus of every area whose list is now complete. */
  missions: { id: string; coins: number }[];
  areas: { area: AreaId; coins: number }[];
  /** One-time bonus for the first docking at the Orbit Station (0 if none). */
  station: number;
  total: number;
}

export interface FlightResult {
  summary: FlightSummary;
  payout: Payout;
  newBest: boolean;
  previousBest: number;
  /** True when this flight docked at the spaceport for the first time. */
  firstDock: boolean;
  /** True when this flight docked at the Orbit Station for the first time. */
  firstStation: boolean;
}

export interface Settings {
  /** 0..1 */
  music: number;
  sfx: number;
  quality: QualitySetting;
  reduceMotion: boolean;
  /** Phones buzz at bounces, rings and crashes. */
  vibrate: boolean;
  /** Battery saver: at most 30 frames a second and the lowest graphics level (only drawing changes). */
  saver: boolean;
  /** 'auto' follows the browser's language. */
  language: 'auto' | 'en' | 'de';
}

export interface SaveStats {
  flights: number;
  totalDistance: number;
  totalCoins: number;
  /** Launches in a row with both taps perfect. */
  perfectStreak: number;
}

export interface SaveData {
  v: 2;
  coins: number;
  levels: Levels;
  /** Bodies owned, and the one in use. */
  bodies: BodyId[];
  body: BodyId;
  /** Best distance in metres. */
  best: number;
  /** Farthest route index reached so far (0..5). */
  farthest: number;
  /** Docked at the spaceport at least once: Beyond is open. */
  docked: boolean;
  achievements: string[];
  hints: string[];
  settings: Settings;
  stats: SaveStats;
  /** Parts owned, and the ones fitted (at most MAX_FITTED). */
  parts: PartId[];
  fitted: PartId[];
  /** Ids of finished missions. */
  missions: string[];
  /** Flown through the Sky Gate at least once, and docked at the Orbit Station at least once. */
  orbit: boolean;
  station: boolean;
  /** Highest point ever reached (m). */
  bestHeight: number;
}

export interface Insets {
  /** CSS pixels covered by UI on each side; the 3D view keeps its subject in what is left. */
  left: number;
  right: number;
  top: number;
  bottom: number;
}
