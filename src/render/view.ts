/**
 * Everything that is drawn: puts the rocket, catapult, spaceport, pickups, scenery, sky and
 * effects into the scene and moves them every frame from the game's state.
 */
import * as THREE from 'three';
import { DOCK_X, HERO_SCALE, START_HEIGHT, START_X } from '../core/constants';
import type { Bus, SaveStore, World } from '../core/contracts';
import { clamp01, lerp } from '../core/math';
import type { Game } from '../game/session';
import { createDocking } from '../sequences/docking';
import { createCameraRig } from './camera';
import { createChunkView } from './chunks';
import type { CameraMode, FrameInfo, RenderCore, RocketModel, RocketPose, Sequence } from './contracts';
import { createGroundPoser } from './groundPose';
import { buildCatapult } from './models/catapult';
import { createPickupView } from './models/pickups';
import { buildRocket } from './models/rockets';
import { buildSpaceport } from './models/spaceport';
import { createSky } from './sky';
import { blobShadow, styleUniforms } from './style';
import { createVfx } from './vfx';

export interface View {
  /** Draws a frame. dt: seconds since the last one; alpha: 0..1 how far between two game steps. */
  frame(dt: number, alpha: number): void;
  readonly camera: ReturnType<typeof createCameraRig>;
}

const CAMERA_MODE: Record<string, CameraMode> = { boot: 'menu', menu: 'menu', shop: 'shop', launch: 'launch', flight: 'flight', results: 'results', ending: 'dock' };

