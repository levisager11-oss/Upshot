/**
 * Everything that is drawn: puts the rocket, catapult, spaceport, pickups, scenery, sky and
 * effects into the scene and moves them every frame from the game's state.
 */
import * as THREE from 'three';
import { CEILING, DOCK_X, GATE_X, GATE_Y, HERO_SCALE, SPACE_Y, START_HEIGHT, START_X, STATION_X, STATION_Y } from '../core/constants';
import type { Bus, SaveStore, World } from '../core/contracts';
import { clamp01, lerp } from '../core/math';
import type { Game } from '../game/session';
import { createDocking } from '../sequences/docking';
import { createStationDock } from '../sequences/station';
import { createCameraRig } from './camera';
import { createChunkView } from './chunks';
import type { CameraMode, FrameInfo, RenderCore, RocketModel, RocketMood, RocketPose, Sequence, SpaceportModel } from './contracts';
import { createGroundPoser } from './groundPose';
import { buildCatapult } from './models/catapult';
import { buildCrew } from './models/crew';
import { createPickupView } from './models/pickups';
import { buildCanopy, buildSkyGate, buildStation, createSpaceView, type SkyGateModel, type SpaceView, type StationModel } from './models/orbit';
import { buildRocket } from './models/rockets';
import { addParts, type PartsLook } from './models/rockets/addons';
import { buildSpaceport } from './models/spaceport';
import { createFeel, type Feel } from './feel';
import { createSky } from './sky';
import { blobShadow, styleUniforms } from './style';
import type { LivePickup } from '../core/types';
import { createVfx } from './vfx';

export interface View {
  /** Draws a frame. dt: seconds since the last one; alpha: 0..1 how far between two game steps. */
  frame(dt: number, alpha: number): void;
  readonly camera: ReturnType<typeof createCameraRig>;
  /** How fast the game's clock should run right now (slow motion in a crash). Call once a frame with real seconds. */
  pace(dt: number): number;
}

const CAMERA_MODE: Record<string, CameraMode> = { boot: 'menu', menu: 'menu', shop: 'shop', launch: 'launch', flight: 'flight', results: 'results', ending: 'dock' };

