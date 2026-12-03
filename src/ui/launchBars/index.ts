/**
 * The launch bars: a swinging power meter with its gold perfect zone, then an angle dial from
 * 20° to 70°. Low on the screen so the catapult stays in view; the active one is big and bright.
 */
import './launchBars.css';
import { ANGLE_MAX, ANGLE_MIN } from '../../core/constants';
import type { Device, LaunchState } from '../../core/types';
import { LAUNCH } from '../../strings/flight';
import type { Screen, UiDeps } from '../contracts';
import { burst, h, pop, reducedMotion, show } from '../kit/dom';
import { icons } from '../kit/icons';

const DEG = 180 / Math.PI;
const A0 = ANGLE_MIN * DEG; // 20
const A1 = ANGLE_MAX * DEG; // 70
const STAR = '<svg viewBox="0 0 24 24"><path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5-4.8-4.6 6.6-.9z" fill="#ffc533" stroke="#0a0e2e" stroke-width="1.8" stroke-linejoin="round"/></svg>';

/* Dial geometry (SVG units): the pivot sits low left, the arc sweeps up from 20° to 70°. */
const CX = 16;
const CY = 104;
const R = 92;
const pt = (deg: number, r = R): string => `${(CX + r * Math.cos(deg / DEG)).toFixed(1)} ${(CY - r * Math.sin(deg / DEG)).toFixed(1)}`;
const wedge = (d0: number, d1: number, r = R): string => `M${CX} ${CY} L${pt(d0, r)} A${r} ${r} 0 0 0 ${pt(d1, r)} Z`;

function dialSvg(): string {
  const ticks = [20, 30, 40, 50, 60, 70].map((d) => `<path d="M${pt(d, R - 2)} L${pt(d, R - (d % 10 === 0 && (d === 20 || d === 45 || d === 70) ? 16 : 10))}" stroke="#0a0e2e" stroke-width="3" stroke-linecap="round"/>`).join('');
  return `<svg class="lb-dial__svg" viewBox="0 0 120 112" aria-hidden="true">
    <defs><linearGradient id="lb-dial-g" x1="0" y1="1" x2="0.6" y2="0"><stop offset="0" stop-color="#5cc6e8"/><stop offset="1" stop-color="#b79cff"/></linearGradient></defs>
    <path d="${wedge(A0 - 3, A1 + 3, R + 7)}" fill="#0a0e2e"/>
    <path d="${wedge(A0, A1)}" fill="url(#lb-dial-g)"/>
    <path class="lb-dial__zone" d="" fill="#ffc533" stroke="#0a0e2e" stroke-width="2.5" stroke-linejoin="round"/>
    <g class="lb-dial__star"><path d="M0 -9l2.6 5.4 6 .8-4.3 4.1 1 5.9L0 14.3l-5.3 2.9 1-5.9-4.3-4.1 6-.8z" transform="translate(0 -3)" fill="#ffc533" stroke="#0a0e2e" stroke-width="2" stroke-linejoin="round"/></g>
    ${ticks}
    <g class="lb-dial__needle">
      <path d="M${CX} ${CY - 5} L${CX + R + 4} ${CY - 1.5} L${CX + R + 4} ${CY + 1.5} L${CX} ${CY + 5} Z" fill="#fff8ec" stroke="#0a0e2e" stroke-width="2.5" stroke-linejoin="round"/>
      <circle cx="${CX + R - 6}" cy="${CY}" r="7" fill="#f2583e" stroke="#0a0e2e" stroke-width="2.5"/>
    </g>
    <circle cx="${CX}" cy="${CY}" r="9" fill="#ffc533" stroke="#0a0e2e" stroke-width="3"/>
  </svg>`;
}

