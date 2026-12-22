/** The Rockets tab: one card per body with its picture and pilot, comparison bars and buy/select. */
import { BODIES, REGION_ORDER } from '../../core/constants';
import type { BodyState } from '../../core/contracts';
import type { BodyId, RocketStats } from '../../core/types';
import { BODY_BLURBS, BODY_NAMES, REGION_NAMES } from '../../strings/common';
import { SHOP } from '../../strings/meta';
import type { UiDeps } from '../contracts';
import { formatCoins, h, pop } from '../kit/dom';
import { picture, pilotPic, rocketPic } from '../kit/comic';
import { icons } from '../kit/icons';
import { celebrate, type ShopFx } from './fx';

type StatKey = keyof typeof SHOP.stats;
const STAT_KEYS: StatKey[] = ['speed', 'engine', 'tank', 'glide', 'skip'];
const STAT_COLORS: Record<StatKey, string> = { speed: '#ffb02e', engine: '#ff7a3d', tank: '#f2452f', glide: '#39b4f3', skip: '#52c96a' };

function statValue(s: RocketStats, key: StatKey): number {
  switch (key) {
    case 'speed': return s.launchSpeed;
    case 'engine': return s.thrust;
    case 'tank': return s.fuelCapacity;
    case 'glide': return s.lift / Math.max(0.05, s.drag * s.gravity);
    case 'skip': return (s.skipKeep + s.waterKeep) / 2 + s.skipAngle * 0.3;
  }
}

interface BodyCard {
  body: BodyId;
  el: HTMLElement;
  art: HTMLElement;
  bars: Record<StatKey, { fill: HTMLElement; mark: HTMLElement }>;
  action: HTMLButtonElement;
  actionText: HTMLElement;
  actionIcon: HTMLElement;
  ribbon: HTMLElement;
  state: BodyState | null;
}

