// STAND-IN (package 12 replaces this folder). Keeps the contract: createHud(deps): Screen.
import type { Screen, UiDeps } from '../contracts';
import { formatDistance, h, show } from '../kit/dom';

export function createHud(deps: UiDeps): Screen {
  const el = h('div', { class: 'u-pill u-hidden', style: 'position:absolute;left:12px;top:12px' });
  deps.root.append(el);
  deps.bus.on('phase', ({ to }) => show(el, to === 'flight'));
  return {
    update() {
      const s = deps.game.flight();
      if (s && deps.game.phase === 'flight') el.textContent = `${formatDistance(s.x)} · ${Math.round(s.y)} m up · fuel ${s.fuel.toFixed(1)} · coins ${deps.game.flightCoins()}`;
    },
  };
}
