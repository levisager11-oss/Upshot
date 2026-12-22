/**
 * How to play: a page of the comic with eight panels. Swipe or page through them on phones; all at once on
 * big screens. Opened by the bus event 'ui:open' with panel 'howto'.
 */
import './howto.css';
import { LAYER_HIGH, LAYER_MID } from '../../core/constants';
import type { Device } from '../../core/types';
import { LAYER_NAMES } from '../../strings/common';
import { HOWTO } from '../../strings/meta';
import type { Screen, UiDeps } from '../contracts';
import { picture, rocketPic } from '../kit/comic';
import { button, h, show } from '../kit/dom';
import { icons } from '../kit/icons';
import { nativeActivate, onKeys, trapTab } from '../menu/common';
import { ART_FLY, ART_LAUNCH, ART_MISSIONS, ART_ORBIT, ART_SHOP, ART_SKIP, HAND, MOUSE, RING } from './art';

const COLORS = ['#ff8a5c', '#6fd0ff', '#b79cff', '#ffc533', '#7be07f', '#ff9ec0', '#ffb35c', '#8b8ff0'];
const CARDS = 8;

export function createHowto(deps: UiDeps): Screen {
  const { bus, input } = deps;
  let open = false;
  let returnFocus: HTMLElement | null = null;

  // ── Fly card controls follow the device in use.
  const controls = h('div', { class: 'ht-controls' });
  const flyText = h('p', { class: 'ht-text' });
  const key = (label: string, wide = false): HTMLElement => h('kbd', { class: `ht-key${wide ? ' ht-key--wide' : ''}`, html: label });
  const paintDevice = (d: Device): void => {
    if (d === 'keyboard') {
      controls.replaceChildren(
        h('span', { class: 'ht-ctl' }, h('span', { class: 'ht-keys-col' }, key(icons.up), key(icons.down))),
        h('span', { class: 'ht-ctl' }, key(HOWTO.fly.space, true), h('small', null, HOWTO.fly.hold)),
      );
      flyText.textContent = HOWTO.fly.keyboard;
    } else if (d === 'mouse') {
      controls.replaceChildren(h('span', { class: 'ht-ctl ht-ctl--big', html: MOUSE }), h('small', { class: 'ht-ctl-note' }, HOWTO.fly.hold));
      flyText.textContent = HOWTO.fly.mouse;
    } else {
      controls.replaceChildren(
        h('span', { class: 'ht-ctl' }, h('span', { class: 'ht-keys-col' }, key(icons.up), key(icons.down))),
        h('span', { class: 'ht-ctl ht-ctl--boost' }, h('span', { class: 'ht-boost', html: icons.flame }), h('small', null, HOWTO.fly.boost)),
        h('span', { class: 'ht-ctl ht-ctl--hand', html: HAND }),
      );
      flyText.textContent = HOWTO.fly.touch;
    }
  };

  // ── Layers diagram.
  const band = (id: 'high' | 'mid' | 'low', from: string, text: string): HTMLElement =>
    h('div', { class: `ht-band ht-band--${id}` }, h('span', { class: 'ht-band-name u-display' }, LAYER_NAMES[id]), h('span', { class: 'ht-band-text' }, text), h('span', { class: 'ht-band-h' }, from));
  const layers = h(
    'div',
    { class: 'ht-layers' },
    band('high', `${LAYER_HIGH} m`, HOWTO.layers.high),
    band('mid', `${LAYER_MID} m`, HOWTO.layers.mid),
    band('low', '0 m', HOWTO.layers.low),
    picture(rocketPic('tincan'), 'ht-layer-rocket'),
  );

  // ── Pickups.
  const pick = (cls: string, art: string, name: string, text: string): HTMLElement =>
    h('div', { class: `ht-pick ${cls}` }, h('span', { class: 'ht-pick-art', html: art }), h('b', { class: 'u-display' }, name), h('span', null, text));
  const pickups = h(
    'div',
    { class: 'ht-picks' },
    pick('ht-pick--coin', icons.coin, HOWTO.pickups.coin, HOWTO.pickups.coinText),
    pick('ht-pick--fuel', icons.fuel, HOWTO.pickups.fuel, HOWTO.pickups.fuelText),
    pick('ht-pick--ring', RING, HOWTO.pickups.ring, HOWTO.pickups.ringText),
  );

  const skipTags = h(
    'div',
    { class: 'ht-tags' },
    h('span', { class: 'ht-tag ht-tag--good' }, h('span', { html: icons.check }), HOWTO.skip.flat),
    h('span', { class: 'ht-tag ht-tag--bad' }, h('span', { html: icons.close }), HOWTO.skip.steep),
  );

  const card = (i: number, title: string, art: Node | string, ...body: Node[]): HTMLElement => {
    const pic = typeof art === 'string' ? h('div', { class: 'ht-art', html: art }) : h('div', { class: 'ht-art ht-art--html' }, art);
    return h(
      'article',
      { class: `ht-card u-paper ${typeof art === 'string' ? 'ht-card--pic' : 'ht-card--html'}`, style: `--c:${COLORS[i]};--i:${i}`, role: 'group', 'aria-roledescription': 'card', 'aria-label': `${HOWTO.card(i + 1, CARDS)}: ${title}` },
      h('div', { class: 'ht-card-head' }, h('span', { class: 'ht-num u-display' }, String(i + 1)), h('h3', { class: 'u-display ht-title u-caption' }, title)),
      pic,
      ...body,
    );
  };
  const cards = [
    card(0, HOWTO.launch.title, ART_LAUNCH, h('p', { class: 'ht-text' }, HOWTO.launch.text)),
    card(1, HOWTO.fly.title, ART_FLY, controls, flyText),
    card(2, HOWTO.layers.title, layers, h('p', { class: 'ht-text' }, HOWTO.layers.text)),
    card(3, HOWTO.pickups.title, pickups, h('p', { class: 'ht-text' }, HOWTO.pickups.text)),
    card(4, HOWTO.skip.title, ART_SKIP, skipTags, h('p', { class: 'ht-text' }, HOWTO.skip.text)),
    card(5, HOWTO.shop.title, ART_SHOP, h('p', { class: 'ht-text' }, HOWTO.shop.text)),
    card(6, HOWTO.missions.title, ART_MISSIONS, h('p', { class: 'ht-text' }, HOWTO.missions.text)),
    card(7, HOWTO.orbit.title, ART_ORBIT, h('p', { class: 'ht-text' }, HOWTO.orbit.text)),
  ];

  const track = h('div', { class: 'ht-track', 'data-ui': '', tabindex: '-1' }, ...cards);
  const dots = cards.map((_, i) => h('i', { class: 'ht-dot', style: `--c:${COLORS[i]}` }));
  const prev = button(bus, '', () => go(page - 1), { class: 'u-btn--icon ht-nav ht-prev', icon: icons.back, label: HOWTO.prev });
  const next = button(bus, '', () => go(page + 1), { class: 'u-btn--icon ht-nav ht-next', icon: icons.back, label: HOWTO.next });
  const done = button(bus, HOWTO.done, () => setOpen(false), { class: 'u-btn--primary ht-done', icon: icons.check, sound: 'confirm' });
  const close = button(bus, '', () => setOpen(false), { class: 'u-btn--icon ht-close', icon: icons.close, sound: 'back', label: HOWTO.close });
  const pager = h('div', { class: 'ht-pager' }, prev, h('div', { class: 'ht-dots', 'aria-hidden': 'true' }, ...dots), next);
  const panel = h(
    'section',
    { class: 'ht-panel', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'ht-title' },
    h('header', { class: 'ht-head' }, h('h2', { class: 'u-pow u-pow--gold ht-heading', id: 'ht-title' }, HOWTO.title), close),
    track,
    h('footer', { class: 'ht-foot' }, pager, done),
  );
  const el = h('div', { class: 'u-screen ht u-hidden', 'data-ui': '' }, panel);
  deps.root.append(el);

  let page = 0;
  const paged = (): boolean => track.scrollWidth > track.clientWidth + 4;
  function go(i: number, smooth = true): void {
    const n = Math.max(0, Math.min(cards.length - 1, i));
    const c = cards[n];
    track.scrollTo({ left: c.offsetLeft - (track.clientWidth - c.offsetWidth) / 2, behavior: smooth ? 'smooth' : 'auto' });
    setPage(n);
  }
  function setPage(n: number): void {
    page = n;
    dots.forEach((d, i) => d.classList.toggle('on', i === n));
    cards.forEach((c, i) => c.classList.toggle('is-current', i === n));
    prev.toggleAttribute('disabled', n === 0);
    next.toggleAttribute('disabled', n === cards.length - 1);
    done.classList.toggle('is-ready', n === cards.length - 1);
  }
  let scrollRaf = 0;
  track.addEventListener('scroll', () => {
    cancelAnimationFrame(scrollRaf);
    scrollRaf = requestAnimationFrame(() => {
      const mid = track.scrollLeft + track.clientWidth / 2;
      let best = 0;
      let bestD = Infinity;
      cards.forEach((c, i) => {
        const d = Math.abs(c.offsetLeft + c.offsetWidth / 2 - mid);
        if (d < bestD) { bestD = d; best = i; }
      });
      if (best !== page) setPage(best);
    });
  });

  function setOpen(on: boolean): void {
    if (on === open) return;
    open = on;
    if (on) {
      returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      paintDevice(input.device);
      show(el, true);
      el.classList.toggle('is-paged', paged());
      go(0, false);
      requestAnimationFrame(() => {
        el.classList.toggle('is-paged', paged());
        (paged() ? next : done).focus();
      });
    } else {
      show(el, false);
      if (returnFocus && returnFocus.offsetParent !== null) returnFocus.focus();
    }
  }

  input.onDevice((d) => { if (open) paintDevice(d); });
  window.addEventListener('resize', () => { if (open) { el.classList.toggle('is-paged', paged()); go(page, false); } });
  bus.on('ui:open', ({ panel: which }) => { if (which === 'howto') setOpen(true); else if (open) setOpen(false); });
  bus.on('phase', () => setOpen(false));
  bus.on('pause', ({ paused }) => { if (!paused) setOpen(false); });

  onKeys((e) => {
    if (e.code === 'Escape' || e.code === 'Backspace') {
      bus.emit('ui:click', { kind: 'back' });
      setOpen(false);
      return 'stop';
    }
    if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
      if (paged()) {
        const n = page + (e.code === 'ArrowRight' ? 1 : -1);
        if (n >= 0 && n < cards.length) { bus.emit('ui:click', { kind: 'tap' }); go(n); }
      }
      return 'stop';
    }
    const t = trapTab(e, panel);
    if (t) return t;
    const a = nativeActivate(e);
    if (a) return a;
    return e.code === 'Tab' ? 'native' : 'stop';
  }, () => open);

  return {};
}
