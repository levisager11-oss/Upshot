/**
 * Region titles: when the rocket flies into a region, its name swings in as a little title card
 * (the region's stamp and colour, as on the menu and the route strip), holds for a moment and
 * leaves. The first visit adds a "New region!" ribbon and the coin bonus the flight will pay for
 * it. In Beyond the card is smaller and quicker.
 *
 * Built once and reused: nothing is added to the page during a flight. One card at a time; a new
 * region replaces the card that is up.
 */
import './regionTitle.css';
import { DOCK_X } from '../../core/constants';
import type { RegionId, RegionSpan } from '../../core/types';
import { REGION_BONUS_COINS } from '../../data/upgrades';
import { REGION_NAMES } from '../../strings/common';
import { REGION_TITLE } from '../../strings/ending';
import type { Screen, UiDeps } from '../contracts';
import { REGION_COLORS as ROUTE_COLORS } from '../hud/route';
import { formatCoins, h, reducedMotion } from '../kit/dom';
import { icons } from '../kit/icons';
import { BEYOND_STAR, REGION_ICONS } from '../menu/art';

/** Each region's art, as a flat list to swap between (all built once). */
const IDS: readonly RegionId[] = ['meadows', 'coast', 'desert', 'mountains', 'city', 'spaceport'];

export function createRegionTitle(deps: UiDeps): Screen {
  const { bus, game } = deps;

  const arts = IDS.map((id) => h('i', { class: 'rt-art', 'data-id': id, html: REGION_ICONS[id] }));
  const badge = h('span', { class: 'rt-badge' }, ...arts);
  const kickerText = document.createTextNode('');
  const kicker = h('span', { class: 'rt-kicker u-ribbon' }, kickerText);
  const kickerStar = h('i', { class: 'rt-kicker__star', html: BEYOND_STAR });
  kicker.prepend(kickerStar);
  const nameText = document.createTextNode('');
  const name = h('b', { class: 'rt-name u-display' }, nameText);
  const bonusText = document.createTextNode('');
  const bonus = h('span', { class: 'rt-bonus' }, h('i', { class: 'rt-bonus__coin', html: icons.coin }), bonusText);
  const shine = h('i', { class: 'rt-shine' });
  const card = h('div', { class: 'rt-card' }, badge, h('span', { class: 'rt-text' }, kicker, name), bonus, shine);
  const el = h('div', { class: 'rt', 'aria-live': 'polite' }, card);
  el.style.visibility = 'hidden';
  deps.root.append(el);

  let anims: Animation[] = [];
  let active = false;

  const stop = (): void => {
    for (const a of anims) a.cancel();
    anims = [];
    el.style.visibility = 'hidden';
  };

  const play = (span: RegionSpan, first: boolean): void => {
    stop();
    const beyond = span.lap > 0 || span.start >= DOCK_X;
    const id = span.id;
    for (const a of arts) a.classList.toggle('is-on', a.dataset.id === id);
    nameText.data = REGION_NAMES[id];
    el.style.setProperty('--c', ROUTE_COLORS[id]);
    el.classList.toggle('rt--small', beyond);
    el.classList.toggle('rt--first', first);
    // Kicker: "New region!" the first time, "Beyond" out there, nothing otherwise.
    const kick = first ? REGION_TITLE.newRegion : beyond ? REGION_TITLE.beyond : '';
    kickerText.data = kick;
    kicker.classList.toggle('u-hidden', !kick);
    kicker.classList.toggle('rt-kicker--beyond', !first && beyond);
    // The bonus the flight pays for reaching it the first time (see economy.payout).
    const coins = first && span.lap === 0 ? Math.max(0, Math.round(REGION_BONUS_COINS[id] * game.stats().coinValue)) : 0;
    bonusText.data = REGION_TITLE.bonus(formatCoins(coins));
    bonus.classList.toggle('u-hidden', coins <= 0);
    el.style.visibility = 'visible';

    const calm = reducedMotion();
    const hold = beyond ? 1100 : first ? 1900 : 1600;
    const inMs = calm ? 200 : beyond ? 320 : 480;
    const outMs = calm ? 250 : 380;
    const total = inMs + hold + outMs;
    const at = (ms: number): number => ms / total;
    const cardFrames: Keyframe[] = calm
      ? [{ opacity: 0 }, { opacity: 1, offset: at(inMs) }, { opacity: 1, offset: at(inMs + hold) }, { opacity: 0 }]
      : [
          { opacity: 0, transform: 'translateX(-46px) rotate(-7deg) scale(0.7)' },
          { opacity: 1, transform: 'translateX(6px) rotate(1deg) scale(1.06)', offset: at(inMs * 0.65) },
          { opacity: 1, transform: 'rotate(-1.5deg) scale(1)', offset: at(inMs) },
          { opacity: 1, transform: 'rotate(-1.5deg) scale(1)', offset: at(inMs + hold) },
          { opacity: 0, transform: 'translateY(-22px) rotate(-3deg) scale(0.9)' },
        ];
    anims.push(card.animate(cardFrames, { duration: total, easing: 'ease-out', fill: 'both' }));
    if (!calm) {
      anims.push(badge.animate(
        [
          { transform: 'scale(0) rotate(-120deg)' },
          { transform: 'scale(1.25) rotate(10deg)', offset: 0.6 },
          { transform: 'scale(1) rotate(0deg)' },
        ],
        { duration: inMs + 160, delay: inMs * 0.35, easing: 'ease-out', fill: 'backwards' },
      ));
      anims.push(name.animate(
        [{ letterSpacing: '0.18em', opacity: 0 }, { letterSpacing: '0.02em', opacity: 1 }],
        { duration: inMs + 120, delay: inMs * 0.25, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)', fill: 'backwards' },
      ));
      anims.push(shine.animate([{ transform: 'translateX(-120%) skewX(-20deg)' }, { transform: 'translateX(420%) skewX(-20deg)' }], { duration: 700, delay: inMs, easing: 'ease-in-out', fill: 'both' }));
      if (kick) anims.push(kicker.animate(
        [{ transform: 'scale(2.4) rotate(-16deg)', opacity: 0 }, { transform: 'scale(0.9) rotate(-2deg)', opacity: 1, offset: 0.6 }, { transform: 'rotate(-4deg)', opacity: 1 }],
        { duration: 420, delay: inMs + 60, easing: 'ease-out', fill: 'backwards' },
      ));
      if (coins > 0) anims.push(bonus.animate(
        [{ transform: 'translateY(14px) scale(0.4)', opacity: 0 }, { transform: 'translateY(-4px) scale(1.15)', opacity: 1, offset: 0.6 }, { transform: 'none', opacity: 1 }],
        { duration: 420, delay: inMs + 260, easing: 'ease-out', fill: 'backwards' },
      ));
    }
    const main = anims[0]!;
    main.onfinish = () => {
      if (anims[0] === main) stop();
    };
    if (game.paused) for (const a of anims) a.pause();
  };

  bus.on('region', ({ span, first }) => {
    if (!active || game.phase !== 'flight') return;
    // High above the land on a flight through the Sky Gate, the land's names are not news.
    const s = game.flight();
    if (s?.orbit && s.y > 1000) return;
    play(span, first);
  });
  bus.on('phase', ({ to }) => {
    active = to === 'flight';
    if (!active) stop();
  });
  bus.on('pause', ({ paused }) => {
    for (const a of anims) {
      if (paused) a.pause();
      else a.play();
    }
  });

  return {};
}
