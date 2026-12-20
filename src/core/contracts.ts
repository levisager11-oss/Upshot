/**
 * The interfaces the parts of Upshot talk through. Each part lives in its own files and is
 * created by a factory with a fixed name and signature (listed next to each interface), so a
 * part can be rewritten without touching anything else.
 *
 * Nothing here knows about Three.js or the DOM. The 3D side's contracts are in
 * src/render/contracts.ts, the screens' in src/ui/contracts.ts.
 */
import type { Bus } from './events';
import type {
  BodyId,
  Device,
  EndReason,
  FlightInput,
  FlightResult,
  FlightState,
  FlightSummary,
  Insets,
  LaunchResult,
  LaunchState,
  Levels,
  LivePickup,
  PartId,
  Payout,
  Phase,
  PickupHit,
  RegionId,
  RegionSpan,
  RocketStats,
  SaveData,
  SimEvent,
  SurfaceKind,
  TrackId,
} from './types';

/* ───────────── World (src/sim/world.ts: createWorld(): World) ───────────── */

export interface Terrain {
  /** Height of the surface the rocket can touch at x (sea level = 0; water is exactly 0). */
  groundHeight(x: number): number;
  surfaceAt(x: number): SurfaceKind;
}

export interface World extends Terrain {
  /**
   * The region at x. Before the spaceport this is the route (core/constants ROUTE); after it the
   * six regions repeat in a mixed order that is the same for every player and every flight.
   * x < 0 belongs to the first region.
   */
  regionAt(x: number): RegionSpan;
  /** 1 on the route; falls toward 0.25 in Beyond. Multiplies how many pickups there are. */
  pickupDensity(x: number): number;
  /** The pickups of one flight. A new seed gives a new layout; the same seed the same one. */
  createPickupField(seed: number): PickupField;
}

export interface PickupField {
  /**
   * Advance by one step: pull coins inside `magnet` reach toward the rocket, collect what the
   * rocket touches or flies through, keep the ring chain's clock. Returns what was collected.
   */
  update(state: FlightState, dt: number, magnet: number): PickupHit[];
  /** Pickups between x0 and x1 that are not taken yet (for drawing). May reuse its array. */
  visible(x0: number, x1: number): readonly LivePickup[];
  /** Length of the ring chain running right now (0 = none) and seconds left to reach the next ring. */
  readonly chain: number;
  readonly chainTime: number;
  readonly bestChain: number;
  /**
   * Chains that ran out since the last call (their lengths). The session announces them.
   */
  drainEndedChains(): number[];
}

/* ───────────── Launch and flight (src/sim/launch.ts, src/sim/flight.ts) ───────────── */

/** createLaunch(stats: RocketStats, seed: number): LaunchSim */
export interface LaunchSim {
  readonly state: LaunchState;
  step(dt: number): void;
  /** Stops the bar that is swinging. Returns which bar it was and whether it was perfect, or null when done. */
  tap(): { bar: 'power' | 'angle'; value: number; perfect: boolean } | null;
  /** Set once both bars are stopped. */
  result(): LaunchResult | null;
}

export interface FlightConfig {
  stats: RocketStats;
  terrain: Terrain;
  launch: LaunchResult;
  /** Where the catapult lets go. */
  startX: number;
  startY: number;
}

/** createFlightSim(config: FlightConfig): FlightSim */
export interface FlightSim {
  /** The same object for the whole flight; its fields change every step. */
  readonly state: FlightState;
  step(dt: number, input: FlightInput): void;
  /** Adds seconds of fuel, never over the tank's size. */
  addFuel(seconds: number): void;
  /** A ring's push: adds speed along the flight direction. */
  push(speed: number): void;
  /** Ends the flight from outside (docking). */
  end(reason: EndReason): void;
  /** The Sky Gate: no top of the sky for the rest of the flight, this velocity, a full tank. */
  enterOrbit(vx: number, vy: number): void;
  /** A rock: keep this share of the speed and spin out of control for `stun` seconds. */
  knock(keep: number, stun: number): void;
  /** Fills the tank (the Orbit Station's pit stop). */
  fillTank(): void;
  /** Changes the velocity from outside (the Orbit Station's docking beam). */
  nudge(dvx: number, dvy: number): void;
  /** What happened since the last call. */
  drainEvents(): SimEvent[];
}

/* ───────────── Economy (src/sim/economy.ts) ───────────── */

export interface BodyInfo {
  id: BodyId;
  /** Coins to unlock (0 for the starter). */
  cost: number;
  /** The region that has to be reached before it can be bought, or null. */
  needsRegion: RegionId | null;
  /** 2.0: also the first docking or the first flight through the Sky Gate. */
  needs: 'docked' | 'orbit' | null;
}

export interface PartInfo {
  id: PartId;
  cost: number;
  /** A region to reach, the first docking, the first flight through the Sky Gate, or nothing. */
  needs: RegionId | 'docked' | 'orbit' | null;
}

/** What one level of a track does, for the shop. */
export interface TrackEffect {
  /** The number shown, e.g. "62 m/s" or "×1.4". */
  text: string;
  /** 0..1: how far along the track's whole range this level is (for a bar). */
  share: number;
}

