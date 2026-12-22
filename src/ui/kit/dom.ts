/** Small helpers for building screens out of plain DOM. */
import type { Bus } from '../../core/contracts';
import { dec, int } from '../../strings/lang';

type Child = Node | string | number | null | undefined | false;
type Props = Record<string, string | number | boolean | null | undefined | ((ev: Event) => void)>;

/** Creates an element: h('div', { class: 'x', onclick: fn }, child, 'text'). */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props | null = null, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (props) {
    for (const [key, value] of Object.entries(props)) {
      if (value === null || value === undefined || value === false) continue;
      if (typeof value === 'function') el.addEventListener(key.replace(/^on/, ''), value);
      else if (key === 'class') el.className = String(value);
      else if (key === 'html') el.innerHTML = String(value);
      else el.setAttribute(key, value === true ? '' : String(value));
    }
  }
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    el.append(child instanceof Node ? child : String(child));
  }
  return el;
}

export interface ButtonOptions {
  /** Extra classes, e.g. 'u-btn--primary'. */
  class?: string;
  /** SVG markup from icons.ts, shown before the label. */
  icon?: string;
  /** Which click sound: confirm for the main action, back for closing. */
  sound?: 'tap' | 'confirm' | 'back' | 'deny';
  /** For buttons that show only an icon. */
  label?: string;
}

/** A button in the shared look that also plays the click sound. */
export function button(bus: Bus, text: string, onClick: () => void, options: ButtonOptions = {}): HTMLButtonElement {
  const el = h('button', { class: `u-btn ${options.class ?? ''}`.trim(), type: 'button', 'aria-label': options.label ?? null });
  if (options.icon) el.insertAdjacentHTML('beforeend', options.icon);
  if (text) el.append(h('span', null, text));
  el.addEventListener('click', () => {
    if (el.disabled) return;
    bus.emit('ui:click', { kind: options.sound ?? 'tap' });
    onClick();
  });
  return el;
}

/*
 * A tap handled on pointerdown (closing a panel by tapping outside it, skipping a reveal) still ends in the
 * browser's click, on whatever is under the finger by then: often a button that was hidden until that
 * moment. dropClick() drops the click of the press that is going on. The next press or key clears it, so
 * a press that ends in no click (a drag, a long press) leaves nothing behind.
 */
let dropping = false;
let dropWired = false;
export function dropClick(): void {
  if (!dropWired) {
    dropWired = true;
    const clear = (): void => { dropping = false; };
    window.addEventListener('pointerdown', clear, true);
    window.addEventListener('keydown', clear, true);
    window.addEventListener('click', (e) => {
      if (!dropping) return;
      dropping = false;
      e.preventDefault();
      e.stopPropagation();
    }, true);
  }
  dropping = true;
}

export function show(el: HTMLElement, visible: boolean): void {
  el.classList.toggle('u-hidden', !visible);
}

/** 1234 → "1,234 m"; 12345 → "12.3 km". */
export function formatDistance(metres: number): string {
  const m = Math.max(0, Math.floor(metres));
  if (m >= 10000) return `${dec(m / 1000, m >= 100000 ? 0 : 1)} km`;
  return `${int(m)} m`;
}

/** 1234 → "1,234"; 1234567 → "1.23M". */
export function formatCoins(n: number): string {
  const v = Math.floor(n);
  if (v >= 1_000_000) return `${dec(v / 1_000_000, 2)}M`;
  if (v >= 100_000) return `${Math.floor(v / 1000)}k`;
  return int(v);
}

/** Plays one of the kit's motion classes ('u-pop', 'u-wobble', 'u-shake', …) on an element, again if it already has it. */
export function pop(el: HTMLElement, cls = 'u-pop'): void {
  el.classList.remove(cls);
  void el.offsetWidth; // restart the animation
  el.classList.add(cls);
}

export function reducedMotion(): boolean {
  return document.documentElement.hasAttribute('data-reduce-motion') || matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Counts a number up (or down) inside an element. `onStep` is called a few times a second while
 * it runs (for the tick sound). Returns a function that jumps to the end.
 */
export function countUp(el: HTMLElement, from: number, to: number, ms: number, format: (n: number) => string = formatCoins, onStep?: (step: number) => void): () => void {
  let raf = 0;
  let done = false;
  const finish = (): void => {
    if (done) return;
    done = true;
    cancelAnimationFrame(raf);
    el.textContent = format(to);
  };
  if (reducedMotion() || ms <= 0 || from === to) {
    finish();
    return finish;
  }
  const t0 = performance.now();
  let lastStep = -1;
  const tick = (now: number): void => {
    if (done) return;
    const t = Math.min(1, (now - t0) / ms);
    const eased = 1 - Math.pow(1 - t, 3);
    el.textContent = format(from + (to - from) * eased);
    const step = Math.floor((now - t0) / 70);
    if (step !== lastStep && t < 1) {
      lastStep = step;
      onStep?.(step);
    }
    if (t >= 1) finish();
    else raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
  return finish;
}

/**
 * Throws a handful of little pieces (coins by default) out of a point on screen; they arc,
 * spin and fade. `to` makes them fly to another point instead (e.g. into the coin counter).
 */
export function burst(x: number, y: number, options: { count?: number; svg?: string; to?: { x: number; y: number }; size?: number; spread?: number } = {}): void {
  if (reducedMotion()) return;
  const count = options.count ?? 10;
  const size = options.size ?? 18;
  const spread = options.spread ?? 90;
  const svg = options.svg ?? '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#ffc533" stroke="#0a0e2e" stroke-width="2"/><circle cx="12" cy="12" r="5" fill="#fff0a0"/></svg>';
  for (let i = 0; i < count; i++) {
    const bit = h('i', { class: 'u-bit', html: svg });
    bit.style.width = bit.style.height = `${size}px`;
    document.body.append(bit);
    const angle = Math.random() * Math.PI * 2;
    const reach = spread * (0.4 + Math.random() * 0.6);
    const midX = x + Math.cos(angle) * reach;
    const midY = y + Math.sin(angle) * reach - 30;
    const endX = options.to ? options.to.x : midX + Math.cos(angle) * 20;
    const endY = options.to ? options.to.y : midY + 70 + Math.random() * 40;
    const spin = (Math.random() - 0.5) * 720;
    const at = (px: number, py: number, r: number, s: number): string => `translate(${px - size / 2}px, ${py - size / 2}px) rotate(${r}deg) scale(${s})`;
    const anim = bit.animate(
      [
        { transform: at(x, y, 0, 0.4), opacity: 1 },
        { transform: at(midX, midY, spin * 0.5, 1.1), opacity: 1, offset: 0.4 },
        { transform: at(endX, endY, spin, options.to ? 0.6 : 0.8), opacity: options.to ? 1 : 0 },
      ],
      { duration: 650 + Math.random() * 350, delay: i * 18, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)', fill: 'both' },
    );
    anim.onfinish = () => bit.remove();
  }
}
