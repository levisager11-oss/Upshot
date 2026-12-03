/** Call-outs: big tilted words that slam in for a moment and fly away. A pool of three. */
import { h, reducedMotion } from '../kit/dom';

export type CalloutTone = 'gold' | 'sky' | 'hot' | 'fuel' | 'badge';

interface Slot {
  el: HTMLElement;
  main: Text;
  tag: Text;
  tagEl: HTMLElement;
  anim: Animation | null;
  started: number;
}

const POOL = 3;
const TILTS = [-5, 3, -2];

export function createCallouts(): { el: HTMLElement; show(main: string, tag: string, tone: CalloutTone, small: boolean): void; clear(): void; update(dt: number): void } {
  const el = h('div', { class: 'hud-callouts', 'aria-live': 'polite' });
  const slots: Slot[] = [];
  for (let i = 0; i < POOL; i++) {
    const tagEl = h('span', { class: 'hud-co__tag u-ribbon' });
    const mainEl = h('span', { class: 'hud-co__main u-display' });
    const slotEl = h('div', { class: 'hud-co' }, tagEl, mainEl);
    const tag = document.createTextNode('');
    const main = document.createTextNode('');
    tagEl.append(tag);
    mainEl.append(main);
    slotEl.style.top = `${i * 33}%`;
    el.append(slotEl);
    slots.push({ el: slotEl, main, tag, tagEl, anim: null, started: -1 });
  }
  let turn = 0;

  return {
    el,
    show(main, tagText, tone, small) {
      // Use a free slot if there is one, else the one that has been up the longest.
      // The same words already up: replay that one instead of stacking a twin.
      let slot: Slot | undefined = slots.find((s) => s.anim && s.main.data === main) ?? slots.find((s) => !s.anim);
      if (!slot) slot = slots.reduce((a, b) => (a.started <= b.started ? a : b));
      slot.anim?.cancel();
      slot.main.data = main;
      slot.tag.data = tagText;
      slot.tagEl.classList.toggle('u-hidden', !tagText);
      slot.el.className = `hud-co hud-co--${tone}${small ? ' hud-co--small' : ''}`;
      const tilt = TILTS[turn++ % TILTS.length]!;
      slot.started = performance.now();
      const s = slot;
      const frames: Keyframe[] = reducedMotion()
        ? [{ opacity: 0 }, { opacity: 1, offset: 0.1 }, { opacity: 1, offset: 0.85 }, { opacity: 0 }]
        : [
            { transform: `translateX(-50%) rotate(${tilt * 3}deg) scale(0.2)`, opacity: 0 },
            { transform: `translateX(-50%) rotate(${tilt}deg) scale(1.22)`, opacity: 1, offset: 0.12 },
            { transform: `translateX(-50%) rotate(${tilt}deg) scale(0.96)`, opacity: 1, offset: 0.2 },
            { transform: `translateX(-50%) rotate(${tilt}deg) scale(1)`, opacity: 1, offset: 0.78 },
            { transform: `translate(-50%, -40px) rotate(${tilt * 2}deg) scale(0.8)`, opacity: 0 },
          ];
      s.anim = s.el.animate(frames, { duration: tone === 'badge' ? 1600 : small ? 1100 : 1500, easing: 'ease-out' });
      s.anim.onfinish = () => {
        s.anim = null;
      };
    },
    clear() {
      for (const s of slots) {
        s.anim?.cancel();
        s.anim = null;
      }
    },
    update() {
      /* animations run themselves */
    },
  };
}
