/**
 * Upshot's sound: synthesised effects driven by game events, the engine and wind following the
 * flight, and the music player. createAudio keeps the contract in src/core/contracts.ts.
 *
 * Browsers allow sound only after a user gesture, so the AudioContext is created (or resumed) on
 * the first pointerdown, touchend or keydown. Everything here survives a missing Web Audio.
 */
import type { AudioDirector, AudioFrame, Bus, SaveStore } from '../core/contracts';
import type { Phase } from '../core/types';
import { LiveLayer, type LiveInput } from './live';
import { MusicPlayer } from './music';
import { SfxPlayer } from './player';
import { createMixer, type Mixer } from './synth';

/** Music files, served from public/music/. */
export const MUSIC_TRACKS = ['menu', 'meadows', 'coast', 'desert', 'mountains', 'city', 'spaceport', 'orbit'] as const;

/**
 * How the loop works: a pass plays the whole file from 0; the next pass starts at the file's
 * (length − overlap) point, and for `overlap` seconds the end of one pass fades out while the start
 * of the next fades in (equal power). So the loop length is (file length − overlap): cut each file
 * so that is a whole number of bars and its last `overlap` seconds continue the music naturally.
 * Default overlap: 3 s (LOOP_OVERLAP); a track that needs another overlap gets it here, in seconds.
 */
export const MUSIC_LOOP_OVERLAP: Partial<Record<(typeof MUSIC_TRACKS)[number], number>> = {};

/**
 * Exact loop length of each track in seconds: bars × 240 / tempo, as cut by tools/music.mjs
 * (keep the two in step). With it the loop lands on the beat on every browser.
 */
export const MUSIC_LOOP_SECONDS: Partial<Record<(typeof MUSIC_TRACKS)[number], number>> = {
  menu: (36 * 240) / 104,
  meadows: (36 * 240) / 114,
  coast: (36 * 240) / 108,
  desert: (36 * 240) / 100,
  mountains: (32 * 240) / 96,
  city: (36 * 240) / 108,
  spaceport: (36 * 240) / 120,
  orbit: (32 * 240) / 100,
};

/** 2.0: high up on a flight through the Sky Gate the orbit track plays (from this height, m). */
const ORBIT_MUSIC_FROM = 1300;

/** How loud the music sits under the effects (at full slider). */
const MUSIC_LEVEL = 0.5;
const SFX_LEVEL = 1;
/** Level of everything while paused. */
const DUCK = 0.25;

/** Slider 0..1 → gain: a gentle curve so the low half of the slider is usable. */
export function volumeCurve(v: number): number {
  const x = v > 0 ? (v < 1 ? v : 1) : 0;
  return x * x;
}

type Ctor = new (opts?: AudioContextOptions) => AudioContext;

function contextClass(): Ctor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { AudioContext?: Ctor; webkitAudioContext?: Ctor };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

const MENU_PHASES: Partial<Record<Phase, true>> = { boot: true, menu: true, shop: true };

interface Engine {
  ctx: AudioContext;
  mixer: Mixer;
  sfx: SfxPlayer;
  music: MusicPlayer;
  live: LiveLayer | null;
  /** Context time since the live layer had nothing to play. */
  quietSince: number;
}

