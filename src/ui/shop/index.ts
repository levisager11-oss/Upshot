// STAND-IN (package 13 replaces this folder). Keeps the contract: createShop(deps): Screen.
import { BODIES, TRACKS } from '../../core/constants';
import { BODY_NAMES, TRACK_NAMES } from '../../strings/common';
import type { Screen, UiDeps } from '../contracts';
import { button, h, show } from '../kit/dom';

export function createShop(deps: UiDeps): Screen {
  const list = h('div', { style: 'display:grid;gap:6px;grid-template-columns:1fr 1fr' });
  const coins = h('p', { class: 'u-title' });
  const el = h('div', { class: 'u-screen u-hidden', style: 'align-items:flex-end;justify-content:center' },
    h('div', { class: 'u-panel', style: 'display:grid;gap:8px;max-height:70vh;overflow:auto' }, coins, list,
      button(deps.bus, 'Fly', () => deps.game.startFlight(), { class: 'u-btn--primary' })));
  deps.root.append(el);
  const render = (): void => {
    const save = deps.store.get();
    coins.textContent = `${save.coins} coins`;
    list.replaceChildren(
      ...TRACKS.map((t) => button(deps.bus, `${TRACK_NAMES[t]} ${save.levels[t]} (${deps.economy.upgradeCost(t, save.levels[t]) ?? 'max'})`, () => deps.shop.buyUpgrade(t))),
      ...BODIES.map((b) => button(deps.bus, `${BODY_NAMES[b]}: ${deps.shop.bodyState(b)}`, () => deps.shop.buyBody(b) || deps.shop.selectBody(b))),
    );
  };
  deps.bus.on('save', render);
  deps.bus.on('phase', ({ to }) => { show(el, to === 'shop'); if (to === 'shop') render(); });
  return {};
}
