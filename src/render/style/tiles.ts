/**
 * What things are made of. Every model carries one number per corner (`surf`): grass, planks,
 * bricks, leaves, snow … The brush strokes for each of them are drawn here, once, on small canvas
 * tiles that repeat without a seam, and end up as the layers of one texture array. The house
 * material (materials.ts) looks up one stroke pattern per pixel, so a painted world costs hardly
 * more than a flat one and works on every quality level.
 *
 * Channels of a tile: red = strokes in the shade colour, green = strokes in the light colour,
 * blue = little accents (flowers, pebbles, rivets), alpha = a soft cloudy noise.
 */
import * as THREE from 'three';
import { createRng, type Rng } from '../../core/math';

export const SURF = {
  plain: 0, grass: 1, crops: 2, wheat: 3, plough: 4, dirt: 5, sand: 6, dune: 7, snow: 8, rock: 9, planks: 10, brick: 11,
  roof: 12, leaf: 13, bark: 14, hay: 15, metal: 16, paint: 17, cloth: 18, fur: 19, road: 20, stone: 21, needles: 22, face: 23,
  /** House walls with rows of windows, some lit (drawn in the shader: materials.ts). Small, large and arched ones; vary from 0.5 up means brick between them. */
  panes: 24, panesBig: 25, arches: 26,
  /** Shines by itself: lamps, signs, headlights. */
  lamp: 27,
} as const;
export type Surf = keyof typeof SURF;
const LAYERS = 24;
const S = 256;

/** How many metres one tile covers (heroes are small and close: theirs are a fifth of it). */
export const TILE_M: readonly number[] = [22, 15, 9, 9, 9, 13, 16, 34, 20, 15, 4.4, 3.4, 3.6, 5.2, 3, 3.4, 5, 5, 3, 2.2, 14, 9, 5, 4, 3.4, 3.4, 3.4, 22];

/** Width and height of one window with the wall round it (m): build houses in multiples of it. */
export const PANE = { panes: [3.6, 4], panesBig: [7.2, 8], arches: [3.6, 4.8] } as const;

type Ctx = CanvasRenderingContext2D;
const DARK = (a: number): string => `rgba(255,0,0,${a})`;
const LIGHT = (a: number): string => `rgba(0,255,0,${a})`;
const EXTRA = (a: number): string => `rgba(0,0,255,${a})`;

/** Draws a thing at (x, y) and again wherever it sticks out of the tile, so the tile repeats. */
function wrapped(g: Ctx, x: number, y: number, r: number, draw: () => void): void {
  for (let i = -1; i <= 1; i++) {
    for (let j = -1; j <= 1; j++) {
      const px = x + i * S;
      const py = y + j * S;
      if (px + r < 0 || px - r > S || py + r < 0 || py - r > S) continue;
      g.save();
      g.translate(px, py);
      draw();
      g.restore();
    }
  }
}

/** A brush stroke: thick in the middle, pointed at both ends. */
function stroke(g: Ctx, x: number, y: number, len: number, angle: number, w: number, bend: number, color: string): void {
  wrapped(g, x, y, len, () => {
    g.rotate(angle);
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(-len / 2, 0);
    g.quadraticCurveTo(0, bend - w, len / 2, 0);
    g.quadraticCurveTo(0, bend + w, -len / 2, 0);
    g.fill();
  });
}

function blob(g: Ctx, x: number, y: number, rx: number, ry: number, angle: number, color: string): void {
  wrapped(g, x, y, Math.max(rx, ry), () => {
    g.rotate(angle);
    g.fillStyle = color;
    g.beginPath();
    g.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    g.fill();
  });
}

/** A tuft of grass: a few blades out of one point. */
function tuft(g: Ctx, x: number, y: number, h: number, blades: number, color: string, rng: Rng): void {
  const lean = Array.from({ length: blades }, (_, i) => (i / Math.max(1, blades - 1) - 0.5) * 1.5 + rng.range(-0.15, 0.15));
  wrapped(g, x, y, h, () => {
    g.fillStyle = color;
    for (const l of lean) {
      const tall = h * (1 - Math.abs(l) * 0.35);
      g.beginPath();
      g.moveTo(-2.2, 0);
      g.quadraticCurveTo(l * h * 0.2 - 2, -tall * 0.6, l * h * 0.75, -tall);
      g.quadraticCurveTo(l * h * 0.2 + 2, -tall * 0.6, 2.2, 0);
      g.fill();
    }
  });
}

