/**
 * Results: the last page of the flight's comic, revealed in stages. The pictures taken on the way
 * land on the page, the distance counts up huge, NEW BEST slams in, the coins arrive line
 * by line and fly into the total, the way to the next region fills in, then the buttons pop up.
 * A tap anywhere (or Enter) jumps to the end.
 */
import './results.css';
import { DOCK_X, TRACKS } from '../../core/constants';
import type { FlightResult } from '../../core/types';
import { AREA_NAMES, REGION_NAMES } from '../../strings/common';
import { MISSIONS } from '../../data/missions';
import { currentMissions } from '../../sim/missions';
import { missionText } from '../../strings/missions';
import { HUD, RESULTS } from '../../strings/flight';
import { dec, int } from '../../strings/lang';
import type { Screen, UiDeps } from '../contracts';
import { burst, button, countUp, dropClick, formatCoins, h, pop, reducedMotion, show } from '../kit/dom';
import { icons } from '../kit/icons';
import { FLAG_SVG, PORT_SVG, nextOnRoute, routeSegments, routeShare, splitDistance } from '../hud/route';
import { picture, rocketPic } from '../kit/comic';
import { createReveal, type Step } from './reveal';
import { CLIPBOARD } from '../menu/art';

const STAR = '<svg viewBox="0 0 24 24"><path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5-4.8-4.6 6.6-.9z" fill="#ffc533" stroke="#0a0e2e" stroke-width="1.8" stroke-linejoin="round"/></svg>';
const LINE_ICONS = {
  collected: icons.coin,
  distance: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="#f2452f" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3 17c4-9 10-11 18-10"/><path d="M17 4l4 3-3 4"/></svg>',
  perfect: STAR,
  best: FLAG_SVG,
  region: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 20l7-11 4 6 3-4 6 9z" fill="#7be07f" stroke="#0a0e2e" stroke-width="2" stroke-linejoin="round"/><circle cx="17" cy="6" r="3" fill="#ffc533" stroke="#0a0e2e" stroke-width="2"/></svg>',
  mission: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="3" width="16" height="19" rx="3" fill="#fff8ec" stroke="#0a0e2e" stroke-width="2"/><rect x="8" y="1.5" width="8" height="4" rx="1.5" fill="#ff7a4d" stroke="#0a0e2e" stroke-width="1.8"/><path d="M8 13l3 3 5-6" fill="none" stroke="#2e9e83" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  station: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="none" stroke="#0a0e2e" stroke-width="5"/><circle cx="12" cy="12" r="8" fill="none" stroke="#7be07f" stroke-width="2.6"/><rect x="10" y="10" width="4" height="4" rx="1" fill="#fff8ec" stroke="#0a0e2e" stroke-width="1.4"/></svg>',
};

