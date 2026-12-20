/**
 * The ending: after the first docking. While the docking plays, only a small Skip shows (a tap,
 * a click, Enter, Space or Esc skip too). When it has finished, the celebration arrives in
 * stages: "You made it!" letter by letter, the journey in numbers, the six regions stamped one
 * by one, then the news: Beyond is open. One button leads on to the results.
 *
 * Upright: the words on top, the card at the bottom, the docked rocket in between. Sideways and
 * desktop: words top left, the card on the right. The docking sequence frames its hero shot for
 * the part this screen leaves free (measured here, before anything shows: see dockLink).
 */
import './ending.css';
import { REGION_ORDER } from '../../core/constants';
import { dockLink } from '../../sequences/link';
import { REGION_NAMES } from '../../strings/common';
import { ENDING } from '../../strings/ending';
import { dec, int } from '../../strings/lang';
import type { Screen, UiDeps } from '../contracts';
import { ROCKET_SVG } from '../hud/route';
import { burst, countUp, formatCoins, h, pop, reducedMotion, show } from '../kit/dom';
import { icons } from '../kit/icons';
import { BEYOND_STAR, ORBIT_COLOR, ORBIT_ICON, REGION_COLORS, REGION_ICONS } from '../menu/art';
import { AREA_NAMES } from '../../strings/common';

const STAR =
  '<svg viewBox="0 0 24 24"><path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5-4.8-4.6 6.6-.9z" fill="#ffc533" stroke="#0a0e2e" stroke-width="1.8" stroke-linejoin="round"/></svg>';
const SKIP_ICON =
  '<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M4 5.5v13l8-6.5zM12.5 5.5v13l8-6.5z"/></svg>';
const DIST_ICON =
  '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="#8fe6ff" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 17c4-9 10-11 18-10"/><path d="M17 4l4 3-3 4"/></svg>';
const FLIGHTS_ICON =
  '<svg viewBox="0 0 32 20" aria-hidden="true"><path d="M3 10c0-2.6 2-4.5 5-4.5h12c4 0 8 2.2 10 4.5-2 2.3-6 4.5-10 4.5H8c-3 0-5-1.9-5-4.5z" fill="#f2583e" stroke="#0a0e2e" stroke-width="2.2" stroke-linejoin="round"/><path d="M20 5.5c4 0 8 2.2 10 4.5-2 2.3-6 4.5-10 4.5z" fill="#fff8ec" stroke="#0a0e2e" stroke-width="2.2" stroke-linejoin="round"/><circle cx="16" cy="10" r="2" fill="#8fe6ff" stroke="#0a0e2e" stroke-width="1.4"/></svg>';
const CHECK =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#7be07f" stroke="#0a0e2e" stroke-width="2.4"/><path d="M7 12.5l3.2 3.2L17 8.8" fill="none" stroke="#0a0e2e" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';

interface Step {
  /** Milliseconds after the previous step. */
  wait: number;
  run(instant: boolean): void;
}

/** "12345" metres → ["12.3", "km"]; under 10 km in metres. */
const distanceParts = (m: number): [number, string, (v: number) => string] =>
  m >= 10000 ? [m / 1000, 'km', (v) => dec(v, v >= 100 ? 0 : 1)] : [m, 'm', (v) => int(v)];

