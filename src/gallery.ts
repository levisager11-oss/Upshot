/**
 * Model gallery (development only): every model on a turntable, under any region's light.
 * Open with `npm run dev` at /gallery.html. Everything can be set in the address, which is what
 * tools/shots.mjs uses to take pictures:
 *   ?model=rocket:kite&levels=10&region=city&angle=35&pitch=12&dist=1.2&spin=0&ui=0
 *   models: rocket:<body> · catapult · spaceport · pickups · scenery:<region>
 *   catapult: &tension=0..1&fire=1   spaceport: &dock=0..1   scenery: &x=<metres into the region>
 *   &bg=<hex> a plain background instead of the sky (tools/pictures.mjs cuts the pictures for the menus out of it)
 *   &t=<seconds> stops the clock there
 *   &focus=pilot looks at the rocket's pilot
 *   &height=<metres> sets how high the sky thinks the rocket is (the sky darkens with height)
 */
import * as THREE from 'three';
import { BODIES, REGION_ORDER, ROUTE, TRACKS } from './core/constants';
import { createRng } from './core/math';
import type { BodyId, Levels, LivePickup, RegionId } from './core/types';
import { createCameraRig } from './render/camera';
import type { FrameInfo, RocketPose } from './render/contracts';
import { buildCatapult } from './render/models/catapult';
import { createPickupView } from './render/models/pickups';
import { buildRocket } from './render/models/rockets';
import { buildSpaceport } from './render/models/spaceport';
import { createQuality } from './render/quality';
import { createRenderCore } from './render/renderer';
import { SCENERY } from './render/scenery';
import { createSky } from './render/sky';
import { triangleCount } from './render/style';
import { createWorld } from './sim/world';

const params = new URLSearchParams(location.search);
const num = (key: string, fallback: number): number => (params.has(key) ? Number(params.get(key)) : fallback);
const modelId = params.get('model') ?? 'rocket:tincan';
const region = (params.get('region') ?? 'meadows') as RegionId;
const level = num('levels', 0);
const levels = Object.fromEntries(TRACKS.map((t) => [t, num(t, level)])) as Levels;

const canvas = document.getElementById('view') as HTMLCanvasElement;
const quality = createQuality((params.get('quality') as 'low' | 'medium' | 'high' | null) ?? 'high');
const core = createRenderCore(canvas, quality, params.has('bg'));
const world = createWorld();
const sky = createSky(core, world);
void createCameraRig; // the gallery uses its own turntable camera

const span = ROUTE[REGION_ORDER.indexOf(region)]!;
const baseX = (span.start + span.end) / 2;
const [kind, which] = modelId.split(':');
const stage = new THREE.Group();
core.scene.add(stage);
let radius = 4;
let centerY = 0;
let update: (dt: number, time: number) => void = () => {};

if (kind === 'rocket') {
  const model = buildRocket((which ?? 'tincan') as BodyId, levels);
  stage.add(model.root);
  radius = model.length * 1.1;
  update = (dt, time) => model.update?.(dt, { thrust: num('thrust', 0.6), speed: num('speed', 40), time, joy: num('joy', 0), tumbling: params.get('tumble') === '1', waiting: params.get('waiting') === '1' });
} else if (kind === 'catapult') {
  const model = buildCatapult();
  stage.add(model.root);
  model.setAngle(num('launchAngle', 0.8));
  model.setTension(num('tension', 0));
  if (params.get('fire') === '1') model.fire();
  const rocket = buildRocket('tincan', levels);
  model.cradle.add(rocket.root);
  radius = 9;
  centerY = 2.5;
  update = (dt) => model.update(dt);
} else if (kind === 'spaceport') {
  const model = buildSpaceport();
  stage.add(model.root);
  model.setDock(num('dock', 0));
  radius = 190;
  centerY = 80;
  update = (dt, time) => model.update(dt, time);
} else if (kind === 'pickups') {
  const view = createPickupView(core);
  stage.add(view.root);
  const mk = (id: number, k: LivePickup['kind'], x: number, y: number, value = 1, r = 0): LivePickup => ({ id, kind: k, x: baseX + x, y, value, taken: false, group: k === 'ring' ? 1 : -1, order: 0, radius: r });
  const list = [mk(1, 'coin', -14, 0), mk(2, 'coin', -8, 0), mk(3, 'coin', -2, 0, 5), mk(4, 'fuel', 6, 0), mk(5, 'ring', num('ring', 22), 0, 0, 9)];
  stage.position.x = -baseX;
  radius = num('radius', 26);
  update = (_dt, time) => view.sync(list, frame(time, 0));
} else if (kind === 'scenery') {
  const provider = SCENERY[(which ?? region) as RegionId];
  const sp = ROUTE[REGION_ORDER.indexOf(provider.region)]!;
  const x = sp.start + num('x', (sp.end - sp.start) / 2);
  const first = Math.floor(x / 240) - 1;
  const chunks: THREE.Object3D[] = [];
  for (let i = first; i < first + 5; i++) {
    const c = provider.build({ x0: i * 240, x1: (i + 1) * 240, span: world.regionAt(i * 240 + 120), world, quality: quality.params, rng: createRng(i * 7919 + 13) });
    chunks.push(c);
    stage.add(c);
  }
  stage.position.x = -x;
  radius = num('radius', 260);
  centerY = num('y', 60);
  update = (_dt, time) => chunks.forEach((c) => provider.update?.(c, frame(time, 0)));
}