export function createAudio(deps: { bus: Bus; store: SaveStore }): AudioDirector {
  const { bus, store } = deps;
  const Ctx = contextClass();
  let e: Engine | null = null;
  let failed = false;
  let unlocked = false;
  let hidden = typeof document !== 'undefined' && document.hidden;
  let paused = false;
  /** Master silenced because the tab was hidden. */
  let muted = false;
  let musicVol = 0;
  let sfxVol = 0;
  // Coin melody state.
  let coinStep = 0;
  let lastCoin = -10;
  const live: LiveInput = { engine: 0, power: 1, speed: 0, y: 0 };
  const base = (import.meta.env?.BASE_URL as string | undefined) ?? './';

  const readVolumes = (): void => {
    const s = store.get().settings;
    musicVol = volumeCurve(s.music);
    sfxVol = volumeCurve(s.sfx);
  };
  readVolumes();

  const applyVolumes = (immediate: boolean): void => {
    if (!e) return;
    const t = e.ctx.currentTime;
    const m = e.mixer;
    if (immediate) {
      m.music.gain.value = musicVol * MUSIC_LEVEL;
      m.sfx.gain.value = sfxVol * SFX_LEVEL;
    } else {
      m.music.gain.setTargetAtTime(musicVol * MUSIC_LEVEL, t, 0.03);
      m.sfx.gain.setTargetAtTime(sfxVol * SFX_LEVEL, t, 0.03);
    }
    e.music.setEnabled(musicVol > 0);
  };

  const build = (): void => {
    if (e || failed || !Ctx) return;
    try {
      const ctx = new Ctx({ latencyHint: 'interactive' });
      const mixer = createMixer(ctx, ctx.destination);
      mixer.duck.gain.value = paused ? DUCK : 1;
      e = {
        ctx,
        mixer,
        sfx: new SfxPlayer(ctx, mixer),
        music: new MusicPlayer({ ctx, dest: mixer.music, url: (name) => `${base}music/${name}.mp3`, overlap: (name) => MUSIC_LOOP_OVERLAP[name as (typeof MUSIC_TRACKS)[number]], period: (name) => MUSIC_LOOP_SECONDS[name as (typeof MUSIC_TRACKS)[number]] }),
        live: null,
        quietSince: 0,
      };
      applyVolumes(true);
    } catch {
      failed = true;
      e = null;
    }
  };

  const resume = (): void => {
    if (!e || hidden) return;
    const ctx = e.ctx;
    const state = ctx.state as AudioContextState | 'interrupted';
    if (state !== 'running') {
      try {
        const p = ctx.resume();
        if (p && typeof p.catch === 'function') p.catch(() => { /* try again on the next gesture */ });
      } catch { /* ignore */ }
    }
    if (muted) {
      muted = false;
      const t = ctx.currentTime;
      e.mixer.master.gain.cancelScheduledValues(t);
      e.mixer.master.gain.setTargetAtTime(1, t, 0.05);
    }
  };

  const gesture = (): void => {
    if (hidden) return;
    if (!e) build();
    if (!e) return;
    resume();
    if (!unlocked) {
      // iOS: a silent buffer played inside the gesture unlocks output.
      unlocked = true;
      try {
        const src = e.ctx.createBufferSource();
        src.buffer = e.ctx.createBuffer(1, 1, e.ctx.sampleRate);
        src.connect(e.ctx.destination);
        src.start(0);
      } catch { /* ignore */ }
    }
  };

  const onVisibility = (): void => {
    hidden = document.hidden;
    if (!e) return;
    const ctx = e.ctx;
    if (hidden) {
      muted = true;
      const t = ctx.currentTime;
      e.mixer.master.gain.cancelScheduledValues(t);
      e.mixer.master.gain.setTargetAtTime(0, t, 0.015);
      setTimeout(() => {
        if (e && hidden) {
          try {
            const p = e.ctx.suspend();
            if (p && typeof p.catch === 'function') p.catch(() => { /* ignore */ });
          } catch { /* ignore */ }
        }
      }, 120);
    } else {
      // Works where the browser allows it; otherwise the next tap resumes.
      resume();
    }
  };

  if (typeof window !== 'undefined' && Ctx) {
    const opts: AddEventListenerOptions = { capture: true, passive: true };
    window.addEventListener('pointerdown', gesture, opts);
    window.addEventListener('touchend', gesture, opts);
    window.addEventListener('keydown', gesture, opts);
    window.addEventListener('click', gesture, opts);
    document.addEventListener('visibilitychange', onVisibility);
  }

  /** Plays an effect if sound is on and running. */
  const play = (name: Parameters<SfxPlayer['play']>[0], a = 0, b = 0): void => {
    if (!e || hidden || sfxVol <= 0 || e.ctx.state !== 'running') return;
    e.sfx.play(name, a, b);
  };

  bus.on('save', () => {
    const m = musicVol;
    const s = sfxVol;
    readVolumes();
    if (m !== musicVol || s !== sfxVol) applyVolumes(false);
  });
  bus.on('pause', (ev) => {
    paused = ev.paused;
    if (!e) return;
    const t = e.ctx.currentTime;
    e.mixer.duck.gain.setTargetAtTime(paused ? DUCK : 1, t, 0.06);
  });

  // Launch
  bus.on('launch:tap', (ev) => {
    play('tap', ev.bar === 'angle' ? 1 : 0);
    if (ev.perfect) play('perfect');
  });
  bus.on('launch:fire', (ev) => play('fire', ev.power));
  bus.on('fuel:empty', () => play('cough'));

  // Pickups
  bus.on('pickup', (ev) => {
    if (!e) return;
    if (ev.kind === 'coin') {
      const t = e.ctx.currentTime;
      if (t - lastCoin > 0.7) coinStep = 0;
      lastCoin = t;
      if (!e || hidden || sfxVol <= 0 || e.ctx.state !== 'running') return;
      // The melody only moves on when a note was actually played.
      if (e.sfx.play(ev.coins > 1 ? 'bigCoin' : 'coin', coinStep)) coinStep++;
    } else if (ev.kind === 'fuel') play('fuel');
    else play('ring', ev.chain);
  });
  bus.on('chain:end', (ev) => play('chainEnd', ev.length));

  // Ground
  bus.on('skip', (ev) => play(ev.surface === 'water' ? 'skipWater' : 'skipLand', ev.speed));
  bus.on('touch', (ev) => play(ev.surface === 'water' ? 'touchWater' : 'touch', ev.speed));
  bus.on('tumble', (ev) => play('tumble', ev.speed, ev.surface === 'water' ? 1 : 0));

  // Moments
  bus.on('region', (ev) => play('region', ev.first ? 1 : 0));
  bus.on('record', () => play('record'));
  const LAYER_RANK = { low: 0, mid: 1, high: 2 } as const;
  bus.on('layer', (ev) => play('layer', LAYER_RANK[ev.to] > LAYER_RANK[ev.from] ? 1 : 0));
  bus.on('docked', () => play('docked'));
  bus.on('achievement', () => play('achievement'));
  bus.on('flight:end', (ev) => {
    // Docking has its own fanfare.
    if (ev.summary.endReason !== 'docked') play('end', ev.newBest ? 1 : 0);
  });

  // UI
  bus.on('ui:click', (ev) => play(ev.kind === 'confirm' ? 'clickConfirm' : ev.kind === 'back' ? 'clickBack' : ev.kind === 'deny' ? 'clickDeny' : 'clickTap'));
  bus.on('ui:count', (ev) => play('count', ev.step));
  bus.on('purchase', () => play('purchase'));
  bus.on('body:select', () => play('clunk'));
  bus.on('dock:caught', () => play('clunk'));
  bus.on('gate', () => play('gate'));
  bus.on('rock', (ev) => play('rock', ev.shield ? 1 : 0));
  bus.on('satellite', (ev) => play('satellite', ev.n));
  bus.on('station', (ev) => play(ev.first ? 'docked' : 'pitstop'));
  bus.on('chute', () => play('chute'));
  bus.on('part:drop', () => play('drop'));
  bus.on('mission', () => play('mission'));

  const director: AudioDirector & { readonly debug: unknown } = {
    update(frame: AudioFrame): void {
      const en = e;
      if (!en) return;
      const ctx = en.ctx;
      const music = en.music;
      const aloft = !!frame.flight?.orbit && frame.flight.y > ORBIT_MUSIC_FROM;
      music.want(MENU_PHASES[frame.phase] ? 'menu' : aloft ? 'orbit' : frame.region.id);
      if (hidden || ctx.state !== 'running') return;
      const t = ctx.currentTime;
      music.update(t);

      // Engine and wind.
      const f = frame.flight;
      const flying = !!f && frame.phase === 'flight' && !frame.paused && !f.ended && sfxVol > 0;
      if (flying && f) {
        live.engine = f.boosting ? f.enginePower : 0;
        live.power = f.enginePower;
        live.speed = f.speed;
        live.y = f.y;
      } else {
        live.engine = 0;
        live.speed = 0;
      }
      if (!en.live) {
        if (!flying) return;
        en.live = new LiveLayer(ctx, en.mixer.sfx, en.mixer.noise);
      }
      en.live.set(live, t);
      if (en.live.silent()) {
        if (en.quietSince === 0) en.quietSince = t;
        else if (t - en.quietSince > 2) {
          // Nothing to hear for a while: free the nodes until the next flight.
          en.live.dispose();
          en.live = null;
          en.quietSince = 0;
        }
      } else en.quietSince = 0;
    },
    /** For checks in the browser. */
    get debug() {
      return e ? { ctx: e.ctx, sfx: e.sfx, music: e.music, live: e.live, mixer: e.mixer } : null;
    },
  };
  if (typeof window !== 'undefined') (window as unknown as { __upshotAudio: unknown }).__upshotAudio = director;
  return director;
}