export function createEnding(deps: UiDeps): Screen {
  const { bus, game, store, input } = deps;

  /* Skip, while the docking plays. */
  const skipBtn = h('button', { class: 'u-btn en-skip', type: 'button', 'aria-label': ENDING.skip }, h('span', null, ENDING.skip));
  skipBtn.insertAdjacentHTML('beforeend', SKIP_ICON);

  /* Hero words (the Orbit Station's welcome has its own). */
  const word = h('span', { class: 'en-word' });
  const setHeadline = (text: string): void => {
    word.replaceChildren(...[...text].map((c, i) => (c === ' ' ? h('span', { class: 'en-space' }, ' ') : h('span', { class: 'en-l', style: `--i:${i}`, 'data-c': c }, c))));
    title.setAttribute('aria-label', text);
  };
  const title = h('h1', { class: 'en-title', 'aria-label': ENDING.headline }, h('span', { class: 'en-rays', 'aria-hidden': 'true' }), word);
  setHeadline(ENDING.headline);
  const ribbon = h('p', { class: 'u-ribbon u-ribbon--sky en-ribbon' }, ENDING.docked);
  const head = h('div', { class: 'en-head' }, title, ribbon);

  /* The journey in numbers. */
  const stat = (icon: string, cls: string): { el: HTMLElement; num: HTMLElement; unit: HTMLElement; label: HTMLElement } => {
    const num = h('b', { class: 'en-stat__num' }, '0');
    const unit = h('span', { class: 'en-stat__unit' });
    const label = h('span', { class: 'en-stat__label' });
    const el = h('div', { class: `en-stat ${cls}` }, h('span', { class: 'en-stat__icon', html: icon }), h('span', { class: 'en-stat__val' }, num, unit), label);
    return { el, num, unit, label };
  };
  const sFlights = stat(FLIGHTS_ICON, 'en-stat--flights');
  const sDist = stat(DIST_ICON, 'en-stat--dist');
  const sCoins = stat(icons.coin, 'en-stat--coins');
  const stats = h('div', { class: 'en-stats' }, sFlights.el, sDist.el, sCoins.el);

  /* The route: six stamps filling in, a little rocket hopping along. */
  const allStamps = [...REGION_ORDER.map((id) => ({ name: REGION_NAMES[id], color: REGION_COLORS[id], icon: REGION_ICONS[id] })), { name: AREA_NAMES.orbit, color: ORBIT_COLOR, icon: ORBIT_ICON }].map((a, i) =>
    h('span', { class: 'en-stamp', style: `--c:${a.color};--i:${i}`, role: 'listitem', 'aria-label': a.name, title: a.name },
      h('i', { class: 'en-stamp__art', html: a.icon }), h('i', { class: 'en-stamp__check', html: CHECK })),
  );
  const orbitStamp = allStamps[allStamps.length - 1]!;
  let stamps = allStamps.slice(0, REGION_ORDER.length);
  const routeFill = h('i', { class: 'en-route__fill' });
  const routeRocket = h('i', { class: 'en-route__rocket', html: ROCKET_SVG });
  const routeLabel = h('p', { class: 'en-route__label' }, ENDING.route);
  const route = h('div', { class: 'en-route' },
    routeLabel,
    h('div', { class: 'en-route__row', role: 'list' }, h('i', { class: 'en-route__line' }, routeFill), ...allStamps, routeRocket));

  /* The news. */
  const beyondStar = h('span', { class: 'en-beyond__star', html: BEYOND_STAR });
  const beyondTitle = h('b', { class: 'en-beyond__title u-display' }, ENDING.beyondTitle);
  const beyondLine = h('p', { class: 'en-beyond__line' }, ENDING.beyondText);
  const beyond = h('div', { class: 'en-beyond' },
    h('span', { class: 'en-beyond__badge' }, beyondStar),
    h('div', { class: 'en-beyond__text' },
      h('p', { class: 'en-beyond__top' }, beyondTitle, h('span', { class: 'u-ribbon u-ribbon--hot en-beyond__tag' }, ENDING.beyondTag)),
      beyondLine));

  /** The spaceport's ending or the Orbit Station's. */
  const setVariant = (atStation: boolean): void => {
    setHeadline(atStation ? ENDING.stationHeadline : ENDING.headline);
    ribbon.textContent = atStation ? ENDING.stationDocked : ENDING.docked;
    routeLabel.textContent = atStation ? ENDING.stationRoute : ENDING.route;
    beyondTitle.textContent = atStation ? ENDING.stationTitle : ENDING.beyondTitle;
    beyondLine.textContent = atStation ? ENDING.stationText : ENDING.beyondText;
    beyondStar.innerHTML = atStation ? ORBIT_ICON : BEYOND_STAR;
    show(orbitStamp, atStation);
    stamps = atStation ? allStamps : allStamps.slice(0, REGION_ORDER.length);
    el.classList.toggle('is-station', atStation);
  };

  const go = h('button', { class: 'u-btn u-btn--primary u-btn--big en-go', type: 'button' });
  go.insertAdjacentHTML('beforeend', icons.play);
  go.append(h('span', null, ENDING.keepFlying));
  const card = h('div', { class: 'en-card u-sticker' }, stats, route, beyond, go);

  const el = h('div', { class: 'en u-screen u-hidden', 'data-ui': '' }, head, card, skipBtn);
  deps.root.append(el);

  /* State. */
  let active = false; // phase is 'ending'
  let docking = false; // the animation is still playing
  let revealing = false;
  let armAt = Infinity; // the button only works from then on
  let keyHeld = false;
  let timer = 0;
  let steps: Step[] = [];
  let stepAt = 0;
  let finishers: (() => void)[] = [];

  const waiting = [head, title, ribbon, card, sFlights.el, sDist.el, sCoins.el, route, beyond, go];
  const reveal = (node: HTMLElement, cls: string, instant: boolean): void => {
    node.classList.remove('en-wait');
    if (!instant && !reducedMotion()) pop(node, cls);
  };
  const center = (node: HTMLElement): { x: number; y: number } => {
    const r = node.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  };
  const tick = (step: number): void => bus.emit('ui:count', { step });

  /** What the ending covers, for the hero shot. Measured while everything is still invisible. */
  const measure = (): void => {
    if (!active) return;
    const w = window.innerWidth;
    const hgt = window.innerHeight;
    const c = card.getBoundingClientRect();
    const t = head.getBoundingClientRect();
    const i = dockLink.insets;
    i.left = 0;
    if (w > hgt) {
      i.right = Math.round(w - c.left + 8);
      i.bottom = 0;
      i.top = Math.round(Math.min(t.bottom, hgt * 0.4));
    } else {
      i.right = 0;
      i.bottom = Math.round(hgt - c.top + 8);
      i.top = Math.round(t.bottom);
    }
    dockLink.measured = true;
  };

  const runNext = (): void => {
    if (stepAt >= steps.length) {
      endReveal();
      return;
    }
    const step = steps[stepAt++]!;
    timer = window.setTimeout(() => {
      step.run(false);
      runNext();
    }, reducedMotion() ? 0 : step.wait);
  };

  const endReveal = (): void => {
    if (!revealing) return;
    revealing = false;
    armAt = performance.now() + 350;
    el.classList.add('is-done');
    // After this key press is over, or it would press the button it just landed on.
    if (input.device !== 'touch') requestAnimationFrame(() => { if (active) go.focus({ preventScroll: true }); });
  };

  const finishReveal = (): void => {
    if (!revealing) return;
    window.clearTimeout(timer);
    for (const f of finishers) f();
    finishers = [];
    while (stepAt < steps.length) steps[stepAt++]!.run(true);
    endReveal();
  };

  const build = (): void => {
    const save = store.get();
    const flights = Math.max(1, save.stats.flights);
    const [distTo, distUnit, distFmt] = distanceParts(Math.max(0, save.stats.totalDistance));
    sFlights.unit.textContent = '';
    sFlights.label.textContent = ENDING.flights(flights);
    sDist.unit.textContent = distUnit;
    sDist.label.textContent = ENDING.flown;
    sCoins.unit.textContent = '';
    sCoins.label.textContent = ENDING.coins;
    for (const s of [sFlights, sDist, sCoins]) s.num.textContent = '0';
    // The distance stat only when the save has counted some (it always should).
    show(sDist.el, save.stats.totalDistance > 0);
    for (const s of stamps) s.classList.remove('is-on');
    routeFill.style.transform = 'scaleX(0)';
    routeRocket.style.setProperty('--p', '0');
    el.classList.remove('is-done');

    const statStep = (s: typeof sFlights, to: number, fmt: (v: number) => string, wait: number): Step => ({
      wait,
      run: (i) => {
        reveal(s.el, 'u-pop', i);
        if (i) s.num.textContent = fmt(to);
        else finishers.push(countUp(s.num, 0, to, 700, fmt, tick));
      },
    });

    steps = [
      { wait: 0, run: (i) => { reveal(head, 'en-in', i); reveal(title, 'en-title-in', i); } },
      {
        wait: 650,
        run: (i) => {
          reveal(ribbon, 'en-slam', i);
          if (!i) {
            const c = center(title);
            burst(c.x, c.y, { count: 16, svg: STAR, size: 24, spread: 160 });
          }
        },
      },
      { wait: 350, run: (i) => reveal(card, 'en-card-in', i) },
      statStep(sFlights, flights, (v) => int(v), 300),
      statStep(sDist, distTo, distFmt, 180),
      statStep(sCoins, Math.max(0, save.stats.totalCoins), formatCoins, 180),
      { wait: 350, run: (i) => reveal(route, 'u-slide-up', i) },
    ];
    stamps.forEach((s, n) => {
      steps.push({
        wait: n === 0 ? 220 : 170,
        run: (i) => {
          s.classList.add('is-on');
          const share = stamps.length > 1 ? n / (stamps.length - 1) : 1;
          routeFill.style.transform = `scaleX(${share})`;
          routeRocket.style.setProperty('--p', share.toFixed(3));
          if (!i) {
            pop(s, 'en-stamp-in');
            tick(n * 2 + 4);
          }
        },
      });
    });
    steps.push({
      wait: 450,
      run: (i) => {
        reveal(beyond, 'en-beyond-in', i);
        if (!i) {
          bus.emit('ui:click', { kind: 'confirm' });
          window.setTimeout(() => {
            if (!active) return;
            const c = center(beyondStar);
            burst(c.x, c.y, { count: 12, svg: STAR, size: 20, spread: 110 });
          }, 260);
        }
      },
    });
    steps.push({ wait: 650, run: (i) => reveal(go, 'u-pop', i) });
  };

  const startReveal = (): void => {
    if (!active || revealing || !docking) return;
    docking = false;
    show(skipBtn, false);
    el.classList.remove('is-docking');
    build();
    stepAt = 0;
    finishers = [];
    revealing = true;
    runNext();
  };

  const requestSkip = (): void => {
    if (!active) return;
    if (docking) bus.emit('dock:skip', {});
    else if (revealing) finishReveal();
  };

  const close = (): void => {
    if (!active || revealing || docking || performance.now() < armAt || keyHeld) return;
    bus.emit('ui:click', { kind: 'confirm' });
    game.closeEnding();
  };

  /* Wiring. */
  skipBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (docking) bus.emit('ui:click', { kind: 'tap' });
    requestSkip();
  });
  // A tap on the button before it has appeared skips the reveal instead of being swallowed.
  go.addEventListener('click', () => {
    if (docking || revealing) requestSkip();
    else close();
  });
  // A tap anywhere that is not a button skips (the docking, then the reveal).
  el.addEventListener('pointerdown', (e) => {
    if ((e.target as HTMLElement).closest('button')) return;
    requestSkip();
  });
  const SKIP_KEYS = new Set(['Enter', ' ', 'Spacebar', 'Escape']);
  window.addEventListener('keydown', (e) => {
    if (!active || !SKIP_KEYS.has(e.key)) return;
    if (docking || revealing) {
      keyHeld = true;
      e.preventDefault();
      requestSkip();
    }
  }, true);
  window.addEventListener('keyup', (e) => {
    if (!SKIP_KEYS.has(e.key) || !keyHeld) return;
    keyHeld = false;
    // The key that skipped must not also press the button it may now sit on.
    e.preventDefault();
    armAt = Math.max(armAt, performance.now() + 120);
  }, true);
  input.onAction((action) => {
    if (action !== 'confirm' || !active || docking || revealing) return;
    if ((document.activeElement as HTMLElement | null)?.closest?.('.en button')) return;
    close();
  });

  bus.on('phase', ({ to }) => {
    if (to === 'ending') {
      active = true;
      docking = true;
      revealing = false;
      armAt = Infinity;
      keyHeld = false;
      dockLink.body = store.get().body;
      dockLink.measured = false;
      setVariant(game.lastResult()?.summary.endReason === 'station');
      for (const n of waiting) n.classList.add('en-wait');
      el.classList.add('is-docking');
      el.classList.remove('is-done');
      show(skipBtn, true);
      show(el, true);
      pop(skipBtn, 'en-skip-in');
      measure();
    } else if (active) {
      active = false;
      docking = false;
      revealing = false;
      window.clearTimeout(timer);
      for (const f of finishers) f();
      finishers = [];
      dockLink.afterglow = null;
      dockLink.measured = false;
      if (el.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
      show(el, false);
    }
  });
  bus.on('dock:done', startReveal);
  window.addEventListener('resize', () => requestAnimationFrame(measure));

  return {
    update(dt) {
      if (active && !docking) dockLink.afterglow?.(dt);
    },
  };
}
