/**
 * The ground the rocket can touch: gentle rolling land, water at sea level (exactly 0), flat pads
 * around the catapult and the dock in every lap. Pure and deterministic: no randomness besides
 * hash2 / noise1, so every device sees the same ground.
 */
import type { Terrain } from '../core/contracts';
import { clamp, hash2, lerp, noise1, smoothstep } from '../core/math';
import type { RegionSpan, SurfaceKind } from '../core/types';
import {
  BEACH_HEIGHT,
  BEACH_LENGTH,
  BEYOND_BASE_SHIFT,
  BEYOND_ROLL_SCALE,
  BORDER_BLEND,
  LAND_MAX,
  LAND_MIN,
  LAP_LENGTH,
  PAD_AFTER,
  PAD_BEFORE,
  PAD_EASE,
  PAD_HEIGHT,
  REGION_TERRAIN,
  SHORE_LENGTH,
} from '../data/regions';

/** What the terrain needs to know about the order of the regions (world.ts provides it). */
export interface Layout {
  /** The span at x (x < 0 belongs to the first one). Must not allocate. */
  spanAt(x: number): RegionSpan;
  /** The span right before / after this one, or null before the very first. */
  before(span: RegionSpan): RegionSpan | null;
  after(span: RegionSpan): RegionSpan;
}

/** 0..1 from a hash, for per-lap variations. */
const unit = (a: number, b: number): number => hash2(a, b) / 4294967295;

/** The land of one region span at x, before borders, pads and water are applied. */
function landOf(span: RegionSpan, x: number): number {
  const t = REGION_TERRAIN[span.id];
  let scale = 1;
  let base = t.base;
  if (span.lap > 0) {
    scale = lerp(BEYOND_ROLL_SCALE[0], BEYOND_ROLL_SCALE[1], unit(span.lap, span.index * 31 + 5));
    base += (unit(span.lap, span.index * 31 + 9) * 2 - 1) * BEYOND_BASE_SHIFT;
  }
  let h = 0;
  for (let k = 0; k < t.rolls.length; k++) {
    const roll = t.rolls[k]!;
    // Seed per region, roll and lap: Beyond laps roll differently from the route.
    let n = noise1(x / roll.wavelength, hash2(span.index * 13 + k, span.lap));
    if (t.shape === 'dune') {
      // Soft crests, wide hollows: (n+1)²/2 − 1 stays in -1..1.
      n = 0.5 * (n + 1) * (n + 1) - 1;
    } else if (t.shape === 'terrace') {
      // Flat steps with gentle ramps: three steps across -1..1.
      const v = (n + 1) * 1.5; // 0..3
      const step = Math.floor(v);
      n = (step + smoothstep(0.25, 0.75, v - step)) / 1.5 - 1;
    }
    h += n * roll.amp * scale;
  }
  return clamp(base + h, LAND_MIN, LAND_MAX);
}

export interface TerrainImpl extends Terrain {
  /** The region's land at x with borders and pads, ignoring water (for scenery that wants it). */
  landHeight(x: number): number;
  /** Metres to the nearest water (0 on water, Infinity when there is none nearby). */
  waterDistance(x: number): number;
}

export function createTerrain(layout: Layout): TerrainImpl {
  const SHORE = BEACH_LENGTH + SHORE_LENGTH;

  const landHeight = (x: number): number => {
    const span = layout.spanAt(x);
    let h = landOf(span, x);
    // Blend into the neighbours across the borders.
    if (x - span.start < BORDER_BLEND) {
      const prev = layout.before(span);
      if (prev) h = lerp(landOf(prev, x), h, smoothstep(-BORDER_BLEND, BORDER_BLEND, x - span.start));
    } else if (span.end - x < BORDER_BLEND) {
      const next = layout.after(span);
      h = lerp(h, landOf(next, x), smoothstep(-BORDER_BLEND, BORDER_BLEND, x - span.end));
    }
    // Flat pads at every lap start (catapult at 0, the dock at 10 km, and so on).
    const pad = Math.max(0, Math.round(x / LAP_LENGTH) * LAP_LENGTH);
    const dx = x - pad;
    let flat: number;
    if (dx < -PAD_BEFORE) flat = smoothstep(-PAD_BEFORE - PAD_EASE, -PAD_BEFORE, dx);
    else if (dx > PAD_AFTER) flat = 1 - smoothstep(PAD_AFTER, PAD_AFTER + PAD_EASE, dx);
    else flat = 1;
    return flat >= 1 ? PAD_HEIGHT : lerp(h, PAD_HEIGHT, flat);
  };

  /** Distance to the nearest water of the span at x (negative inside water). */
  const waterDistance = (x: number): number => {
    const span = layout.spanAt(x);
    const water = REGION_TERRAIN[span.id].water;
    let best = Infinity;
    for (let i = 0; i < water.length; i++) {
      const w = water[i]!;
      const a = span.start + w.from;
      const b = span.start + w.to;
      if (x >= a && x <= b) return 0;
      const d = x < a ? a - x : x - b;
      if (d < best) best = d;
    }
    return best;
  };

  const groundHeight = (x: number): number => {
    const d = waterDistance(x);
    if (d <= 0) return 0;
    const land = landHeight(x);
    if (d >= SHORE) return land;
    // Beach from the waterline, then the shore rises to the land.
    const beach = BEACH_HEIGHT * smoothstep(0, BEACH_LENGTH, d);
    return lerp(beach, land, smoothstep(BEACH_LENGTH, SHORE, d));
  };

  const surfaceAt = (x: number): SurfaceKind => (waterDistance(x) <= 0 ? 'water' : 'land');

  return { groundHeight, surfaceAt, landHeight, waterDistance };
}
