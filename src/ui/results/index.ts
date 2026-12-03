// STAND-IN (package 12 replaces this folder). Keeps the contract: createResults(deps): Screen.
import type { Screen, UiDeps } from '../contracts';
import { button, formatDistance, h, show } from '../kit/dom';

export function createResults(deps: UiDeps): Screen {
  const text = h('p', { class: 'u-title' });
  const el = h('div', { class: 'u-screen u-hidden', style: 'align-items:center;justify-content:center' },
    h('div', { class: 'u-panel', style: 'display:grid;gap:12px;text-align:center' }, text,
      button(deps.bus, 'Fly again', () => deps.game.startFlight(), { class: 'u-btn--primary' }),
      button(deps.bus, 'Shop', () => deps.game.openShop())));
  deps.root.append(el);
  deps.bus.on('phase', ({ to }) => {
    show(el, to === 'results');
    const r = deps.game.lastResult();
    if (to === 'results' && r) text.textContent = `${formatDistance(r.summary.distance)} · +${r.payout.total} coins`;
  });
  return {};
}
