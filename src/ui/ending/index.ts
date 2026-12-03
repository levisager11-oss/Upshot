// STAND-IN (package 15 replaces this folder). Keeps the contract: createEnding(deps): Screen.
import type { Screen, UiDeps } from '../contracts';
import { button, h, show } from '../kit/dom';

export function createEnding(deps: UiDeps): Screen {
  const el = h('div', { class: 'u-screen u-hidden', style: 'align-items:center;justify-content:center' },
    h('div', { class: 'u-panel', style: 'display:grid;gap:12px;text-align:center' }, h('h1', { class: 'u-title' }, 'You made it!'),
      button(deps.bus, 'Continue', () => deps.game.closeEnding(), { class: 'u-btn--primary' })));
  deps.root.append(el);
  deps.bus.on('dock:done', () => show(el, true));
  deps.bus.on('phase', ({ to }) => { if (to !== 'ending') show(el, false); });
  return {};
}
