/**
 * Builds the world's scenery in chunks ahead of the rocket and removes it behind. Each chunk is
 * built by the provider of the region at its middle.
 */
import type * as THREE from 'three';
import type { World } from '../core/contracts';
import { createRng, hash2 } from '../core/math';
import type { FrameInfo, RenderCore, SceneryProvider } from './contracts';
import { SCENERY } from './scenery';

export const CHUNK_LENGTH = 240;
/** How far behind the rocket chunks are kept. */
const BEHIND = 2;

/** stale: built for an earlier quality level; it stays on screen until its replacement is built. */
interface Chunk { index: number; object: THREE.Object3D; provider: SceneryProvider; stale: boolean }

export interface ChunkView {
  update(frame: FrameInfo, range: { x0: number; x1: number }): void;
  /** Builds everything around x right now (after a jump, e.g. back to the catapult). */
  warm(x: number): void;
  /**
   * The quality changed: every chunk is built again. The old ones stay on screen until their
   * replacements are there (one per frame), so the scenery never vanishes and pops back in.
   */
  rebuild(): void;
  /** High up in space the ground is not drawn (and not built) at all. */
  setHidden(hidden: boolean): void;
}

export function createChunkView(core: RenderCore, world: World): ChunkView {
  const chunks = new Map<number, Chunk>();
  const drop = (chunk: Chunk): void => {
    core.scene.remove(chunk.object);
    chunk.provider.dispose(chunk.object);
    if (chunks.get(chunk.index) === chunk) chunks.delete(chunk.index);
  };
  /** Builds chunk `index`, then takes away the stale chunk it replaces (if any). */
  const build = (index: number): void => {
    const x0 = index * CHUNK_LENGTH;
    const x1 = x0 + CHUNK_LENGTH;
    const span = world.regionAt((x0 + x1) / 2);
    const provider = SCENERY[span.id];
    const object = provider.build({ x0, x1, span, world, quality: core.quality.params, rng: createRng(hash2(index, 7919)) });
    object.name = `chunk-${index}-${span.id}`;
    object.visible = !hidden;
    core.scene.add(object);
    const old = chunks.get(index);
    chunks.set(index, { index, object, provider, stale: false });
    if (old) drop(old);
  };
  const ready = (index: number): boolean => chunks.get(index)?.stale === false;
  let hidden = false;
  const bounds = (x: number, range?: { x0: number; x1: number }): [number, number] => {
    const from = Math.floor(Math.min(x, range?.x0 ?? x) / CHUNK_LENGTH) - BEHIND;
    const to = Math.floor((Math.max(x, range?.x1 ?? x) + core.quality.params.drawDistance) / CHUNK_LENGTH);
    return [from, to];
  };
  return {
    update(frame, range) {
      const [from, to] = bounds(frame.rocket.x, range);
      for (const chunk of [...chunks.values()]) if (chunk.index < from || chunk.index > to) drop(chunk);
      if (hidden) return;
      // At most one chunk per frame, so building never causes a hitch: missing ones first,
      // nearest first, then the stale ones (they still show, so they can wait).
      let next = -1;
      for (let i = from; i <= to && next < 0; i++) if (!chunks.has(i)) next = i;
      for (let i = from; i <= to && next < 0; i++) if (!ready(i)) next = i;
      if (next >= 0) build(next);
      for (const chunk of chunks.values()) chunk.provider.update?.(chunk.object, frame);
    },
    warm(x) {
      const [from, to] = bounds(x);
      for (const chunk of [...chunks.values()]) if (chunk.index < from || chunk.index > to) drop(chunk);
      for (let i = from; i <= to; i++) if (!ready(i)) build(i);
    },
    rebuild() {
      for (const chunk of chunks.values()) chunk.stale = true;
    },
    setHidden(on) {
      if (on === hidden) return;
      hidden = on;
      for (const chunk of chunks.values()) chunk.object.visible = !on;
    },
  };
}
