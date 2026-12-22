/**
 * Settings: lies on top of whatever opened it (menu or pause) and goes back there when closed.
 * Opened by the bus event 'ui:open' with panel 'settings'.
 */
import './settings.css';
import type { QualitySetting, Settings } from '../../core/types';
import { SETTINGS } from '../../strings/meta';
import type { Screen, UiDeps } from '../contracts';
import { button, dropClick, h, pop, show } from '../kit/dom';
import { icons } from '../kit/icons';
import { arrowMove, nativeActivate, onKeys, trapTab } from '../menu/common';

const QUALITIES: QualitySetting[] = ['auto', 'low', 'medium', 'high'];
const BARS = (n: number): string =>
  `<svg viewBox="0 0 24 24" aria-hidden="true">${[0, 1, 2].map((i) => `<rect x="${3 + i * 7}" y="${16 - i * 5}" width="5" height="${5 + i * 5}" rx="1.5" fill="${i < n ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.8"/>`).join('')}</svg>`;
const AUTO = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l2 5 5 .5-4 3.5 1.2 5L12 14.5 7.8 17 9 12 5 8.5l5-.5z"/></svg>';
const MOTION = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M3 8h9M3 12h13M3 16h7"/><circle cx="19" cy="14" r="2.5"/></svg>';
const BUZZ = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="4" width="8" height="16" rx="2"/><path d="M4.5 8.5l-1.5 2 1.5 2-1.5 2M19.5 8.5l1.5 2-1.5 2 1.5 2"/></svg>';
const BATTERY = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="7" width="16.5" height="10" rx="2.5"/><path d="M21.5 10.5v3"/><path d="M11.8 9l-2.6 3.4h3.4L10 15.8" stroke-width="2"/></svg>';
const WARN = '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 5L45 42H3z" fill="#ffc533" stroke="#0a0e2e" stroke-width="3" stroke-linejoin="round"/><path d="M24 18v11" stroke="#0a0e2e" stroke-width="4.5" stroke-linecap="round"/><circle cx="24" cy="35.5" r="2.8" fill="#0a0e2e"/></svg>';