/** createEconomy(): Economy — pure functions, no state. */
export interface Economy {
  stats(save: SaveData): RocketStats;
  /** `parts`: the parts fitted (none if left out). */
  statsFor(body: BodyId, levels: Levels, parts?: readonly PartId[]): RocketStats;
  /** Price of going from `level` to `level + 1`, or null at the top level. */
  upgradeCost(track: TrackId, level: number): number | null;
  trackEffect(track: TrackId, level: number, body: BodyId): TrackEffect;
  body(body: BodyId): BodyInfo;
  part(part: PartId): PartInfo;
  /** Coins for a flight, given the save as it was before the flight. */
  payout(summary: FlightSummary, before: SaveData): Payout;
}

export type BuyState = 'ok' | 'poor' | 'max';
export type BodyState = 'selected' | 'owned' | 'ok' | 'poor' | 'locked';
export type PartState = 'fitted' | 'owned' | 'ok' | 'poor' | 'locked';

/** createShop(store: SaveStore, economy: Economy, bus: Bus): ShopService */
export interface ShopService {
  upgradeState(track: TrackId): BuyState;
  /** Buys the next level if possible. Emits `purchase`. */
  buyUpgrade(track: TrackId): boolean;
  bodyState(body: BodyId): BodyState;
  /** Unlocks a body if possible and selects it. Emits `purchase` and `body:select`. */
  buyBody(body: BodyId): boolean;
  /** Switches to an owned body. Emits `body:select`. */
  selectBody(body: BodyId): boolean;
  partState(part: PartId): PartState;
  /** Buys a part if possible and fits it. Emits `purchase` and `part:fit`. */
  buyPart(part: PartId): boolean;
  /** Fits an owned part; when MAX_FITTED are on already, the one fitted longest ago comes off. Emits `part:fit`. */
  fitPart(part: PartId): boolean;
  unfitPart(part: PartId): boolean;
}

/* ───────────── Save (src/save/save.ts: createSaveStore(bus: Bus): SaveStore) ───────────── */

export interface SaveStore {
  /** The current save. Treat it as read-only; change it with update(). */
  get(): SaveData;
  /** Changes the save, writes it to localStorage and emits `save`. */
  update(change: (draft: SaveData) => void): void;
  /** Back to a fresh save (settings are kept). */
  reset(): void;
}

/* ───────────── Toki (src/platform/toki.ts: createPlatform(): Platform) ───────────── */

export interface Platform {
  /** True when the game runs inside Toki. */
  readonly inToki: boolean;
  /** `board`: the id of another high-score list on Toki (omitted = the main list). */
  score(metres: number, board?: string): void;
  achievement(id: string): void;
  event(name: string): void;
}

/** src/platform/achievements.ts: startAchievements(deps: { bus: Bus; store: SaveStore; platform: Platform }): void */

/* ───────────── Input (src/input/index.ts: createInput(root: HTMLElement): InputSource) ───────────── */

export type InputMode = 'off' | 'menu' | 'launch' | 'flight';
export type InputAction = 'pause' | 'retry' | 'confirm' | 'back';

export interface InputSource {
  /** The device used last. */
  readonly device: Device;
  /** What the player is doing right now (flight mode). */
  read(): FlightInput;
  /**
   * Which controls are live. 'launch': a tap anywhere on the game (not on a button), a click or
   * Space calls the tap handlers. 'flight': tilt and boost, and the touch controls are shown on
   * touch devices. 'menu' and 'off': nothing reaches the game; buttons work as usual.
   */
  setMode(mode: InputMode): void;
  onTap(fn: () => void): () => void;
  /** Esc/P = pause, R = retry, Enter = confirm, Backspace = back. */
  onAction(fn: (action: InputAction) => void): () => void;
  onDevice(fn: (device: Device) => void): () => void;
  /** Mouse play needs to know where the rocket is on screen (CSS pixels), or null when unknown. */
  setAimOrigin(fn: () => { x: number; y: number } | null): void;
  /** The screen edges the touch controls occupy in flight (so the HUD stays clear of them). */
  touchInsets(): Insets;
}

/* ───────────── Audio (src/audio/index.ts: createAudio(deps: { bus: Bus; store: SaveStore }): AudioDirector) ───────────── */

export interface AudioFrame {
  dt: number;
  phase: Phase;
  paused: boolean;
  /** The flight in progress, or null. */
  flight: FlightState | null;
  /** The region under the rocket (or at the catapult). */
  region: RegionSpan;
}

export interface AudioDirector {
  /** Called every frame. Engine, wind and music follow what it is given. */
  update(frame: AudioFrame): void;
}

/* ───────────── The game as the screens see it (src/game/session.ts) ───────────── */

export interface GameApi {
  readonly phase: Phase;
  readonly paused: boolean;
  readonly world: World;
  /** Menu, shop or results → the catapult. */
  startFlight(): void;
  openShop(): void;
  openMenu(): void;
  pause(): void;
  resume(): void;
  /** Give up the flight in progress and go to the results. */
  endFlight(): void;
  /** Leave the ending (after the first docking) and go to the results. */
  closeEnding(): void;
  /** The launch in progress, or null. */
  launch(): LaunchSim | null;
  /** The flight in progress (also during results, until the next launch), or null. */
  flight(): FlightState | null;
  /** The pickups of the flight in progress, or null. */
  pickups(): PickupField | null;
  /** The rocket's numbers for the save as it is now. */
  stats(): RocketStats;
  /** Coins collected so far on this flight (raw). */
  flightCoins(): number;
  lastResult(): FlightResult | null;
  /** How much of the screen UI covers, so the 3D view keeps its subject visible. */
  setInsets(insets: Partial<Insets>): void;
  /** Where a point of the play plane is on screen (CSS pixels), or null when off screen. */
  project(x: number, y: number): { x: number; y: number } | null;
}

export type { Bus };
