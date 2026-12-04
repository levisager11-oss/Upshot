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

interface Chunk { index: number; object: THREE.Object3D; provider: SceneryProvider }

export interface ChunkView {
  update(frame: FrameInfo, range: { x0: number; x1: number }): void;
  /** Builds everything around x right now (after a jump, e.g. back to the catapult). */
  warm(x: number): void;
  /** Throws all chunks away (quality changed). */
  rebuild(): void;
}

export function createChunkView(core: RenderCore, world: World): ChunkView {
  const chunks = new Map<number, Chunk>();
  const build = (index: number): void => {
    const x0 = index * CHUNK_LENGTH;
    const x1 = x0 + CHUNK_LENGTH;
    const span = world.regionAt((x0 + x1) / 2);
    const provider = SCENERY[span.id];
    const object = provider.build({ x0, x1, span, world, quality: core.quality.params, rng: createRng(hash2(index, 7919)) });
    object.name = `chunk-${index}-${span.id}`;
    core.scene.add(object);
    chunks.set(index, { index, object, provider });
  };
  const drop = (chunk: Chunk): void => {
    core.scene.remove(chunk.object);
    chunk.provider.dispose(chunk.object);
    chunks.delete(chunk.index);
  };
  const bounds = (x: number, range?: { x0: number; x1: number }): [number, number] => {
    const from = Math.floor(Math.min(x, range?.x0 ?? x) / CHUNK_LENGTH) - BEHIND;
    const to = Math.floor((Math.max(x, range?.x1 ?? x) + core.quality.params.drawDistance) / CHUNK_LENGTH);
    return [from, to];
  };
  return {
    update(frame, range) {
      const [from, to] = bounds(frame.rocket.x, range);
      for (const chunk of [...chunks.values()]) if (chunk.index < from || chunk.index > to) drop(chunk);
      // At most one new chunk per frame, nearest first, so building never causes a hitch.
      for (let i = from; i <= to; i++) {
        if (!chunks.has(i)) { build(i); break; }
      }
      for (const chunk of chunks.values()) chunk.provider.update?.(chunk.object, frame);
    },
    warm(x) {
      const [from, to] = bounds(x);
      for (const chunk of [...chunks.values()]) if (chunk.index < from || chunk.index > to) drop(chunk);
      for (let i = from; i <= to; i++) if (!chunks.has(i)) build(i);
    },
    rebuild() {
      for (const chunk of [...chunks.values()]) drop(chunk);
    },
  };
}