export function createLaunchBars(deps: UiDeps): Screen {
  const { bus, game, input } = deps;

  /* Prompt */
  const promptText = document.createTextNode('');
  const promptIcon = h('span', { class: 'lb-prompt__icon' });
  const prompt = h('div', { class: 'lb-prompt u-display' }, promptIcon, h('span', null, promptText));

  /* Power meter */
  const powerVal = h('b', { class: 'lb-val u-display' });
  const powerZone = h('i', { class: 'lb-power__zone' }, h('span', { class: 'lb-power__star', html: STAR }));
  const powerMark = h('div', { class: 'lb-power__mover' }, h('i', { class: 'lb-power__mark' }));
  const powerFlash = h('i', { class: 'lb-flash' });
  const powerTrack = h('div', { class: 'lb-power__track' }, h('i', { class: 'lb-power__fill' }), powerZone, powerMark, powerFlash);
  const powerCard = h('div', { class: 'lb-card lb-power' },
    h('div', { class: 'lb-head' }, h('span', { class: 'lb-name', html: `${icons.flame}<span>${LAUNCH.power}</span>` }), powerVal),
    powerTrack);

  /* Angle dial */
  const angleVal = h('b', { class: 'lb-val u-display' });
  const dial = h('div', { class: 'lb-dial', html: dialSvg() });
  const angleFlash = h('i', { class: 'lb-flash' });
  dial.append(angleFlash);
  const angleCard = h('div', { class: 'lb-card lb-angle' },
    h('div', { class: 'lb-head' }, h('span', { class: 'lb-name', html: `${icons.up}<span>${LAUNCH.angle}</span>` }), angleVal),
    dial);
  const needle = dial.querySelector('.lb-dial__needle') as SVGGElement;
  const zonePath = dial.querySelector('.lb-dial__zone') as SVGPathElement;
  const dialStar = dial.querySelector('.lb-dial__star') as SVGGElement;

  const pops = h('div', { class: 'lb-pops' });
  const el = h('div', { class: 'lb u-hidden' }, prompt, h('div', { class: 'lb-row' }, powerCard, angleCard), pops);
  deps.root.append(el);

  let active = false;
  let stage: LaunchState['stage'] = 'power';
  let lastPower = -1;
  let lastAngle = -1;
  let hideTimer = 0;

  const setPrompt = (): void => {
    const d: Device = input.device;
    promptText.data = stage === 'power' ? LAUNCH.setPower(d) : stage === 'angle' ? LAUNCH.setAngle(d) : LAUNCH.ready;
    promptIcon.innerHTML = stage === 'done' ? icons.rocket : d === 'keyboard' ? '<kbd>␣</kbd>' : '';
    promptIcon.classList.toggle('u-hidden', d !== 'keyboard' && stage !== 'done');
    prompt.classList.toggle('is-fire', stage === 'done');
    pop(prompt, 'u-pop');
  };

  const setStage = (s: LaunchState['stage']): void => {
    stage = s;
    el.dataset.stage = s;
    powerCard.classList.toggle('is-active', s === 'power');
    angleCard.classList.toggle('is-active', s === 'angle');
    setPrompt();
  };

  const say = (text: string, perfect: boolean, anchor: HTMLElement): void => {
    const r = anchor.getBoundingClientRect();
    const host = el.getBoundingClientRect();
    const word = h('b', { class: `lb-say u-display ${perfect ? 'is-perfect' : ''}` }, text);
    word.style.left = `${r.left - host.left + r.width / 2}px`;
    word.style.top = `${r.top - host.top}px`;
    pops.append(word);
    window.setTimeout(() => word.remove(), 1300);
    if (perfect) burst(r.left + r.width / 2, r.top + r.height / 2, { count: 12, svg: STAR, size: 22, spread: 110 });
  };

  const placeZone = (st: LaunchState): void => {
    powerZone.style.left = `${(st.powerZone.center - st.powerZone.width / 2) * 100}%`;
    powerZone.style.width = `${st.powerZone.width * 100}%`;
    const z0 = A0 + (st.angleZone.center - st.angleZone.width / 2) * (A1 - A0);
    const z1 = A0 + (st.angleZone.center + st.angleZone.width / 2) * (A1 - A0);
    zonePath.setAttribute('d', wedge(z0, z1, R + 9));
    const mid = (z0 + z1) / 2;
    dialStar.setAttribute('transform', `translate(${pt(mid, R + 20).replace(' ', ' ')})`);
  };

  const applyInsets = (): void => {
    requestAnimationFrame(() => {
      if (!active) return;
      const r = el.getBoundingClientRect();
      game.setInsets({ bottom: Math.round(window.innerHeight - r.top) });
    });
  };

  bus.on('phase', ({ to }) => {
    window.clearTimeout(hideTimer);
    if (to === 'launch') {
      active = true;
      el.classList.remove('is-out');
      show(el, true);
      pops.replaceChildren();
      powerCard.classList.remove('is-locked', 'is-perfect');
      angleCard.classList.remove('is-locked', 'is-perfect');
      powerVal.textContent = '';
      angleVal.textContent = '';
      lastPower = lastAngle = -1;
      const l = game.launch();
      if (l) placeZone(l.state);
      setStage('power');
      pop(el, 'lb-in');
      applyInsets();
    } else if (active) {
      active = false;
      game.setInsets({ bottom: 0 });
      if (to === 'flight' && !reducedMotion()) {
        el.classList.add('is-out');
        hideTimer = window.setTimeout(() => show(el, false), 420);
      } else show(el, false);
    }
  });
  input.onDevice(() => {
    if (active) setPrompt();
  });
  window.addEventListener('resize', () => {
    if (active) applyInsets();
  });

  bus.on('launch:tap', ({ bar, value, perfect }) => {
    if (!active) return;
    const card = bar === 'power' ? powerCard : angleCard;
    card.classList.add('is-locked');
    card.classList.toggle('is-perfect', perfect);
    pop(bar === 'power' ? powerFlash : angleFlash, 'lb-flash--go');
    const valEl = bar === 'power' ? powerVal : angleVal;
    valEl.textContent = bar === 'power' ? `${Math.round(value * 100)}%` : `${Math.round(A0 + value * (A1 - A0))}°`;
    pop(valEl, 'u-pop');
    pop(card, perfect ? 'lb-slam' : 'lb-lock');
    say(perfect ? LAUNCH.perfect : LAUNCH.good, perfect, bar === 'power' ? powerTrack : dial);
    setStage(bar === 'power' ? 'angle' : 'done');
  });

  return {
    update() {
      if (!active) return;
      const l = game.launch();
      if (!l) return;
      const st = l.state;
      const p = Math.round(st.power * 1000);
      if (p !== lastPower) {
        lastPower = p;
        powerMark.style.transform = `translateX(${p / 10}%)`;
      }
      const a = Math.round(st.angle * 400);
      if (a !== lastAngle) {
        lastAngle = a;
        const deg = A0 + (a / 400) * (A1 - A0);
        needle.setAttribute('transform', `rotate(${(-deg).toFixed(2)} ${CX} ${CY})`);
      }
    },
  };
}
