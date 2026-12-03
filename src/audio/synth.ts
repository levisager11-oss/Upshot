/**
 * A tiny synth toolkit for Upshot's sound effects. Everything plays into any BaseAudioContext
 * (a live AudioContext or an OfflineAudioContext for measuring), through an `Out`: a dry input,
 * a reverb send and a shared noise buffer.
 *
 * All effects are tuned to D major pentatonic (D E F# A B), so pickups strung together make a
 * melody and nothing clashes with anything else.
 */

export interface Out {
  ctx: BaseAudioContext;
  /** Where the effect's dry sound goes. */
  dry: AudioNode;
  /** The reverb send. */
  wet: AudioNode;
  /** White noise, about 3 s, mono. */
  noise: AudioBuffer;
}

/* ───────────── Pitch ───────────── */

const PENTA = [0, 2, 4, 7, 9];
/** MIDI note of D4. */
const ROOT = 62;

export function mtof(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/** Degree of D major pentatonic from D4 upward (0 = D4, 5 = D5, 10 = D6, 15 = D7). Negative goes down. */
export function deg(d: number): number {
  const oct = Math.floor(d / 5);
  const i = d - oct * 5;
  return mtof(ROOT + oct * 12 + PENTA[i]);
}

/** A note of the full D major scale from D4 (0 = D4, 2 = F#4, 4 = A4, 7 = D5 …), for chords. */
const MAJOR = [0, 2, 4, 5, 7, 9, 11];
export function majorNote(d: number): number {
  const oct = Math.floor(d / 7);
  const i = d - oct * 7;
  return mtof(ROOT + oct * 12 + MAJOR[i]);
}

/* ───────────── Shared resources ───────────── */

export function makeNoise(ctx: BaseAudioContext, seconds = 3, seed = 12345): AudioBuffer {
  const len = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let s = seed >>> 0;
  for (let i = 0; i < len; i++) {
    s = (s * 1664525 + 1013904223) >>> 0;
    d[i] = (s / 4294967296) * 2 - 1;
  }
  return buf;
}

const waves = new WeakMap<BaseAudioContext, Map<string, PeriodicWave>>();

/** Soft, toy-like timbres as periodic waves (cached per context). */
function wave(ctx: BaseAudioContext, name: 'bell' | 'reed' | 'warm'): PeriodicWave | null {
  let map = waves.get(ctx);
  if (!map) waves.set(ctx, (map = new Map()));
  let w = map.get(name);
  if (w) return w;
  if (typeof ctx.createPeriodicWave !== 'function') return null;
  // Harmonic amplitudes (index 1 = fundamental).
  const amps =
    name === 'bell' ? [0, 1, 0.32, 0.12, 0.05, 0.02] :
    name === 'reed' ? [0, 1, 0.55, 0.38, 0.22, 0.14, 0.08, 0.05, 0.03] :
    [0, 1, 0.3, 0.14, 0.06, 0.03];
  const real = new Float32Array(amps.length);
  const imag = new Float32Array(amps);
  w = ctx.createPeriodicWave(real, imag);
  map.set(name, w);
  return w;
}

/* ───────────── Envelopes ───────────── */

/**
 * Attack, optional hold, then an exponential decay into true silence. Returns the end time.
 */
export function envelope(p: AudioParam, t: number, peak: number, attack: number, decay: number, hold = 0): number {
  const a = Math.max(0.001, attack);
  p.setValueAtTime(0, t);
  p.linearRampToValueAtTime(peak, t + a);
  if (hold > 0) p.setValueAtTime(peak, t + a + hold);
  const end = t + a + hold + Math.max(0.01, decay);
  p.exponentialRampToValueAtTime(Math.max(1e-4, peak * 0.0008), end);
  p.linearRampToValueAtTime(0, end + 0.015);
  return end + 0.02;
}

/* ───────────── Voices ───────────── */

export type Shape = OscillatorType | 'bell' | 'reed' | 'warm';

export interface ToneOpts {
  freq: number;
  /** Pitch to glide to (exponential) over `glide` seconds. */
  to?: number;
  glide?: number;
  shape?: Shape;
  gain: number;
  attack?: number;
  decay: number;
  hold?: number;
  /** Reverb send share 0..1. */
  wet?: number;
  /** -1..1 */
  pan?: number;
  /** Vibrato: depth in cents and rate in Hz. */
  vib?: number;
  vibRate?: number;
  /** Low-pass cutoff (Hz) for soft tones. */
  lp?: number;
  detune?: number;
}

function route(o: Out, node: AudioNode, wet: number, pan: number): void {
  const ctx = o.ctx;
  let src: AudioNode = node;
  if (pan !== 0 && typeof ctx.createStereoPanner === 'function') {
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    node.connect(p);
    src = p;
  }
  src.connect(o.dry);
  if (wet > 0) {
    const w = ctx.createGain();
    w.gain.value = wet;
    src.connect(w);
    w.connect(o.wet);
  }
}

/** One pitched note. Returns when it has ended. */
export function tone(o: Out, t: number, opt: ToneOpts): number {
  const ctx = o.ctx;
  const osc = ctx.createOscillator();
  const shape = opt.shape ?? 'sine';
  if (shape === 'bell' || shape === 'reed' || shape === 'warm') {
    const w = wave(ctx, shape);
    if (w) osc.setPeriodicWave(w);
    else osc.type = 'triangle';
  } else osc.type = shape;
  osc.frequency.setValueAtTime(opt.freq, t);
  if (opt.to && opt.glide) osc.frequency.exponentialRampToValueAtTime(Math.max(1, opt.to), t + opt.glide);
  if (opt.detune) osc.detune.value = opt.detune;
  const g = ctx.createGain();
  const end = envelope(g.gain, t, opt.gain, opt.attack ?? 0.004, opt.decay, opt.hold ?? 0);
  let last: AudioNode = osc;
  if (opt.lp) {
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = opt.lp;
    f.Q.value = 0.5;
    osc.connect(f);
    last = f;
  }
  last.connect(g);
  let lfo: OscillatorNode | null = null;
  if (opt.vib) {
    lfo = ctx.createOscillator();
    lfo.frequency.value = opt.vibRate ?? 6;
    const depth = ctx.createGain();
    depth.gain.value = opt.vib;
    lfo.connect(depth);
    depth.connect(osc.detune);
    lfo.start(t);
    lfo.stop(end);
  }
  route(o, g, opt.wet ?? 0, opt.pan ?? 0);
  osc.start(t);
  osc.stop(end);
  osc.onended = () => g.disconnect();
  return end;
}

export interface NoiseOpts {
  gain: number;
  attack?: number;
  decay: number;
  hold?: number;
  type?: BiquadFilterType;
  freq: number;
  /** Filter sweep target (exponential) over `sweep` seconds. */
  to?: number;
  sweep?: number;
  q?: number;
  wet?: number;
  pan?: number;
}

/** A burst of filtered noise. Returns when it has ended. */
export function noise(o: Out, t: number, opt: NoiseOpts): number {
  const ctx = o.ctx;
  const src = ctx.createBufferSource();
  src.buffer = o.noise;
  const f = ctx.createBiquadFilter();
  f.type = opt.type ?? 'bandpass';
  f.frequency.setValueAtTime(opt.freq, t);
  if (opt.to && opt.sweep) f.frequency.exponentialRampToValueAtTime(opt.to, t + opt.sweep);
  f.Q.value = opt.q ?? 1;
  const g = ctx.createGain();
  const end = envelope(g.gain, t, opt.gain, opt.attack ?? 0.002, opt.decay, opt.hold ?? 0);
  src.connect(f);
  f.connect(g);
  route(o, g, opt.wet ?? 0, opt.pan ?? 0);
  // A different stretch of the noise each time.
  const offset = (t * 7.31) % Math.max(0.01, o.noise.duration - (end - t) - 0.05);
  src.start(t, Math.max(0, offset));
  src.stop(end);
  src.onended = () => g.disconnect();
  return end;
}

/** A few quick high bell notes from the scale: the "sparkle" on good things. */
export function sparkle(o: Out, t: number, gain: number, count = 5, from = 13): number {
  let end = t;
  for (let i = 0; i < count; i++) {
    const d = from + ((i * 3) % 5);
    end = Math.max(end, tone(o, t + i * 0.045, { freq: deg(d), shape: 'sine', gain: gain * (1 - i * 0.08), decay: 0.28, wet: 0.6, pan: ((i % 3) - 1) * 0.4 }));
  }
  return end;
}

/* ───────────── Mixer ───────────── */

export interface Mixer {
  /** Effects go in here (after their volume) … */
  sfx: GainNode;
  /** … and their reverb send here. */
  wet: GainNode;
  /** Music goes in here (after its volume). */
  music: GainNode;
  /** Pause ducking for everything. */
  duck: GainNode;
  /** Final level (silenced when the tab is hidden). */
  master: GainNode;
  noise: AudioBuffer;
}

/** A short, soft room: decaying noise, darker as it fades. */
function makeImpulse(ctx: BaseAudioContext, seconds: number): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  let s = 987654321;
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      s = (s * 1664525 + 1013904223) >>> 0;
      const n = (s / 4294967296) * 2 - 1;
      const x = i / len;
      const k = 0.55 - 0.45 * x; // the tail gets darker
      lp += (n - lp) * k;
      d[i] = lp * Math.pow(1 - x, 2.4) * 0.5;
    }
  }
  return buf;
}

