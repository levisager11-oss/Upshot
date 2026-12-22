/**
 * Main menu: the cover of the comic. The live catapult scene is the picture; on it lie the masthead,
 * the corner box with the pilot, what the pilot says (the next mission), the route as a strip of
 * panels, the workshop and a big starburst that says Play.
 */
import './menu.css';
import { REGION_ORDER, TRACKS } from '../../core/constants';
import { AREA_NAMES, GAME_TITLE, REGION_NAMES, REGION_SHORT } from '../../strings/common';
import { int } from '../../strings/lang';
import { MENU, SHOP } from '../../strings/meta';
import type { Screen, UiDeps } from '../contracts';
import { button, countUp, formatCoins, formatDistance, h, show } from '../kit/dom';
import { icons } from '../kit/icons';
import { picture, pilotPic, placePic, rocketPic, starburst } from '../kit/comic';
import { masthead } from '../kit/logo';
import { currentMissions } from '../../sim/missions';
import { missionText } from '../../strings/missions';
import { arrowMove, isWide, nativeActivate, onKeys } from './common';

export function createMenu(deps: UiDeps): Screen {
  const { bus, store, game, shop } = deps;

  // ── Masthead.
  const logo = h('h1', { class: 'mn-logo', 'aria-label': GAME_TITLE },
    h('span', { html: masthead('mn') }),
    h('span', { class: 'u-caption mn-tag' }, MENU.tagline));

  // ── Corner box: issue number (the next flight), the pilot, best distance and coins.
  const issue = h('span', { class: 'mn-issue u-display' });
  const face = picture('', 'mn-face');
  const bestNum = h('b', { class: 'u-display mn-num' }, '0');
  const coinNum = h('b', { class: 'u-display mn-num' }, '0');
  const bestRow = h('span', { class: 'mn-row' }, h('small', null, MENU.best), bestNum);
  const corner = h('div', { class: 'mn-corner u-paper', 'data-ui': '' }, issue, h('span', { class: 'mn-portrait' }, face),
    bestRow, h('span', { class: 'mn-row mn-row--coins', title: MENU.coins }, h('i', { html: icons.coin }), coinNum));

  // ── What the pilot says: the next mission, a tap away from the whole list.
  const missionIcon = picture('', 'mn-say-icon');
  const missionWords = h('span', { class: 'mn-say-text' });
  const missionCoins = h('b', { class: 'mn-say-coins u-display' });
  const missionBtn = h('button', { class: 'u-bubble u-bubble--up mn-say', type: 'button', 'aria-label': MENU.missions }, missionIcon,
    h('span', { class: 'mn-say-body' }, h('small', null, MENU.missions), missionWords), missionCoins);
  missionBtn.addEventListener('click', () => { bus.emit('ui:click', { kind: 'tap' }); bus.emit('ui:open', { panel: 'missions' }); });

  // ── The route: one panel for every place, grey until the player has been there.
  const panel = (pic: string, name: string, i: number, short = name): HTMLElement =>
    h('span', { class: 'mn-panel', style: `--i:${i}`, role: 'listitem', 'aria-label': name, title: name },
      picture(pic, 'mn-panel-pic'), h('span', { class: 'mn-panel-q u-display' }, '?'), h('span', { class: 'mn-panel-name' }, short));
  const panels = [...REGION_ORDER.map((id, i) => panel(placePic(id), REGION_NAMES[id], i, REGION_SHORT[id])), panel(placePic('orbit'), AREA_NAMES.orbit, 6)];
  const me = picture('', 'mn-strip-me');
  const routeNote = h('p', { class: 'mn-note u-caption' });
  const strip = h('div', { class: 'mn-strip', 'data-ui': '' }, routeNote, h('div', { class: 'mn-panels u-paper', role: 'list', 'aria-label': MENU.route }, ...panels));

  // ── Buttons.
  const play = h('button', { class: 'u-burst mn-play', type: 'button', html: starburst('#ffd83d', '#f2452f', 15, 4) }, h('span', { class: 'u-pow' }, MENU.play));
  play.addEventListener('click', () => { bus.emit('ui:click', { kind: 'confirm' }); game.startFlight(); });
  const shopPic = picture('', 'mn-shop-pic');
  const shopBadge = h('b', { class: 'mn-shop-badge', html: starburst('#0a0e2e', '#f2452f', 12, 2) }, h('span', { class: 'u-display' }));
  const shopBtn = button(bus, '', () => game.openShop(), { class: 'mn-shop' });
  shopBtn.append(shopPic, h('span', { class: 'mn-shop-name' }, MENU.shop), shopBadge);
  const howBtn = button(bus, '', () => bus.emit('ui:open', { panel: 'howto' }), { class: 'u-btn--icon mn-how', icon: icons.help, label: MENU.howto });
  const setBtn = button(bus, '', () => bus.emit('ui:open', { panel: 'settings' }), { class: 'u-btn--icon mn-set', icon: icons.settings, label: MENU.settings });
  const tools = h('div', { class: 'mn-tools' }, howBtn, setBtn);
  const buttons = [missionBtn, play, shopBtn, howBtn, setBtn];

  const top = h('div', { class: 'mn-top' }, corner, logo);
  const bottom = h('div', { class: 'mn-bottom' }, strip, tools, shopBtn, play);
  const el = h('div', { class: 'u-screen u-page mn u-hidden' }, top, missionBtn, bottom);
  deps.root.append(el);

  let shownCoins = 0;
  let shownBest = 0;
  let visible = false;

  const refresh = (animate: boolean): void => {
    const save = store.get();
    const farthest = Math.max(0, Math.min(REGION_ORDER.length - 1, save.farthest));
    const here = save.orbit ? 6 : farthest;
    panels.forEach((s, i) => {
      const on = i <= here;
      s.classList.toggle('is-on', on);
      s.classList.toggle('is-here', i === here);
      const name = i < 6 ? REGION_NAMES[REGION_ORDER[i]!] : AREA_NAMES.orbit;
      s.setAttribute('aria-label', i === here ? `${name}: ${MENU.here}` : on ? name : `${name}: ${MENU.secret}`);
      if (i === here && me.parentElement !== s) s.append(me);
    });
    for (const [img, src] of [[me, rocketPic(save.body)], [shopPic, rocketPic(save.body)], [face, pilotPic(save.body)]] as const) if (!img.src.endsWith(src)) img.src = src;
    issue.textContent = MENU.issue(int(save.stats.flights + 1));

    const next = currentMissions(save, 1)[0];
    missionIcon.src = placePic(next?.area ?? 'beyond');
    missionWords.textContent = next ? missionText(next) : MENU.missions;
    missionCoins.innerHTML = next ? `${icons.coin}<span>${formatCoins(next.coins)}</span>` : '';

    routeNote.textContent = save.station ? MENU.stationDone : save.orbit ? MENU.stationNote : save.docked ? MENU.orbitNote : MENU.goal;
    const ready = TRACKS.filter((t) => shop.upgradeState(t) === 'ok').length;
    shopBadge.lastElementChild!.textContent = String(ready);
    show(shopBadge, ready > 0);
    shopBtn.setAttribute('aria-label', ready > 0 ? `${MENU.shop}: ${SHOP.upgrades} (${ready})` : MENU.shop);

    const ms = animate ? 900 : 0;
    countUp(coinNum, shownCoins, save.coins, ms);
    shownCoins = save.coins;
    if (save.best > 0) {
      countUp(bestNum, shownBest, save.best, ms, formatDistance);
      shownBest = save.best;
    } else {
      bestNum.textContent = '0 m';
      shownBest = 0;
    }
  };

  /** Tells the camera which part of the picture the lettering leaves free. */
  const measure = (): void => {
    if (!visible) return;
    const W = window.innerWidth;
    const H = window.innerHeight;
    const t = top.getBoundingClientRect();
    const b = bottom.getBoundingClientRect();
    if (isWide()) game.setInsets({ left: Math.round(W * 0.24), right: 0, top: 0, bottom: Math.round(Math.min(H - b.top, H * 0.32)) });
    else game.setInsets({ left: 0, right: 0, top: Math.round(Math.min(missionBtn.getBoundingClientRect().bottom || t.bottom, H * 0.42)), bottom: Math.round(Math.min(H - b.top, H * 0.46)) });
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
