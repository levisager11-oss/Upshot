/**
 * The sky: gradient dome with sun or moon (sky/dome.ts), stars (sky/stars.ts) and the cloud
 * layers (sky/clouds.ts). Every frame it reads the palette where the rocket is (blended across
 * region borders) and sets the dome, the clouds, the haze colour, both lights and the rim glow.
 *
 * Height: from 250 m up the sky darkens toward space (fully by 1,000 m), stars come out and the
 * horizon band thins. Draw calls: dome 1, deck clouds 1, high cloud 1, far clouds 1 (not on Low),
 * stars 1 (only when they show): 3 to 5.
 */
import * as THREE from 'three';
import type { World } from '../core/contracts';
import { clamp01, smoothstep } from '../core/math';
import type { RenderCore, SkyView } from './contracts';
import { aimShadow } from './renderer';
import { CLOUD_DECK, createCloudLayer, puffGeometry, type CloudLayer } from './sky/clouds';
import { createDome } from './sky/dome';
import { createStars } from './sky/stars';
import { PALETTES, paletteAt, regionBlend, styleUniforms, type RegionPalette } from './style';

/** The disc's direction: ahead (+x) and behind the play plane (-z), so it shows in the view. */
const SUN_AZIMUTH = (30 * Math.PI) / 180;
/** Light for shading comes from the camera's side (front-left, above) so faces stay readable. */
const LIGHT_FROM = new THREE.Vector3(-0.72, 0, 0.7).normalize();
/** The deep colour of space, mixed into the sky's top as the rocket climbs. */
const SPACE = 0x0a1040;
/** The violet the aurora's curtains fade into at the top (the base takes the palette's lamp colour). */
const AURORA_TOP = 0xa98cff;
/** 2.0, in space: hard white sunlight, a dim blue fill, a cool rim, a dark blue haze. */
const SPACE_LIGHT = { light: 0xfff6e6, lightStrength: 2.7, fillSky: 0x5a78c8, fillGround: 0x1c2a5a, fillStrength: 0.7, rim: 0x9cc8ff, haze: 0x0b1235 };

/** The colour the haze turns to, seen from high up. */
const HIGH_HAZE = 0x4fa6ee;

function luminance(hex: number): number {
  return (((hex >> 16) & 255) * 0.2126 + ((hex >> 8) & 255) * 0.7152 + (hex & 255) * 0.0722) / 255;
}

/** How high the disc stands on screen: low suns as they are, high ones brought down into view. */
function discElevation(deg: number): number {
  return deg < 20 ? deg : 20 + (deg - 20) * 0.3;
}

