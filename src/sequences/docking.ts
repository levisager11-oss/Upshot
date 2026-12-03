// STAND-IN (package 15 replaces this file). Keeps the contract: createDocking(ctx): Sequence.
import { lerp } from '../core/math';
import type { DockingContext, Sequence } from '../render/contracts';

export function createDocking(ctx: DockingContext): Sequence {
  let t = 0;
  ctx.camera.setMode('dock');
  return {
    update(dt) {
      t = Math.min(1, t + dt / 1.5);
      ctx.setRocket({ x: lerp(ctx.from.x, ctx.dock.x, t), y: lerp(ctx.from.y, ctx.dock.y, t), angle: lerp(ctx.from.angle, Math.PI / 2, t) });
      ctx.spaceport.setDock(t);
      return t >= 1;
    },
    skip() { t = 1; },
  };
}