export function createRockets(deps: UiDeps, fx: ShopFx): { el: HTMLElement; buttons: HTMLButtonElement[]; refresh(): void } {
  const cards: BodyCard[] = BODIES.map((body, i) => {
    const bars = {} as BodyCard['bars'];
    const rows = STAT_KEYS.map((key) => {
      const fill = h('i');
      const mark = h('b', { class: 'sh-bar-mark' });
      bars[key] = { fill, mark };
      return h('div', { class: 'sh-stat', style: `--c:${STAT_COLORS[key]}` }, h('span', { class: 'sh-stat-label' }, SHOP.stats[key]), h('span', { class: 'sh-bar' }, fill, mark));
    });
    const actionIcon = h('span', { class: 'sh-act-icon' });
    const actionText = h('span', null);
    const action = h('button', { class: 'u-btn sh-act', type: 'button' }, actionIcon, actionText);
    const art = h('div', { class: 'sh-bd-art' }, picture(rocketPic(body), 'sh-bd-pic'), h('span', { class: 'sh-bd-pilot' }, picture(pilotPic(body), 'sh-bd-face')));
    const ribbon = h('span', { class: 'u-ribbon u-ribbon--sky sh-bd-ribbon' }, SHOP.selected);
    const el = h(
      'article',
      { class: 'sh-card sh-bd', style: `--i:${i}` },
      art,
      h('div', { class: 'sh-bd-head' }, h('h3', { class: 'sh-name' }, BODY_NAMES[body]), h('p', { class: 'sh-blurb' }, BODY_BLURBS[body])),
      h('div', { class: 'sh-stats' }, ...rows),
      action,
      ribbon,
    );
    const card: BodyCard = { body, el, art, bars, action, actionText, actionIcon, ribbon, state: null };
    action.addEventListener('click', () => press(card));
    return card;
  });

  function press(card: BodyCard): void {
    const state = deps.shop.bodyState(card.body);
    if (state === 'ok' && deps.shop.buyBody(card.body)) {
      deps.bus.emit('ui:click', { kind: 'confirm' });
      celebrate(fx, card.el, card.action, SHOP.unlocked);
      pop(card.art, 'sh-hop');
      return;
    }
    if (state === 'owned' && deps.shop.selectBody(card.body)) {
      deps.bus.emit('ui:click', { kind: 'confirm' });
      pop(card.el, 'u-pop');
      pop(card.art, 'sh-hop');
      return;
    }
    deps.bus.emit('ui:click', { kind: state === 'selected' ? 'tap' : 'deny' });
    pop(card.el, state === 'selected' ? 'u-wobble' : 'u-shake');
    if (state === 'poor') fx.flashCoins();
  }

  function refresh(): void {
    const save = deps.store.get();
    const all = BODIES.map((b) => deps.economy.statsFor(b, save.levels));
    const mine = deps.economy.statsFor(save.body, save.levels);
    const ranges = {} as Record<StatKey, { lo: number; hi: number }>;
    for (const key of STAT_KEYS) {
      const vals = all.map((s) => statValue(s, key));
      const hi = Math.max(...vals);
      const min = Math.min(...vals);
      ranges[key] = { lo: min - Math.max((hi - min) * 0.6, hi * 0.08), hi };
    }
    const share = (key: StatKey, v: number): number => {
      const { lo, hi } = ranges[key];
      return hi - lo < 1e-6 ? 0.8 : Math.max(0.08, Math.min(1, (v - lo) / (hi - lo)));
    };
    cards.forEach((card, i) => {
      const state = deps.shop.bodyState(card.body);
      for (const key of STAT_KEYS) {
        card.bars[key].fill.style.width = `${share(key, statValue(all[i], key)) * 100}%`;
        card.bars[key].mark.style.left = `${share(key, statValue(mine, key)) * 100}%`;
        card.bars[key].mark.classList.toggle('u-hidden', state === 'selected');
      }
      const info = deps.economy.body(card.body);
      card.action.className = 'u-btn sh-act';
      let icon = '';
      let text = '';
      switch (state) {
        case 'selected': icon = icons.check; text = SHOP.inUse; card.action.classList.add('is-selected'); break;
        case 'owned': icon = icons.rocket; text = SHOP.select; card.action.classList.add('is-owned'); break;
        case 'ok': icon = icons.coin; text = `${SHOP.buy} ${formatCoins(info.cost)}`; card.action.classList.add('u-btn--gold'); break;
        case 'poor': icon = icons.coin; text = formatCoins(info.cost); card.action.classList.add('is-poor'); break;
        case 'locked': {
          icon = icons.lock;
          const regionOk = info.needsRegion === null || deps.store.get().farthest >= REGION_ORDER.indexOf(info.needsRegion);
          text = regionOk && info.needs === 'docked' ? SHOP.lockedDocked : regionOk && info.needs === 'orbit' ? SHOP.lockedOrbit : SHOP.locked(REGION_NAMES[info.needsRegion ?? 'coast']);
          card.action.classList.add('is-locked');
          break;
        }
      }
      card.actionIcon.innerHTML = icon;
      card.actionText.textContent = text;
      card.action.setAttribute('aria-pressed', state === 'selected' ? 'true' : 'false');
      card.action.setAttribute('aria-label', `${BODY_NAMES[card.body]}: ${state === 'poor' ? SHOP.tooDear(formatCoins(info.cost)) : state === 'ok' ? SHOP.buyFor(formatCoins(info.cost)) : text}`);
      for (const s of ['selected', 'owned', 'ok', 'poor', 'locked'] as const) card.el.classList.toggle(`is-${s}`, state === s);
      card.ribbon.classList.toggle('u-hidden', state !== 'selected');
      if (state === 'selected' && card.state !== null && card.state !== 'selected') pop(card.ribbon, 'sh-ribbon-in');
      card.state = state;
    });
  }

  const el = h('div', { class: 'sh-grid sh-grid--bodies' }, ...cards.map((c) => c.el));
  return { el, buttons: cards.map((c) => c.action), refresh };
}
