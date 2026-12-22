/**
 * One-line tips that appear the first time they matter and never again (remembered in the save).
 * The rocket's pilot says them in a speech bubble. At most one at a time, placed away from the rocket, gone after a few seconds or once done.
 * The shop tip lives on the results screen, next to the Shop button.
 */
import './hints.css';
import { GATE_X } from '../../core/constants';
import type { LayerId } from '../../core/types';
import { HINTS } from '../../strings/flight';
import type { Screen, UiDeps } from '../contracts';
import { h, pop, show } from '../kit/dom';
import { bubble, picture, pilotPic } from '../kit/comic';

type HintId = 'power' | 'angle' | 'tilt' | 'boost' | 'fuel' | 'mid' | 'high' | 'skip' | 'gate' | 'space' | 'rocks';

/** Seconds a tip stays up. */
const SHOW_FOR = 5;
/** Seconds on screen after which a tip counts as read. */
const READ_FOR = 2;

export function createHints(deps: UiDeps): Screen {
  const { bus, game, store, input } = deps;

  // The pilot says it.
  const me = picture('', 'hint__me');
  const text = document.createTextNode('');
  const el = h('div', { class: 'hint u-hidden', role: 'status' }, me, bubble('hint__say', 'left', text));
  deps.root.append(el);

  let current: HintId | null = null;
  let left = 0;
  let pending: HintId | null = null;
  let idleBoost = 0;
  let tiltTimer = 0;
  let skipDue = false;

  const seen = (id: HintId): boolean => store.get().hints.includes(id);

  const place = (): void => {
    // Two spots: high under the HUD, or lower in the middle. Take the one farther from the rocket.
    const vh = window.innerHeight;
    const top = Math.max(vh * 0.27, 150);
    const low = vh * 0.6;
    let y = game.phase === 'launch' ? vh * 0.2 : top;
    const s = game.flight();
    if (game.phase === 'flight' && s) {
      const p = game.project(s.x, s.y);
      if (p && Math.abs(p.y - top) < 90) y = Math.abs(p.y - low) > Math.abs(p.y - top) ? low : top;
    }
    el.classList.toggle('hint--flight', game.phase === 'flight');
    el.style.top = `${Math.round(y)}px`;
  };

  const showHint = (id: HintId): void => {
    if (seen(id)) return;
    if (current) {
      if (current !== id) pending = id;
      return;
    }
    current = id;
    left = SHOW_FOR;
    text.data = HINTS[id]!(input.device);
    me.src = pilotPic(store.get().body);
    el.classList.remove('is-out');
    place();
    show(el, true);
    pop(el, 'hint-in');
  };

  /** A tip counts as seen once it has been on screen long enough to read, or its action was done. */
  const mark = (id: HintId): void => {
    if (seen(id)) return;
    store.update((d) => {
      if (!d.hints.includes(id)) d.hints.push(id);
    });
  };

  const done = (id: HintId): void => {
    if (pending === id) pending = null;
    if (current !== id) return;
    mark(id);
    hide();
  };

  const hide = (): void => {
    if (!current) return;
    current = null;
    el.classList.add('is-out');
    window.setTimeout(() => {
      if (!current) show(el, false);
    }, 260);
  };

  bus.on('phase', ({ to }) => {
    pending = null;
    idleBoost = 0;
    tiltTimer = 0;
    if (current) {
      current = null;
      show(el, false);
    }
    if (to === 'launch' && !seen('power')) showHint('power');
  });
  bus.on('launch:tap', ({ bar }) => {
    if (bar === 'power') {
      done('power');
      showHint('angle');
    } else done('angle');
  });
  bus.on('boost', ({ on }) => {
    if (on) done('boost');
  });
  bus.on('pickup', ({ kind }) => {
    if (kind === 'fuel') done('fuel');
  });
  bus.on('layer', ({ to }: { to: LayerId }) => {
    if (to === 'mid') showHint('mid');
    else if (to === 'high') showHint('high');
  });
  bus.on('skip', () => showHint('skip'));
  // 2.0: into space, and the first rock or satellite.
  bus.on('space', ({ on }) => { if (on) showHint('space'); });
  bus.on('rock', () => showHint('rocks'));
  bus.on('satellite', () => showHint('rocks'));
  // After a tumble the results come at once, so the tip waits for the next landing.
  bus.on('tumble', () => { skipDue = true; });
  bus.on('pause', ({ paused }) => el.classList.toggle('is-paused', paused));
  input.onDevice((d) => {
    if (current) text.data = HINTS[current]!(d);
  });

  return {
    update(dt) {
      if (game.paused) return;
      if (current) {
        left -= dt;
        if (SHOW_FOR - left >= READ_FOR) mark(current);
        if (left <= 0) hide();
      } else if (pending && game.phase === 'flight') {
        const id = pending;
        pending = null;
        showHint(id);
      }
      if (game.phase !== 'flight') return;
      const s = game.flight();
      if (!s || s.ended) return;
      // Skip: coming down for a landing after an earlier tumble.
      if (skipDue && !current && s.t > 3 && s.vy < 0 && s.y < 140 && !s.grounded) {
        skipDue = false;
        showHint('skip');
      }
      // Tilt: right after the catapult lets go.
      tiltTimer += dt;
      if (tiltTimer > 0.6 && !current && !seen('tilt')) showHint('tilt');
      // Boost: in the air with fuel, not boosting for a moment.
      idleBoost = !s.grounded && s.fuel > 0 && !s.boosting ? idleBoost + dt : 0;
      if (idleBoost > 1.4 && !current && seen('tilt') && !seen('boost')) showHint('boost');
      // The Sky Gate: on the way to it once it is open.
      if (!current && !seen('gate') && !s.orbit && store.get().docked && s.x > GATE_X - 1400 && s.x < GATE_X - 300) showHint('gate');
      // Fuel: the first time it runs low.
      if (s.fuelCapacity > 0 && s.fuel > 0 && s.fuel / s.fuelCapacity < 0.25 && !seen('fuel') && !current) showHint('fuel');
    },
  };
}