/** A crescent (leaves, scales, curls of wool). */
function crescent(g: Ctx, x: number, y: number, r: number, angle: number, thick: number, color: string): void {
  wrapped(g, x, y, r * 1.2, () => {
    g.rotate(angle);
    g.fillStyle = color;
    g.beginPath();
    g.arc(0, 0, r, 0, Math.PI);
    g.ellipse(0, 0, r, Math.max(0.1, r - thick), 0, Math.PI, 0, true);
    g.fill();
  });
}

const PAINTERS: Partial<Record<Surf, (g: Ctx, rng: Rng) => void>> = {
  grass(g, rng) {
    for (let i = 0; i < 26; i++) blob(g, rng.range(0, S), rng.range(0, S), rng.range(14, 34), rng.range(6, 12), 0, DARK(0.1));
    for (let i = 0; i < 46; i++) tuft(g, rng.range(0, S), rng.range(0, S), rng.range(11, 19), rng.int(3, 5), DARK(rng.range(0.35, 0.6)), rng);
    for (let i = 0; i < 34; i++) tuft(g, rng.range(0, S), rng.range(0, S), rng.range(9, 15), 3, LIGHT(rng.range(0.4, 0.7)), rng);
    for (let i = 0; i < 9; i++) {
      const x = rng.range(0, S);
      const y = rng.range(0, S);
      for (let k = 0; k < 5; k++) blob(g, x + Math.cos(k * 1.257) * 3.4, y + Math.sin(k * 1.257) * 3, 2.5, 2.1, 0, EXTRA(1));
    }
  },
  crops(g, rng) {
    // Rows of round bushy plants, earth between them.
    for (let r = 0; r < 4; r++) {
      const y = 32 + r * 64;
      g.fillStyle = DARK(0.62);
      g.fillRect(0, y + 15, S, 22);
      for (let x = 0; x < S; x += 21) {
        crescent(g, x + rng.range(-3, 3), y + 2, 12, rng.range(-0.3, 0.3), 5, DARK(0.45));
        crescent(g, x + 8 + rng.range(-3, 3), y - 3, 10, Math.PI + rng.range(-0.4, 0.4), 4, LIGHT(0.6));
        tuft(g, x + rng.range(0, 10), y + 4, 13, 3, LIGHT(0.3), rng);
      }
    }
  },
  wheat(g, rng) {
    for (let r = 0; r < 5; r++) {
      const y = 26 + r * 51.2;
      g.fillStyle = DARK(0.32);
      g.fillRect(0, y + 14, S, 9);
      for (let x = 0; x < S; x += 9) {
        const h = rng.range(20, 30);
        const lean = rng.range(-0.25, 0.3);
        stroke(g, x + rng.range(-2, 2), y - 4, h, Math.PI / 2 + lean, 2, 1, rng.next() < 0.5 ? DARK(0.3) : LIGHT(0.35));
        blob(g, x - Math.sin(lean) * h * 0.5, y - 4 - h * 0.4, 2.4, 5.5, lean, LIGHT(0.85));
      }
    }
  },
  plough(g, rng) {
    for (let r = 0; r < 6; r++) {
      const y = 21 + r * 42.67;
      g.fillStyle = DARK(0.5);
      g.fillRect(0, y, S, 13);
      g.fillStyle = LIGHT(0.4);
      g.fillRect(0, y - 9, S, 5);
      for (let i = 0; i < 9; i++) blob(g, rng.range(0, S), y - 4 + rng.range(-6, 8), rng.range(3, 7), rng.range(2, 4), 0, DARK(0.3));
    }
  },
  dirt(g, rng) {
    for (let i = 0; i < 16; i++) blob(g, rng.range(0, S), rng.range(0, S), rng.range(16, 40), rng.range(6, 13), 0, i % 2 ? DARK(0.13) : LIGHT(0.16));
    for (let i = 0; i < 26; i++) stroke(g, rng.range(0, S), rng.range(0, S), rng.range(16, 42), rng.range(-0.15, 0.15), 1.6, 2, DARK(0.32));
    for (let i = 0; i < 18; i++) {
      const x = rng.range(0, S);
      const y = rng.range(0, S);
      const r = rng.range(2.5, 6);
      blob(g, x, y + r * 0.45, r * 1.1, r * 0.75, 0, DARK(0.4));
      blob(g, x, y, r, r * 0.7, 0, EXTRA(0.9));
    }
  },
  sand(g, rng) {
    for (let i = 0; i < 20; i++) stroke(g, rng.range(0, S), rng.range(0, S), rng.range(50, 110), rng.range(-0.12, 0.12), 2.2, rng.range(-7, 7), DARK(0.26));
    for (let i = 0; i < 14; i++) stroke(g, rng.range(0, S), rng.range(0, S), rng.range(40, 90), rng.range(-0.12, 0.12), 2.6, rng.range(-7, 7), LIGHT(0.42));
    for (let i = 0; i < 60; i++) blob(g, rng.range(0, S), rng.range(0, S), 1.3, 1.1, 0, DARK(0.4));
    for (let i = 0; i < 5; i++) blob(g, rng.range(0, S), rng.range(0, S), 3.2, 2.4, rng.range(0, 3), EXTRA(0.9));
  },
  dune(g, rng) {
    for (let r = 0; r < 9; r++) {
      const y0 = (r + 0.5) * (S / 9);
      for (const [col, dy, w] of [[DARK(0.36), 0, 4], [LIGHT(0.5), -7, 5]] as const) {
        g.strokeStyle = col;
        g.lineWidth = w;
        g.beginPath();
        for (let x = 0; x <= S; x += 8) {
          const y = y0 + dy + Math.sin((x / S) * Math.PI * 2 + r * 1.7) * 6 + Math.sin((x / S) * Math.PI * 6 + r * 2.3) * 2.4;
          if (x === 0) g.moveTo(x, y);
          else g.lineTo(x, y);
        }
        g.stroke();
      }
    }
    for (let i = 0; i < 40; i++) blob(g, rng.range(0, S), rng.range(0, S), 1.4, 1.1, 0, DARK(0.3));
  },
  snow(g, rng) {
    for (let i = 0; i < 14; i++) blob(g, rng.range(0, S), rng.range(0, S), rng.range(24, 50), rng.range(7, 14), rng.range(-0.1, 0.1), DARK(0.13));
    for (let i = 0; i < 16; i++) stroke(g, rng.range(0, S), rng.range(0, S), rng.range(30, 80), rng.range(-0.12, 0.12), 2.4, rng.range(-6, 6), DARK(0.24));
    for (let i = 0; i < 26; i++) blob(g, rng.range(0, S), rng.range(0, S), 1.7, 1.7, 0, EXTRA(1));
  },
  rock(g, rng) {
    for (let r = 0; r < 6; r++) {
      const y = rng.range(0, S);
      for (let i = 0; i < 5; i++) stroke(g, rng.range(0, S), y + rng.range(-9, 9), rng.range(50, 120), rng.range(-0.09, 0.09), 3.4, rng.range(-5, 5), DARK(0.42));
      for (let i = 0; i < 3; i++) stroke(g, rng.range(0, S), y - 9 + rng.range(-7, 7), rng.range(40, 90), rng.range(-0.09, 0.09), 3.4, rng.range(-5, 5), LIGHT(0.4));
    }
    for (let i = 0; i < 12; i++) stroke(g, rng.range(0, S), rng.range(0, S), rng.range(20, 48), Math.PI / 2 + rng.range(-0.5, 0.5), 2.2, rng.range(-5, 5), DARK(0.55));
  },
  planks(g, rng) {
    for (let r = 0; r < 4; r++) {
      const y = r * 64;
      g.fillStyle = DARK(0.85);
      g.fillRect(0, y, S, 5);
      g.fillStyle = LIGHT(0.4);
      g.fillRect(0, y + 6, S, 4);
      g.fillStyle = DARK(rng.range(0, 0.2));
      g.fillRect(0, y + 5, S, 59);
      const joint = rng.range(20, 230);
      g.fillStyle = DARK(0.75);
      g.fillRect(joint, y, 4, 64);
      for (const dx of [-9, 13]) for (const dy of [18, 48]) blob(g, joint + dx, y + dy, 2.6, 2.6, 0, DARK(0.9));
      for (let i = 0; i < 6; i++) stroke(g, rng.range(0, S), y + rng.range(14, 58), rng.range(40, 120), rng.range(-0.02, 0.02), 1.7, rng.range(-3, 3), DARK(0.36));
      if (rng.next() < 0.7) {
        const kx = rng.range(0, S);
        for (const k of [8, 4]) blob(g, kx, y + 34, k * 1.4, k, 0, DARK(0.35));
      }
    }
  },
  brick(g, rng) {
    for (let r = 0; r < 8; r++) {
      const y = r * 32;
      g.fillStyle = EXTRA(0.8);
      g.fillRect(0, y, S, 5);
      for (let k = 0; k < 4; k++) {
        const x = k * 64 + (r % 2) * 32;
        g.fillStyle = EXTRA(0.8);
        g.fillRect(x, y, 5, 32);
        const v = rng.next();
        g.fillStyle = v < 0.35 ? DARK(0.32) : v < 0.6 ? LIGHT(0.25) : DARK(0.05);
        g.fillRect(x + 5, y + 5, 59, 27);
        g.fillStyle = DARK(0.28);
        g.fillRect(x + 5, y + 28, 59, 4);
        if (x + 64 > S) {
          g.fillStyle = v < 0.35 ? DARK(0.32) : v < 0.6 ? LIGHT(0.25) : DARK(0.05);
          g.fillRect(0, y + 5, x + 64 - S, 27);
        }
      }
    }
  },
  roof(g, rng) {
    for (let r = 0; r < 6; r++) {
      const y = r * 42.67;
      for (let k = 0; k < 7; k++) {
        const x = (k + (r % 2) * 0.5) * 36.57;
        const v = rng.next();
        blob(g, x, y + 16, 17, 24, 0, v < 0.4 ? DARK(0.16) : v < 0.65 ? LIGHT(0.18) : DARK(0.02));
        crescent(g, x, y + 18, 18.3, 0, 6, DARK(0.75));
        crescent(g, x, y + 12, 15, 0.25, 3, LIGHT(0.45));
      }
    }
  },
  leaf(g, rng) {
    for (let i = 0; i < 16; i++) blob(g, rng.range(0, S), rng.range(0, S), rng.range(16, 32), rng.range(14, 26), 0, i % 2 ? DARK(0.16) : LIGHT(0.12));
    for (let i = 0; i < 34; i++) crescent(g, rng.range(0, S), rng.range(0, S), rng.range(12, 21), rng.range(-0.5, 0.5), rng.range(5, 8), DARK(rng.range(0.4, 0.65)));
    for (let i = 0; i < 30; i++) crescent(g, rng.range(0, S), rng.range(0, S), rng.range(10, 17), Math.PI + rng.range(-0.3, 0.9), rng.range(4, 7), LIGHT(rng.range(0.4, 0.7)));
  },
  bark(g, rng) {
    for (let i = 0; i < 34; i++) stroke(g, rng.range(0, S), rng.range(0, S), rng.range(50, 130), Math.PI / 2 + rng.range(-0.08, 0.08), 3.6, rng.range(-7, 7), DARK(rng.range(0.35, 0.65)));
    for (let i = 0; i < 16; i++) stroke(g, rng.range(0, S), rng.range(0, S), rng.range(40, 90), Math.PI / 2 + rng.range(-0.08, 0.08), 3, rng.range(-6, 6), LIGHT(0.4));
  },
  hay(g, rng) {
    for (let i = 0; i < 150; i++) stroke(g, rng.range(0, S), rng.range(0, S), rng.range(26, 60), rng.range(-0.5, 0.5), 1.9, rng.range(-5, 5), i % 2 ? DARK(0.4) : LIGHT(0.5));
  },
  metal(g, rng) {
    for (let i = 0; i < 30; i++) stroke(g, rng.range(0, S), rng.range(0, S), rng.range(60, 200), rng.range(-0.02, 0.02), 1.5, 0, i % 2 ? DARK(0.16) : LIGHT(0.3));
    for (let i = 0; i < 5; i++) stroke(g, rng.range(0, S), rng.range(0, S), rng.range(24, 60), rng.range(-0.7, 0.7), 1.6, rng.range(-3, 3), DARK(0.4));
  },
  paint(g, rng) {
    // Old paint on tin: streaks, dents and places where the metal shows.
    for (let i = 0; i < 12; i++) blob(g, rng.range(0, S), rng.range(0, S), rng.range(18, 42), rng.range(8, 20), rng.range(-0.3, 0.3), i % 2 ? DARK(0.1) : LIGHT(0.1));
    for (let i = 0; i < 9; i++) stroke(g, rng.range(0, S), rng.range(0, S), rng.range(24, 70), rng.range(-0.5, 0.5), 1.5, rng.range(-4, 4), LIGHT(0.4));
    for (let i = 0; i < 5; i++) {
      const x = rng.range(0, S);
      const y = rng.range(0, S);
      const r = rng.range(4, 9);
      for (let k = 0; k < 5; k++) blob(g, x + rng.range(-r, r), y + rng.range(-r, r) * 0.6, r * rng.range(0.4, 0.8), r * rng.range(0.3, 0.6), rng.range(0, 3), EXTRA(1));
    }
    for (let i = 0; i < 4; i++) {
      const x = rng.range(0, S);
      const y = rng.range(0, S);
      crescent(g, x, y, 13, 2.6, 4, DARK(0.42));
      crescent(g, x, y, 13, -0.5, 3.5, LIGHT(0.45));
    }
  },
  cloth(g, rng) {
    for (let i = 0; i < 9; i++) stroke(g, rng.range(0, S), rng.range(0, S), rng.range(70, 150), Math.PI / 2 + rng.range(-0.25, 0.25), 6, rng.range(-12, 12), i % 2 ? DARK(0.2) : LIGHT(0.18));
  },
  fur(g, rng) {
    for (let i = 0; i < 52; i++) crescent(g, rng.range(0, S), rng.range(0, S), rng.range(10, 17), rng.range(-0.8, 0.8), 5, DARK(rng.range(0.2, 0.38)));
    for (let i = 0; i < 26; i++) crescent(g, rng.range(0, S), rng.range(0, S), rng.range(8, 14), Math.PI + rng.range(-0.8, 0.8), 4, LIGHT(0.4));
  },
  road(g, rng) {
    for (let i = 0; i < 12; i++) blob(g, rng.range(0, S), rng.range(0, S), rng.range(14, 40), rng.range(8, 18), 0, i % 2 ? DARK(0.12) : LIGHT(0.1));
    for (let i = 0; i < 90; i++) blob(g, rng.range(0, S), rng.range(0, S), 1.4, 1.2, 0, i % 2 ? DARK(0.35) : LIGHT(0.4));
    for (let i = 0; i < 4; i++) stroke(g, rng.range(0, S), rng.range(0, S), rng.range(40, 90), rng.range(0, 3), 1.7, rng.range(-12, 12), DARK(0.5));
  },
  stone(g, rng) {
    // Laid slabs: broad blocks with worn edges.
    for (let r = 0; r < 4; r++) {
      const y = r * 64;
      g.fillStyle = DARK(0.62);
      g.fillRect(0, y, S, 5);
      g.fillStyle = LIGHT(0.4);
      g.fillRect(0, y + 6, S, 4);
      for (let k = 0; k < 2; k++) {
        const x = k * 128 + (r % 2) * 64;
        g.fillStyle = DARK(0.62);
        g.fillRect(x, y, 5, 64);
        g.fillStyle = rng.next() < 0.5 ? DARK(0.14) : LIGHT(0.12);
        g.fillRect(x + 5, y + 5, 123, 59);
      }
    }
    for (let i = 0; i < 12; i++) stroke(g, rng.range(0, S), rng.range(0, S), rng.range(12, 34), rng.range(0, 3), 1.8, rng.range(-4, 4), DARK(0.4));
  },
  needles(g, rng) {
    for (let r = 0; r < 7; r++) {
      const y = r * 36.6;
      for (let k = 0; k < 13; k++) {
        const x = (k + (r % 2) * 0.5) * 19.7 + rng.range(-3, 3);
        stroke(g, x, y + rng.range(-3, 3), rng.range(30, 40), Math.PI / 2 + rng.range(-0.35, 0.35), 4.4, 0, k % 3 === 0 ? LIGHT(0.4) : DARK(rng.range(0.3, 0.55)));
      }
    }
  },
};

