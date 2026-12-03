/**
 * The music player. Tracks are MP3 loops at `music/<name>.mp3`, loaded only when needed (fetch +
 * decodeAudioData), at most three kept decoded. A change of track cross-fades over ~2 s; each
 * track loops with a ~3 s overlap cross-fade between its end and its start, so the loop point
 * cannot be heard.
 *
 * A missing or broken file fails silently (the game just stays without music) and is tried again
 * later, waiting longer each time.
 */

export const TRACK_FADE = 2;
export const LOOP_OVERLAP = 3;
const MAX_DECODED = 3;
/** Schedule the next loop pass this long before it starts (s). */
const LOOKAHEAD = 1.5;
const RETRY_FIRST = 20_000;
/** After this many failed tries a track is given up for the session (each try of a missing file
 * makes the browser log a failed request, which we keep rare). */
const MAX_TRIES = 4;

/** Equal-power fade curves for the loop overlap (made once). */
const CURVE_N = 64;
const FADE_IN = new Float32Array(CURVE_N);
const FADE_OUT = new Float32Array(CURVE_N);
for (let i = 0; i < CURVE_N; i++) {
  const x = i / (CURVE_N - 1);
  FADE_IN[i] = Math.sin((x * Math.PI) / 2);
  FADE_OUT[i] = Math.cos((x * Math.PI) / 2);
}
/** Points of an equal-power fade, drawn with linear ramps (cancellable, unlike curves). */
const STEPS = [0, 0.383, 0.707, 0.924, 1];

interface Pass {
  src: AudioBufferSourceNode;
  gain: GainNode;
  end: number;
}

interface Playing {
  name: string;
  buffer: AudioBuffer;
  gain: GainNode;
  passes: Pass[];
  /** When the next pass starts. */
  nextAt: number;
  /** Set once fading out: when it is silent. */
  doneAt: number;
}

export interface MusicDeps {
  ctx: BaseAudioContext;
  dest: AudioNode;
  /** Address of a track. */
  url: (name: string) => string;
  /** Wall clock in ms (for retries). */
  now?: () => number;
  fetch?: typeof fetch;
  /** Loop overlap of a track in seconds (default LOOP_OVERLAP). */
  overlap?: (name: string) => number | undefined;
  /**
   * Exact loop length of a track in seconds (a whole number of bars). When given, the next pass
   * starts exactly this long after the current one, whatever padding the MP3 decoder leaves at
   * the file's ends; the rest of the file is the overlap.
   */
  period?: (name: string) => number | undefined;
}

function decode(ctx: BaseAudioContext, data: ArrayBuffer): Promise<AudioBuffer> {
  return new Promise((resolve, reject) => {
    try {
      // Old Safari only knows the callback form; new browsers return a promise as well.
      const p = ctx.decodeAudioData(data, resolve, reject) as Promise<AudioBuffer> | undefined;
      if (p && typeof p.catch === 'function') p.catch(reject);
    } catch (e) {
      reject(e);
    }
  });
}

export class MusicPlayer {
  private readonly cache = new Map<string, AudioBuffer>();
  /** Names in order of last use, oldest first. */
  private readonly used: string[] = [];
  private readonly loading = new Set<string>();
  private readonly retryAt = new Map<string, number>();
  private readonly tries = new Map<string, number>();
  private current: Playing | null = null;
  private readonly fading: Playing[] = [];
  private wanted: string | null = null;
  private enabled = true;
  private readonly now: () => number;
  private readonly fetchFn: typeof fetch | null;

  constructor(private readonly deps: MusicDeps) {
    this.now = deps.now ?? (() => Date.now());
    const f = deps.fetch ?? (typeof fetch === 'function' ? fetch : null);
    this.fetchFn = f ? f.bind(globalThis) : null;
  }

  /** The track that should play (null = none). Cheap to call every frame. */
  want(name: string | null): void {
    this.wanted = name;
  }

  /** Music volume 0 = off: everything stops and nothing is fetched. */
  setEnabled(on: boolean): void {
    if (on === this.enabled) return;
    this.enabled = on;
    if (!on) this.fadeOutCurrent(this.deps.ctx.currentTime, 0.3);
  }

  /** What is playing (for tests). */
  get playing(): string | null {
    return this.current ? this.current.name : null;
  }

  get decoded(): number {
    return this.cache.size;
  }

  /** Call every frame (or often). `t` = context time. */
  update(t = this.deps.ctx.currentTime): void {
    const want = this.enabled ? this.wanted : null;
    const cur = this.current;
    if ((cur ? cur.name : null) !== want) {
      if (want === null) {
        this.fadeOutCurrent(t, TRACK_FADE);
      } else {
        const buf = this.cache.get(want);
        if (buf) {
          this.fadeOutCurrent(t, TRACK_FADE);
          this.start(want, buf, t);
        } else if (!this.loading.has(want)) {
          const retry = this.retryAt.get(want);
          if (retry === undefined || this.now() >= retry) this.load(want);
          else this.fadeOutCurrent(t, TRACK_FADE); // known missing: fall silent
        }
      }
    }
    const c = this.current;
    if (c && t >= c.nextAt - LOOKAHEAD) this.schedulePass(c, Math.max(c.nextAt, t + 0.02), false);
    if (c && c.passes.length > 2) this.prune(c, t);
    for (let i = this.fading.length - 1; i >= 0; i--) {
      const f = this.fading[i];
      if (t >= f.doneAt) {
        this.stopAll(f);
        this.fading.splice(i, 1);
      }
    }
  }

