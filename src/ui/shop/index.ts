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
import { createParts } from './parts';
import { createRockets } from './rockets';
import { createUpgrades } from './upgrades';

type Tab = 'upgrades' | 'rockets' | 'parts';
const TABS: Tab[] = ['upgrades', 'rockets', 'parts'];
const PARTS_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 3h6v4l2 2v12H7V9l2-2z"/><path d="M7 13h10"/></svg>';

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
  const parts = createParts(deps, fx);

  // ── Tabs.
  const tabUp = h('button', { class: 'sh-tab', type: 'button', role: 'tab', id: 'sh-tab-up', 'aria-controls': 'sh-pane-up' }, h('span', { class: 'sh-tab-icon', html: WRENCH }), h('span', null, SHOP.upgrades));
  const tabRock = h('button', { class: 'sh-tab', type: 'button', role: 'tab', id: 'sh-tab-rock', 'aria-controls': 'sh-pane-rock' }, h('span', { class: 'sh-tab-icon', html: icons.rocket }), h('span', null, SHOP.rockets));
  const tabParts = h('button', { class: 'sh-tab', type: 'button', role: 'tab', id: 'sh-tab-parts', 'aria-controls': 'sh-pane-parts' }, h('span', { class: 'sh-tab-icon', html: PARTS_ICON }), h('span', null, SHOP.parts));
  const tabs = h('div', { class: 'sh-tabs sh-tabs--3', role: 'tablist' }, tabUp, tabRock, tabParts, h('i', { class: 'sh-tab-blob', 'aria-hidden': 'true' }));
  const paneUp = h('div', { class: 'sh-pane', id: 'sh-pane-up', role: 'tabpanel', 'aria-labelledby': 'sh-tab-up' }, upgrades.el);
  const paneRock = h('div', { class: 'sh-pane', id: 'sh-pane-rock', role: 'tabpanel', 'aria-labelledby': 'sh-tab-rock' }, rockets.el);
  const paneParts = h('div', { class: 'sh-pane', id: 'sh-pane-parts', role: 'tabpanel', 'aria-labelledby': 'sh-tab-parts' }, parts.el);
  const scroller = h('div', { class: 'sh-scroll', 'data-ui': '' }, paneUp, paneRock, paneParts);
  const TAB_EL: Record<Tab, HTMLButtonElement> = { upgrades: tabUp, rockets: tabRock, parts: tabParts };
  const PANE_EL: Record<Tab, HTMLElement> = { upgrades: paneUp, rockets: paneRock, parts: paneParts };
  const listOf = (t: Tab): HTMLButtonElement[] => (t === 'upgrades' ? upgrades.buttons : t === 'rockets' ? rockets.buttons : parts.buttons);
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
    for (const k of TABS) {
      TAB_EL[k].setAttribute('aria-selected', String(k === t));
      TAB_EL[k].tabIndex = k === t ? 0 : -1;
      show(PANE_EL[k], k === t);
    }
    tabs.style.setProperty('--tab', String(TABS.indexOf(t)));
    if (changed) {
      scroller.scrollTop = 0;
      const pane = PANE_EL[t];
      pane.classList.remove('is-in');
      void pane.offsetWidth;
      pane.classList.add('is-in');
    }
    if (focus) TAB_EL[t].focus();
  };
  for (const k of TABS) TAB_EL[k].addEventListener('click', () => { if (tab !== k) bus.emit('ui:click', { kind: 'tap' }); setTab(k); });

  const refresh = (): void => {
    upgrades.refresh();
    rockets.refresh();
    parts.refresh();
    const now = store.get().coins;
    if (now !== shownCoins) {
      countUp(coinNum, shownCoins, now, 650);
      if (now < shownCoins) pop(coins, 'sh-coins-spend');
      else pop(coins, 'u-pop');
      shownCoins = now;
    } else coinNum.textContent = formatCoins(now);
  };

  // Layout offsets, not on-screen rects: the parts may still be sliding in.
  const measure = (): void => {
    if (!visible) return;
    const W = el.clientWidth;
    const H = el.clientHeight;
    const topEdge = Math.round(top.offsetTop + top.offsetHeight);
    if (isWide()) {
      game.setInsets({ left: 0, right: Math.round(W - sheet.offsetLeft), top: topEdge, bottom: Math.round(H - fly.offsetTop) });
    } else {
      game.setInsets({ left: 0, right: 0, top: topEdge, bottom: Math.round(H - sheet.offsetTop) });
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
      for (const k of TABS) PANE_EL[k].classList.add('is-in');
      refresh();
      scroller.scrollTop = 0;
      requestAnimationFrame(() => {
        measure();
        if (deps.input.device === 'keyboard') listOf(tab)[0]?.focus({ preventScroll: true });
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
    if (TABS.some((k) => TAB_EL[k] === active) && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) {
      bus.emit('ui:click', { kind: 'tap' });
      const i = TABS.indexOf(tab);
      setTab(TABS[(i + (e.code === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length]!, true);
      return 'stop';
    }
    if (arrowMove(e, [back, TAB_EL[tab], ...listOf(tab), fly])) return 'stop';
    return nativeActivate(e);
  }, () => visible);

  setTab('upgrades');
  return {};
}