/** Four octaves of smooth noise that repeats after S pixels, 0..1. */
function cloudy(out: Uint8ClampedArray, rng: Rng): void {
  const acc = new Float32Array(S * S);
  let amp = 0.5;
  for (const cells of [4, 8, 16, 32]) {
    const grid = Float32Array.from({ length: cells * cells }, () => rng.next());
    const step = S / cells;
    for (let y = 0; y < S; y++) {
      const gy = Math.floor(y / step);
      let fy = y / step - gy;
      fy = fy * fy * (3 - 2 * fy);
      const r0 = gy * cells;
      const r1 = ((gy + 1) % cells) * cells;
      for (let x = 0; x < S; x++) {
        const gx = Math.floor(x / step);
        let fx = x / step - gx;
        fx = fx * fx * (3 - 2 * fx);
        const g1 = (gx + 1) % cells;
        const top = grid[r0 + gx]! + (grid[r0 + g1]! - grid[r0 + gx]!) * fx;
        const bot = grid[r1 + gx]! + (grid[r1 + g1]! - grid[r1 + gx]!) * fx;
        acc[y * S + x]! += (top + (bot - top) * fy) * amp;
      }
    }
    amp *= 0.5;
  }
  for (let i = 0; i < acc.length; i++) out[i] = ((acc[i]! - 0.2) / 0.55) * 255;
}