export function createView(core: RenderCore, deps: { world: World; bus: Bus; store: SaveStore; game: Game }): View {
  const { world, bus, store, game } = deps;
  const scene = core.scene;
  const sky = createSky(core, world);
  const camera = createCameraRig(core);
  const feel: Feel = createFeel(bus, store, camera);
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
  const crew = buildCrew(catapult.root.position.x);
  crew.position.set(catapult.root.position.x, groundAtStart, 0);
  scene.add(crew);

  const dockWorld = new THREE.Vector3();

  /* The spaceport (10 km out) and, since 2.0, the Sky Gate, the Orbit Station, the rocks and
   * satellites of space and the parachute. None of them can be seen from the catapult, so they
   * are built a moment after the menu shows, one per idle moment, or all at once when a flight
   * starts before that: the first picture comes sooner. */
  let spaceport: SpaceportModel | null = null;
  let gate: SkyGateModel | null = null;
  let station: StationModel | null = null;
  let space: SpaceView | null = null;
  let canopy: THREE.Object3D | null = null;
  const later: Array<() => void> = [
    () => {
      const m = buildSpaceport();
      m.root.position.set(DOCK_X, world.groundHeight(DOCK_X), 0);
      scene.add(m.root);
      spaceport = m;
    },
    () => {
      const gateGround = world.groundHeight(GATE_X);
      const m = buildSkyGate(GATE_Y - gateGround);
      m.root.position.set(GATE_X, gateGround, 0);
      scene.add(m.root);
      gate = m;
    },
    () => {
      const m = buildStation();
      m.root.position.set(STATION_X, STATION_Y, 0);
      scene.add(m.root);
      station = m;
    },
    () => {
      const m = createSpaceView(core);
      scene.add(m.root);
      space = m;
    },
    () => {
      const m = buildCanopy();
      m.visible = false;
      scene.add(m);
      canopy = m;
    },
  ];
  /** Builds the next one (or all that are left). */
  const buildLater = (all: boolean): void => {
    while (later.length > 0) {
      later.shift()!();
      if (!all) return;
    }
  };
  const idle = (fn: () => void, wait: number): void => {
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
    window.setTimeout(() => (w.requestIdleCallback ? w.requestIdleCallback(fn, { timeout: 1000 }) : fn()), wait);
  };
  const buildSoon = (): void => {
    buildLater(false);
    if (later.length > 0) idle(buildSoon, 60);
  };
  idle(buildSoon, 800);
  let canopyT = 0;
  const merged: LivePickup[] = [];
  bus.on('gate', () => gate?.pulse());
  bus.on('station', () => station?.pulse());
  bus.on('chute', () => {
    canopyT = 2.6;
    if (canopy) canopy.visible = true;
  });

  /* The rocket: rebuilt whenever the body or a level changes. */
  const rocketHolder = new THREE.Group();
  rocketHolder.scale.setScalar(HERO_SCALE);
  scene.add(rocketHolder);
  const shadow = blobShadow(0.3);
  scene.add(shadow);
  let rocket: RocketModel | null = null;
  let partsLook: PartsLook | null = null;
  const modelBox = new THREE.Box3();
  let modelHalf = 2;
  let modelBelly = 0.5;
  const groundPoser = createGroundPoser();
  const groundShape = { half: 6, belly: 1.5 };
  let rocketKey = '';
  const refreshRocket = (): void => {
    const save = store.get();
    const key = `${save.body}:${JSON.stringify(save.levels)}:${save.fitted.join(',')}`;
    if (key === rocketKey) return;
    rocketKey = key;
    if (rocket) {
      rocketHolder.remove(rocket.root);
      rocket.dispose();
      partsLook?.dispose();
    }
    rocket = buildRocket(save.body, save.levels);
    partsLook = addParts(rocket, save.fitted);
    // Its size as built, for resting it on the ground (fins may sink into the grass a little).
    modelBox.setFromObject(rocket.root);
    modelHalf = Math.max(0.5, -modelBox.min.x, modelBox.max.x);
    modelBelly = Math.max(0.1, -modelBox.min.y * 0.85);
    rocketHolder.add(rocket.root);
  };
  refreshRocket();
  bus.on('save', refreshRocket);
  bus.on('part:drop', ({ part }) => partsLook?.drop(part));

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
  });
  /** How happy the pilot is: jumps up at good news and fades. */
  let joy = 0;
  const cheer = (n: number): void => { joy = Math.max(joy, n); };
  bus.on('pickup', (e) => { if (e.kind !== 'coin') cheer(e.kind === 'ring' ? 1.3 : 0.8); else if (e.worth >= 5) cheer(1); });
  bus.on('record', () => cheer(1.6));
  bus.on('gate', () => cheer(1.8));
  bus.on('satellite', () => cheer(1.2));
  bus.on('skip', () => cheer(0.9));
  bus.on('station', () => cheer(2));
  bus.on('dock:caught', () => cheer(2.5));
  bus.on('dock:skip', () => sequence?.skip());
  bus.on('phase', ({ from, to }) => {
    if (to !== 'menu' && to !== 'shop' && to !== 'boot') buildLater(true);
    camera.setMode(CAMERA_MODE[to] ?? 'menu');
    if (to === 'launch' || to === 'menu' || to === 'shop') {
      catapult.reset();
      swung = false;
      vfx.clear();
      groundPoser.reset();
      partsLook?.reset();
      canopyT = 0;
      if (canopy) canopy.visible = false;
      if (from === 'results' || from === 'ending') chunks.warm(START_X);
    }
    if (to === 'ending' && station && game.lastResult()?.summary.endReason === 'station') {
      const s = game.flight();
      station.root.updateMatrixWorld(true);
      const bay = station.bay.clone().applyMatrix4(station.root.matrixWorld);
      sequenceDone = false;
      sequence = createStationDock({
        core,
        bus,
        camera,
        bay,
        ring: station.root.position.clone(),
        from: { x: s?.x ?? STATION_X, y: s?.y ?? STATION_Y, angle: s?.angle ?? 0 },
        setRocket: (pose) => { override = pose; },
        pulse: () => station?.pulse(),
        reduceMotion: store.get().settings.reduceMotion,
      });
      docked = false;
    } else if (to === 'ending' && spaceport) {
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
      if (docked) spaceport?.setDock(0);
      docked = false;
    }
  });
  core.quality.onChange(() => chunks.rebuild());
  chunks.warm(START_X);

  const pose: RocketPose = { x: START_X, y: START_HEIGHT, angle: 0.8, vx: 0, vy: 0, speed: 0, boosting: false, thrust: 0, grounded: false, tumbling: false, fuel: 1, flying: false };
  const frameInfo: FrameInfo = { dt: 0, time: 0, phase: 'boot', paused: false, rocket: pose, region: world.regionAt(START_X), world, reduceMotion: false, space: 0 };
  const mood: RocketMood = { thrust: 0, speed: 0, time: 0 };
  const cradlePos = new THREE.Vector3();
  const cradleQuat = new THREE.Quaternion();
  const cradleEuler = new THREE.Euler();
  const nozzlePos = new THREE.Vector3();
  const nozzleDir = new THREE.Vector3();
  const nozzleQuat = new THREE.Quaternion();

  return {
    camera,
    pace: (dt) => feel.pace(dt),
    frame(dt, alpha) {
      const paused = game.paused;
      const step = paused ? 0 : dt;
      time += step;
      const s = game.flight();
      const launch = game.launch();
      const flying = !!s && (game.phase === 'flight' || game.phase === 'results' || game.phase === 'ending');

      if (launch) {
        const pull = launch.state.stage === 'power' ? launch.state.power : launch.result()?.power ?? launch.state.power;
        camera.setTension(launch.state.stage === 'power' ? pull * 0.5 : 1);
        catapult.setTension(pull);
        const a = launch.state.stage === 'power' ? 0.5 : launch.state.angle;
        catapult.setAngle(lerp(0.35, 1.22, a));
        if (!swung && game.fireIn > 0 && game.fireIn <= SWING_LEAD) {
          swung = true;
          catapult.fire();
        }
      }
      catapult.update(step);
      feel.update(step);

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
        rocketHolder.scale.set(scale * (1 + feel.stretch), scale * (1 - feel.stretch * 0.6), scale * (1 - feel.stretch * 0.3));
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
      const inOrbit = flying && !!s?.orbit;
      frameInfo.space = inOrbit ? Math.max(0, Math.min(1, (pose.y - CEILING) / (SPACE_Y - CEILING))) : 0;

      joy = Math.max(0, joy - step);
      mood.thrust = pose.thrust;
      mood.speed = pose.speed;
      mood.time = time;
      mood.joy = Math.min(1, joy * 2);
      mood.tumbling = pose.tumbling && !s?.ended;
      mood.waiting = !flying || (!!s && s.ended && !sequence);
      rocket?.update?.(step, mood);
      partsLook?.update(step, time, flying && !!s && s.booster > 0 && !s.ended);
      camera.update(frameInfo);
      sky.update(frameInfo);
      const range = camera.visibleRange();
      chunks.setHidden(frameInfo.space > 0.97);
      chunks.update(frameInfo, range);
      const field = game.pickups();
      const orbitField = inOrbit ? game.orbitField() : null;
      pickups.root.visible = !!field;
      if (field) {
        const near = field.visible(range.x0, range.x1);
        if (orbitField) {
          merged.length = 0;
          for (const p of near) merged.push(p);
          for (const p of orbitField.visible(range.x0, range.x1)) merged.push(p);
          pickups.sync(merged, frameInfo);
        } else pickups.sync(near, frameInfo);
      }
      if (space) {
        space.root.visible = !!orbitField;
        if (orbitField) space.sync(orbitField.objects(range.x0, range.x1), frameInfo);
      }
      if (spaceport) spaceport.root.visible = Math.abs(pose.x - DOCK_X) < core.quality.params.drawDistance + 600 && frameInfo.space < 0.97;
      if (gate) {
        gate.root.visible = Math.abs(pose.x - GATE_X) < core.quality.params.drawDistance + 900 && frameInfo.space < 0.97;
        if (gate.root.visible) {
          gate.setOpen(store.get().docked ? 1 : 0);
          gate.update(step, time);
        }
      }
      if (station) {
        // The station shows on flights that went through the gate (and while it welcomes the rocket).
        station.root.visible = (inOrbit || !!sequence) && Math.abs(pose.x - STATION_X) < 4000;
        if (station.root.visible) station.update(step, time);
      }
      if (canopyT > 0 && canopy) {
        canopyT = Math.max(0, canopyT - step);
        canopy.visible = canopyT > 0;
        const k = Math.min(1, (2.6 - canopyT) * 4) * Math.min(1, canopyT * 2);
        canopy.position.set(pose.x, pose.y + 1, 0);
        canopy.scale.setScalar(HERO_SCALE * camera.heroScale * (0.2 + 0.8 * k));
        canopy.rotation.z = Math.sin(time * 3) * 0.12;
      }
      catapult.root.visible = crew.visible = pose.x < START_X + 900;
      if (spaceport?.root.visible) spaceport.update(step, time);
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