const pose: RocketPose = { x: baseX, y: num('height', 60), angle: 0, vx: 80, vy: 0, speed: 80, boosting: true, thrust: 0.6, grounded: false, tumbling: false, fuel: 1, flying: true };
function frame(time: number, dt: number): FrameInfo {
  return { dt, time, phase: 'flight', paused: false, rocket: pose, region: world.regionAt(baseX), world, reduceMotion: false, space: 0 };
}

// The sky follows the rocket; the gallery keeps the model at the origin, so shift lights back.
let angle = (num('angle', 30) * Math.PI) / 180;
const pitch = (num('pitch', 12) * Math.PI) / 180;
const dist = num('dist', 1);
const spin = params.get('spin') !== '0';
const info = document.getElementById('info')!;
const panel = document.getElementById('panel')!;
if (params.get('ui') === '0') {
  panel.classList.add('hidden');
  info.style.display = 'none';
}

const select = (label: string, key: string, options: string[], value: string): void => {
  const el = document.createElement('select');
  for (const o of options) el.add(new Option(o, o, false, o === value));
  el.onchange = () => {
    params.set(key, el.value);
    location.search = params.toString();
  };
  const wrap = document.createElement('label');
  wrap.append(label, el);
  panel.append(wrap);
};
select('Model', 'model', [...BODIES.map((b) => `rocket:${b}`), 'catapult', 'spaceport', 'pickups', ...REGION_ORDER.map((r) => `scenery:${r}`)], modelId);
select('Light', 'region', [...REGION_ORDER], region);
select('Upgrade level (all tracks)', 'levels', ['0', '1', '4', '7', '10'], String(level));

const bg = params.get('bg');
const aim = new THREE.Vector3(0, centerY, 0);
const pilot = params.get('focus') === 'pilot' ? stage.getObjectByName('pilot') : undefined;

let last = performance.now();
let time = 0;
let ready = 0;
const loop = (now: number): void => {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  time = params.has('t') ? num('t', 0) : time + dt;
  if (spin) angle += dt * 0.5;
  update(dt, time);
  sky.update(frame(time, dt));
  if (bg) {
    for (const o of core.scene.children) if (o !== stage && !(o as THREE.Light).isLight && o !== core.sun.target) o.visible = false;
    core.scene.background = new THREE.Color(`#${bg}`);
  }
  // Bring the lights (which the sky aims at the route position) back to the turntable.
  core.sun.position.x -= baseX;
  core.sun.target.position.set(0, centerY, 0);
  if (pilot) pilot.getWorldPosition(aim).y += 0.3 * pilot.getWorldScale(new THREE.Vector3()).y;
  const d = (radius * dist) / Math.tan((core.camera.fov * Math.PI) / 360) / Math.min(1, core.size.aspect);
  core.camera.position.set(aim.x + Math.sin(angle) * Math.cos(pitch) * d, aim.y + Math.sin(pitch) * d, Math.cos(angle) * Math.cos(pitch) * d);
  core.camera.near = Math.max(0.1, d / 200);
  core.camera.far = d * 30;
  core.camera.updateProjectionMatrix();
  core.camera.lookAt(aim);
  if (core.scene.fog) {
    (core.scene.fog as THREE.Fog).near = d * 4;
    (core.scene.fog as THREE.Fog).far = d * 40;
  }
  core.render(dt);
  if (++ready === 3) {
    info.textContent = `${modelId} · ${triangleCount(stage).toLocaleString('en-US')} triangles · ${core.renderer.info.render.calls} draw calls`;
    document.documentElement.setAttribute('data-ready', '1');
  }
  requestAnimationFrame(loop);
};
requestAnimationFrame(loop);
