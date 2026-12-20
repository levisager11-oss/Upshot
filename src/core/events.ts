import type {
  BodyId,
  FlightResult,
  LayerId,
  PartId,
  Phase,
  PickupKind,
  RegionSpan,
  Settings,
  SurfaceKind,
  TrackId,
} from './types';

/**
 * Everything that happens in the game is announced here. Sound, effects, the HUD, hints and
 * achievements listen; nobody calls them directly.
 */
export interface GameEvents {
  /** The game moved to another phase. */
  phase: { from: Phase; to: Phase };
  pause: { paused: boolean };
  /** A launch bar was tapped. value: 0..1 where it stopped. */
  'launch:tap': { bar: 'power' | 'angle'; value: number; perfect: boolean };
  /** The catapult fired. */
  'launch:fire': { power: number; angle: number; speed: number; perfects: number };
  boost: { on: boolean };
  'fuel:empty': Record<string, never>;
  /** Something was picked up. chain: ring chain length including this one (0 for coins and fuel). */
  /** `coins` is the number of coins grabbed; `worth` is what they pay with the rocket's coin value (not rounded). */
  pickup: { kind: PickupKind; x: number; y: number; coins: number; worth: number; fuel: number; speed: number; chain: number };
  /** A ring chain ran out (the next ring was not reached in time). */
  'chain:end': { length: number };
  layer: { from: LayerId; to: LayerId };
  /** The rocket crossed into a region. first: never reached before on this save. */
  region: { span: RegionSpan; first: boolean };
  /** The rocket passed the player's best distance in the air. */
  record: { distance: number };
  skip: { x: number; y: number; speed: number; surface: SurfaceKind; count: number };
  tumble: { x: number; y: number; speed: number; surface: SurfaceKind };
  /** First contact of a landing that neither skips nor tumbles (a slide). */
  touch: { x: number; y: number; speed: number; surface: SurfaceKind };
  /** The spaceport's arm caught the rocket. */
  docked: { first: boolean };
  /** The flight is over and its coins are in the save. */
  'flight:end': FlightResult;
  purchase:
    | { kind: 'upgrade'; track: TrackId; level: number; cost: number }
    | { kind: 'body'; body: BodyId; cost: number }
    | { kind: 'part'; part: PartId; cost: number };
  /** A part was fitted or taken off. */
  'part:fit': { part: PartId; on: boolean };
  /** 2.0, in flight: the Sky Gate threw the rocket up. */
  gate: { x: number; y: number };
  /** Into space (on) or back below its edge (off). */
  space: { on: boolean };
  /** A rock was hit (shield: the part took most of it). */
  rock: { x: number; y: number; speed: number; shield: boolean };
  /** A satellite was tagged; `n` is how many on this flight. */
  satellite: { x: number; y: number; n: number; coins: number };
  /** The Orbit Station: docked (first time) or passed through its ring (a pit stop). */
  station: { first: boolean };
  /** The parachute saved a landing. */
  chute: { x: number; y: number };
  /** A part dropped off (booster burnt out, spare tank empty). */
  'part:drop': { part: 'booster' | 'sparetank' };
  /** A mission was finished on this flight (live, as soon as it is known). */
  mission: { id: string };
  'body:select': { body: BodyId };
  /** The save changed (coins, levels, …). */
  save: Record<string, never>;
  achievement: { id: string };
  settings: Settings;
  /** A button was pressed (for the click sound). */
  'ui:click': { kind: 'tap' | 'confirm' | 'back' | 'deny' };
  /** Coins being counted up on the results screen (for the tick sound). */
  'ui:count': { step: number };
  /** Ask for a panel that another screen owns (settings and how-to are opened from menu and pause). */
  'ui:open': { panel: 'settings' | 'howto' | 'missions' };
  /** The docking animation has finished; the ending screen may appear. */
  'dock:done': Record<string, never>;
  /** The spaceport's claw has closed around the rocket (or the docking was skipped past that moment). */
  'dock:caught': Record<string, never>;
  /** The player asked to skip the docking animation (sent by the ending screen). */
  'dock:skip': Record<string, never>;
}

type Handler<T> = (payload: T) => void;

export interface Bus {
  on<K extends keyof GameEvents>(type: K, fn: Handler<GameEvents[K]>): () => void;
  emit<K extends keyof GameEvents>(type: K, payload: GameEvents[K]): void;
}

export function createBus(): Bus {
  const map = new Map<string, Set<Handler<never>>>();
  return {
    on(type, fn) {
      let set = map.get(type);
      if (!set) map.set(type, (set = new Set()));
      set.add(fn as Handler<never>);
      return () => set.delete(fn as Handler<never>);
    },
    emit(type, payload) {
      const set = map.get(type);
      if (!set) return;
      for (const fn of [...set]) {
        try {
          (fn as Handler<unknown>)(payload);
        } catch (err) {
          // One broken listener must not stop the game.
          console.error(`[bus] listener for "${type}" failed`, err);
        }
      }
    },
  };
}
