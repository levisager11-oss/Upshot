// STAND-IN (package 5 replaces this file). Keeps the contract: createSky(core, world): SkyView.
import * as THREE from 'three';
import type { World } from '../core/contracts';
import type { RenderCore, SkyView } from './contracts';
import { paletteAt, styleUniforms, type RegionPalette } from './style';

export function createSky(core: RenderCore, world: World): SkyView {
  const bg = new THREE.Color();
  core.scene.background = bg;
  let pal: RegionPalette | undefined;
  return {
    update(frame) {
      pal = paletteAt(world, frame.rocket.x, pal ? pal : undefined);
      if (pal === undefined) return;
      bg.setHex(pal.skyMid);
      const fog = core.scene.fog as THREE.Fog;
      fog.color.setHex(pal.haze);
      core.sun.color.setHex(pal.light);
      core.sun.intensity = pal.lightStrength;
      const h = (pal.sunHeight * Math.PI) / 180;
      core.sun.position.set(frame.rocket.x - Math.cos(h) * 400, frame.rocket.y + Math.sin(h) * 400 + 100, 300);
      core.sun.target.position.set(frame.rocket.x, frame.rocket.y, 0);
      core.hemi.color.setHex(pal.fillSky);
      core.hemi.groundColor.setHex(pal.fillGround);
      core.hemi.intensity = pal.fillStrength;
      styleUniforms.uRimColor.value.setHex(pal.rim);
    },
  };
}