/** A safety curve: straight up to 0.6, then bends smoothly so nothing passes 0.97. */
function softClipCurve(): Float32Array<ArrayBuffer> {
  const n = 2049;
  const c = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    const a = Math.abs(x);
    const y = a < 0.6 ? a : 0.6 + 0.37 * Math.tanh((a - 0.6) / 0.37);
    c[i] = Math.sign(x) * y;
  }
  return c;
}

/**
 * Builds the mix: effects (dry + a short reverb) and music meet at the pause duck, then go through
 * a limiter and a soft safety clip into `destination`.
 */
export function createMixer(ctx: BaseAudioContext, destination: AudioNode): Mixer {
  const sfx = ctx.createGain();
  const music = ctx.createGain();
  const wet = ctx.createGain();
  const duck = ctx.createGain();
  const master = ctx.createGain();

  const verb = ctx.createConvolver();
  verb.buffer = makeImpulse(ctx, 0.9);
  const verbOut = ctx.createGain();
  verbOut.gain.value = 0.5;
  wet.connect(verb);
  verb.connect(verbOut);
  verbOut.connect(sfx);

  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14;
  comp.knee.value = 8;
  comp.ratio.value = 12;
  comp.attack.value = 0.003;
  comp.release.value = 0.2;
  const clip = ctx.createWaveShaper();
  clip.curve = softClipCurve();

  sfx.connect(duck);
  music.connect(duck);
  duck.connect(comp);
  comp.connect(clip);
  clip.connect(master);
  master.connect(destination);
  return { sfx, wet, music, duck, master, noise: makeNoise(ctx) };
}
