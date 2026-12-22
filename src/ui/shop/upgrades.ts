/** The Upgrades tab: one card per track with icon, pips, effect now and next, and a price button. */
import { MAX_LEVEL, TRACKS } from '../../core/constants';
import type { TrackId } from '../../core/types';
import { TRACK_BLURBS, TRACK_NAMES } from '../../strings/common';
import { SHOP } from '../../strings/meta';
import type { UiDeps } from '../contracts';
import { formatCoins, h, pop } from '../kit/dom';
import { starburst } from '../kit/comic';
import { icons } from '../kit/icons';
import { TRACK_COLORS, TRACK_ICONS } from './art';
import { celebrate, type ShopFx } from './fx';

interface TrackCard {
  track: TrackId;
  el: HTMLElement;
  pips: HTMLElement[];
  now: HTMLElement;
  next: HTMLElement;
  nextBox: HTMLElement;
  price: HTMLButtonElement;
  priceNum: HTMLElement;
  ribbon: HTMLElement;
  level: number;
}

const ARROW = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h14M13 6l6 6-6 6"/></svg>';

export function createUpgrades(deps: UiDeps, fx: ShopFx): { el: HTMLElement; buttons: HTMLButtonElement[]; refresh(): void } {
  const cards: TrackCard[] = TRACKS.map((track, i) => {
    const c = TRACK_COLORS[track];
    const pips = Array.from({ length: MAX_LEVEL }, () => h('i'));
    const now = h('b', { class: 'sh-eff-val' });
    const next = h('b', { class: 'sh-eff-val' });
    const nextBox = h('span', { class: 'sh-eff sh-eff--next' }, h('small', null, SHOP.next), next);
    const priceNum = h('span', { class: 'sh-price-num' });
    const price = h('button', { class: 'u-burst sh-price', type: 'button' });
    price.innerHTML = starburst('var(--red)', 'var(--yellow)', 15, i * 7 + 3, 0.76);
    price.append(h('span', { class: 'sh-price-in' }, h('i', { html: icons.coin }), priceNum));
    const ribbon = h('span', { class: 'u-ribbon sh-max-ribbon' }, SHOP.max);
    const el = h(
      'article',
      { class: 'sh-card sh-up', style: `--tile:${c};--i:${i}` },
      h('span', { class: 'sh-up-icon', html: TRACK_ICONS[track] }),
      h('div', { class: 'sh-up-head' }, h('h3', { class: 'sh-name' }, TRACK_NAMES[track]), h('p', { class: 'sh-blurb' }, TRACK_BLURBS[track])),
      price,
      h('div', { class: 'u-pips sh-pips', role: 'img' }, ...pips),
      h('div', { class: 'sh-effect' }, h('span', { class: 'sh-eff sh-eff--now' }, h('small', null, SHOP.now), now), h('span', { class: 'sh-eff-arrow', html: ARROW }), nextBox),
      ribbon,
    );
    const card: TrackCard = { track, el, pips, now, next, nextBox, price, priceNum, ribbon, level: -1 };
    price.addEventListener('click', () => press(card));
    return card;
  });

  function press(card: TrackCard): void {
    const state = deps.shop.upgradeState(card.track);
    if (state === 'ok') {
      if (deps.shop.buyUpgrade(card.track)) {
        deps.bus.emit('ui:click', { kind: 'confirm' });
        const level = deps.store.get().levels[card.track];
        celebrate(fx, card.el, card.price, SHOP.levelUp);
        const pip = card.pips[level - 1];
        if (pip) pop(pip, 'sh-pip-new');
        return;
      }
    }
    deps.bus.emit('ui:click', { kind: state === 'max' ? 'tap' : 'deny' });
    pop(card.el, state === 'max' ? 'u-wobble' : 'u-shake');
    if (state === 'poor') fx.flashCoins();
  }

  function refresh(): void {
    const save = deps.store.get();
    for (const card of cards) {
      const level = save.levels[card.track];
      const state = deps.shop.upgradeState(card.track);
      card.pips.forEach((p, i) => p.classList.toggle('on', i < level));
      card.pips[0].parentElement!.setAttribute('aria-label', SHOP.level(level));
      card.now.textContent = deps.economy.trackEffect(card.track, level, save.body).text;
      const cost = deps.economy.upgradeCost(card.track, level);
      const max = state === 'max' || cost === null;
      card.next.textContent = max ? SHOP.maxed : deps.economy.trackEffect(card.track, level + 1, save.body).text;
      card.nextBox.classList.toggle('is-max', max);
      card.priceNum.textContent = max ? SHOP.max : formatCoins(cost);
      card.price.classList.toggle('is-ok', state === 'ok');
      card.price.classList.toggle('is-poor', state === 'poor');
      card.price.classList.toggle('is-max', max);
      card.price.setAttribute('aria-label', `${TRACK_NAMES[card.track]}: ${max ? SHOP.maxed : state === 'ok' ? SHOP.buyFor(formatCoins(cost)) : SHOP.tooDear(formatCoins(cost))}`);
      card.price.setAttribute('aria-disabled', state === 'ok' ? 'false' : 'true');
      card.el.classList.toggle('is-ok', state === 'ok');
      card.el.classList.toggle('is-max', max);
      card.ribbon.classList.toggle('u-hidden', !max);
      if (max && card.level !== -1 && card.level < level) pop(card.ribbon, 'sh-ribbon-in');
      card.level = level;
    }
  }

  const el = h('div', { class: 'sh-grid' }, ...cards.map((c) => c.el));
  return { el, buttons: cards.map((c) => c.price), refresh };
}
