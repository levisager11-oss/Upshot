/**
 * Missions (2.0): a page of the comic with one small picture per area (the six regions and Orbit)
 * and that area's list: what each mission asks, whether it is done, what it pays, and the bonus for the
 * whole list. Opened by 'ui:open' with panel 'missions' (from the menu and the results), and
 * lies on top of whatever opened it, like the settings.
 */
import './missions.css';
import { AREAS } from '../../core/constants';
import type { AreaId } from '../../core/types';
import { AREA_BONUS, MISSIONS } from '../../data/missions';
import { areaOpen, areaProgress, currentMissions } from '../../sim/missions';
import { AREA_NAMES } from '../../strings/common';
import { MISSIONS_UI } from '../../strings/meta';
import { missionText } from '../../strings/missions';
import type { Screen, UiDeps } from '../contracts';
import { button, dropClick, formatCoins, h, pop, show } from '../kit/dom';
import { icons } from '../kit/icons';
import { picture, placePic } from '../kit/comic';
import { arrowMove, nativeActivate, onKeys, trapTab } from '../menu/common';

const TICK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 13.5l5.5 6L21 3.5" fill="none" stroke="#2f9e4c" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>';


export function createMissions(deps: UiDeps): Screen {
  const { bus, store } = deps;
  let open = false;
  let area: AreaId = 'meadows';
  let returnFocus: HTMLElement | null = null;

  const tabs = AREAS.map((a, i) => {
    const dot = h('i', { class: 'ms-tab-dots' });
    const b = h('button', { class: 'ms-tab', type: 'button', role: 'tab', style: `--i:${i}`, 'aria-label': AREA_NAMES[a], title: AREA_NAMES[a] }, picture(placePic(a), 'ms-tab-pic'), dot);
    b.addEventListener('click', () => {
      bus.emit('ui:click', { kind: 'tap' });
      setArea(a);
      pop(b, 'u-pop');
    });
    return { a, b, dot };
  });
  const areaPic = picture('', 'ms-area-pic');
  const areaName = h('h3', { class: 'u-pow u-pow--gold ms-area' });
  const areaCount = h('span', { class: 'ms-count u-caption' });
  const list = h('div', { class: 'ms-list' });
  const bonus = h('div', { class: 'ms-bonus' });
  const note = h('p', { class: 'ms-note' });
  const close = button(bus, '', () => setOpen(false), { class: 'u-btn--icon st-close', icon: icons.close, sound: 'back', label: MISSIONS_UI.close });
  const panel = h(
    'section',
    { class: 'st-panel u-paper ms-panel', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'ms-title' },
    h('header', { class: 'st-head' }, h('h2', { class: 'u-pow u-pow--gold st-title', id: 'ms-title' }, MISSIONS_UI.title), close),
    h('div', { class: 'ms-tabs', role: 'tablist' }, ...tabs.map((t) => t.b)),
    h('div', { class: 'ms-areahead' }, areaPic, areaName, areaCount),
    list,
    note,
    bonus,
  );
  const el = h('div', { class: 'u-screen st ms u-hidden', 'data-ui': '' }, panel);
  el.addEventListener('pointerdown', (e) => {
    if (e.target !== el) return;
    dropClick();
    setOpen(false);
  });
  deps.root.append(el);

  function paint(): void {
    const save = store.get();
    for (const t of tabs) {
      const isOpen = areaOpen(t.a, save.farthest, save.docked);
      const p = areaProgress(save, t.a);
      t.b.classList.toggle('is-locked', !isOpen);
      t.b.classList.toggle('is-done', p.done === p.total);
      t.b.setAttribute('aria-selected', String(t.a === area));
      t.b.tabIndex = t.a === area ? 0 : -1;
      t.dot.textContent = isOpen ? `${p.done}/${p.total}` : '?';
    }
    const isOpen = areaOpen(area, save.farthest, save.docked);
    const p = areaProgress(save, area);
    areaName.textContent = AREA_NAMES[area];
    areaPic.src = placePic(area);
    areaPic.classList.toggle('is-locked', !isOpen);
    areaCount.textContent = MISSIONS_UI.progress(p.done, p.total);
    list.replaceChildren(
      ...MISSIONS.filter((m) => m.area === area).map((m, i) => {
        const done = save.missions.includes(m.id);
        return h(
          'div',
          { class: `ms-item${done ? ' is-done' : ''}${isOpen ? '' : ' is-locked'}`, style: `--i:${i}` },
          h('span', { class: 'ms-check', html: done ? TICK : isOpen ? '' : icons.lock }),
          h('span', { class: 'ms-text' }, missionText(m)),
          h('span', { class: 'ms-reward' }, h('span', { class: 'ms-coin', html: icons.coin }), formatCoins(m.coins)),
        );
      }),
    );
    note.textContent = isOpen ? '' : area === 'orbit' ? MISSIONS_UI.lockedOrbit : MISSIONS_UI.lockedArea;
    show(note, !isOpen);
    const all = p.done === p.total;
    bonus.classList.toggle('is-done', all);
    bonus.replaceChildren(h('span', { class: 'ms-check', html: all ? TICK : '' }), h('span', null, MISSIONS_UI.bonus(formatCoins(AREA_BONUS[area]))));
    if (MISSIONS.every((m) => save.missions.includes(m.id))) {
      note.textContent = MISSIONS_UI.allDone;
      show(note, true);
    }
  }

  function setArea(a: AreaId): void {
    area = a;
    paint();
    list.classList.remove('is-in');
    void list.offsetWidth;
    list.classList.add('is-in');
  }

  function setOpen(on: boolean): void {
    if (on === open) return;
    open = on;
    if (on) {
      returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      // Open on the area of the next mission (or the farthest open one).
      const save = store.get();
      const next = currentMissions(save, 1)[0];
      area = next?.area ?? [...AREAS].reverse().find((a) => areaOpen(a, save.farthest, save.docked)) ?? 'meadows';
      setArea(area);
      show(el, true);
      requestAnimationFrame(() => tabs.find((t) => t.a === area)?.b.focus({ preventScroll: true }));
    } else {
      show(el, false);
      if (returnFocus && returnFocus.offsetParent !== null) returnFocus.focus();
    }
  }

  bus.on('ui:open', ({ panel: which }) => { if (which === 'missions') setOpen(true); else if (open) setOpen(false); });
  bus.on('phase', () => setOpen(false));
  bus.on('save', () => { if (open) paint(); });

  onKeys((e) => {
    if (e.code === 'Escape' || e.code === 'Backspace') {
      bus.emit('ui:click', { kind: 'back' });
      setOpen(false);
      return 'stop';
    }
    const t = trapTab(e, panel);
    if (t) return t;
    const i = tabs.findIndex((x) => x.b === document.activeElement);
    if (i >= 0 && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) {
      const n = tabs[(i + (e.code === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length]!;
      n.b.focus();
      n.b.click();
      return 'stop';
    }
    if (arrowMove(e, [close, ...tabs.map((x) => x.b)])) return 'stop';
    const n = nativeActivate(e);
    if (n) return n;
    if (e.code !== 'Tab') return 'stop';
    return 'native';
  }, () => open);

  return {};
}
