/**
 * The mission card at the catapult (2.0): while the launch bars swing, the next few missions sit in
 * the top left corner, so every flight starts with something to aim for. Gone once the rocket flies.
 */
import { currentMissions } from '../../sim/missions';
import { LAUNCH } from '../../strings/flight';
import { missionText } from '../../strings/missions';
import type { Screen, UiDeps } from '../contracts';
import { formatCoins, h, pop, show } from '../kit/dom';
import { icons } from '../kit/icons';
import { AREA_COLORS, AREA_ICONS, CLIPBOARD } from './index';

export function createMissionCard(deps: UiDeps): Screen {
  const { bus, store } = deps;
  const list = h('div', { class: 'mc-list' });
  const el = h('div', { class: 'mc u-hidden', 'aria-live': 'polite' }, h('p', { class: 'mc-head u-display' }, h('span', { class: 'mc-head-icon', html: CLIPBOARD }), LAUNCH.missions), list);
  deps.root.append(el);

  bus.on('phase', ({ to }) => {
    // Not on the very first flight: that one is about the launch bars and their hints.
    const want = to === 'launch' && store.get().stats.flights > 0;
    const missions = want ? currentMissions(store.get()) : [];
    show(el, want && missions.length > 0);
    if (!want || missions.length === 0) return;
    list.replaceChildren(
      ...missions.map((m, i) =>
        h('div', { class: 'mc-item', style: `--c:${AREA_COLORS[m.area]};--i:${i}` },
          h('span', { class: 'mc-icon', html: AREA_ICONS[m.area] }),
          h('span', { class: 'mc-text' }, missionText(m)),
          h('span', { class: 'mc-coins' }, h('span', { class: 'mc-coin', html: icons.coin }), formatCoins(m.coins))),
      ),
    );
    pop(el, 'u-slide-up');
  });
  return {};
}
