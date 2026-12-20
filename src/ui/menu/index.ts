/** Main menu: the big UPSHOT logo over the live catapult scene, Play, the route so far. */
import './menu.css';
import { REGION_ORDER } from '../../core/constants';
import { GAME_TITLE, REGION_NAMES } from '../../strings/common';
import { MENU } from '../../strings/meta';
import type { Screen, UiDeps } from '../contracts';
import { button, countUp, formatDistance, h, show } from '../kit/dom';
import { icons } from '../kit/icons';
import { BEYOND_STAR, REGION_COLORS, REGION_ICONS, TROPHY } from './art';
import { currentMissions } from '../../sim/missions';
import { missionText } from '../../strings/missions';
import { AREA_COLORS, AREA_ICONS, CLIPBOARD } from '../missions';
import { formatCoins } from '../kit/dom';
import { arrowMove, isWide, nativeActivate, onKeys } from './common';

export function createMenu(deps: UiDeps): Screen {
  const { bus, store, game } = deps;

  // ── Logo: the word climbs like a shot, with a dashed trail and a little rocket at its tip.
  const letters = GAME_TITLE.toUpperCase().split('');
  const word = h('span', { class: 'mn-word', 'aria-hidden': 'true' });
  letters.forEach((c, i) => {
    const glyph = h('span', { class: 'mn-g', 'data-c': c }, c);
    const letter = h('span', { class: `mn-l ${i < 2 ? 'mn-l--up' : 'mn-l--shot'}`, style: `--i:${i}` }, glyph);
    word.append(letter);
  });
  const trail = h('span', {
    class: 'mn-trail',
    'aria-hidden': 'true',
    html:
      '<svg viewBox="0 0 400 140" preserveAspectRatio="none"><path class="mn-trail-path" d="M6 132 C 90 120, 230 70, 384 14" fill="none"/></svg>' +
      '<span class="mn-trail-rocket"><svg viewBox="0 0 40 24"><path d="M2 12c4-5 8-5 10-5 0 2 0 8 0 10-2 0-6 0-10-5z" fill="#ffb23c"/><rect x="10" y="6" width="20" height="12" rx="4" fill="#f2583e" stroke="#0a0e2e" stroke-width="2"/><path d="M29 6c5 0 9 3 10 6-1 3-5 6-10 6z" fill="#fff3dd" stroke="#0a0e2e" stroke-width="2"/><rect x="16" y="6" width="4" height="12" fill="#fff3dd"/></svg></span>' +
      '<i class="mn-spark" style="--s:0"></i><i class="mn-spark" style="--s:1"></i><i class="mn-spark" style="--s:2"></i>',
  });
  const logo = h('h1', { class: 'mn-logo', 'aria-label': GAME_TITLE }, trail, word, h('span', { class: 'u-ribbon u-ribbon--sky mn-tag' }, MENU.tagline));

  // ── Best distance and coins.
  const bestNum = h('span', { class: 'u-display mn-chip-num' }, '0');
  const coinNum = h('span', { class: 'u-display u-display--gold mn-chip-num' }, '0');
  const stats = h(
    'div',
    { class: 'mn-stats' },
    h('div', { class: 'mn-chip mn-chip--best', 'data-ui': '' }, h('span', { class: 'mn-chip-icon', html: TROPHY }), h('span', { class: 'mn-chip-text' }, h('span', { class: 'mn-chip-label' }, MENU.best), bestNum)),
    h('div', { class: 'mn-chip mn-chip--coins', 'data-ui': '' }, h('span', { class: 'mn-chip-icon', html: icons.coin }), h('span', { class: 'mn-chip-text' }, h('span', { class: 'mn-chip-label' }, MENU.coins), coinNum)),
  );

  // ── Route: six stamps, lit as far as the player has got.
  const stamps = REGION_ORDER.map((id, i) =>
    h('span', { class: 'mn-stamp', style: `--c:${REGION_COLORS[id]};--i:${i}`, role: 'listitem', 'aria-label': REGION_NAMES[id], title: REGION_NAMES[id], html: REGION_ICONS[id] }),
  );
  const trackFill = h('i', { class: 'mn-route-fill' });
  const beyond = h('span', { class: 'mn-beyond', role: 'listitem' }, h('span', { class: 'mn-beyond-star', html: BEYOND_STAR }), h('span', null, MENU.beyond));
  const routeNote = h('p', { class: 'mn-route-note' });
  // 2.0: the next mission, a tap away from the whole list.
  const missionIcon = h('span', { class: 'mn-mission-icon' });
  const missionText_ = h('span', { class: 'mn-mission-text' });
  const missionCoins = h('b', { class: 'mn-mission-coins' });
  const missionBtn = button(bus, '', () => bus.emit('ui:open', { panel: 'missions' }), { class: 'mn-mission', label: MENU.missions });
  missionBtn.append(missionIcon, h('span', { class: 'mn-mission-body' }, h('small', null, MENU.missions), missionText_), missionCoins);
  const route = h(
    'div',
    { class: 'mn-route', 'data-ui': '' },
    h('div', { class: 'mn-route-row', role: 'list', 'aria-label': MENU.route }, h('span', { class: 'mn-route-line' }, trackFill), ...stamps, beyond),
    routeNote,
    missionBtn,
  );

  // ── Buttons.
  const play = button(bus, MENU.play, () => game.startFlight(), { class: 'u-btn--primary u-btn--big mn-play', icon: icons.play, sound: 'confirm' });
  const tile = (cls: string, icon: string, text: string, fn: () => void): HTMLButtonElement => {
    const b = button(bus, '', fn, { class: `mn-tile ${cls}` });
    b.insertAdjacentHTML('beforeend', icon);
    b.append(h('span', { class: 'mn-tile-label' }, text));
    return b;
  };
  const shopBtn = tile('mn-tile--shop', icons.shop, MENU.shop, () => game.openShop());
  const howBtn = tile('mn-tile--how', icons.help, MENU.howto, () => bus.emit('ui:open', { panel: 'howto' }));
  const setBtn = tile('mn-tile--set', icons.settings, MENU.settings, () => bus.emit('ui:open', { panel: 'settings' }));
  const tiles = h('div', { class: 'mn-tiles' }, shopBtn, howBtn, setBtn);
  const buttons = [missionBtn, play, shopBtn, howBtn, setBtn];

  const top = h('div', { class: 'mn-top' }, logo, stats);
  const bottom = h('div', { class: 'mn-bottom' }, route, h('div', { class: 'mn-actions' }, play, tiles));
  const col = h('div', { class: 'mn-col' }, top, bottom);
  const el = h('div', { class: 'u-screen mn u-hidden' }, col);
  deps.root.append(el);

  let shownCoins = 0;
  let shownBest = 0;
  let visible = false;

  const refresh = (animate: boolean): void => {
    const save = store.get();
    const farthest = Math.max(0, Math.min(REGION_ORDER.length - 1, save.farthest));
    stamps.forEach((s, i) => {
      s.classList.toggle('is-on', i <= farthest);
      s.classList.toggle('is-here', i === farthest && !save.docked);
    });
    trackFill.style.width = `${(farthest / (REGION_ORDER.length - 1)) * 100}%`;
    beyond.classList.toggle('u-hidden', !save.docked);
    route.classList.toggle('is-beyond', save.docked);
    const next = currentMissions(save, 1)[0];
    if (next) {
      missionIcon.innerHTML = AREA_ICONS[next.area];
      missionIcon.style.setProperty('--c', AREA_COLORS[next.area]);
      missionText_.textContent = missionText(next);
      missionCoins.innerHTML = `${icons.coin}<span>${formatCoins(next.coins)}</span>`;
    } else {
      missionIcon.innerHTML = CLIPBOARD;
      missionIcon.style.setProperty('--c', '#ffc533');
      missionText_.textContent = MENU.missions;
      missionCoins.innerHTML = '';
    }
    routeNote.replaceChildren(
      save.station
        ? h('b', null, MENU.stationDone)
        : save.orbit
          ? h('b', null, MENU.stationNote)
          : save.docked
        ? h('b', null, MENU.orbitNote)
        : save.farthest > 0
          ? h('span', null, `${MENU.farthest}: `, h('b', { style: `color:${REGION_COLORS[REGION_ORDER[farthest]]}` }, REGION_NAMES[REGION_ORDER[farthest]]))
          : h('span', null, MENU.goal),
    );
    const ms = animate ? 900 : 0;
    countUp(coinNum, shownCoins, save.coins, ms);
    shownCoins = save.coins;
    if (save.best > 0) {
      countUp(bestNum, shownBest, save.best, ms, formatDistance);
      shownBest = save.best;
    } else {
      bestNum.textContent = '—';
      shownBest = 0;
    }
    stats.classList.toggle('is-fresh', save.best <= 0);
  };

  const measure = (): void => {
    if (!visible) return;
    const H = window.innerHeight;
    if (isWide()) {
      const r = col.getBoundingClientRect();
      game.setInsets({ left: Math.round(r.right), right: 0, top: 0, bottom: 0 });
    } else {
      const t = top.getBoundingClientRect();
      const b = bottom.getBoundingClientRect();
      game.setInsets({ left: 0, right: 0, top: Math.round(Math.min(t.bottom, H * 0.45)), bottom: Math.round(Math.min(H - b.top, H * 0.5)) });
    }
  };

  bus.on('phase', ({ to }) => {
    const want = to === 'menu';
    if (want === visible) return;
    visible = want;
    show(el, want);
    if (want) {
      refresh(true);
      requestAnimationFrame(() => {
        measure();
        if (deps.input.device === 'keyboard' && !document.querySelector('.st:not(.u-hidden), .ht:not(.u-hidden)')) play.focus({ preventScroll: true });
      });
    } else game.setInsets({ left: 0, right: 0, top: 0, bottom: 0 });
  });
  bus.on('save', () => { if (visible) refresh(true); });
  window.addEventListener('resize', () => requestAnimationFrame(measure));

  onKeys((e) => {
    if (arrowMove(e, buttons)) return 'stop';
    return nativeActivate(e);
  }, () => visible);

  return {};
}
