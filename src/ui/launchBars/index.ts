// STAND-IN (package 12 replaces this folder). Keeps the contract: createLaunchBars(deps): Screen.
import type { Screen, UiDeps } from '../contracts';
import { h, show } from '../kit/dom';

export function createLaunchBars(deps: UiDeps): Screen {
  const power = h('i');
  const angle = h('i');
  const el = h('div', { class: 'u-panel u-hidden', style: 'position:absolute;left:50%;bottom:24px;transform:translateX(-50%);width:min(80vw,360px)' },
    'Tap for power, tap again for angle', h('div', { class: 'u-bar', style: 'margin:8px 0' }, power), h('div', { class: 'u-bar' }, angle));
  el.style.pointerEvents = 'none';
  deps.root.append(el);
  deps.bus.on('phase', ({ to }) => show(el, to === 'launch'));
  return {
    update() {
      const l = deps.game.launch();
      if (!l) return;
      power.style.width = `${l.state.power * 100}%`;
      angle.style.width = `${l.state.angle * 100}%`;
    },
  };
}
