/**
 * The shop: a workshop around the real rocket. Upright: the rocket on top, the shop in a bottom
 * sheet. Wide: the rocket on the left, the shop on the right. Tabs for upgrades and rockets.
 */
import './shop.css';
import { SHOP } from '../../strings/meta';
import type { Screen, UiDeps } from '../contracts';
import { button, countUp, formatCoins, h, pop, show } from '../kit/dom';
import { icons } from '../kit/icons';
import { arrowMove, isWide, nativeActivate, onKeys } from '../menu/common';
import { WRENCH } from './art';
import type { ShopFx } from './fx';
import { createRockets } from './rockets';
import { createUpgrades } from './upgrades';

type Tab = 'upgrades' | 'rockets';

export function createShop(deps: UiDeps): Screen {
  const { bus, store, game } = deps;

  // ── Top bar: back, the workshop sign, coins.
  const back = button(bus, '', () => game.openMenu(), { class: 'u-btn--icon sh-back', icon: icons.home, sound: 'back', label: SHOP.back });
  const coinNum = h('span', { class: 'u-display u-display--gold sh-coins-num' }, '0');
  const coins = h('div', { class: 'sh-coins', 'data-ui': '', role: 'status', 'aria-label': SHOP.coinsLabel }, h('span', { class: 'sh-coins-icon', html: icons.coin }), coinNum);
  const sign = h('div', { class: 'sh-sign', 'aria-hidden': 'true' }, h('span', { class: 'u-display' }, SHOP.title));
  const top = h('div', { class: 'sh-top' }, back, sign, coins);

  const fx: ShopFx = {
    coinCenter() {
      const r = coins.getBoundingClientRect();
      return { x: r.left + 22, y: r.top + r.height / 2 };
    },
    flashCoins() { pop(coins, 'sh-coins-poor'); },
  };

  const upgrades = createUpgrades(deps, fx);
  const rockets = createRockets(deps, fx);

  // ── Tabs.
  const tabUp = h('button', { class: 'sh-tab', type: 'button', role: 'tab', id: 'sh-tab-up', 'aria-controls': 'sh-pane-up' }, h('span', { class: 'sh-tab-icon', html: WRENCH }), h('span', null, SHOP.upgrades));
  const tabRock = h('button', { class: 'sh-tab', type: 'button', role: 'tab', id: 'sh-tab-rock', 'aria-controls': 'sh-pane-rock' }, h('span', { class: 'sh-tab-icon', html: icons.rocket }), h('span', null, SHOP.rockets));
  const tabs = h('div', { class: 'sh-tabs', role: 'tablist' }, tabUp, tabRock, h('i', { class: 'sh-tab-blob', 'aria-hidden': 'true' }));
  const paneUp = h('div', { class: 'sh-pane', id: 'sh-pane-up', role: 'tabpanel', 'aria-labelledby': 'sh-tab-up' }, upgrades.el);
  const paneRock = h('div', { class: 'sh-pane', id: 'sh-pane-rock', role: 'tabpanel', 'aria-labelledby': 'sh-tab-rock' }, rockets.el);
  const scroller = h('div', { class: 'sh-scroll', 'data-ui': '' }, paneUp, paneRock);
  const sheet = h('section', { class: 'sh-sheet', 'data-ui': '', 'aria-label': SHOP.title }, h('i', { class: 'sh-handle', 'aria-hidden': 'true' }), tabs, scroller);

  // ── Fly.
  const fly = button(bus, SHOP.fly, () => game.startFlight(), { class: 'u-btn--primary u-btn--big sh-fly', icon: icons.rocket, sound: 'confirm' });
  fly.append(h('kbd', { class: 'sh-key', 'aria-hidden': 'true' }, 'R'));

  const el = h('div', { class: 'u-screen sh u-hidden' }, top, sheet, fly);
  deps.root.append(el);

  let tab: Tab = 'upgrades';
  let visible = false;
  let shownCoins = store.get().coins;

  const setTab = (t: Tab, focus = false): void => {
    const changed = t !== tab;
    tab = t;
    const up = t === 'upgrades';
    tabUp.setAttribute('aria-selected', String(up));
    tabRock.setAttribute('aria-selected', String(!up));
    tabUp.tabIndex = up ? 0 : -1;
    tabRock.tabIndex = up ? -1 : 0;
    tabs.classList.toggle('is-right', !up);
    show(paneUp, up);
    show(paneRock, !up);
    if (changed) {
      scroller.scrollTop = 0;
      const pane = up ? paneUp : paneRock;
      pane.classList.remove('is-in');
      void pane.offsetWidth;
      pane.classList.add('is-in');
    }
    if (focus) (up ? tabUp : tabRock).focus();
  };
  tabUp.addEventListener('click', () => { if (tab !== 'upgrades') bus.emit('ui:click', { kind: 'tap' }); setTab('upgrades'); });
  tabRock.addEventListener('click', () => { if (tab !== 'rockets') bus.emit('ui:click', { kind: 'tap' }); setTab('rockets'); });

  const refresh = (): void => {
    upgrades.refresh();
    rockets.refresh();
    const now = store.get().coins;
    if (now !== shownCoins) {
      countUp(coinNum, shownCoins, now, 650);
      if (now < shownCoins) pop(coins, 'sh-coins-spend');
      else pop(coins, 'u-pop');
      shownCoins = now;
    } else coinNum.textContent = formatCoins(now);
  };

  const measure = (): void => {
    if (!visible) return;
    const W = window.innerWidth;
    const H = window.innerHeight;
    const t = top.getBoundingClientRect();
    if (isWide()) {
      const s = sheet.getBoundingClientRect();
      const f = fly.getBoundingClientRect();
      game.setInsets({ left: 0, right: Math.round(W - s.left), top: Math.round(t.bottom), bottom: Math.round(H - f.top) });
    } else {
      const s = sheet.getBoundingClientRect();
      game.setInsets({ left: 0, right: 0, top: Math.round(t.bottom), bottom: Math.round(H - s.top) });
    }
  };

  bus.on('phase', ({ to }) => {
    const want = to === 'shop';
    if (want === visible) return;
    visible = want;
    show(el, want);
    if (want) {
      shownCoins = store.get().coins;
      coinNum.textContent = formatCoins(shownCoins);
      setTab(tab);
      paneUp.classList.add('is-in');
      paneRock.classList.add('is-in');
      refresh();
      scroller.scrollTop = 0;
      requestAnimationFrame(() => {
        measure();
        if (deps.input.device === 'keyboard') (tab === 'upgrades' ? upgrades.buttons : rockets.buttons)[0]?.focus({ preventScroll: true });
      });
    } else game.setInsets({ left: 0, right: 0, top: 0, bottom: 0 });
  });
  bus.on('save', () => { if (visible) refresh(); });
  window.addEventListener('resize', () => requestAnimationFrame(measure));

  onKeys((e) => {
    if (e.code === 'Escape' || e.code === 'Backspace') {
      bus.emit('ui:click', { kind: 'back' });
      game.openMenu();
      return 'stop';
    }
    const active = document.activeElement;
    if ((active === tabUp || active === tabRock) && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) {
      bus.emit('ui:click', { kind: 'tap' });
      setTab(tab === 'upgrades' ? 'rockets' : 'upgrades', true);
      return 'stop';
    }
    const list = tab === 'upgrades' ? upgrades.buttons : rockets.buttons;
    if (arrowMove(e, [back, tab === 'upgrades' ? tabUp : tabRock, ...list, fly])) return 'stop';
    return nativeActivate(e);
  }, () => visible);

  setTab('upgrades');
  return {};
}
