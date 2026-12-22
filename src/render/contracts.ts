/**
 * Contracts of the 3D side. World axes: +x = forward along the route, +y = up, +z = toward the
 * camera. The rocket always flies in the plane z = 0. Scenery stands behind it (z < 0) and,
 * sparingly, in front (z > 0). 1 unit = 1 metre.
 */
import type * as THREE from 'three';
import type { Rng } from '../core/math';
import type { World } from '../core/contracts';
import type { Bus } from '../core/events';
import type {
  BodyId,
  Insets,
  Levels,
  LivePickup,
  Phase,
  QualityLevel,
  QualitySetting,
  RegionId,
  RegionSpan,
} from '../core/types';

/* ───────────── Quality (src/render/quality.ts: createQuality(initial: QualitySetting): Quality) ───────────── */

export interface QualityParams {
  level: QualityLevel;
  /** Upper limit for the device pixel ratio. */
  pixelRatio: number;
  /** Glow post-effect. */
  bloom: boolean;
  /** Real shadows from the rocket and near objects (otherwise blob shadows only). */
  shadows: boolean;
  /** 0..1: multiplies particle counts. */
  particles: number;
  /** How far ahead scenery is built (m). */
  drawDistance: number;
  /** 0..1: multiplies how many scenery objects a chunk gets. */
  density: number;
}

export interface Quality {
  readonly params: QualityParams;
  /** 'auto' measures the frame rate and settles on a level; anything else is fixed. */
  setSetting(setting: QualitySetting): void;
  /** Battery saver: the lowest level until it is turned off again (then the setting applies). */
  setSaver(on: boolean): void;
  readonly saver: boolean;
  /** Feed every frame's length (seconds) while playing; in auto mode this may change the level. */
  sample(dt: number): void;
  onChange(fn: (params: QualityParams) => void): () => void;
}

/* ───────────── Renderer (src/render/renderer.ts: createRenderCore(canvas, quality): RenderCore) ───────────── */

export interface ViewSize {
  /** CSS pixels. */
  width: number;
  height: number;
  aspect: number;
  /** Taller than wide. */
  portrait: boolean;
}

export interface RenderCore {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly quality: Quality;
  /** The sun (or moon) and the sky's fill light. The sky sets their colours and direction. */
  readonly sun: THREE.DirectionalLight;
  readonly hemi: THREE.HemisphereLight;
  readonly size: ViewSize;
  /** Draws one frame. */
  render(dt: number): void;
  /** Call when the canvas' size may have changed. */
  resize(): void;
  onResize(fn: (size: ViewSize) => void): () => void;
}

/* ───────────── Per-frame information for everything that draws ───────────── */

export interface RocketPose {
  x: number;
  y: number;
  angle: number;
  vx: number;
  vy: number;
  speed: number;
  boosting: boolean;
  /** 0..1 engine output right now (0 when not boosting). */
  thrust: number;
  grounded: boolean;
  tumbling: boolean;
  /** 0..1 */
  fuel: number;
  /** False while the rocket is not shown as flying (menu, shop: it sits on the catapult). */
  flying: boolean;
}

export interface FrameInfo {
  /** Seconds since the last frame (0 while paused) and since the game started. */
  dt: number;
  time: number;
  phase: Phase;
  paused: boolean;
  rocket: RocketPose;
  /** The region under the rocket. */
  region: RegionSpan;
  world: World;
  reduceMotion: boolean;
  /** 0..1: how far into space the rocket is on a flight through the Sky Gate (0 otherwise). */
  space: number;
}

/* ───────────── Camera (src/render/camera.ts: createCameraRig(core): CameraRig) ───────────── */

export type CameraMode = 'menu' | 'shop' | 'launch' | 'flight' | 'results' | 'dock';

export interface CameraRig {
  setMode(mode: CameraMode): void;
  update(frame: FrameInfo): void;
  /** 0..1 kick (skips, tumbles, launch). Ignored with reduce motion. */
  shake(amount: number): void;
  /** A knock that springs back: sideways and up (screens per second), closer (-) or wider (+), and a tilt. Ignored with reduce motion. */
  kick(k: { x: number; y: number; zoom: number; roll: number }): void;
  /** Moves in on the rocket for so many seconds (a crash). */
  closeUp(seconds: number): void;
  /** 0..1: how far the catapult is wound up; the camera creeps closer. */
  setTension(t: number): void;
  /** UI covering part of the screen: keep the subject centred in what is left. */
  setInsets(insets: Insets): void;
  /** Touch controls cover this many pixels at the bottom during a flight (0 = none): the rocket is kept above them. */
  setControls(bottom: number): void;
  /** How much bigger than life the rocket should be drawn right now (1 or more), so it stays readable when the camera backs off. */
  readonly heroScale: number;
  /** Play-plane point → CSS pixels, or null when behind the camera or off screen. */
  project(x: number, y: number): { x: number; y: number } | null;
  /** The stretch of the play plane (x) that is on screen now, with a margin. */
  visibleRange(): { x0: number; x1: number };
}

/* ───────────── Sky (src/render/sky.ts: createSky(core, world): SkyView) ───────────── */

export interface SkyView {
  /** Sky colours, sun/moon, clouds, stars, fog and the light colours, from where the rocket is. */
  update(frame: FrameInfo): void;
}

