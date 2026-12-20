/**
 * The Parts tab (2.0): the two slots on top (what is fitted now), then one card per part with its
 * picture, what it does, and a button: buy, fit, take off, or what has to happen first.
 */
import { MAX_FITTED, PARTS } from '../../core/constants';
import type { PartState } from '../../core/contracts';
import type { PartId } from '../../core/types';
import { AREA_NAMES, PART_BLURBS, PART_NAMES } from '../../strings/common';
import { SHOP } from '../../strings/meta';
import type { UiDeps } from '../contracts';
import { formatCoins, h, pop } from '../kit/dom';
import { icons } from '../kit/icons';
import { PART_COLORS, PART_ICONS } from './art';
import { celebrate, type ShopFx } from './fx';

interface PartCard {
  part: PartId;
  el: HTMLElement;
  action: HTMLButtonElement;
  actionText: HTMLElement;
  actionIcon: HTMLElement;
  ribbon: HTMLElement;
  state: PartState | null;
}

export function createParts(deps: UiDeps, fx: ShopFx): { el: HTMLElement; buttons: HTMLButtonElement[]; refresh(): void } {
  const slotEls = Array.from({ length: MAX_FITTED }, () => h('div', { class: 'sh-slot' }));
  const slotsLabel = h('span', { class: 'sh-slots-label u-display' });
  const slots = h('div', { class: 'sh-slots' }, h('div', { class: 'sh-slots-head' }, slotsLabel, h('span', { class: 'sh-slots-note' }, SHOP.slotsNote)), h('div', { class: 'sh-slots-row' }, ...slotEls));

  const cards: PartCard[] = PARTS.map((part, i) => {
    const c = PART_COLORS[part];
    const actionIcon = h('span', { class: 'sh-act-icon' });
    const actionText = h('span', null);
    const action = h('button', { class: 'u-btn sh-act', type: 'button' }, actionIcon, actionText);
    const ribbon = h('span', { class: 'u-ribbon u-ribbon--sky sh-bd-ribbon' }, SHOP.fitted);
    const el = h(
      'article',
      { class: 'sh-card sh-pt', style: `--tile:${c.tile};--ink:${c.ink};--i:${i}` },
      h('span', { class: 'sh-up-icon', html: PART_ICONS[part] }),
      h('div', { class: 'sh-up-head' }, h('h3', { class: 'sh-name' }, PART_NAMES[part]), h('p', { class: 'sh-blurb' }, PART_BLURBS[part])),
      action,
      ribbon,
    );
    const card: PartCard = { part, el, action, actionText, actionIcon, ribbon, state: null };
    action.addEventListener('click', () => press(card));
    return card;
  });

  function press(card: PartCard): void {
    const state = deps.shop.partState(card.part);
    if (state === 'ok' && deps.shop.buyPart(card.part)) {
      deps.bus.emit('ui:click', { kind: 'confirm' });
      celebrate(fx, card.el, card.action, SHOP.newPart);
      return;
    }
    if (state === 'owned' && deps.shop.fitPart(card.part)) {
      deps.bus.emit('ui:click', { kind: 'confirm' });
      pop(card.el, 'u-pop');
      return;
    }
    if (state === 'fitted' && deps.shop.unfitPart(card.part)) {
      deps.bus.emit('ui:click', { kind: 'back' });
      pop(card.el, 'u-wobble');
      return;
    }
    deps.bus.emit('ui:click', { kind: 'deny' });
    pop(card.el, 'u-shake');
    if (state === 'poor') fx.flashCoins();
  }

  function lockText(part: PartId): string {
    const need = deps.economy.part(part).needs;
    if (need === 'docked') return SHOP.lockedDocked;
    if (need === 'orbit') return SHOP.lockedOrbit;
    return SHOP.locked(AREA_NAMES[need ?? 'coast']);
  }

  function refresh(): void {
    const save = deps.store.get();
    slotsLabel.textContent = SHOP.slots(save.fitted.length, MAX_FITTED);
    slotEls.forEach((slot, i) => {
      const part = save.fitted[i];
      slot.classList.toggle('is-empty', !part);
      slot.replaceChildren(
        part ? h('span', { class: 'sh-slot-icon', style: `--tile:${PART_COLORS[part].tile}`, html: PART_ICONS[part] }) : h('span', { class: 'sh-slot-icon' }),
        h('span', { class: 'sh-slot-name' }, part ? PART_NAMES[part] : SHOP.empty),
      );
    });
    for (const card of cards) {
      const state = deps.shop.partState(card.part);
      const info = deps.economy.part(card.part);
      card.action.className = 'u-btn sh-act';
      let icon = '';
      let text = '';
      switch (state) {
        case 'fitted': icon = icons.check; text = SHOP.takeOff; card.action.classList.add('is-selected'); break;
        case 'owned': icon = icons.plus; text = SHOP.fit; card.action.classList.add('is-owned'); break;
        case 'ok': icon = icons.coin; text = `${SHOP.buy} ${formatCoins(info.cost)}`; card.action.classList.add('u-btn--gold'); break;
        case 'poor': icon = icons.coin; text = formatCoins(info.cost); card.action.classList.add('is-poor'); break;
        case 'locked': icon = icons.lock; text = lockText(card.part); card.action.classList.add('is-locked'); break;
      }
      card.actionIcon.innerHTML = icon;
      card.actionText.textContent = text;
      card.action.setAttribute('aria-pressed', state === 'fitted' ? 'true' : 'false');
      card.action.setAttribute('aria-label', `${PART_NAMES[card.part]}: ${state === 'poor' ? SHOP.tooDear(formatCoins(info.cost)) : state === 'ok' ? SHOP.buyFor(formatCoins(info.cost)) : text}`);
      for (const s of ['fitted', 'owned', 'ok', 'poor', 'locked'] as const) card.el.classList.toggle(`is-${s}`, state === s);
      card.ribbon.classList.toggle('u-hidden', state !== 'fitted');
      if (state === 'fitted' && card.state !== null && card.state !== 'fitted') pop(card.ribbon, 'sh-ribbon-in');
      card.state = state;
    }
  }

  const el = h('div', { class: 'sh-parts' }, slots, h('div', { class: 'sh-grid sh-grid--parts' }, ...cards.map((c) => c.el)));
  return { el, buttons: cards.map((c) => c.action), refresh };
}