export function createSettings(deps: UiDeps): Screen {
  const { bus, store } = deps;
  let open = false;
  let returnFocus: HTMLElement | null = null;

  const change = (fn: (s: Settings) => void): void => {
    store.update((d) => fn(d.settings));
    bus.emit('settings', { ...store.get().settings });
  };

  // ── Volume sliders.
  const slider = (key: 'music' | 'sfx', label: string, icon: string, color: string) => {
    const input = h('input', { type: 'range', min: '0', max: '100', step: '5', class: 'st-range', 'aria-label': label, 'data-ui': '' });
    const num = h('span', { class: 'u-display st-num' });
    const row = h(
      'div',
      { class: 'st-row st-row--slider', style: `--c:${color}` },
      h('span', { class: 'st-icon', html: icon }),
      h('div', { class: 'st-slider' }, h('span', { class: 'st-label' }, label), input),
      num,
    );
    const paint = (v: number): void => {
      input.value = String(Math.round(v * 100));
      input.style.setProperty('--v', `${v * 100}%`);
      num.textContent = `${Math.round(v * 100)}`;
      row.classList.toggle('is-muted', v <= 0);
    };
    input.addEventListener('input', () => {
      const v = Number(input.value) / 100;
      paint(v);
      change((s) => { s[key] = v; });
    });
    input.addEventListener('change', () => { if (key === 'sfx') bus.emit('ui:click', { kind: 'tap' }); });
    return { row, input, paint: () => paint(store.get().settings[key]) };
  };
  const music = slider('music', SETTINGS.music, icons.music, '#b79cff');
  const sfx = slider('sfx', SETTINGS.sfx, icons.sound, '#8fe6ff');

  // ── Quality as a segmented switch.
  const qButtons = QUALITIES.map((q, i) => {
    const b = h('button', { class: 'st-seg', type: 'button', role: 'radio', 'data-q': q, html: q === 'auto' ? AUTO : BARS(i) });
    b.append(h('span', null, SETTINGS.qualities[q]));
    b.addEventListener('click', () => {
      bus.emit('ui:click', { kind: 'tap' });
      change((s) => { s.quality = q; });
      paintQuality();
      pop(b, 'u-pop');
    });
    return b;
  });
  const qBlob = h('i', { class: 'st-seg-blob', 'aria-hidden': 'true' });
  const quality = h('div', { class: 'st-segs', role: 'radiogroup', 'aria-label': SETTINGS.quality }, qBlob, ...qButtons);
  const paintQuality = (): void => {
    const cur = store.get().settings.quality;
    const idx = QUALITIES.indexOf(cur);
    // The battery saver picks the lowest level itself: the player's own choice shows dimmed and
    // locked meanwhile, and is back when the saver is turned off.
    const locked = store.get().settings.saver;
    qButtons.forEach((b, i) => {
      b.setAttribute('aria-checked', String(i === idx));
      b.tabIndex = i === idx && !locked ? 0 : -1;
      b.disabled = locked;
    });
    qBlob.style.transform = `translateX(${idx * 100}%)`;
    qualityRow.classList.toggle('is-locked', locked);
    quality.setAttribute('aria-disabled', String(locked));
  };
  const qualityRow = h('div', { class: 'st-row st-row--col' }, h('span', { class: 'st-label st-label--head' }, SETTINGS.quality), quality);

  // ── Battery saver toggle (2.0.2): 30 frames a second and the lowest graphics level.
  const saver = h('button', { class: 'st-toggle st-saver', type: 'button', role: 'switch', 'aria-label': SETTINGS.saver }, h('i', { class: 'st-knob' }));
  saver.addEventListener('click', () => {
    bus.emit('ui:click', { kind: 'tap' });
    change((s) => { s.saver = !s.saver; });
    paintSaver();
    paintQuality();
  });
  const paintSaver = (): void => saver.setAttribute('aria-checked', String(store.get().settings.saver));
  const saverRow = h(
    'div',
    { class: 'st-row', style: '--c:#ffc533' },
    h('span', { class: 'st-icon', html: BATTERY }),
    h('div', { class: 'st-slider' }, h('span', { class: 'st-label' }, SETTINGS.saver), h('span', { class: 'st-note' }, SETTINGS.saverNote)),
    saver,
  );

  // ── Reduce motion toggle.
  const toggle = h('button', { class: 'st-toggle', type: 'button', role: 'switch', 'aria-label': SETTINGS.motion }, h('i', { class: 'st-knob' }));
  toggle.addEventListener('click', () => {
    bus.emit('ui:click', { kind: 'tap' });
    change((s) => { s.reduceMotion = !s.reduceMotion; });
    paintMotion();
  });
  const paintMotion = (): void => toggle.setAttribute('aria-checked', String(store.get().settings.reduceMotion));
  const motionRow = h(
    'div',
    { class: 'st-row', style: '--c:#7be07f' },
    h('span', { class: 'st-icon', html: MOTION }),
    h('div', { class: 'st-slider' }, h('span', { class: 'st-label' }, SETTINGS.motion), h('span', { class: 'st-note' }, SETTINGS.motionNote)),
    toggle,
  );

  // ── Vibration toggle (3.0), only where there is something to vibrate.
  const buzz = h('button', { class: 'st-toggle', type: 'button', role: 'switch', 'aria-label': SETTINGS.vibrate }, h('i', { class: 'st-knob' }));
  buzz.addEventListener('click', () => {
    bus.emit('ui:click', { kind: 'tap' });
    change((s) => { s.vibrate = !s.vibrate; });
    paintBuzz();
  });
  const paintBuzz = (): void => buzz.setAttribute('aria-checked', String(store.get().settings.vibrate));
  const buzzRow = h(
    'div',
    { class: 'st-row', style: '--c:#ff9f6b' },
    h('span', { class: 'st-icon', html: BUZZ }),
    h('div', { class: 'st-slider' }, h('span', { class: 'st-label' }, SETTINGS.vibrate), h('span', { class: 'st-note' }, SETTINGS.vibrateNote)),
    buzz,
  );
  const canBuzz = typeof navigator !== 'undefined' && 'vibrate' in navigator && matchMedia('(pointer: coarse)').matches;

  // ── Language (2.0): English or German; the game starts again in the new language.
  const LANGS: Settings['language'][] = ['auto', 'en', 'de'];
  const lButtons = LANGS.map((l) => {
    const b = h('button', { class: 'st-seg', type: 'button', role: 'radio' }, h('span', null, SETTINGS.languages[l]));
    b.addEventListener('click', () => {
      if (store.get().settings.language === l) return;
      bus.emit('ui:click', { kind: 'tap' });
      change((s) => { s.language = l; });
      paintLanguage();
      // Every text is picked when the game starts: start again in the new language.
      window.setTimeout(() => location.reload(), 250);
    });
    return b;
  });
  const lBlob = h('i', { class: 'st-seg-blob', 'aria-hidden': 'true' });
  const language = h('div', { class: 'st-segs st-segs--3', role: 'radiogroup', 'aria-label': SETTINGS.language }, lBlob, ...lButtons);
  const paintLanguage = (): void => {
    const idx = LANGS.indexOf(store.get().settings.language);
    lButtons.forEach((b, i) => {
      b.setAttribute('aria-checked', String(i === idx));
      b.tabIndex = i === idx ? 0 : -1;
    });
    lBlob.style.transform = `translateX(${idx * 100}%)`;
  };
  const languageRow = h('div', { class: 'st-row st-row--col' }, h('span', { class: 'st-label st-label--head' }, SETTINGS.language), language);

  // ── Reset with a second question.
  const resetBtn = button(bus, SETTINGS.reset, () => setConfirm(true), { class: 'st-reset', icon: icons.retry, sound: 'tap' });
  const keepBtn = button(bus, SETTINGS.resetKeep, () => setConfirm(false), { class: 'u-btn--gold st-keep', sound: 'back' });
  const yesBtn = button(bus, SETTINGS.resetYes, () => {
    store.reset();
    bus.emit('settings', { ...store.get().settings });
    setConfirm(false);
    paintAll();
    toast.classList.remove('u-hidden');
    pop(toast, 'st-toast-in');
    window.setTimeout(() => toast.classList.add('u-hidden'), 1800);
  }, { class: 'u-btn--primary st-yes', icon: icons.retry, sound: 'confirm' });
  const confirmBox = h(
    'div',
    { class: 'st-confirm u-paper u-hidden', role: 'alertdialog', 'aria-labelledby': 'st-confirm-title', 'aria-describedby': 'st-confirm-text' },
    h('span', { class: 'st-warn', html: WARN }),
    h('h3', { class: 'u-pow u-pow--hot st-confirm-title', id: 'st-confirm-title' }, SETTINGS.resetTitle),
    h('p', { class: 'st-confirm-text', id: 'st-confirm-text' }, SETTINGS.resetText),
    h('div', { class: 'st-confirm-btns' }, keepBtn, yesBtn),
  );
  const toast = h('div', { class: 'st-toast u-hidden u-pow u-pow--gold', role: 'status' }, SETTINGS.resetDone);

  const rows = h('div', { class: 'st-rows' }, music.row, sfx.row, qualityRow, saverRow, motionRow, canBuzz ? buzzRow : null, languageRow, h('div', { class: 'st-row st-row--reset' }, resetBtn));
  const close = button(bus, '', () => setOpen(false), { class: 'u-btn--icon st-close', icon: icons.close, sound: 'back', label: SETTINGS.close });
  const panel = h(
    'section',
    { class: 'st-panel u-paper', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'st-title' },
    h('header', { class: 'st-head' }, h('h2', { class: 'u-pow u-pow--gold st-title', id: 'st-title' }, SETTINGS.title), close),
    rows,
    confirmBox,
    toast,
  );
  const el = h('div', { class: 'u-screen st u-hidden', 'data-ui': '' }, panel);
  el.addEventListener('pointerdown', (e) => {
    if (e.target !== el) return;
    dropClick();
    setOpen(false);
  });
  deps.root.append(el);

  let confirming = false;
  function setConfirm(on: boolean): void {
    confirming = on;
    show(confirmBox, on);
    rows.classList.toggle('is-away', on);
    rows.toggleAttribute('inert', on);
    if (on) { pop(confirmBox, 'st-confirm-in'); keepBtn.focus(); }
    else resetBtn.focus();
  }

  function paintAll(): void {
    music.paint();
    sfx.paint();
    paintQuality();
    paintSaver();
    paintMotion();
    paintBuzz();
    paintLanguage();
  }

  function setOpen(on: boolean): void {
    if (on === open) return;
    open = on;
    if (on) {
      returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      paintAll();
      confirming = false;
      show(confirmBox, false);
      rows.classList.remove('is-away');
      rows.removeAttribute('inert');
      toast.classList.add('u-hidden');
      show(el, true);
      requestAnimationFrame(() => music.input.focus());
    } else {
      show(el, false);
      if (returnFocus && returnFocus.offsetParent !== null) returnFocus.focus();
    }
  }

  bus.on('ui:open', ({ panel: which }) => { if (which === 'settings') setOpen(true); else if (open) setOpen(false); });
  // Leaving the screen that opened it (e.g. a flight resumed from pause) closes it.
  bus.on('phase', () => setOpen(false));
  bus.on('pause', ({ paused }) => { if (!paused) setOpen(false); });

  onKeys((e) => {
    if (e.code === 'Escape' || (e.code === 'Backspace' && !(document.activeElement instanceof HTMLInputElement && document.activeElement.type === 'text'))) {
      bus.emit('ui:click', { kind: 'back' });
      if (confirming) setConfirm(false);
      else setOpen(false);
      return 'stop';
    }
    const t = trapTab(e, panel);
    if (t) return t;
    const active = document.activeElement as HTMLElement | null;
    if (active && lButtons.includes(active as HTMLButtonElement) && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) {
      const i = lButtons.indexOf(active as HTMLButtonElement);
      lButtons[(i + (e.code === 'ArrowRight' ? 1 : LANGS.length - 1)) % LANGS.length]!.focus();
      return 'stop';
    }
    if (active && qButtons.includes(active as HTMLButtonElement) && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) {
      const i = qButtons.indexOf(active as HTMLButtonElement);
      const next = qButtons[(i + (e.code === 'ArrowRight' ? 1 : QUALITIES.length - 1)) % QUALITIES.length];
      next.focus();
      next.click();
      return 'stop';
    }
    if (active instanceof HTMLInputElement && active.type === 'range' && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) return 'native';
    if (e.code === 'ArrowUp' || e.code === 'ArrowDown') {
      if (confirming) return 'stop';
      // A simple top-to-bottom order: the rows are one column (two on short screens).
      const qItem = store.get().settings.saver ? [] : [qButtons[QUALITIES.indexOf(store.get().settings.quality)]];
      const items: HTMLElement[] = [close, music.input, sfx.input, ...qItem, saver, toggle, lButtons[Math.max(0, LANGS.indexOf(store.get().settings.language))]!, resetBtn];
      const i = items.indexOf(document.activeElement as HTMLElement);
      const n = i < 0 ? 1 : Math.max(0, Math.min(items.length - 1, i + (e.code === 'ArrowDown' ? 1 : -1)));
      items[n].focus();
      return 'stop';
    }
    if (confirming && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) {
      arrowMove(e, [keepBtn, yesBtn], 'x');
      return 'stop';
    }
    const n = nativeActivate(e);
    if (n) return n;
    // Nothing else reaches the game while settings are open (no R, P, Space).
    if (e.code !== 'Tab' && !e.code.startsWith('Arrow')) return 'stop';
    return 'native';
  }, () => open);

  return {};
}