let tiles: THREE.DataArrayTexture | null = null;

/** The painted tiles, one layer per kind of surface. */
let fineFilter = true;
/** Sharp slanting surfaces (from the medium level up) or the cheapest look-up. */
export function setTileFilter(fine: boolean): void {
  fineFilter = fine;
  if (!tiles) return;
  tiles.anisotropy = fine ? 4 : 1;
  tiles.minFilter = fine ? THREE.LinearMipmapLinearFilter : THREE.LinearMipmapNearestFilter;
  tiles.needsUpdate = true;
}

export function paintTiles(): THREE.DataArrayTexture {
  if (tiles) return tiles;
  const data = new Uint8Array(S * S * 4 * LAYERS);
  const noise = new Uint8ClampedArray(S * S);
  cloudy(noise, createRng(77));
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = S;
  const g = canvas.getContext('2d', { willReadFrequently: true })!;
  for (const [name, layer] of Object.entries(SURF) as [Surf, number][]) {
    if (layer >= LAYERS) continue;
    const o = layer * S * S * 4;
    const paint = PAINTERS[name];
    if (paint) {
      g.globalCompositeOperation = 'source-over';
      g.fillStyle = '#000';
      g.fillRect(0, 0, S, S);
      g.globalCompositeOperation = 'lighter';
      paint(g, createRng(1000 + layer * 17));
      data.set(g.getImageData(0, 0, S, S).data, o);
    }
    for (let i = 0; i < noise.length; i++) data[o + i * 4 + 3] = noise[i]!;
  }
  tiles = new THREE.DataArrayTexture(data, S, S, LAYERS);
  tiles.format = THREE.RGBAFormat;
  tiles.wrapS = tiles.wrapT = THREE.RepeatWrapping;
  tiles.magFilter = THREE.LinearFilter;
  tiles.minFilter = fineFilter ? THREE.LinearMipmapLinearFilter : THREE.LinearMipmapNearestFilter;
  tiles.generateMipmaps = true;
  tiles.anisotropy = fineFilter ? 4 : 1;
  tiles.colorSpace = THREE.NoColorSpace;
  tiles.needsUpdate = true;
  return tiles;
}
