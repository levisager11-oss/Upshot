/**
 * Frame pacing: how often a picture is drawn. Only drawing is paced: the game's logic always runs
 * in fixed steps of SIM_DT however often a picture is drawn (main.ts), so a flight is the same at
 * 30, 60 or 144 frames a second.
 *
 *  - Play (launch, flight, the docking scenes): every frame the screen shows on computers; at
 *    most 60 a second on phones and tablets, whose 90 and 120 Hz screens would otherwise draw up
 *    to twice as often for a picture that looks the same.
 *  - Calm screens (menu, shop, results): 30 a second. Only the clouds drift and the camera sways.
 *  - Battery saver: at most 30 a second everywhere.
 *  - Paused: the picture stands still. Nothing is drawn unless something changes (the size, a
 *    setting); the menus and the music are still looked after PAUSED_FPS times a second.
 */
import type { Phase } from '../core/types';

export const PLAY_TOUCH_FPS = 60;
export const CALM_FPS = 30;
export const SAVER_FPS = 30;
export const PAUSED_FPS = 10;

export interface PaceState {
  phase: Phase;
  saver: boolean;
  /** A phone or tablet (coarse pointer). */
  touch: boolean;
}

/** Screens where nothing but the scenery moves. */
export const isCalm = (phase: Phase): boolean => phase === 'boot' || phase === 'menu' || phase === 'shop' || phase === 'results';

/** The most frames a second to draw (0: every frame the screen shows). */
export function frameCap(s: PaceState): number {
  if (s.saver) return SAVER_FPS;
  if (isCalm(s.phase)) return CALM_FPS;
  return s.touch ? PLAY_TOUCH_FPS : 0;
}

export interface Pacer {
  /**
   * Called on every animation frame with its time stamp (ms): true when this frame should be
   * drawn to stay at or under `cap` frames a second (0 = no cap).
   */
  due(now: number, cap: number): boolean;
  /** The screen's refresh interval as measured (ms). */
  readonly refresh: number;
}

/**
 * Each drawn frame has an ideal time, one interval after the one before. A frame is drawn on the
 * screen refresh nearest to that time, so a 144 Hz screen held to 60 draws 60 a second on
 * average (two or three refreshes apart), a 60 Hz screen held to 60 draws every refresh even
 * with jittery time stamps, and a device too slow for the cap simply draws every frame.
 */
export function createPacer(): Pacer {
  let last = Number.NaN;
  let next = 0;
  let refresh = 1000 / 60;
  return {
    due(now, cap) {
      if (Number.isNaN(last)) {
        last = next = now;
        return true;
      }
      const delta = now - last;
      last = now;
      if (delta > 0 && delta < 100) refresh += (delta - refresh) * 0.2;
      if (!(cap > 0)) {
        next = now;
        return true;
      }
      const interval = 1000 / cap;
      // The cap went up, or the clock jumped back: the next frame is due within one interval.
      if (next > now + interval) next = now + interval;
      if (now + refresh * 0.5 < next) return false;
      // After a slow spell the ideal times are not caught up with a burst of frames.
      next = Math.max(next + interval, now + interval - refresh * 0.5);
      return true;
    },
    get refresh() {
      return refresh;
    },
  };
}
