// STAND-IN (package 3 replaces this file). Keeps the contract: createPlatform(): Platform.
import type { Platform } from '../core/contracts';

interface TokiApi { score?(n: number, board?: string): void; achievement?(id: string): void; event?(name: string): void }

export function createPlatform(): Platform {
  const toki = (): TokiApi | undefined => (globalThis as { toki?: TokiApi }).toki;
  return {
    inToki: typeof window !== 'undefined' && window.parent !== window,
    score: (m) => toki()?.score?.(Math.floor(m)),
    achievement: (id) => toki()?.achievement?.(id),
    event: (name) => toki()?.event?.(name),
  };
}
