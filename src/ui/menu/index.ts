// STAND-IN (package 13 replaces this folder). Keeps the contract: createMenu(deps): Screen.
import { GAME_TITLE } from '../../strings/common';
import type { Screen, UiDeps } from '../contracts';
import { button, h, show } from '../kit/dom';

export function createMenu(deps: UiDeps): Screen {
  const el = h('div', { class: 'u-screen u-hidden', style: 'align-items:flex-end;justify-content:center' },
    h('div', { class: 'u-panel', style: 'display:grid;gap:12px;text-align:center;min-width:220px' }, h('h1', { class: 'u-title' }, GAME_TITLE),
      button(deps.bus, 'Play', () => deps.game.startFlight(), { class: 'u-btn--primary' }),
      button(deps.bus, 'Shop', () => deps.game.openShop())));
  deps.root.append(el);
  deps.bus.on('phase', ({ to }) => show(el, to === 'menu'));
  return {};
}
