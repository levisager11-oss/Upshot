/**
 * Plays one-shot effects with a voice cap: at most MAX_VOICES effects sound at once. When the cap
 * is full, small effects (coins, ticks, clicks) are dropped and important ones (fanfares, launch)
 * take the slot of the voice that is closest to finishing, fading it out quickly.
 * Works with any BaseAudioContext; `when` lets tests schedule effects ahead of time.
 */
import { playSfx, type SfxName } from './sfx';
import type { Mixer, Out } from './synth';

export const MAX_VOICES = 12;

/** Effects that may be dropped when the mix is busy. */
const SMALL: Partial<Record<SfxName, true>> = {
  coin: true, count: true, tap: true, clickTap: true, clickBack: true, clickConfirm: true, clickDeny: true,
  touch: true, touchWater: true, chainEnd: true, layer: true, fuel: true, ring: true, skipLand: true, skipWater: true,
};

/** Shortest gap between two of the same effect (s); closer ones are skipped. */
const MIN_GAP: Partial<Record<SfxName, number>> = {
  coin: 0.035, bigCoin: 0.06, count: 0.035, fuel: 0.08, ring: 0.06, touch: 0.12, touchWater: 0.12,
  skipLand: 0.08, skipWater: 0.08, clickTap: 0.03, region: 0.5, layer: 0.6, tumble: 0.3, cough: 0.4,
};

interface Voice {
  end: number;
  dry: GainNode | null;
  wet: GainNode | null;
}

export class SfxPlayer {
  private readonly voices: Voice[] = [];
  private readonly last = new Map<SfxName, number>();
  /** Effects played and dropped (for tests). */
  played = 0;
  dropped = 0;

  constructor(private readonly ctx: BaseAudioContext, private readonly mixer: Pick<Mixer, 'sfx' | 'wet' | 'noise'>) {
    for (let i = 0; i < MAX_VOICES; i++) this.voices.push({ end: 0, dry: null, wet: null });
  }

  /** How many effects are sounding at time `at`. */
  active(at = this.ctx.currentTime): number {
    let n = 0;
    for (const v of this.voices) if (v.end > at) n++;
    return n;
  }

  /** Plays `name` now (or at `when`). Returns false when it was skipped. */
  play(name: SfxName, a = 0, b = 0, when?: number): boolean {
    const ctx = this.ctx;
    const t = Math.max(when ?? 0, ctx.currentTime) + 0.005;
    const gap = MIN_GAP[name];
    if (gap !== undefined) {
      const prev = this.last.get(name);
      if (prev !== undefined && t - prev < gap && t >= prev) {
        this.dropped++;
        return false;
      }
    }
    // A free slot, or else the one that ends soonest.
    let slot: Voice | null = null;
    let soonest: Voice = this.voices[0];
    for (const v of this.voices) {
      if (v.end <= t) { slot = v; break; }
      if (v.end < soonest.end) soonest = v;
    }
    if (!slot) {
      if (SMALL[name]) {
        this.dropped++;
        return false;
      }
      slot = soonest;
      // Fade the stolen voice out quickly.
      for (const g of [slot.dry, slot.wet]) {
        if (!g) continue;
        try {
          g.gain.cancelScheduledValues(t);
          g.gain.setValueAtTime(1, t);
          g.gain.linearRampToValueAtTime(0, t + 0.03);
        } catch { /* ignore */ }
      }
    }
    this.last.set(name, t);
    const dry = ctx.createGain();
    const wet = ctx.createGain();
    dry.connect(this.mixer.sfx);
    wet.connect(this.mixer.wet);
    const out: Out = { ctx, dry, wet, noise: this.mixer.noise };
    let len = 0;
    try {
      len = playSfx(out, name, t, a, b);
    } catch {
      len = 0;
    }
    slot.end = t + len;
    slot.dry = dry;
    slot.wet = wet;
    this.played++;
    // Let go of the voice's bus nodes once it has finished (plus the reverb tail).
    const done = t + len + 1;
    const release = (): void => {
      // The context may have been suspended meanwhile: wait until the sound has really played.
      if (ctx.currentTime < done) { setTimeout(release, 500); return; }
      try { dry.disconnect(); wet.disconnect(); } catch { /* already gone */ }
    };
    if (typeof setTimeout === 'function' && typeof AudioContext !== 'undefined' && ctx instanceof AudioContext) {
      setTimeout(release, (done - ctx.currentTime) * 1000);
    }
    return true;
  }
}
