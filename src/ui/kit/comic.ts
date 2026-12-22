/** What makes the screens a comic: bursts, speech bubbles and the pictures taken in the game (tools/pictures.mjs). */
import type { BodyId, RegionId } from '../../core/types';
import { h } from './dom';

const files = import.meta.glob<string>('../pics/*.webp', { eager: true, query: '?url', import: 'default' });
const pic = (name: string): string => files[`../pics/${name}.webp`] ?? '';

/** A place on the way as a comic panel; "orbit" and "beyond" are up in space. */
export const placePic = (id: RegionId | 'orbit' | 'beyond'): string => pic(`place-${id}`);
export const rocketPic = (id: BodyId): string => pic(`rocket-${id}`);
export const pilotPic = (id: BodyId): string => pic(`pilot-${id}`);

/** An <img> that never gets dragged and says nothing to screen readers. */
export function picture(src: string, cls: string): HTMLImageElement {
  return h('img', { class: cls, src, alt: '', draggable: 'false', decoding: 'async' });
}

/** The points of a hand-drawn star, round 0,0 with a radius of about 100. */
export function starPoints(spikes: number, inner: number, wild = 0.12, seed = 1, squash = 1): string {
  let a = seed * 9301 + 49297;
  const rnd = (): number => (a = (a * 9301 + 49297) % 233280) / 233280;
  const out: string[] = [];
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 ? inner * (1 + (rnd() - 0.5) * wild) : 100 * (1 - rnd() * wild);
    const t = ((i + (rnd() - 0.5) * wild * 1.4) / (spikes * 2)) * Math.PI * 2 - Math.PI / 2;
    out.push(`${(Math.cos(t) * r).toFixed(1)},${(Math.sin(t) * r * squash).toFixed(1)}`);
  }
  return out.join(' ');
}

/** A burst like round the prices in old adverts: two stars, one on the other, with an ink line. */
export function starburst(outer: string, inner: string, spikes = 14, seed = 1, squash = 1): string {
  return (
    `<svg class="u-star" viewBox="-108 ${-108 * squash} 216 ${216 * squash}" aria-hidden="true">` +
    `<polygon class="u-star__shade" points="${starPoints(spikes, 76, 0.16, seed, squash)}" transform="translate(4 7)" fill="#0a0e2e" opacity=".9"/>` +
    `<polygon class="u-star__out" points="${starPoints(spikes, 76, 0.16, seed, squash)}" fill="${outer}" stroke="#0a0e2e" stroke-width="6" stroke-linejoin="round"/>` +
    `<polygon class="u-star__in" points="${starPoints(spikes, 78, 0.14, seed + 3, squash)}" transform="scale(.8)" fill="${inner}"/></svg>`
  );
}

/** A speech bubble; its tail points at `side`. Colours and size come from the class. */
export function bubble(cls: string, side: 'left' | 'right' | 'down' | 'up', ...children: (Node | string)[]): HTMLElement {
  return h('div', { class: `u-bubble u-bubble--${side} ${cls}` }, ...children);
}