export function createSky(core: RenderCore, world: World): SkyView {
  const dome = createDome();
  const stars = createStars();
  core.scene.background = null;
  core.scene.add(dome.mesh, stars.points);

  const deck = createCloudLayer(
    { name: 'deck', count: 34, y: CLOUD_DECK.y, ySpread: 14, z0: -260, z1: -1500, size0: 70, size1: 160, flat: 1, wrap: 3600, fog: 0.85, opacity: 1, wind: 2.5, geometry: puffGeometry(11), lite: puffGeometry(11, 7, 1) },
    101,
  );
  const high = createCloudLayer(
    { name: 'high', count: 22, y: CLOUD_DECK.high, ySpread: 25, z0: -200, z1: -1800, size0: 160, size1: 320, flat: 0.32, wrap: 4800, fog: 0.7, opacity: 0.7, wind: 5, geometry: puffGeometry(57, 8), lite: puffGeometry(57, 8, 1) },
    202,
  );
  const far = createCloudLayer(
    { name: 'far', count: 12, y: 40, ySpread: 30, z0: -2600, z1: -3400, size0: 500, size1: 900, flat: 1, wrap: 9000, fog: 0.55, opacity: 1, wind: 1.5, geometry: puffGeometry(29, 7) },
    303,
  );
  // Up where the rocket glides near the top of the sky: loose puffs close behind the play
  // plane, so the high layer has something streaming past instead of an empty gradient.
  const top = createCloudLayer(
    { name: 'top', count: 18, y: 860, ySpread: 150, z0: -110, z1: -950, size0: 60, size1: 170, flat: 0.6, wrap: 3000, fog: 0.75, opacity: 0.92, wind: 6, geometry: puffGeometry(83, 5, 1), lite: puffGeometry(83, 4, 1) },
    404,
  );
  const upper = createCloudLayer(
    { name: 'upper', count: 14, y: 640, ySpread: 70, z0: -160, z1: -1300, size0: 110, size1: 240, flat: 0.5, wrap: 3800, fog: 0.75, opacity: 0.9, wind: 4, geometry: puffGeometry(91, 6, 1) },
    505,
  );
  const layers: CloudLayer[] = [deck, high, far, upper, top];
  for (const l of layers) core.scene.add(l.mesh);

  let pal: RegionPalette = { ...PALETTES.meadows };
  const tmp = new THREE.Color();
  const tmp2 = new THREE.Color();
  const sunDir = new THREE.Vector3();
  const lightDir = new THREE.Vector3();
  const camDir = new THREE.Vector3();

  return {
    update(frame) {
      const x = frame.rocket.x;
      pal = paletteAt(world, x, pal);
      const u = dome.uniforms;
      const height = frame.rocket.y;
      const space = Math.pow(smoothstep(250, 1000, height), 1.15) * 0.94;
      const moon = smoothstep(0.32, 0.18, luminance(pal.skyMid));

      // Aurora: how much of the spaceport is in the blend here.
      const blend = regionBlend(world, x);
      const aurora = (blend.a === 'spaceport' ? 1 - blend.t : 0) + (blend.b === 'spaceport' ? blend.t : 0);

      u.uTop.value.setHex(pal.skyTop);
      u.uMid.value.setHex(pal.skyMid);
      u.uHorizon.value.setHex(pal.skyHorizon);
      // Seen from high up, the air over the land below turns a clear, deeper blue.
      const deep = smoothstep(260, 950, height) * (1 - moon * 0.6);
      u.uHaze.value.setHex(pal.haze).lerp(tmp.setHex(HIGH_HAZE), deep * 0.62);
      u.uGround.value.setHex(pal.mid).lerp(tmp.setHex(pal.haze), 0.35);
      u.uSpace.value.setHex(SPACE).lerp(tmp.setHex(pal.skyTop), 0.12);
      u.uSun.value.setHex(pal.sun);
      u.uSunSize.value = pal.sunSize * 1.15;
      u.uMoon.value = moon;
      u.uSpaceAmount.value = space;
      u.uAurora.value = clamp01(aurora);
      u.uAuroraA.value.setHex(pal.lamp);
      u.uAuroraB.value.setHex(AURORA_TOP).lerp(tmp.setHex(pal.rim), 0.2);
      u.uTime.value = frame.time;
      // Orbit: the planet below, black space above, a white sun.
      const orbit = frame.space;
      u.uOrbit.value = orbit;
      dome.orbit(orbit > 0.001);
      u.uCloud.value.setHex(pal.cloud);
      u.uRainbow.value = ((blend.a === 'meadows' ? 1 - blend.t : 0) + (blend.b === 'meadows' ? blend.t : 0)) * 0.42 * (1 - space);
      if (orbit > 0) {
        u.uRoll.value = x * 0.00011;
        core.camera.getWorldDirection(camDir);
        u.uViewAz.value = Math.atan2(camDir.x, -camDir.z);
        u.uSun.value.lerp(tmp.setHex(0xfff8e8), orbit);
        u.uMoon.value *= 1 - orbit;
        u.uAurora.value *= 1 - orbit;
      }
      const el = (discElevation(pal.sunHeight) * Math.PI) / 180;
      sunDir.set(Math.sin(SUN_AZIMUTH) * Math.cos(el), Math.sin(el), -Math.cos(SUN_AZIMUTH) * Math.cos(el));
      u.uSunDir.value.copy(sunDir);

      stars.uniforms.uAmount.value = clamp01(pal.stars + space * 0.95 + orbit);
      stars.uniforms.uLow.value = -0.06 * orbit;
      stars.uniforms.uTime.value = frame.time;
      stars.points.visible = stars.uniforms.uAmount.value > 0.02;

      // Lights.
      const lightEl = (Math.min(Math.max(pal.sunHeight, 24), 62) * Math.PI) / 180;
      lightDir.copy(LIGHT_FROM).multiplyScalar(Math.cos(lightEl));
      lightDir.y = Math.sin(lightEl);
      lightDir.normalize();
      core.sun.color.setHex(pal.light).lerp(tmp.setHex(SPACE_LIGHT.light), orbit);
      core.sun.intensity = pal.lightStrength + (SPACE_LIGHT.lightStrength - pal.lightStrength) * orbit;
      core.hemi.color.setHex(pal.fillSky).lerp(tmp.setHex(SPACE_LIGHT.fillSky), orbit);
      core.hemi.groundColor.setHex(pal.fillGround).lerp(tmp.setHex(SPACE_LIGHT.fillGround), orbit);
      core.hemi.intensity = pal.fillStrength + (SPACE_LIGHT.fillStrength - pal.fillStrength) * orbit;
      aimShadow(core, x, frame.rocket.y, lightDir, !frame.rocket.flying);

      // Haze and rim.
      const fog = core.scene.fog as THREE.Fog;
      fog.color.copy(u.uHaze.value).lerp(tmp.setHex(SPACE_LIGHT.haze), orbit);
      core.renderer.setClearColor(fog.color, 1);
      styleUniforms.uRimColor.value.setHex(pal.rim).lerp(tmp.setHex(SPACE_LIGHT.rim), orbit);
      styleUniforms.uHero.value.set(x, height, 0);
      styleUniforms.uSunAt.value.copy(sunDir);
      styleUniforms.uCloudShade.value = (1 - moon) * 0.75 * (1 - orbit);
      styleUniforms.uRimStrength.value = 0.55 + moon * 0.2 + space * 0.15;

      // Clouds: palette colours, a touch of the light on their tops, haze like the scenery.
      tmp.setHex(pal.cloud).lerp(tmp2.setHex(pal.light), 0.12);
      const lowQ = core.quality.params.level === 'low';
      far.mesh.visible = !lowQ;
      // High in space the clouds are far below and out of the picture.
      const cloudy = orbit < 0.85;
      dome.lite(lowQ);
      // Layers high above are only drawn once the picture reaches up to them.
      core.camera.getWorldDirection(camDir);
      const topEdge = Math.tan(Math.min(1.5, Math.asin(clamp01(Math.max(camDir.y, 0))) + (core.camera.fov * Math.PI) / 360 + 0.12));
      const camY = core.camera.position.y;
      for (const l of layers) {
        const above = l.spec.y - l.spec.ySpread - l.spec.size1 * l.spec.flat - camY;
        l.mesh.visible = cloudy && (l !== far || !lowQ) && above < topEdge * (core.camera.position.z - l.spec.z1);
      }
      const camX = core.camera.position.x;
      for (const l of layers) {
        if (!l.mesh.visible) continue;
        const shape = lowQ && l.spec.lite ? l.spec.lite : l.spec.geometry;
        if (l.mesh.geometry !== shape) l.mesh.geometry = shape;
        const c = l.uniforms;
        c.uLight.value.copy(tmp);
        c.uShade.value.setHex(pal.cloudShade);
        c.uRim.value.setHex(pal.rim);
        c.uHaze.value.setHex(pal.haze);
        c.uSunDir.value.copy(lightDir);
        c.uFogNear.value = fog.near;
        c.uFogFar.value = fog.far;
        l.update(camX, frame.time);
      }
      // High cloud thins out against a dark sky so it reads as a veil, not a wall.
      high.uniforms.uOpacity.value = high.spec.opacity * (1 - moon * 0.35);
    },
  };
}
