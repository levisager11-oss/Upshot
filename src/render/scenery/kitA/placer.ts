/**
 * Placing props in a kit A chunk: keeps the flight corridor clear, keeps things from overlapping,
 * thins them out near region borders, and sets them on the ground.
 */
import type { Rng } from '../../../core/math';
import type { Proto, Vars } from './batch';
import type { ChunkBuilder } from './chunk';
import type { Sample } from './field';
import { sstep } from './noise';

export class Placer {
  private spots: number[] = [];
  private s: Sample = { h: 0, wet: 0 };
  readonly rng: Rng;
  constructor(readonly cb: ChunkBuilder) {
    this.rng = cb.spec.rng;
  }

  get x0(): number {
    return this.cb.spec.x0;
  }
  get x1(): number {
    return this.cb.spec.x1;
  }

  sample(x: number, z: number): Sample {
    return this.cb.field.sample(x, z, this.s);
  }

  /** Ground height (never below the water). */
  y(x: number, z: number): number {
    return Math.max(0, this.sample(x, z).h);
  }

  /** 0.25..1: how many props to keep at x (fewer within 120 m of a region border). */
  keep(x: number): number {
    const span = this.cb.spec.world.regionAt(x);
    const d = Math.min(x - span.start, span.end - x);
    return 0.25 + 0.75 * sstep(0, 120, d);
  }

  /** Is (x, z) free for something of radius r and height h, on dry land (or water if `wet`)? */
  ok(x: number, z: number, r: number, h: number, opts: { wet?: boolean; minH?: number; maxSlope?: number } = {}): boolean {
    if (x < this.x0 || x >= this.x1) return false;
    const az = Math.abs(z);
    if (az - r < 14 && h > 0.5) return false;
    if (z > 14 && h >= 6) return false;
    const s = this.sample(x, z);
    if (opts.wet) {
      if (s.h > (opts.minH ?? -1.0)) return false;
    } else {
      if (s.h < (opts.minH ?? 0.4) || s.wet > 0.2) return false;
      if (opts.maxSlope !== undefined) {
        const dx = this.sample(x + r, z).h - this.sample(x - r, z).h;
        const dz = this.sample(x, z + r).h - this.sample(x, z - r).h;
        if (Math.hypot(dx, dz) / (2 * r) > opts.maxSlope) return false;
      }
    }
    for (let i = 0; i < this.spots.length; i += 3) {
      const dx = x - this.spots[i]!;
      const dz = z - this.spots[i + 1]!;
      const rr = r + this.spots[i + 2]!;
      if (dx * dx + dz * dz < rr * rr) return false;
    }
    return true;
  }

  take(x: number, z: number, r: number): void {
    this.spots.push(x, z, r);
  }

  /** Puts a proto on the ground at (x, z) if there is room. Returns whether it did. */
  put(proto: Proto, x: number, z: number, opts: { r: number; h: number; rotY?: number; scale?: number | readonly [number, number, number]; vars?: Vars; shadow?: number; wet?: boolean; sink?: number; minH?: number; maxSlope?: number; force?: boolean; shade?: number; y?: number }): boolean {
    if (!opts.force && !this.ok(x, z, opts.r, opts.h, opts)) return false;
    const y = opts.y ?? (opts.wet ? 0 : this.lowest(x, z, opts.r * 0.6)) - (opts.sink ?? 0);
    this.cb.props.add(proto, [x, y, z], opts.rotY ?? 0, opts.scale ?? 1, { vars: opts.vars, shade: opts.shade });
    this.take(x, z, opts.r);
    if (opts.shadow) this.cb.shadow(x + opts.shadow * 0.25, z - opts.shadow * 0.15, opts.shadow * 1.15, opts.shadow);
    return true;
  }

  /** Lowest ground under a footprint (so nothing floats on a slope). */
  lowest(x: number, z: number, r: number): number {
    if (r < 0.8) return this.y(x, z);
    return Math.min(this.y(x, z), this.y(x - r, z), this.y(x + r, z), this.y(x, z - r), this.y(x, z + r));
  }

  /** Tries up to `tries` random spots in a box; calls fn until it returns true `count` times. */
  scatter(count: number, xr: readonly [number, number], zr: readonly [number, number], fn: (x: number, z: number) => boolean, tries = 4): number {
    let done = 0;
    for (let i = 0; i < count * tries && done < count; i++) {
      const x = this.rng.range(xr[0], xr[1]);
      const z = this.rng.range(zr[0], zr[1]);
      if (this.rng.next() > this.keep(x)) continue;
      if (fn(x, z)) done++;
    }
    return done;
  }
}