export function createResults(deps: UiDeps): Screen {
  const { bus, game, store, shop, input } = deps;

  /* Hero: headline, distance, NEW BEST, the way ahead. Floats over the game. */
  const head = h('p', { class: 'rs-head u-pow u-pow--hot' });
  const distNum = h('span', { class: 'rs-dist__num' });
  const distUnit = h('span', { class: 'rs-dist__unit' });
  const dist = h('p', { class: 'rs-dist u-pow' }, distNum, distUnit);
  const bestSub = h('span', { class: 'rs-best__sub' });
  const best = h('div', { class: 'rs-best' }, h('span', { class: 'u-ribbon u-ribbon--hot rs-best__ribbon' }, RESULTS.newBest), bestSub);

  const strip = routeSegments('rs-route');
  const stripShade = h('i', { class: 'rs-route__shade' });
  const stripBest = h('div', { class: 'rs-route__mover' }, h('i', { class: 'rs-route__flag', html: FLAG_SVG }));
  const me = picture('', 'rs-route__me');
  const stripMe = h('div', { class: 'rs-route__mover rs-route__mover--me' }, me);
  const nextLabel = h('p', { class: 'rs-next__label' });
  const nextMission = h('p', { class: 'rs-next__mission' });
  const next = h('div', { class: 'rs-next u-paper' }, nextLabel,
    h('div', { class: 'rs-route' }, strip.el, stripShade, stripBest, stripMe, h('i', { class: 'rs-route__port', html: PORT_SVG })), nextMission);

  // On short sideways phones the Shop button shares a row with Fly again, so the tip sits in the hero there.
  const tipSide = h('div', { class: 'rs-tip rs-tip--side u-hidden' }, RESULTS.shopHint);
  /* The story of the flight in up to three pictures. */
  const story = h('div', { class: 'rs-story' });
  const hero = h('div', { class: 'rs-hero' }, story, head, dist, best, next, tipSide);

  /* Card: coin lines, total, buttons. */
  const lines = h('div', { class: 'rs-lines' });
  const totalNum = h('b', { class: 'rs-total__num u-display' });
  const totalIcon = h('span', { class: 'rs-total__icon', html: icons.coin });
  const total = h('div', { class: 'rs-total' }, h('span', { class: 'rs-total__label' }, RESULTS.total), h('span', { class: 'rs-total__val' }, totalIcon, totalNum));

  const again = button(bus, RESULTS.flyAgain, () => game.startFlight(), { class: 'u-btn--primary u-btn--big rs-again', sound: 'confirm' });
  const shopPic = picture('', 'rs-shop__pic');
  const shopBtn = button(bus, RESULTS.shop, () => game.openShop(), { class: 'u-btn--gold rs-shop' });
  shopBtn.prepend(shopPic);
  const badge = h('b', { class: 'rs-badge' });
  const tip = h('div', { class: 'rs-tip u-hidden' }, RESULTS.shopHint);
  const shopWrap = h('span', { class: 'rs-shopwrap' }, shopBtn, badge, tip);
  const menuBtn = button(bus, '', () => game.openMenu(), { class: 'u-btn--icon rs-menu', icon: icons.home, label: RESULTS.menu, sound: 'back' });
  const missionsBtn = button(bus, '', () => bus.emit('ui:open', { panel: 'missions' }), { class: 'u-btn--icon rs-menu rs-missions', icon: CLIPBOARD, label: RESULTS.missions });
  const buttons = h('div', { class: 'rs-buttons' }, again, h('div', { class: 'rs-buttons__row' }, shopWrap, missionsBtn, menuBtn));
  const card = h('div', { class: 'rs-card u-paper' }, lines, total, buttons);

  const el = h('div', { class: 'rs u-screen u-page u-hidden', 'data-ui': '' }, hero, card);
  deps.root.append(el);

  let steps: Step[] = [];
  const staged = createReveal(reducedMotion);
  let finishers: (() => void)[] = [];
  let shown = false;
  let holdTimer = 0;
  let runningTotal = 0;

  const reveal = (node: HTMLElement, cls = 'u-slide-up', instant = false): void => {
    node.classList.remove('rs-wait');
    if (!instant && !reducedMotion()) pop(node, cls);
    // On short screens the lines scroll (results.css): keep the newest one in view.
    if (node.parentElement === lines && lines.scrollHeight > lines.clientHeight + 1) {
      const a = node.getBoundingClientRect();
      const b = lines.getBoundingClientRect();
      if (a.bottom > b.bottom) lines.scrollTop += a.bottom - b.bottom;
    }
  };
  const tick = (step: number): void => bus.emit('ui:count', { step });

  const center = (node: HTMLElement): { x: number; y: number } => {
    const r = node.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  };

  /** The end of the reveal, however it was reached: nothing may stay hidden, least of all the buttons. */
  const settle = (): void => {
    for (const n of el.querySelectorAll('.rs-wait')) n.classList.remove('rs-wait');
    insets();
  };

  const skip = (): void => {
    if (!staged.running) return;
    for (const f of finishers) f();
    finishers = [];
    // The buttons land under the finger that skipped: that same tap must not press one.
    card.classList.add('rs-hold');
    window.clearTimeout(holdTimer);
    holdTimer = window.setTimeout(() => card.classList.remove('rs-hold'), 350);
    staged.skip();
  };

  const build = (r: FlightResult): void => {
    const s = r.summary;
    const p = r.payout;
    const variants = RESULTS.headline[s.endReason];
    head.textContent = variants[s.seed % variants.length] ?? variants[0]!;
    el.dataset.end = s.endReason;
    me.src = shopPic.src = rocketPic(store.get().body);
    const shots = deps.shots().map((shot, i) => {
      const words = shot.kind === 'peak' ? RESULTS.story.peak(splitDistance(shot.height).join(' ')) : shot.kind === 'end' ? RESULTS.story.end[s.endReason] : RESULTS.story.launch;
      return h('figure', { class: 'rs-shot rs-wait', style: `--i:${i}` }, shot.canvas, h('figcaption', { class: 'u-caption' }, words));
    });
    story.replaceChildren(...shots);
    story.style.setProperty('--n', String(shots.length));
    show(story, shots.length > 0);
    const [finalNum, unit] = splitDistance(s.distance);
    const km = unit === 'km';
    const fmtDist = (v: number): string => (km ? dec(v / 1000, 1) : int(v));
    distNum.textContent = '0';
    distUnit.textContent = unit;
    void finalNum;

    // Best and the way ahead.
    const gain = r.previousBest > 0 ? s.distance - r.previousBest : 0;
    bestSub.textContent = gain > 0 ? RESULTS.beatBy(splitDistance(gain).join(' ')) : '';
    show(best, r.newBest);
    const bestNow = Math.max(r.previousBest, s.distance);
    stripBest.style.transform = `translateX(${(routeShare(r.newBest ? r.previousBest : bestNow) * 100).toFixed(2)}%)`;
    stripBest.classList.toggle('u-hidden', (r.newBest ? r.previousBest : bestNow) <= 0);
    stripMe.style.transform = 'translateX(0%)';
    stripShade.style.transform = 'scaleX(1)';
    const ahead = nextOnRoute(s.distance);
    if (ahead && s.distance < DOCK_X) {
      const [n, u] = splitDistance(ahead.at - s.distance);
      nextLabel.textContent = ahead.id === 'spaceport' ? RESULTS.toSpaceport(`${n} ${u}`) : RESULTS.toNext(`${n} ${u}`, REGION_NAMES[ahead.id]);
    } else {
      const span = game.world.regionAt(s.distance);
      const nextSpan = game.world.regionAt(span.end + 1);
      const [n, u] = splitDistance(span.end - s.distance);
      nextLabel.textContent = `${RESULTS.beyond} · ${HUD.nextIn(REGION_NAMES[nextSpan.id], `${n} ${u}`)}`;
    }

    // The next mission to aim for (after this flight's ones are in the save).
    const upNext = currentMissions(store.get(), 1)[0];
    nextMission.textContent = upNext ? `${RESULTS.nextMission}: ${missionText(upNext)}` : '';
    show(nextMission, !!upNext);

    // Coin lines: the ones worth showing.
    type Line = { icon: string; label: string; coins: number };
    const list: Line[] = [
      { icon: LINE_ICONS.collected, label: RESULTS.lines.collected, coins: p.collected },
      { icon: LINE_ICONS.distance, label: RESULTS.lines.distance, coins: p.distance },
    ];
    if (p.perfect > 0) list.push({ icon: LINE_ICONS.perfect, label: RESULTS.lines.perfect, coins: p.perfect });
    if (p.best > 0) list.push({ icon: LINE_ICONS.best, label: RESULTS.lines.best, coins: p.best });
    if (p.regions.length > 2) list.push({ icon: LINE_ICONS.region, label: RESULTS.lines.regions(p.regions.length), coins: p.regions.reduce((a, b) => a + b.coins, 0) });
    else for (const reg of p.regions) list.push({ icon: LINE_ICONS.region, label: RESULTS.lines.region(REGION_NAMES[reg.region]), coins: reg.coins });
    // 2.0: the Orbit Station, missions (one line each, or one for many) and full mission lists.
    if (p.station > 0) list.push({ icon: LINE_ICONS.station, label: RESULTS.lines.station, coins: p.station });
    if (p.missions.length > 2) list.push({ icon: LINE_ICONS.mission, label: RESULTS.lines.missions(p.missions.length), coins: p.missions.reduce((a, b) => a + b.coins, 0) });
    else for (const m of p.missions) {
      const def = MISSIONS.find((d) => d.id === m.id);
      if (def) list.push({ icon: LINE_ICONS.mission, label: RESULTS.lines.mission(missionText(def)), coins: m.coins });
    }
    for (const a of p.areas) list.push({ icon: LINE_ICONS.mission, label: RESULTS.lines.area(AREA_NAMES[a.area]), coins: a.coins });
    const rows = list.map((l) => {
      const val = h('b', { class: 'rs-line__val' }, '+0');
      const bonus = l.icon === LINE_ICONS.region || l.icon === LINE_ICONS.best || l.icon === LINE_ICONS.mission || l.icon === LINE_ICONS.station;
      // The amount comes before the words (CSS shows it after them), so that in the small box it
      // can float at the end of the first row and a long label wraps under it (results.css).
      const row = h('div', { class: `rs-line rs-wait${bonus ? ' rs-line--bonus' : ''}` },
        h('span', { class: 'rs-line__icon', html: l.icon }), val, h('span', { class: 'rs-line__label' }, l.label));
      return { row, val, coins: l.coins };
    });
    lines.replaceChildren(...rows.map((x) => x.row));
    runningTotal = 0;
    totalNum.textContent = '0';

    // Shop badge: upgrades affordable right now.
    const ready = TRACKS.filter((t) => shop.upgradeState(t) === 'ok').length;
    badge.textContent = String(ready);
    show(badge, ready > 0);
    shopWrap.setAttribute('title', ready > 0 ? RESULTS.shopBadge(ready) : '');
    shopBtn.setAttribute('aria-label', ready > 0 ? `${RESULTS.shop}: ${RESULTS.shopBadge(ready)}` : RESULTS.shop);
    const showTip = !store.get().hints.includes('shop');
    for (const t of [tip, tipSide]) {
      show(t, false);
      t.classList.remove('is-gone');
    }

    for (const n of [head, dist, next, card, total, buttons]) n.classList.add('rs-wait');
    best.classList.add('rs-wait');

    // The reveal, step by step.
    steps = [
      ...shots.map((shot, n): Step => ({ wait: n === 0 ? 120 : 260, run: (i) => reveal(shot, 'rs-slam', i) })),
      { wait: 120, run: (i) => reveal(head, 'u-slam', i) },
      {
        wait: 160,
        run: (i) => {
          reveal(dist, 'u-slam', i);
          if (i) distNum.textContent = fmtDist(s.distance);
          else finishers.push(countUp(distNum, 0, s.distance, 1100, fmtDist));
        },
      },
    ];
    if (r.newBest) {
      steps.push({
        wait: 1150,
        run: (i) => {
          reveal(best, 'rs-slam', i);
          if (!i) {
            pop(dist, 'u-wobble');
            const c = center(best);
            burst(c.x, c.y, { count: 14, svg: STAR, size: 22, spread: 130 });
          }
        },
      });
    }
    steps.push({ wait: r.newBest ? 600 : 1150, run: (i) => { reveal(card, 'u-slide-up', i); reveal(total, 'u-pop', i); } });
    rows.forEach((row, n) => {
      steps.push({
        wait: n === 0 ? 350 : 520,
        run: (i) => {
          reveal(row.row, 'u-slide-up', i);
          const from = runningTotal;
          runningTotal += row.coins;
          const to = runningTotal;
          const fmt = (v: number): string => `+${formatCoins(v)}`;
          if (i) {
            row.val.textContent = fmt(row.coins);
            totalNum.textContent = formatCoins(to);
            return;
          }
          finishers.push(countUp(row.val, 0, row.coins, 420, fmt, tick));
          if (row.coins > 0) {
            const a = center(row.val);
            const b = center(totalIcon);
            window.setTimeout(() => {
              if (!staged.running) return;
              burst(a.x, a.y, { count: Math.min(8, 2 + Math.ceil(row.coins / 40)), to: b, spread: 50, size: 20 });
              finishers.push(countUp(totalNum, from, to, 380, formatCoins));
              window.setTimeout(() => pop(totalIcon, 'rs-gulp'), 420);
            }, 300);
          }
        },
      });
    });
    steps.push({
      wait: 650,
      run: (i) => {
        totalNum.textContent = formatCoins(p.total);
        reveal(next, 'u-slide-up', i);
        const share = routeShare(s.distance);
        // Let the rocket travel along the strip.
        const go = (): void => {
          stripMe.style.transform = `translateX(${(share * 100).toFixed(2)}%)`;
          stripShade.style.transform = `scaleX(${1 - share})`;
        };
        next.classList.toggle('is-instant', i);
        if (i) go();
        else requestAnimationFrame(() => requestAnimationFrame(go));
      },
    });
    steps.push({
      wait: 700,
      run: (i) => {
        reveal(buttons, 'u-pop', i);
        if (ready > 0 && !i) window.setTimeout(() => pop(shopWrap, 'u-wobble'), 300);
        if (showTip) {
          for (const t of [tip, tipSide]) {
            show(t, true);
            if (!i) pop(t, 'u-drop');
            window.setTimeout(() => t.classList.add('is-gone'), 5500);
          }
          store.update((d) => {
            if (!d.hints.includes('shop')) d.hints.push('shop');
          });
        }
        // After this key press is over, or Enter would press the button it just landed on.
        if (input.device !== 'touch') requestAnimationFrame(() => { if (shown) again.focus({ preventScroll: true }); });
        insets();
      },
    });
  };

  /** Tells the camera where the picture is free, so the rocket shows between the words and the card. */
  const insets = (): void => {
    if (!shown) return;
    const r = card.getBoundingClientRect();
    const top = Math.round(hero.getBoundingClientRect().bottom);
    if (window.innerWidth > window.innerHeight) game.setInsets({ right: Math.round(window.innerWidth - r.left), bottom: 0, top });
    else game.setInsets({ bottom: Math.round(window.innerHeight - r.top), right: 0, top });
  };

  bus.on('phase', ({ to }) => {
    if (to === 'results') {
      const r = game.lastResult();
      if (!r) return;
      staged.stop();
      finishers = [];
      shown = true;
      show(el, true);
      card.classList.remove('rs-hold');
      build(r);
      staged.start(steps, settle);
      requestAnimationFrame(insets);
    } else if (shown) {
      shown = false;
      staged.stop();
      for (const f of finishers) f();
      finishers = [];
      show(el, false);
      game.setInsets({ right: 0, bottom: 0, top: 0 });
    }
  });
  window.addEventListener('resize', () => requestAnimationFrame(insets));

  // A tap anywhere that is not a button skips the reveal.
  el.addEventListener('pointerdown', (e) => {
    if ((e.target as HTMLElement).closest('button')) return;
    if (staged.running) dropClick();
    skip();
  });
  input.onAction((action) => {
    if (!shown || game.phase !== 'results' || action !== 'confirm') return;
    if (staged.running) {
      skip();
      return;
    }
    // Enter on a focused button already presses that button.
    if ((document.activeElement as HTMLElement | null)?.closest?.('.rs button')) return;
    game.startFlight();
  });

  return {};
}