export function createView(core: RenderCore, deps: { world: World; bus: Bus; store: SaveStore; game: Game }): View {
  const { world, bus, store, game } = deps;
  const scene = core.scene;
  const sky = createSky(core, world);
  const camera = createCameraRig(core);
  const chunks = createChunkView(core, world);
  const pickups = createPickupView(core);
  const vfx = createVfx(core, bus);
  scene.add(pickups.root, vfx.root);

  /* The catapult stands so that its cradle is at the start point when it lets go. */
  const catapult = buildCatapult();
  catapult.root.scale.setScalar(HERO_SCALE);
  const groundAtStart = world.groundHeight(START_X);
  catapult.setAngle(0.8);
  catapult.fire();
  catapult.root.position.set(0, groundAtStart, 0);
  catapult.root.updateMatrixWorld(true);
  const released = catapult.cradle.getWorldPosition(new THREE.Vector3());
  catapult.root.position.x = START_X - released.x;
  catapult.root.position.y = groundAtStart + Math.min(0, START_HEIGHT + groundAtStart - released.y);
  catapult.reset();
  scene.add(catapult.root);

  const spaceport = buildSpaceport();
  spaceport.root.position.set(DOCK_X, world.groundHeight(DOCK_X), 0);
  scene.add(spaceport.root);
  const dockWorld = new THREE.Vector3();

  /* The rocket: rebuilt whenever the body or a level changes. */
  const rocketHolder = new THREE.Group();
  rocketHolder.scale.setScalar(HERO_SCALE);
  scene.add(rocketHolder);
  const shadow = blobShadow(0.3);
  scene.add(shadow);
  let rocket: RocketModel | null = null;
  const modelBox = new THREE.Box3();
  let modelHalf = 2;
  let modelBelly = 0.5;
  const groundPoser = createGroundPoser();
  const groundShape = { half: 6, belly: 1.5 };
  let rocketKey = '';
  const refreshRocket = (): void => {
    const save = store.get();
    const key = `${save.body}:${JSON.stringify(save.levels)}`;
    if (key === rocketKey) return;
    rocketKey = key;
    if (rocket) {
      rocketHolder.remove(rocket.root);
      rocket.dispose();
    }
    rocket = buildRocket(save.body, save.levels);
    // Its size as built, for resting it on the ground (fins may sink into the grass a little).
    modelBox.setFromObject(rocket.root);
    modelHalf = Math.max(0.5, -modelBox.min.x, modelBox.max.x);
    modelBelly = Math.max(0.1, -modelBox.min.y * 0.85);
    rocketHolder.add(rocket.root);
  };
  refreshRocket();
  bus.on('save', refreshRocket);

  let sequence: Sequence | null = null;
  let sequenceDone = false;
  /** The arm is holding the rocket (from the docking until the next flight). */
  let docked = false;
  let override: { x: number; y: number; angle: number; z?: number; roll?: number; thrust?: number } | null = null;
  let time = 0;

  /* The arm needs about three frames to swing up, so it is let go that much before the flight
   * begins: the rocket rides the cradle up and leaves it at the top instead of jumping there. */
  const SWING_LEAD = 0.05;
  let swung = false;
  bus.on('launch:fire', () => {
    if (!swung) catapult.fire();
    swung = true;
    camera.shake(0.5);
  });
  bus.on('dock:skip', () => sequence?.skip());
  bus.on('skip', (e) => camera.shake(Math.min(0.6, e.speed / 200)));
  bus.on('tumble', () => camera.shake(0.9));
  bus.on('phase', ({ from, to }) => {
    camera.setMode(CAMERA_MODE[to] ?? 'menu');
    if (to === 'launch' || to === 'menu' || to === 'shop') {
      catapult.reset();
      swung = false;
      vfx.clear();
      groundPoser.reset();
      if (from === 'results' || from === 'ending') chunks.warm(START_X);
    }
    if (to === 'ending') {
      const s = game.flight();
      spaceport.root.updateMatrixWorld(true);
      dockWorld.copy(spaceport.dockPoint).applyMatrix4(spaceport.root.matrixWorld);
      sequenceDone = false;
      sequence = createDocking({
        core,
        bus,
        camera,
        spaceport,
        dock: dockWorld,
        from: { x: s?.x ?? DOCK_X, y: s?.y ?? dockWorld.y, angle: s?.angle ?? 0 },
        setRocket: (pose) => { override = pose; },
        reduceMotion: store.get().settings.reduceMotion,
      });
      docked = true;
    } else if (to === 'results' && from === 'ending') {
      // The results of the docking flight: the rocket stays in the claw.
    } else {
      sequence = null;
      override = null;
      if (docked) spaceport.setDock(0);
      docked = false;
    }
  });
  core.quality.onChange(() => chunks.rebuild());
  chunks.warm(START_X);

  const pose: RocketPose = { x: START_X, y: START_HEIGHT, angle: 0.8, vx: 0, vy: 0, speed: 0, boosting: false, thrust: 0, grounded: false, tumbling: false, fuel: 1, flying: false };
  const frameInfo: FrameInfo = { dt: 0, time: 0, phase: 'boot', paused: false, rocket: pose, region: world.regionAt(START_X), world, reduceMotion: false };
  const cradlePos = new THREE.Vector3();
  const cradleQuat = new THREE.Quaternion();
  const cradleEuler = new THREE.Euler();
  const nozzlePos = new THREE.Vector3();
  const nozzleDir = new THREE.Vector3();
  const nozzleQuat = new THREE.Quaternion();

  return {
    camera,
    frame(dt, alpha) {
      const paused = game.paused;
      const step = paused ? 0 : dt;
      time += step;
      const s = game.flight();
      const launch = game.launch();
      const flying = !!s && (game.phase === 'flight' || game.phase === 'results' || game.phase === 'ending');

      if (launch) {
        catapult.setTension(launch.state.stage === 'power' ? launch.state.power : launch.result()?.power ?? launch.state.power);
        const a = launch.state.stage === 'power' ? 0.5 : launch.state.angle;
        catapult.setAngle(lerp(0.35, 1.22, a));
        if (!swung && game.fireIn > 0 && game.fireIn <= SWING_LEAD) {
          swung = true;
          catapult.fire();
        }
      }
      catapult.update(step);

      if (flying && s) {
        const prev = game.previous;
        const k = s.ended ? 1 : alpha;
        pose.x = lerp(prev.x, s.x, k);
        pose.y = lerp(prev.y, s.y, k);
        pose.angle = lerp(prev.angle, s.angle, k);
        pose.vx = s.vx;
        pose.vy = s.vy;
        pose.speed = s.speed;
        pose.boosting = s.boosting;
        pose.thrust = s.boosting ? s.enginePower : 0;
        pose.grounded = s.grounded;
        pose.tumbling = s.tumbling;
        pose.fuel = s.fuelCapacity > 0 ? clamp01(s.fuel / s.fuelCapacity) : 0;
        pose.flying = true;
        // Near and on the ground the picture is put right: resting on it, rolling in a tumble.
        const scale = HERO_SCALE * camera.heroScale;
        groundShape.half = modelHalf * scale;
        groundShape.belly = modelBelly * scale;
        const slope = Math.atan((world.groundHeight(pose.x + 1.5) - world.groundHeight(pose.x - 1.5)) / 3);
        const drawn = groundPoser.update(step, { x: pose.x, y: pose.y, angle: pose.angle, ground: world.groundHeight(pose.x), slope, grounded: s.grounded, tumbling: s.tumbling, ended: s.ended }, groundShape);
        rocketHolder.position.set(pose.x, drawn.y, 0);
        rocketHolder.rotation.set(drawn.lean, 0, drawn.angle);
        rocketHolder.scale.setScalar(scale);
      } else {
        catapult.cradle.getWorldPosition(cradlePos);
        catapult.cradle.getWorldQuaternion(cradleQuat);
        cradleEuler.setFromQuaternion(cradleQuat, 'ZYX');
        pose.x = cradlePos.x;
        pose.y = cradlePos.y;
        pose.angle = cradleEuler.z;
        pose.vx = pose.vy = pose.speed = pose.thrust = 0;
        pose.boosting = pose.grounded = pose.tumbling = false;
        pose.fuel = 1;
        pose.flying = false;
        rocketHolder.position.copy(cradlePos);
        rocketHolder.rotation.set(0, 0, pose.angle);
        rocketHolder.scale.setScalar(HERO_SCALE);
      }

      if (sequence) {
        if (!sequenceDone && sequence.update(dt)) {
          sequenceDone = true;
          bus.emit('dock:done', {});
        }
        if (override) {
          pose.x = override.x;
          pose.y = override.y;
          pose.angle = override.angle;
          pose.thrust = override.thrust ?? 0;
          rocketHolder.position.set(override.x, override.y, override.z ?? 0);
          rocketHolder.rotation.set(override.roll ?? 0, 0, override.angle);
        }
      }

      const ground = world.groundHeight(pose.x);
      const height = Math.max(0, pose.y - ground);
      shadow.position.set(pose.x, ground + 0.15, 0);
      shadow.scale.setScalar(HERO_SCALE * (1.6 + Math.min(height, 400) * 0.02));
      (shadow.material as THREE.MeshBasicMaterial).opacity = 0.34 * (1 - clamp01(height / 500));
      shadow.visible = world.surfaceAt(pose.x) === 'land' || height < 60;

      styleUniforms.uTime.value = time;
      frameInfo.dt = step;
      frameInfo.time = time;
      frameInfo.phase = game.phase;
      frameInfo.paused = paused;
      frameInfo.region = world.regionAt(pose.x);
      frameInfo.reduceMotion = store.get().settings.reduceMotion;

      rocket?.update?.(step, { thrust: pose.thrust, speed: pose.speed, time });
      camera.update(frameInfo);
      sky.update(frameInfo);
      const range = camera.visibleRange();
      chunks.update(frameInfo, range);
      const field = game.pickups();
      pickups.root.visible = !!field;
      if (field) pickups.sync(field.visible(range.x0, range.x1), frameInfo);
      spaceport.root.visible = Math.abs(pose.x - DOCK_X) < core.quality.params.drawDistance + 600;
      catapult.root.visible = pose.x < START_X + 900;
      if (spaceport.root.visible) spaceport.update(step, time);
      if (rocket) {
        rocketHolder.updateMatrixWorld(true);
        rocket.nozzle.getWorldPosition(nozzlePos);
        rocket.nozzle.getWorldQuaternion(nozzleQuat);
        nozzleDir.set(-1, 0, 0).applyQuaternion(nozzleQuat);
        vfx.setNozzle(nozzlePos, nozzleDir);
      }
      vfx.update(frameInfo);
      if (!paused && (game.phase === 'flight' || game.phase === 'launch')) core.quality.sample(dt);
      core.render(dt);
    },
  };
}
