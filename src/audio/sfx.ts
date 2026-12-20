/**
 * Every one-shot sound effect of Upshot, synthesised. Each effect plays into any `Out` at time `t`
 * and returns how long it lasts (seconds after `t`). `a` and `b` are the effect's two parameters
 * (documented per effect); unused ones are ignored.
 *
 * Character: warm, toy-like and musical (all notes in D major pentatonic), never harsh.
 */
import { deg, majorNote, noise, sparkle, tone, type Out } from './synth';

export type SfxName =
  | 'tap' | 'perfect' | 'fire' | 'cough'
  | 'coin' | 'bigCoin' | 'fuel' | 'ring' | 'chainEnd'
  | 'skipLand' | 'skipWater' | 'touch' | 'touchWater' | 'tumble'
  | 'region' | 'record' | 'layer' | 'docked' | 'achievement' | 'end'
  | 'clickTap' | 'clickConfirm' | 'clickBack' | 'clickDeny' | 'count' | 'purchase' | 'clunk'
  | 'gate' | 'rock' | 'satellite' | 'pitstop' | 'chute' | 'drop' | 'mission';

type Fx = (o: Out, t: number, a: number, b: number) => number;

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

/** Coin melody: step 0, 1, 2 … climbs A5 → D7, then keeps running up the top octave. */
export function coinDegree(step: number): number {
  return 8 + (step <= 7 ? step : 3 + ((step - 8) % 5));
}

/** Ring note: climbs with the chain, D5 at the first ring, D7 at the eleventh. */
export function ringDegree(chain: number): number {
  return 5 + Math.min(10, Math.max(0, chain - 1));
}

/** Coins per second counted on results: pitch climbs one step every few ticks, then wraps. */
export function countDegree(step: number): number {
  return 8 + (Math.floor(step / 3) % 8);
}

