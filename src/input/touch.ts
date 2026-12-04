/**
 * The on-screen touch controls: a tilt pad in the bottom-left corner and a boost button in the
 * bottom-right. They are pictures only (pointer-events: none); the fingers are read from the
 * whole left and right halves of the screen by index.ts, so a thumb never has to hit them exactly.
 */
import type { Insets } from '../core/types';
import { icons } from '../ui/kit/icons';
import './input.css';

export interface TouchControls {
  show(visible: boolean): void;
  /** -1..1 and whether a thumb is on the pad. */
  tilt(value: number, held: boolean): void;
  boost(held: boolean): void;
  insets(): Insets;
}

/** A two-tone flame: gold outside, a hot cream core. */
const FLAME = '<svg viewBox="0 0 24 24" aria-hidden="true">'
  + '<path class="in-flame-out" d="M12 1.8c1.3 3.7 6.2 6 6.2 11.7a6.2 6.2 0 0 1-12.4 0c0-2.6 1.3-4.1 2.5-5.6.4 1.8 1.3 2.8 2.4 3.1-.5-3.6.1-6.8 1.3-9.2z"/>'
  + '<path class="in-flame-in" d="M12.2 11.6c.7 2 3.2 3 3.2 5.8a3.3 3.3 0 0 1-6.6 0c0-1.7 1-2.8 1.9-3.6.1 1 .5 1.5 1.1 1.7-.2-1.5 0-2.8.4-3.9z"/>'
  + '</svg>';

const ZERO: Insets = { left: 0, right: 0, top: 0, bottom: 0 };

export function createTouchControls(root: HTMLElement): TouchControls {
  const layer = document.createElement('div');
  layer.className = 'in-touch';
  layer.setAttribute('aria-hidden', 'true');
  layer.innerHTML = `
    <div class="in-pad">
      <span class="in-arrow in-arrow--up">${icons.up}</span>
      <span class="in-groove"></span>
      <span class="in-knob"><i></i></span>
      <span class="in-arrow in-arrow--down">${icons.down}</span>
    </div>
    <div class="in-boost">
      <span class="in-ring"></span>
      <span class="in-flame">${FLAME}</span>
    </div>`;
  // Under the screens (#ui), so pause and menus lie on top of the controls.
  const ui = root.querySelector('#ui');
  if (ui && ui.parentElement === root) root.insertBefore(layer, ui);
  else root.append(layer);
  const pad = layer.querySelector('.in-pad') as HTMLElement;
  const boostEl = layer.querySelector('.in-boost') as HTMLElement;

  let visible = false;
  let lastTilt = NaN;
  let lastHeld = false;
  let lastBoost = false;
  let cached: Insets | null = null;
  window.addEventListener('resize', () => { cached = null; });

  return {
    show(v) {
      if (v === visible) return;
      visible = v;
      layer.classList.toggle('in-on', v);
      cached = null;
    },
    tilt(value, held) {
      if (value !== lastTilt) {
        lastTilt = value;
        pad.style.setProperty('--t', value.toFixed(3));
        pad.classList.toggle('in-up', value > 0.05);
        pad.classList.toggle('in-down', value < -0.05);
      }
      if (held !== lastHeld) {
        lastHeld = held;
        pad.classList.toggle('in-held', held);
      }
    },
    boost(held) {
      if (held === lastBoost) return;
      lastBoost = held;
      boostEl.classList.toggle('in-held', held);
    },
    insets() {
      if (!visible) return ZERO;
      if (!cached) {
        // Layout offsets, not bounding boxes: the pop-in animation must not change the answer.
        const top = Math.min(pad.offsetTop, boostEl.offsetTop);
        cached = { left: 0, right: 0, top: 0, bottom: Math.max(0, Math.round(layer.clientHeight - top)) };
      }
      return cached;
    },
  };
}
