/**
 * Helpers shared by the menu, shop, settings and how-to screens: one keyboard layer that the
 * topmost open screen gets first, arrow-key movement between buttons, focus traps.
 */

/**
 * What a key handler did with a key:
 * 'stop'   – used it; nobody else (not the game's input) sees it and the browser does nothing.
 * 'native' – let the browser do its thing (press the focused button) but keep it from the game.
 * undefined – not interested; the next handler (and the game) gets it.
 */
export type KeyResult = 'stop' | 'native' | undefined;
export type KeyHandler = (e: KeyboardEvent) => KeyResult;

const stack: { fn: KeyHandler; active: () => boolean }[] = [];
let installed = false;

function install(): void {
  if (installed) return;
  installed = true;
  // Capture on window runs before the game's own key listener (which listens in the bubble phase).
  window.addEventListener(
    'keydown',
    (e) => {
      for (let i = stack.length - 1; i >= 0; i--) {
        const entry = stack[i];
        if (!entry.active()) continue;
        const result = entry.fn(e);
        if (result === 'stop') {
          e.preventDefault();
          e.stopPropagation();
          return;
        }
        if (result === 'native') {
          e.stopPropagation();
          return;
        }
      }
    },
    true,
  );
}

/** Adds a key handler; later ones are asked first. `active` says whether it currently listens. */
export function onKeys(fn: KeyHandler, active: () => boolean): void {
  install();
  stack.push({ fn, active });
}

/** True when the element is a button or input inside a visible screen. */
export function isControl(el: Element | null): el is HTMLElement {
  return !!el && el instanceof HTMLElement && el.matches('button, input, [role="tab"], [role="radio"], [role="switch"]') && el.offsetParent !== null;
}

/** Space and Enter on a focused button go to the button, not to the game. */
export function nativeActivate(e: KeyboardEvent): KeyResult {
  if ((e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter') && isControl(document.activeElement)) return 'native';
  return undefined;
}

const DIRS: Record<string, [number, number]> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };

/**
 * Moves focus to the nearest of `items` in the direction of an arrow key. Returns true when
 * focus moved. `axis` limits it to one direction pair.
 */
export function arrowMove(e: KeyboardEvent, items: HTMLElement[], axis: 'both' | 'x' | 'y' = 'both'): boolean {
  const dir = DIRS[e.code];
  if (!dir) return false;
  if (axis === 'x' && dir[0] === 0) return false;
  if (axis === 'y' && dir[1] === 0) return false;
  const visible = items.filter((el) => el.offsetParent !== null);
  const current = document.activeElement as HTMLElement | null;
  const from = current && visible.includes(current) ? current : null;
  if (!from) {
    visible[0]?.focus();
    return visible.length > 0;
  }
  const a = from.getBoundingClientRect();
  const ax = a.left + a.width / 2;
  const ay = a.top + a.height / 2;
  let best: HTMLElement | null = null;
  let bestScore = Infinity;
  for (const el of visible) {
    if (el === from) continue;
    const b = el.getBoundingClientRect();
    const dx = b.left + b.width / 2 - ax;
    const dy = b.top + b.height / 2 - ay;
    const along = dx * dir[0] + dy * dir[1];
    if (along <= 4) continue;
    const across = Math.abs(dx * dir[1]) + Math.abs(dy * dir[0]);
    const score = along + across * 2.5;
    if (score < bestScore) {
      bestScore = score;
      best = el;
    }
  }
  if (!best) return false;
  best.focus();
  best.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  return true;
}

/** Keeps Tab inside `box` (for panels that lie on top of everything). */
export function trapTab(e: KeyboardEvent, box: HTMLElement): KeyResult {
  if (e.code !== 'Tab') return undefined;
  const items = [...box.querySelectorAll<HTMLElement>('button, input, [tabindex="0"]')].filter((el) => el.offsetParent !== null && !el.hasAttribute('disabled'));
  if (items.length === 0) return 'stop';
  const first = items[0];
  const last = items[items.length - 1];
  const active = document.activeElement as HTMLElement | null;
  if (!active || !box.contains(active)) {
    first.focus();
    return 'stop';
  }
  if (e.shiftKey && active === first) {
    last.focus();
    return 'stop';
  }
  if (!e.shiftKey && active === last) {
    first.focus();
    return 'stop';
  }
  return undefined;
}

/** Sets --i on each child so `.u-stagger` (or a screen's own entrance) plays them one after another. */
export function stagger(parent: HTMLElement, start = 0): void {
  [...parent.children].forEach((child, i) => (child as HTMLElement).style.setProperty('--i', String(start + i)));
}

/** True when the screen is wider than tall (two-column layouts). */
export function isWide(): boolean {
  return window.innerWidth > window.innerHeight;
}