const fx: Record<SfxName, Fx> = {
  /* ───── Launch ───── */

  /** a: 0 = power bar, 1 = angle bar. A woody tick. */
  tap(o, t, a) {
    const f = a > 0.5 ? deg(15) : deg(13);
    const e1 = tone(o, t, { freq: f, to: f * 0.6, glide: 0.04, shape: 'sine', gain: 0.32, attack: 0.001, decay: 0.07 });
    const e2 = noise(o, t, { gain: 0.12, type: 'bandpass', freq: 2600, q: 3, decay: 0.03 });
    return Math.max(e1, e2) - t;
  },

  /** A bright sparkle for a perfect tap. */
  perfect(o, t) {
    let end = t;
    const notes = [10, 12, 13, 15];
    for (let i = 0; i < notes.length; i++) {
      end = Math.max(end, tone(o, t + i * 0.055, { freq: deg(notes[i]), shape: 'bell', gain: 0.2, decay: 0.45, wet: 0.5, pan: (i - 1.5) * 0.25 }));
    }
    end = Math.max(end, sparkle(o, t + 0.2, 0.08, 5, 14));
    return end - t;
  },

  /** a: power 0..1. The catapult's snap and the whoosh of the rocket leaving. */
  fire(o, t, a) {
    const p = 0.5 + 0.5 * clamp01(a);
    // Wooden creak-snap.
    noise(o, t, { gain: 0.35 * p, type: 'highpass', freq: 1800, q: 0.7, decay: 0.035 });
    tone(o, t, { freq: 330, to: 90, glide: 0.05, shape: 'triangle', gain: 0.3 * p, attack: 0.001, decay: 0.1 });
    // Thump of the arm.
    const e1 = tone(o, t + 0.01, { freq: 120, to: 48, glide: 0.18, shape: 'sine', gain: 0.55 * p, attack: 0.003, decay: 0.28 });
    // Whoosh.
    const len = 0.45 + 0.35 * p;
    const e2 = noise(o, t + 0.02, { gain: 0.22 * p, type: 'bandpass', freq: 380, to: 2400 + 1400 * p, sweep: len * 0.7, q: 1.4, attack: 0.08, decay: len, wet: 0.25 });
    // A rising toy note on top: the launch is a happy thing.
    const e3 = tone(o, t + 0.04, { freq: deg(5), to: deg(10), glide: 0.25, shape: 'warm', gain: 0.1 * p, attack: 0.02, decay: 0.35, wet: 0.3 });
    return Math.max(e1, e2, e3) - t;
  },

  /** The engine coughs when the fuel runs out. */
  cough(o, t) {
    let end = t;
    for (let i = 0; i < 3; i++) {
      const at = t + i * 0.13 + (i === 2 ? 0.08 : 0);
      const g = 0.28 * (1 - i * 0.25);
      noise(o, at, { gain: g, type: 'lowpass', freq: 700, q: 0.8, attack: 0.005, decay: 0.09 });
      end = Math.max(end, tone(o, at, { freq: 95 - i * 12, to: 55, glide: 0.08, shape: 'sine', gain: g * 1.2, attack: 0.004, decay: 0.12 }));
    }
    return end - t;
  },

  /* ───── Pickups ───── */

  /** a: step along a quick run of coins (0 = first). A small glockenspiel note. */
  coin(o, t, a) {
    const f = deg(coinDegree(a));
    const e = tone(o, t, { freq: f, shape: 'bell', gain: 0.22, attack: 0.002, decay: 0.32, wet: 0.25 });
    tone(o, t, { freq: f * 2, shape: 'sine', gain: 0.05, attack: 0.001, decay: 0.08 });
    return e - t;
  },

  /** a: step along the run. A big coin: a quick, rich major chord with a sparkle. */
  bigCoin(o, t, a) {
    const root = 7 + (Math.floor(a) % 3) * 2; // D5, F#5 or A5 based chords, all in key
    let end = t;
    const chord = [0, 2, 4, 7];
    for (let i = 0; i < chord.length; i++) {
      end = Math.max(end, tone(o, t + i * 0.025, { freq: majorNote(root + chord[i]), shape: 'bell', gain: 0.15, decay: 0.6, wet: 0.4, pan: (i - 1.5) * 0.2 }));
    }
    end = Math.max(end, sparkle(o, t + 0.08, 0.06, 4, 15));
    return end - t;
  },

  /** A fuel can: three bubbly glugs and a filling note. */
  fuel(o, t) {
    let end = t;
    for (let i = 0; i < 3; i++) {
      const at = t + i * 0.075;
      const f = 180 + i * 50;
      end = Math.max(end, tone(o, at, { freq: f, to: f * 2.4, glide: 0.06, shape: 'sine', gain: 0.3, attack: 0.004, decay: 0.07, lp: 1200 }));
    }
    end = Math.max(end, tone(o, t + 0.22, { freq: deg(5), to: deg(8), glide: 0.18, shape: 'warm', gain: 0.14, attack: 0.02, decay: 0.3, wet: 0.3 }));
    return end - t;
  },

  /** a: chain length including this ring (1 = first). Whoosh plus a note that climbs the chain. */
  ring(o, t, a) {
    const chain = Math.max(1, Math.floor(a));
    let end = noise(o, t, { gain: 0.16, type: 'bandpass', freq: 600, to: 3200, sweep: 0.22, q: 1.2, attack: 0.03, decay: 0.25 });
    const f = deg(ringDegree(chain));
    end = Math.max(end, tone(o, t + 0.02, { freq: f, shape: 'warm', gain: 0.2, attack: 0.006, decay: 0.5, wet: 0.35 }));
    end = Math.max(end, tone(o, t + 0.02, { freq: f * 1.5, shape: 'sine', gain: 0.05, attack: 0.01, decay: 0.3, wet: 0.35 }));
    if (chain === 5 || chain === 10 || (chain > 10 && chain % 5 === 0)) {
      // Flourish: a quick run up from the note just reached.
      const top = ringDegree(chain);
      for (let i = 1; i <= 4; i++) {
        end = Math.max(end, tone(o, t + 0.1 + i * 0.06, { freq: deg(top + i), shape: 'bell', gain: chain >= 10 ? 0.15 : 0.12, decay: 0.4, wet: 0.5, pan: (i - 2.5) * 0.25 }));
      }
      end = Math.max(end, sparkle(o, t + 0.4, chain >= 10 ? 0.07 : 0.05, chain >= 10 ? 6 : 4, 14));
    }
    return end - t;
  },

  /** a: chain length that ran out. A soft falling note. */
  chainEnd(o, t) {
    return tone(o, t, { freq: deg(8), to: deg(3), glide: 0.35, shape: 'warm', gain: 0.12, attack: 0.02, decay: 0.45, wet: 0.35, lp: 2000 }) - t;
  },

  /* ───── Ground ───── */

  /** a: speed (m/s). A springy thump on land. */
  skipLand(o, t, a) {
    const k = 0.4 + 0.6 * clamp01(a / 120);
    tone(o, t, { freq: 140, to: 55, glide: 0.12, shape: 'sine', gain: 0.5 * k, attack: 0.002, decay: 0.2 });
    noise(o, t, { gain: 0.14 * k, type: 'lowpass', freq: 900, decay: 0.06 });
    // The boing.
    const e = tone(o, t + 0.02, { freq: deg(0), to: deg(5), glide: 0.12, shape: 'triangle', gain: 0.14 * k, attack: 0.005, decay: 0.28, vib: 60, vibRate: 14, lp: 1600 });
    return e - t;
  },

  /** a: speed (m/s). A splash on water. */
  skipWater(o, t, a) {
    const k = 0.4 + 0.6 * clamp01(a / 120);
    let end = noise(o, t, { gain: 0.26 * k, type: 'bandpass', freq: 2400, to: 900, sweep: 0.35, q: 0.8, attack: 0.008, decay: 0.38 + 0.2 * k, wet: 0.2 });
    tone(o, t, { freq: 200, to: 70, glide: 0.1, shape: 'sine', gain: 0.3 * k, attack: 0.002, decay: 0.12 });
    // Droplets.
    const drops = [12, 10, 14, 11];
    for (let i = 0; i < drops.length; i++) {
      const at = t + 0.08 + i * 0.07 + (i % 2) * 0.02;
      const f = deg(drops[i]);
      end = Math.max(end, tone(o, at, { freq: f * 0.7, to: f, glide: 0.03, shape: 'sine', gain: 0.07 * k, attack: 0.002, decay: 0.07, pan: (i % 2 ? 0.3 : -0.3) }));
    }
    return end - t;
  },

  /** a: speed. A scrape on land. */
  touch(o, t, a) {
    const k = 0.4 + 0.6 * clamp01(a / 80);
    let end = t;
    for (let i = 0; i < 4; i++) {
      end = Math.max(end, noise(o, t + i * 0.07, { gain: 0.13 * k * (1 - i * 0.15), type: 'bandpass', freq: 1300 + (i % 2) * 500, q: 1.5, attack: 0.01, decay: 0.1 }));
    }
    tone(o, t, { freq: 90, to: 50, glide: 0.1, shape: 'sine', gain: 0.25 * k, decay: 0.15 });
    return end - t;
  },

  /** a: speed. A hiss on water. */
  touchWater(o, t, a) {
    const k = 0.4 + 0.6 * clamp01(a / 80);
    return noise(o, t, { gain: 0.3 * k, type: 'bandpass', freq: 3000, to: 1400, sweep: 0.4, q: 0.7, attack: 0.02, decay: 0.45 }) - t;
  },

  /** a: speed, b: 1 on water. A tumbling clatter and a comic wobble. */
  tumble(o, t, a, b) {
    const k = 0.5 + 0.5 * clamp01(a / 120);
    const hits = [0, 0.09, 0.21, 0.3, 0.44];
    let end = t;
    for (let i = 0; i < hits.length; i++) {
      const at = t + hits[i];
      const g = k * (1 - i * 0.13);
      noise(o, at, { gain: 0.22 * g, type: b > 0.5 ? 'bandpass' : 'lowpass', freq: b > 0.5 ? 1800 : 1100 + i * 150, q: 0.8, attack: 0.002, decay: 0.08 });
      end = Math.max(end, tone(o, at, { freq: 130 - i * 9, to: 50, glide: 0.08, shape: 'sine', gain: 0.4 * g, attack: 0.002, decay: 0.12 }));
    }
    // A wobbly slide-whistle down: the "whoops".
    end = Math.max(end, tone(o, t + 0.12, { freq: deg(10), to: deg(0), glide: 0.7, shape: 'warm', gain: 0.12, attack: 0.03, decay: 0.75, vib: 70, vibRate: 7, wet: 0.25, lp: 2400 }));
    return end - t;
  },

  /* ───── Moments ───── */

  /** a: 1 when the region was never reached before. A short chime. */
  region(o, t, a) {
    const notes = a > 0.5 ? [8, 10, 12, 15] : [8, 10];
    let end = t;
    for (let i = 0; i < notes.length; i++) {
      end = Math.max(end, tone(o, t + i * 0.09, { freq: deg(notes[i]), shape: 'bell', gain: 0.17, decay: a > 0.5 ? 1.0 : 0.7, wet: 0.5, pan: (i - 1) * 0.25 }));
    }
    if (a > 0.5) {
      // A soft pad under the first visit.
      for (const d of [5, 7, 8]) end = Math.max(end, tone(o, t, { freq: deg(d), shape: 'warm', gain: 0.05, attack: 0.25, hold: 0.2, decay: 0.9, wet: 0.6, lp: 1800 }));
      end = Math.max(end, sparkle(o, t + 0.35, 0.05, 5, 14));
    }
    return end - t;
  },

  /** A small fanfare for passing the best distance. */
  record(o, t) {
    const seq: [number, number, number][] = [ // [major degree from D4, start, length]
      [7, 0, 0.09], [9, 0.1, 0.09], [11, 0.2, 0.09], [14, 0.32, 0.5],
    ];
    let end = t;
    for (const [d, at, len] of seq) {
      end = Math.max(end, tone(o, t + at, { freq: majorNote(d), shape: 'reed', gain: 0.13, attack: 0.01, hold: len * 0.5, decay: len + 0.15, wet: 0.35, lp: 3000 }));
    }
    end = Math.max(end, tone(o, t + 0.32, { freq: majorNote(9), shape: 'reed', gain: 0.07, attack: 0.02, hold: 0.25, decay: 0.5, wet: 0.35, lp: 2500 }));
    end = Math.max(end, sparkle(o, t + 0.36, 0.05, 4, 15));
    return end - t;
  },

  /** a: 1 going up, 0 going down. A subtle airy shift. */
  layer(o, t, a) {
    const up = a > 0.5;
    let end = noise(o, t, { gain: 0.07, type: 'bandpass', freq: up ? 500 : 2600, to: up ? 2600 : 500, sweep: 0.8, q: 1.6, attack: 0.3, decay: 0.7, wet: 0.5 });
    end = Math.max(end, tone(o, t + 0.1, { freq: deg(up ? 10 : 8), shape: 'sine', gain: 0.05, attack: 0.25, decay: 0.8, wet: 0.7 }));
    end = Math.max(end, tone(o, t + 0.1, { freq: deg(up ? 13 : 11), shape: 'sine', gain: 0.035, attack: 0.3, decay: 0.8, wet: 0.7 }));
    return end - t;
  },

  /** The spaceport caught the rocket: a triumphant fanfare. */
  docked(o, t) {
    const seq: [number, number, number][] = [
      [7, 0, 0.1], [7, 0.13, 0.1], [7, 0.26, 0.1], [11, 0.4, 0.3],
      [9, 0.75, 0.12], [11, 0.9, 0.12], [14, 1.05, 0.9],
    ];
    let end = t;
    for (const [d, at, len] of seq) {
      end = Math.max(end, tone(o, t + at, { freq: majorNote(d), shape: 'reed', gain: 0.13, attack: 0.01, hold: len * 0.6, decay: len + 0.2, wet: 0.4, lp: 3200 }));
    }
    // The last chord: D major, held, with a bell on top.
    for (const d of [0, 4, 7, 9]) {
      end = Math.max(end, tone(o, t + 1.05, { freq: majorNote(d + 7) / 2, shape: 'warm', gain: 0.07, attack: 0.04, hold: 0.6, decay: 1.0, wet: 0.5, lp: 2200 }));
    }
    end = Math.max(end, tone(o, t + 1.05, { freq: majorNote(21), shape: 'bell', gain: 0.1, decay: 1.2, wet: 0.6 }));
    end = Math.max(end, sparkle(o, t + 1.1, 0.06, 7, 14));
    // Low drum hits.
    for (const at of [0, 0.4, 1.05]) tone(o, t + at, { freq: 110, to: 50, glide: 0.15, shape: 'sine', gain: 0.35, decay: 0.25 });
    return end - t;
  },

  /* ───── 2.0: orbit and parts ───── */

  /** The Sky Gate throws the rocket up: a long rising whoosh under a bright open chord. */
  gate(o, t) {
    let end = noise(o, t, { gain: 0.22, type: 'bandpass', freq: 300, to: 4200, sweep: 1.4, q: 1.1, attack: 0.08, decay: 1.6, wet: 0.4 });
    tone(o, t, { freq: 90, to: 45, glide: 0.4, shape: 'sine', gain: 0.4, decay: 0.5 });
    for (const [d, at] of [[7, 0.05], [11, 0.15], [14, 0.25], [18, 0.35]] as const) {
      end = Math.max(end, tone(o, t + at, { freq: majorNote(d), shape: 'bell', gain: 0.12, decay: 0.9, wet: 0.55 }));
    }
    end = Math.max(end, sparkle(o, t + 0.4, 0.06, 6, 15));
    return end - t;
  },

  /** a: 1 with the shield. A rock: a dull crunch (a bright clang off the shield). */
  rock(o, t, a) {
    if (a > 0.5) {
      tone(o, t, { freq: 520, to: 380, glide: 0.2, shape: 'bell', gain: 0.18, decay: 0.5, wet: 0.4 });
      return noise(o, t, { gain: 0.12, type: 'highpass', freq: 2500, decay: 0.12 }) - t;
    }
    tone(o, t, { freq: 120, to: 40, glide: 0.18, shape: 'sine', gain: 0.55, attack: 0.002, decay: 0.3 });
    let end = noise(o, t, { gain: 0.3, type: 'lowpass', freq: 1400, to: 300, sweep: 0.3, decay: 0.35 });
    for (let i = 0; i < 4; i++) end = Math.max(end, noise(o, t + 0.05 + i * 0.05, { gain: 0.08, type: 'bandpass', freq: 1800 - i * 250, q: 3, decay: 0.05 }));
    return end - t;
  },

  /** a: how many satellites so far. A friendly beep-boop that climbs with each one. */
  satellite(o, t, a) {
    const up = Math.min(6, Math.max(0, Math.floor(a) - 1));
    tone(o, t, { freq: deg(10 + up), shape: 'triangle', gain: 0.14, attack: 0.003, decay: 0.09, lp: 4000 });
    let end = tone(o, t + 0.1, { freq: deg(14 + up), shape: 'triangle', gain: 0.14, attack: 0.003, decay: 0.16, lp: 4000 });
    end = Math.max(end, tone(o, t + 0.2, { freq: deg(17 + up), shape: 'bell', gain: 0.1, decay: 0.5, wet: 0.5 }));
    return end - t;
  },

  /** The station tops up the tank: a glug run and a bright two-note horn. */
  pitstop(o, t) {
    let end = t;
    for (let i = 0; i < 4; i++) end = Math.max(end, tone(o, t + i * 0.06, { freq: 200 + i * 60, to: 520 + i * 90, glide: 0.05, shape: 'sine', gain: 0.22, decay: 0.06, lp: 1400 }));
    end = Math.max(end, tone(o, t + 0.3, { freq: majorNote(7), shape: 'reed', gain: 0.12, hold: 0.08, decay: 0.2, wet: 0.35, lp: 3000 }));
    end = Math.max(end, tone(o, t + 0.45, { freq: majorNote(11), shape: 'reed', gain: 0.12, hold: 0.15, decay: 0.5, wet: 0.4, lp: 3000 }));
    return end - t;
  },

  /** The parachute pops and flutters. */
  chute(o, t) {
    noise(o, t, { gain: 0.3, type: 'bandpass', freq: 900, q: 1.5, attack: 0.002, decay: 0.08 });
    const end = noise(o, t + 0.05, { gain: 0.12, type: 'bandpass', freq: 600, to: 300, sweep: 0.6, q: 2, attack: 0.05, decay: 0.7, wet: 0.2 });
    tone(o, t + 0.02, { freq: deg(5), to: deg(8), glide: 0.2, shape: 'warm', gain: 0.1, decay: 0.4, wet: 0.3 });
    return end - t;
  },

  /** A part comes off: a small clank. */
  drop(o, t) {
    tone(o, t, { freq: 330, to: 220, glide: 0.08, shape: 'bell', gain: 0.1, decay: 0.25, wet: 0.2 });
    return noise(o, t, { gain: 0.1, type: 'bandpass', freq: 1500, q: 2, decay: 0.08 }) - t;
  },

  /** A mission done: a tick and a cheerful three-note run. */
  mission(o, t) {
    let end = t;
    for (const [d, at] of [[9, 0], [11, 0.08], [14, 0.16]] as const) end = Math.max(end, tone(o, t + at, { freq: majorNote(d), shape: 'bell', gain: 0.15, decay: 0.45, wet: 0.4 }));
    end = Math.max(end, sparkle(o, t + 0.2, 0.04, 4, 15));
    return end - t;
  },

  /** An achievement: a bright jingle. */
  achievement(o, t) {
    const notes = [10, 12, 13, 15];
    let end = t;
    for (let i = 0; i < notes.length; i++) {
      end = Math.max(end, tone(o, t + i * 0.07, { freq: deg(notes[i]), shape: 'bell', gain: 0.17, decay: 0.35, wet: 0.4 }));
    }
    for (const d of [10, 12, 13]) end = Math.max(end, tone(o, t + 0.32, { freq: deg(d), shape: 'bell', gain: 0.1, decay: 0.8, wet: 0.5 }));
    end = Math.max(end, sparkle(o, t + 0.34, 0.05, 5, 15));
    return end - t;
  },

  /** a: 1 for a new best. The end of a flight. */
  end(o, t, a) {
    let end = t;
    if (a > 0.5) {
      const seq: [number, number][] = [[4, 0], [7, 0.12], [9, 0.24], [11, 0.36], [14, 0.5]];
      for (const [d, at] of seq) end = Math.max(end, tone(o, t + at, { freq: majorNote(d), shape: 'bell', gain: 0.16, decay: at > 0.4 ? 1.0 : 0.35, wet: 0.45 }));
      for (const d of [7, 9, 11]) end = Math.max(end, tone(o, t + 0.5, { freq: majorNote(d), shape: 'warm', gain: 0.06, attack: 0.05, hold: 0.3, decay: 0.8, wet: 0.5, lp: 2200 }));
      end = Math.max(end, sparkle(o, t + 0.55, 0.06, 6, 14));
    } else {
      // A friendly "that's it": down then home.
      end = Math.max(end, tone(o, t, { freq: deg(8), shape: 'warm', gain: 0.14, decay: 0.3, wet: 0.35, lp: 2400 }));
      end = Math.max(end, tone(o, t + 0.16, { freq: deg(6), shape: 'warm', gain: 0.13, decay: 0.3, wet: 0.35, lp: 2400 }));
      end = Math.max(end, tone(o, t + 0.32, { freq: deg(5), shape: 'warm', gain: 0.14, decay: 0.6, wet: 0.4, lp: 2400 }));
    }
    return end - t;
  },

  /* ───── UI ───── */

  clickTap(o, t) {
    return tone(o, t, { freq: deg(12), to: deg(10), glide: 0.03, shape: 'sine', gain: 0.24, attack: 0.001, decay: 0.05 }) - t;
  },
  clickConfirm(o, t) {
    tone(o, t, { freq: deg(10), shape: 'bell', gain: 0.15, attack: 0.002, decay: 0.12 });
    return tone(o, t + 0.06, { freq: deg(13), shape: 'bell', gain: 0.15, attack: 0.002, decay: 0.2, wet: 0.2 }) - t;
  },
  clickBack(o, t) {
    tone(o, t, { freq: deg(11), shape: 'sine', gain: 0.13, attack: 0.002, decay: 0.08 });
    return tone(o, t + 0.06, { freq: deg(8), shape: 'sine', gain: 0.12, attack: 0.002, decay: 0.12 }) - t;
  },
  clickDeny(o, t) {
    tone(o, t, { freq: deg(1), shape: 'triangle', gain: 0.2, attack: 0.003, decay: 0.09, lp: 900 });
    return tone(o, t + 0.11, { freq: deg(1) * 0.94, shape: 'triangle', gain: 0.18, attack: 0.003, decay: 0.12, lp: 900 }) - t;
  },
  /** a: step of the count. A tiny tick climbing in pitch. */
  count(o, t, a) {
    return tone(o, t, { freq: deg(countDegree(a)), shape: 'sine', gain: 0.16, attack: 0.001, decay: 0.045 }) - t;
  },
  /** Ka-ching with a sparkle. */
  purchase(o, t) {
    noise(o, t, { gain: 0.12, type: 'bandpass', freq: 4200, q: 2, attack: 0.001, decay: 0.05 });
    tone(o, t, { freq: 1600, to: 1200, glide: 0.02, shape: 'square', gain: 0.03, decay: 0.03, lp: 3000 });
    let end = tone(o, t + 0.06, { freq: deg(13), shape: 'bell', gain: 0.16, decay: 0.5, wet: 0.35 });
    end = Math.max(end, tone(o, t + 0.12, { freq: deg(15), shape: 'bell', gain: 0.16, decay: 0.7, wet: 0.4 }));
    end = Math.max(end, sparkle(o, t + 0.18, 0.05, 5, 14));
    return end - t;
  },
  /** A mechanical clunk for choosing a rocket body. */
  clunk(o, t) {
    tone(o, t, { freq: 95, to: 45, glide: 0.1, shape: 'sine', gain: 0.45, attack: 0.002, decay: 0.16 });
    noise(o, t, { gain: 0.2, type: 'lowpass', freq: 1200, q: 1, attack: 0.001, decay: 0.05 });
    noise(o, t + 0.09, { gain: 0.12, type: 'bandpass', freq: 3200, q: 4, attack: 0.001, decay: 0.03 });
    return tone(o, t + 0.09, { freq: deg(12), shape: 'triangle', gain: 0.05, attack: 0.001, decay: 0.06 }) - t;
  },
};

export const SFX_NAMES = Object.keys(fx) as SfxName[];

/** Plays an effect at time t. Returns its length in seconds. */
export function playSfx(o: Out, name: SfxName, t: number, a = 0, b = 0): number {
  return fx[name](o, t, a, b);
}
