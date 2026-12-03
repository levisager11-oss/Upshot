/** The route as a strip of coloured region segments, shared by the HUD and the results. */
import { DOCK_X, ROUTE } from '../../core/constants';
import type { RegionId } from '../../core/types';
import { REGION_NAMES } from '../../strings/common';
import { h } from '../kit/dom';

/** One bright colour per region, in key with its sky (morning green → starry violet). */
export const REGION_COLORS: Record<RegionId, string> = {
  meadows: '#7be07f',
  coast: '#4cc9ff',
  desert: '#ffad4d',
  mountains: '#ff9ccf',
  city: '#a98bff',
  spaceport: '#6a5cff',
};

/** Little pictures for the ends of the strip. */
export const FLAG_SVG =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 21V3.5" stroke="#0a0e2e" stroke-width="3" stroke-linecap="round"/><path d="M6.5 4h11.5l-3 4 3 4H6.5z" fill="#ffc533" stroke="#0a0e2e" stroke-width="2" stroke-linejoin="round"/></svg>';
export const PORT_SVG =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.8c2.6 2 3.6 5 3.6 8.6V18H8.4v-7.6c0-3.6 1-6.6 3.6-8.6z" fill="#fff8ec" stroke="#0a0e2e" stroke-width="2" stroke-linejoin="round"/><path d="M8.4 13.5L5 17v3h3.4M15.6 13.5L19 17v3h-3.4" fill="#f2583e" stroke="#0a0e2e" stroke-width="2" stroke-linejoin="round"/><circle cx="12" cy="9" r="1.8" fill="#8fe6ff" stroke="#0a0e2e" stroke-width="1.4"/></svg>';
export const ROCKET_SVG =
  '<svg viewBox="0 0 32 20" aria-hidden="true"><path d="M3 10c0-2.6 2-4.5 5-4.5h12c4 0 8 2.2 10 4.5-2 2.3-6 4.5-10 4.5H8c-3 0-5-1.9-5-4.5z" fill="#f2583e" stroke="#0a0e2e" stroke-width="2.2" stroke-linejoin="round"/><path d="M20 5.5c4 0 8 2.2 10 4.5-2 2.3-6 4.5-10 4.5z" fill="#fff8ec" stroke="#0a0e2e" stroke-width="2.2" stroke-linejoin="round"/><path d="M6 5.8L3.5 1.5h5l3 4.2M6 14.2L3.5 18.5h5l3-4.2" fill="#fff8ec" stroke="#0a0e2e" stroke-width="2" stroke-linejoin="round"/><circle cx="16" cy="10" r="2" fill="#8fe6ff" stroke="#0a0e2e" stroke-width="1.4"/></svg>';

export interface RouteStrip {
  el: HTMLElement;
  /** The segment elements in route order (for flashing the one entered). */
  segments: HTMLElement[];
}

/** Six segments sized by their length, coloured by region. */
export function routeSegments(className: string): RouteStrip {
  const segments = ROUTE.map((r) =>
    h('i', { class: `${className}__seg`, style: `flex:${r.end - r.start} 1 0;background:${REGION_COLORS[r.id]}`, title: REGION_NAMES[r.id] }),
  );
  return { el: h('div', { class: `${className}__track` }, ...segments), segments };
}

/** Where x sits on the route strip, 0..1. */
export function routeShare(x: number): number {
  return x <= 0 ? 0 : x >= DOCK_X ? 1 : x / DOCK_X;
}

/** The next region boundary ahead of x on the route, or null past the spaceport line. */
export function nextOnRoute(x: number): { id: RegionId; at: number } | null {
  for (const r of ROUTE) if (r.start > x) return { id: r.id, at: r.start };
  return x < DOCK_X ? { id: 'spaceport', at: DOCK_X } : null;
}

/** Splits a distance into number and unit: 1234 → ["1,234", "m"], 12345 → ["12.3", "km"]. */
export function splitDistance(metres: number): [string, string] {
  const m = Math.max(0, Math.floor(metres));
  if (m >= 10000) return [(m / 1000).toFixed(m >= 100000 ? 0 : 1), 'km'];
  return [m.toLocaleString('en-US'), 'm'];
}
