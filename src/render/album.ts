/**
 * The album of a flight: small pictures copied from the screen at its best moments (off the
 * catapult, the highest point, the landing). The results print them as the story of the flight.
 */
import type { Bus, GameApi } from '../core/contracts';

export type ShotKind = 'launch' | 'peak' | 'end';
export interface Shot {
  kind: ShotKind;
  canvas: HTMLCanvasElement;
  /** Height above the ground when it was taken (m). */
  height: number;
}

export interface Album {
  /** This flight's pictures so far, in the order of the story. */
  shots(): Shot[];
  /** Called right after a picture was drawn (the canvas is empty again after that). */
  afterDraw(dt: number): void;
}

const W = 480;
const H = 320;

export function createAlbum(screen: HTMLCanvasElement, bus: Bus, game: GameApi, project: (x: number, y: number) => { x: number; y: number } | null): Album {
  const kinds: ShotKind[] = ['launch', 'peak', 'end'];
  const pages = new Map<ShotKind, Shot & { taken: boolean }>();
  let wait: { kind: ShotKind; left: number } | null = null;
  let climbing = false;
  let topped = 0;
  let ended = false;

  const take = (kind: ShotKind): void => {
    const s = game.flight();
    if (!s || !screen.width || !screen.clientWidth) return;
    let page = pages.get(kind);
    if (!page) {
      const canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = H;
      pages.set(kind, (page = { kind, canvas, height: 0, taken: false }));
    }
    const ctx = page.canvas.getContext('2d');
    if (!ctx) return;
    // A cut-out round the rocket, always inside the screen: with the smoke behind it at the start,
    // with room ahead of it later.
    const cw = screen.clientWidth;
    const ch = screen.clientHeight;
    const w = Math.min(cw * 0.96, ch * 0.66 * (W / H));
    const h = (w * H) / W;
    const at = project(s.x, s.y) ?? { x: cw / 2, y: ch / 2 };
    const x = Math.max(0, Math.min(cw - w, at.x - w * (kind === 'launch' ? 0.62 : 0.42)));
    const y = Math.max(0, Math.min(ch - h, at.y - h * 0.48));
    const k = screen.width / cw;
    try {
      ctx.drawImage(screen, x * k, y * k, w * k, h * k, 0, 0, W, H);
      page.height = Math.max(0, s.y);
      page.taken = true;
    } catch {
      /* A lost picture is only a missing panel. */
    }
  };

  bus.on('phase', ({ to }) => {
    if (to !== 'launch') return;
    for (const p of pages.values()) p.taken = false;
    wait = null;
    climbing = false;
    topped = 0;
    ended = false;
  });
  bus.on('launch:fire', () => (wait = { kind: 'launch', left: 0.32 }));
  const end = (left: number) => (): void => {
    if (ended) return;
    ended = true;
    wait = { kind: 'end', left };
  };
  bus.on('tumble', end(0.1));
  bus.on('touch', end(0.18));
  bus.on('docked', end(0.05));
  bus.on('station', ({ first }) => { if (first) end(0.05)(); });

  return {
    shots: () => kinds.map((k) => pages.get(k)).filter((p): p is Shot & { taken: boolean } => !!p?.taken),
    afterDraw(dt) {
      if (wait) {
        wait.left -= dt;
        if (wait.left > 0) return;
        const { kind } = wait;
        wait = null;
        take(kind);
        return;
      }
      if (game.phase !== 'flight' || ended) return;
      const s = game.flight();
      if (!s) return;
      // Over the top of a climb that beat the last one by a good bit.
      const up = s.vy > 0;
      if (climbing && !up && s.y > topped * 1.12 + 14) {
        topped = s.y;
        take('peak');
      }
      climbing = up;
    },
  };
}
