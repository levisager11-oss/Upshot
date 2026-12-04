/**
 * Toki, the site the game is published on. Inside Toki, `window.toki` has score(), achievement()
 * and event(); outside it they are missing, and every call here quietly does nothing. A call that
 * throws never reaches the game.
 *
 * Scores are sent by the session once per flight (src/game/session.ts); nothing else sends them.
 */
import type { Platform } from '../core/contracts';

interface TokiApi {
  score?(points: number, board?: string): void;
  achievement?(id: string): void;
  event?(name: string): void;
}

/** Toki accepts ids and event names of letters, digits, "_", "-" and "." up to 32 long. */
const NAME = /^[A-Za-z0-9_.-]{1,32}$/;

export function createPlatform(): Platform {
  const toki = (): TokiApi | undefined => {
    try {
      return (globalThis as { toki?: TokiApi }).toki;
    } catch {
      return undefined;
    }
  };
  const call = (fn: (api: TokiApi) => void): void => {
    const api = toki();
    if (!api) return;
    try {
      fn(api);
    } catch {
      /* Toki not ready or gone: the game goes on */
    }
  };
  let inToki = false;
  try {
    inToki = typeof window !== 'undefined' && window.parent !== window;
  } catch {
    inToki = true; // a cross-origin parent can make the check itself throw
  }
  return {
    inToki,
    score(metres, board) {
      if (typeof metres !== 'number' || !Number.isFinite(metres) || metres < 0) return;
      if (board === undefined) call((t) => t.score?.(Math.floor(metres)));
      else if (NAME.test(board)) call((t) => t.score?.(Math.floor(metres), board));
    },
    achievement(id) {
      if (NAME.test(id)) call((t) => t.achievement?.(id));
    },
    event(name) {
      if (NAME.test(name)) call((t) => t.event?.(name));
    },
  };
}
