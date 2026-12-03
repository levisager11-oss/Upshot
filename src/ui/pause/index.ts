/** Pause: a tilted sticker over the frozen flight. Resume (also Esc/P), give up, settings, how to play, menu. */
import './pause.css';
import { PAUSE } from '../../strings/flight';
import type { Screen, UiDeps } from '../contracts';
import { button, h, pop, show } from '../kit/dom';
import { icons } from '../kit/icons';

const FLAG = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 21V4"/><path d="M6 4.5h11l-2.5 4 2.5 4H6"/></svg>';

export function createPause(deps: UiDeps): Screen {
  const { bus, game } = deps;

  const resume = button(bus, PAUSE.resume, () => game.resume(), { class: 'u-btn--primary u-btn--big pz-resume', icon: icons.play, sound: 'confirm' });
  const settings = button(bus, '', () => bus.emit('ui:open', { panel: 'settings' }), { class: 'pz-round', icon: icons.settings, label: PAUSE.settings });
  const howto = button(bus, '', () => bus.emit('ui:open', { panel: 'howto' }), { class: 'pz-round', icon: icons.help, label: PAUSE.howto });
  const giveUp = button(bus, PAUSE.giveUp, () => game.endFlight(), { class: 'pz-give', icon: FLAG, sound: 'back' });
  const menu = button(bus, PAUSE.menu, () => game.openMenu(), { class: 'pz-menu', icon: icons.home, sound: 'back' });

  const card = h('div', { class: 'pz-card u-sticker', role: 'dialog', 'aria-modal': 'true', 'aria-label': PAUSE.title },
    h('div', { class: 'pz-badge', html: icons.pause }),
    h('h2', { class: 'pz-title u-display u-display--sky' }, PAUSE.title),
    resume,
    h('div', { class: 'pz-row' }, settings, howto),
    h('div', { class: 'pz-row pz-row--end' }, giveUp, menu),
    h('p', { class: 'pz-keys' }, PAUSE.keys));
  const el = h('div', { class: 'pz u-screen u-dim u-hidden', 'data-ui': '' }, card);
  deps.root.append(el);

  const set = (on: boolean): void => {
    show(el, on);
    if (!on) return;
    // Giving up only makes sense once the rocket is flying.
    giveUp.classList.toggle('u-hidden', game.phase !== 'flight');
    pop(card, 'pz-in');
    if (deps.input.device !== 'touch') resume.focus({ preventScroll: true });
  };
  bus.on('pause', ({ paused }) => set(paused));
  bus.on('phase', () => {
    if (!game.paused) show(el, false);
  });
  // Keep Tab inside the card while it is open.
  el.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') return;
    const items = [...card.querySelectorAll<HTMLButtonElement>('button')].filter((b) => !b.classList.contains('u-hidden'));
    const first = items[0];
    const last = items[items.length - 1];
    if (!first || !last) return;
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  });
  return {};
}
