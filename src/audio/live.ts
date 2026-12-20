/**
 * The continuous sounds of a flight: the engine roar and the wind. Built into any
 * BaseAudioContext; `set()` is called every frame and only moves AudioParams with smooth
 * setTargetAtTime ramps (no clicks, no allocations).
 */

export interface LiveInput {
  /** 0..1 engine drive: 0 when not boosting, else the engine power at this height. */
  engine: number;
  /** 0..1 engine power at this height (for the sputter as it fades in the high layer). */
  power: number;
  /** m/s */
  speed: number;
  /** Height above sea level (m). */
  y: number;
}

const ENGINE_LEVEL = 0.075;
const WIND_LEVEL = 0.1;
/** Smoothing time constant (s) of every ramp. */
const TAU = 0.07;
/** Parameters are touched at most this often (s). */
const STEP = 1 / 30;

function sputterBuffer(ctx: BaseAudioContext): AudioBuffer {
  // Smoothed random steps, ~12 changes a second: an irregular, click-free flutter in -1..1.
  const sec = 2.5;
  const len = Math.floor(ctx.sampleRate * sec);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let s = 424242;
  let target = 0;
  let v = 0;
  const hold = Math.floor(ctx.sampleRate / 12);
  const k = 1 - Math.exp(-1 / (ctx.sampleRate * 0.012));
  for (let i = 0; i < len; i++) {
    if (i % hold === 0) {
      s = (s * 1664525 + 1013904223) >>> 0;
      const r = s / 4294967296;
      target = r < 0.35 ? -1 : r * 2 - 1; // drop-outs are what makes it sputter
    }
    v += (target - v) * k;
    d[i] = v;
  }
  // Make the loop seamless: blend the last 20 ms into the start.
  const fade = Math.floor(ctx.sampleRate * 0.02);
  for (let i = 0; i < fade; i++) {
    const x = i / fade;
    d[len - fade + i] = d[len - fade + i] * (1 - x) + d[i] * x;
  }
  return buf;
}

export class LiveLayer {
  private readonly nodes: AudioNode[] = [];
  private readonly sources: AudioScheduledSourceNode[] = [];
  private readonly engineGain: GainNode;
  private readonly sputter: GainNode;
  private readonly sputterDepth: GainNode;
  private readonly engineLp: BiquadFilterNode;
  private readonly roarBp: BiquadFilterNode;
  private readonly osc1: OscillatorNode;
  private readonly osc2: OscillatorNode;
  private readonly windGain: GainNode;
  private readonly windLp: BiquadFilterNode;
  private readonly windHp: BiquadFilterNode;
  private lastAt = -1;
  private lastEngine = -1;
  private lastWind = -1;
  private lastCut = -1;
  private lastSp = -1;
  /** The levels last asked for (for tests and for deciding when to sleep). */
  engineTarget = 0;
  windTarget = 0;

  constructor(private readonly ctx: BaseAudioContext, dest: AudioNode, noise: AudioBuffer) {
    const keep = <T extends AudioNode>(n: T): T => { this.nodes.push(n); return n; };

    // Engine: two detuned saws and a sub square through a low-pass, plus a band of noise (the roar).
    this.osc1 = keep(ctx.createOscillator());
    this.osc1.type = 'sawtooth';
    this.osc1.frequency.value = 55;
    this.osc2 = keep(ctx.createOscillator());
    this.osc2.type = 'sawtooth';
    this.osc2.frequency.value = 55;
    this.osc2.detune.value = 14;
    const sub = keep(ctx.createOscillator());
    sub.type = 'triangle';
    sub.frequency.value = 36.7; // D1
    const oscMix = keep(ctx.createGain());
    oscMix.gain.value = 0.35;
    const subGain = keep(ctx.createGain());
    subGain.gain.value = 0.5;
    this.engineLp = keep(ctx.createBiquadFilter());
    this.engineLp.type = 'lowpass';
    this.engineLp.frequency.value = 300;
    this.engineLp.Q.value = 0.8;
    const roar = keep(ctx.createBufferSource());
    roar.buffer = noise;
    roar.loop = true;
    this.roarBp = keep(ctx.createBiquadFilter());
    this.roarBp.type = 'bandpass';
    this.roarBp.frequency.value = 500;
    this.roarBp.Q.value = 0.7;
    const roarGain = keep(ctx.createGain());
    roarGain.gain.value = 0.9;
    this.engineGain = keep(ctx.createGain());
    this.engineGain.gain.value = 0;
    this.sputter = keep(ctx.createGain());
    this.sputter.gain.value = 1;
    this.sputterDepth = keep(ctx.createGain());
    this.sputterDepth.gain.value = 0;
    const flutter = keep(ctx.createBufferSource());
    flutter.buffer = sputterBuffer(ctx);
    flutter.loop = true;

    this.osc1.connect(oscMix);
    this.osc2.connect(oscMix);
    oscMix.connect(this.engineLp);
    sub.connect(subGain);
    subGain.connect(this.engineLp);
    roar.connect(this.roarBp);
    this.roarBp.connect(roarGain);
    roarGain.connect(this.engineLp);
    this.engineLp.connect(this.engineGain);
    this.engineGain.connect(this.sputter);
    flutter.connect(this.sputterDepth);
    this.sputterDepth.connect(this.sputter.gain);
    this.sputter.connect(dest);

    // Wind: noise (from another point of the buffer) through a high-pass and a low-pass.
    const air = keep(ctx.createBufferSource());
    air.buffer = noise;
    air.loop = true;
    this.windHp = keep(ctx.createBiquadFilter());
    this.windHp.type = 'highpass';
    this.windHp.frequency.value = 150;
    this.windHp.Q.value = 0.5;
    this.windLp = keep(ctx.createBiquadFilter());
    this.windLp.type = 'lowpass';
    this.windLp.frequency.value = 400;
    this.windLp.Q.value = 1.2;
    this.windGain = keep(ctx.createGain());
    this.windGain.gain.value = 0;
    air.connect(this.windHp);
    this.windHp.connect(this.windLp);
    this.windLp.connect(this.windGain);
    this.windGain.connect(dest);

    const t = ctx.currentTime;
    for (const s of [this.osc1, this.osc2, sub, flutter]) { s.start(t); this.sources.push(s); }
    roar.start(t, 0.3);
    air.start(t, noise.duration * 0.55);
    this.sources.push(roar, air);
  }