  private start(name: string, buffer: AudioBuffer, t: number): void {
    const ctx = this.deps.ctx;
    const gain = ctx.createGain();
    gain.connect(this.deps.dest);
    const at = t + 0.02;
    gain.gain.setValueAtTime(0, at);
    for (let i = 1; i < STEPS.length; i++) gain.gain.linearRampToValueAtTime(STEPS[i], at + (TRACK_FADE * i) / (STEPS.length - 1));
    const p: Playing = { name, buffer, gain, passes: [], nextAt: at, doneAt: 0 };
    this.current = p;
    this.touch(name);
    this.schedulePass(p, at, true);
  }

  /** One pass through the track, starting at `when`, overlapping the next by LOOP_OVERLAP. */
  private schedulePass(p: Playing, when: number, first: boolean): void {
    const ctx = this.deps.ctx;
    const d = p.buffer.duration;
    const period = this.deps.period?.(p.name);
    const o = period !== undefined && d - period >= 0.5 && d - period <= d / 2 ? d - period : Math.min(this.deps.overlap?.(p.name) ?? LOOP_OVERLAP, d / 4);
    const src = ctx.createBufferSource();
    src.buffer = p.buffer;
    const g = ctx.createGain();
    src.connect(g);
    g.connect(p.gain);
    if (first) g.gain.setValueAtTime(1, when);
    else g.gain.setValueCurveAtTime(FADE_IN, when, o);
    g.gain.setValueCurveAtTime(FADE_OUT, when + d - o, o);
    src.start(when);
    src.stop(when + d + 0.05);
    const pass: Pass = { src, gain: g, end: when + d + 0.05 };
    src.onended = () => {
      try { g.disconnect(); } catch { /* fine */ }
    };
    p.passes.push(pass);
    p.nextAt = when + d - o;
  }

  private prune(p: Playing, t: number): void {
    for (let i = p.passes.length - 1; i >= 0; i--) if (p.passes[i].end < t) p.passes.splice(i, 1);
  }

  private fadeOutCurrent(t: number, len: number): void {
    const p = this.current;
    if (!p) return;
    this.current = null;
    const g = p.gain.gain;
    const v = g.value;
    g.cancelScheduledValues(t);
    g.setValueAtTime(v, t);
    for (let i = 1; i < STEPS.length; i++) g.linearRampToValueAtTime(v * STEPS[STEPS.length - 1 - i], t + (len * i) / (STEPS.length - 1));
    p.doneAt = t + len + 0.05;
    this.fading.push(p);
  }

  private stopAll(p: Playing): void {
    for (const pass of p.passes) {
      try { pass.src.stop(); } catch { /* already stopped */ }
      try { pass.gain.disconnect(); } catch { /* fine */ }
    }
    p.passes.length = 0;
    try { p.gain.disconnect(); } catch { /* fine */ }
  }

  private touch(name: string): void {
    const i = this.used.indexOf(name);
    if (i >= 0) this.used.splice(i, 1);
    this.used.push(name);
  }

  private remember(name: string, buf: AudioBuffer): void {
    this.cache.set(name, buf);
    this.touch(name);
    // Keep at most MAX_DECODED, never dropping one that is still sounding.
    for (let i = 0; this.cache.size > MAX_DECODED && i < this.used.length; ) {
      const n = this.used[i];
      const busy = (this.current && this.current.name === n) || this.fading.some((f) => f.name === n) || n === this.wanted;
      if (busy) { i++; continue; }
      this.cache.delete(n);
      this.used.splice(i, 1);
    }
  }

  private load(name: string): void {
    const f = this.fetchFn;
    if (!f) return;
    this.loading.add(name);
    const fail = (): void => {
      const n = (this.tries.get(name) ?? 0) + 1;
      this.tries.set(name, n);
      // 20 s, 40 s, 80 s, then not again until the page is loaded anew.
      this.retryAt.set(name, n >= MAX_TRIES ? Infinity : this.now() + RETRY_FIRST * 2 ** (n - 1));
    };
    f(this.deps.url(name))
      .then((res) => {
        const type = res.headers.get('content-type') ?? '';
        // A missing file may come back as the site's HTML page.
        if (!res.ok || type.startsWith('text/')) throw new Error('missing');
        return res.arrayBuffer();
      })
      .then((data) => decode(this.deps.ctx, data))
      .then((buf) => {
        this.retryAt.delete(name);
        this.tries.delete(name);
        this.remember(name, buf);
      })
      .catch(fail)
      .finally(() => this.loading.delete(name));
  }
}
