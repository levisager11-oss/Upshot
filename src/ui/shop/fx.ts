/** The little celebrations of the shop. */
import { burst, h, pop, reducedMotion } from '../kit/dom';

export interface ShopFx {
  /** Centre of the coin counter on screen. */
  coinCenter(): { x: number; y: number };
  /** The counter blinks red: not enough coins. */
  flashCoins(): void;
}

const STAR = '<svg viewBox="0 0 24 24"><path d="M12 2.6l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17l-5.6 3 1.1-6.3L2.9 9.3l6.3-.9z" fill="#fff0a0" stroke="#0a0e2e" stroke-width="1.6" stroke-linejoin="round"/></svg>';

/** A purchase: coins fly from the counter into the button, the card bounces and flashes, stars pop and a label floats up. */
export function celebrate(fx: ShopFx, card: HTMLElement, target: HTMLElement, label: string): void {
  pop(card, 'sh-bought');
  const r = target.getBoundingClientRect();
  const to = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  const from = fx.coinCenter();
  burst(from.x, from.y, { to, count: 9, size: 20, spread: 60 });
  if (reducedMotion()) return;
  window.setTimeout(() => {
    const c = card.getBoundingClientRect();
    burst(c.left + c.width / 2, c.top + c.height * 0.4, { svg: STAR, count: 12, size: 18, spread: Math.min(150, c.width * 0.5) });
  }, 380);
  const tag = h('span', { class: 'sh-float u-display u-display--gold' }, label);
  card.append(tag);
  window.setTimeout(() => tag.remove(), 1300);
}