  /** Moves everything toward the given flight state, at time `t` (defaults to now). */
  set(s: LiveInput, t = this.ctx.currentTime): void {
    if (t - this.lastAt < STEP) return;
    this.lastAt = t;
    const engine = s.engine > 0 ? s.engine : 0;
    const power = s.power < 0 ? 0 : s.power > 1 ? 1 : s.power;
    const speed = s.speed > 0 && s.speed < 1e4 ? s.speed : 0;
    const y = s.y > 0 && s.y < 1e5 ? s.y : 0;

    // Engine: louder and brighter with drive; sputters as power fades high up.
    const eLevel = engine > 0.001 ? ENGINE_LEVEL * (0.35 + 0.65 * engine) : 0;
    this.engineTarget = eLevel;
    if (Math.abs(eLevel - this.lastEngine) > 0.0005) {
      this.engineGain.gain.setTargetAtTime(eLevel, t, eLevel > this.lastEngine ? 0.04 : 0.09);
      this.lastEngine = eLevel;
    }
    const cut = 240 + 1100 * engine + speed * 1.5;
    if (Math.abs(cut - this.lastCut) > 8) {
      this.engineLp.frequency.setTargetAtTime(cut, t, TAU);
      this.roarBp.frequency.setTargetAtTime(380 + 500 * engine + speed, t, TAU);
      const pitch = 48 + 22 * engine + speed * 0.05;
      this.osc1.frequency.setTargetAtTime(pitch, t, TAU * 2);
      this.osc2.frequency.setTargetAtTime(pitch, t, TAU * 2);
      this.lastCut = cut;
    }
    // Sputter depth 0 at full power, up to 0.45 as power runs out.
    const sp = engine > 0.001 ? 0.45 * (1 - power) : 0;
    if (Math.abs(sp - this.lastSp) > 0.005) {
      this.sputterDepth.gain.setTargetAtTime(sp, t, TAU);
      this.sputter.gain.setTargetAtTime(1 - sp, t, TAU);
      this.lastSp = sp;
    }

    // Wind: silent at rest, a rush at 300 m/s, thinner (less body, quieter) high up.
    const v = speed / 300;
    const thin = y / 1000 > 1 ? 1 : y / 1000;
    // 2.0: past the top of the sky (on the way to space) the air, and so the wind, dies away.
    const vacuum = y > 1000 ? Math.max(0, 1 - (y - 1000) / 600) : 1;
    const w = speed < 1 ? 0 : WIND_LEVEL * Math.pow(v > 1.3 ? 1.3 : v, 1.6) * (1 - 0.45 * thin) * vacuum;
    this.windTarget = w;
    if (Math.abs(w - this.lastWind) > 0.0004) {
      this.windGain.gain.setTargetAtTime(w, t, TAU * 1.5);
      this.windLp.frequency.setTargetAtTime(350 + 2600 * (v > 1.3 ? 1.3 : v) + 800 * thin, t, TAU * 1.5);
      this.windHp.frequency.setTargetAtTime(120 + 700 * thin, t, TAU * 1.5);
      this.lastWind = w;
    }
  }

  /** True when nothing is audible any more. */
  silent(): boolean {
    return this.engineTarget === 0 && this.windTarget === 0;
  }

  dispose(): void {
    for (const s of this.sources) { try { s.stop(); } catch { /* fine */ } }
    for (const n of this.nodes) { try { n.disconnect(); } catch { /* fine */ } }
    this.nodes.length = 0;
    this.sources.length = 0;
  }
}