/* ───────────── Scenery (src/render/scenery/<region>.ts: export const <region>: SceneryProvider) ───────────── */

export interface ChunkSpec {
  /** The stretch of the route this chunk covers. Chunks are CHUNK_LENGTH long. */
  x0: number;
  x1: number;
  /** The region at the chunk's middle. */
  span: RegionSpan;
  world: World;
  quality: QualityParams;
  /** Random numbers that are always the same for this chunk. */
  rng: Rng;
}

/**
 * Builds the look of one region, one chunk at a time: the ground or water under the play plane
 * (following world.groundHeight) and everything standing around it. The returned object is placed
 * in the scene as it is (build it in world coordinates, or position it yourself).
 *
 * Share materials and repeated geometry between chunks (create them once per module) and use
 * instancing for repeated objects. dispose() must free what only this chunk owns.
 */
export interface SceneryProvider {
  region: RegionId;
  build(spec: ChunkSpec): THREE.Object3D;
  /** Optional per-frame animation (water, lights, snow) for a chunk on screen. */
  update?(chunk: THREE.Object3D, frame: FrameInfo): void;
  dispose(chunk: THREE.Object3D): void;
}

/* ───────────── Models (src/render/models/…) ───────────── */

/** What the rocket and its pilot feel. */
export interface RocketMood {
  /** 0..1 */
  thrust: number;
  /** m/s */
  speed: number;
  time: number;
  /** 0..1: something wonderful just happened (a ring, a gem, a skip). */
  joy?: number;
  tumbling?: boolean;
  /** Not in flight: the pilot looks at the player now and then and waves. */
  waiting?: boolean;
}

/** rockets/index.ts: buildRocket(body: BodyId, levels: Levels): RocketModel */
export interface RocketModel {
  /**
   * The rocket, nose along +x, centred on its centre of mass, about `length` metres long.
   * (In flight the game draws it larger than life so it reads on a phone.)
   */
  root: THREE.Object3D;
  /** Where the exhaust comes out; its -x direction is where the flame goes. */
  nozzle: THREE.Object3D;
  length: number;
  /** Optional idle or flight animation (spinning parts, flaps). thrust: 0..1. */
  update?(dt: number, pose: RocketMood): void;
  dispose(): void;
}

export type RocketBuilder = (body: BodyId, levels: Levels) => RocketModel;

/** catapult.ts: buildCatapult(): CatapultModel */
export interface CatapultModel {
  /** Standing on the ground at the origin, throwing toward +x. */
  root: THREE.Object3D;
  /** The rocket is attached here until the catapult fires. */
  cradle: THREE.Object3D;
  /** 0..1: how far the arm is wound back (follows the power bar). */
  setTension(t: number): void;
  /** The launch angle the cradle points at (rad). */
  setAngle(angle: number): void;
  /** Plays the release. */
  fire(): void;
  /** Back to the loaded pose. */
  reset(): void;
  update(dt: number): void;
  dispose(): void;
}

/** spaceport.ts: buildSpaceport(): SpaceportModel */
export interface SpaceportModel {
  /** Standing on the ground with the docking point above its origin. */
  root: THREE.Object3D;
  /** Local position where the arm holds a docked rocket. */
  dockPoint: THREE.Vector3;
  /** Follows the middle of the arm's claw while it moves: read its world position to carry the rocket. */
  hold: THREE.Object3D;
  /** 0 = arm waiting, 1 = arm closed around the rocket and swung in to the big rocket. */
  setDock(t: number): void;
  update(dt: number, time: number): void;
  dispose(): void;
}

/** pickups.ts: createPickupView(core: RenderCore): PickupView */
export interface PickupView {
  root: THREE.Object3D;
  /** Show exactly these pickups (instanced). Called every frame with the ones near the camera. */
  sync(pickups: readonly LivePickup[], frame: FrameInfo): void;
  dispose(): void;
}

/* ───────────── Effects (src/render/vfx/index.ts: createVfx(core, bus): VfxSystem) ───────────── */

export interface VfxSystem {
  root: THREE.Object3D;
  /** Where the exhaust starts, in world space. Set by the game every frame before update(). */
  setNozzle(position: THREE.Vector3, direction: THREE.Vector3): void;
  update(frame: FrameInfo): void;
  /** Removes every live particle (between flights). */
  clear(): void;
}

export type { Insets, QualitySetting };

/* ───────────── Docking (src/sequences/docking.ts: createDocking(ctx): Sequence) ───────────── */

export interface DockingContext {
  core: RenderCore;
  bus: Bus;
  camera: CameraRig;
  spaceport: SpaceportModel;
  /** Where the arm holds the rocket, in world space. */
  dock: THREE.Vector3;
  /** Where the rocket was when the arm caught it. */
  from: { x: number; y: number; angle: number };
  /** Moves the rocket while the sequence runs (z and roll are optional extras). */
  setRocket(pose: { x: number; y: number; angle: number; z?: number; roll?: number; thrust?: number }): void;
  reduceMotion: boolean;
}

export interface Sequence {
  /** Advances the sequence; returns true once it has finished. */
  update(dt: number): boolean;
  /** Jump to the end (the player skipped). */
  skip(): void;
}
