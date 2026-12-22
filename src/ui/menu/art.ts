/** Little drawings for the menu: one stamp per region. All inline SVG. */
import type { RegionId } from '../../core/types';

const O = 'stroke="#0a0e2e" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"';
const wrap = (body: string): string => `<svg viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;

export const REGION_COLORS: Record<RegionId, string> = {
  meadows: '#7be07f',
  coast: '#5cc6e8',
  desert: '#ffb35c',
  mountains: '#f5a3c7',
  city: '#8b8ff0',
  spaceport: '#b79cff',
};

export const REGION_ICONS: Record<RegionId, string> = {
  meadows: wrap(
    `<path d="M12 21v-7" ${O} fill="none" stroke-width="2"/><path d="M12 17c-3 0-5-1.5-5.5-3.5 2.5-.5 4.5.5 5.5 3.5z" fill="#3fae5a" ${O}/>` +
      `<g ${O} fill="#ff8fb1"><circle cx="12" cy="6" r="2.8"/><circle cx="15.6" cy="8.6" r="2.8"/><circle cx="14.3" cy="12.6" r="2.8"/><circle cx="9.7" cy="12.6" r="2.8"/><circle cx="8.4" cy="8.6" r="2.8"/></g><circle cx="12" cy="9.6" r="2.4" fill="#ffc533" ${O}/>`,
  ),
  coast: wrap(
    `<circle cx="16.5" cy="7" r="3.6" fill="#ffd166" ${O}/><path d="M2 14.5c2.5-2.6 4.5-2.6 7 0s4.5 2.6 7 0 4.5-2.6 6 -.6V21H2z" fill="#3aa7d8" ${O}/><path d="M2 18.2c2.5-1.8 4.5-1.8 7 0s4.5 1.8 7 0" fill="none" stroke="#bff0ff" stroke-width="1.4" stroke-linecap="round"/>`,
  ),
  desert: wrap(
    `<path d="M2 21v-7l3-1 1-3h6l1 3 3 1v7z" fill="#e0703a" ${O}/><path d="M17 21V9.5a1.8 1.8 0 0 1 3.6 0V21z" fill="#3fae5a" ${O}/><path d="M17 15h-1.6a1.4 1.4 0 0 1-1.4-1.4V12" fill="none" ${O} stroke="#0a0e2e"/>`,
  ),
  mountains: wrap(
    `<path d="M1.5 21L9 7l4 6 2.5-3.5L22.5 21z" fill="#7d6bd0" ${O}/><path d="M6.6 11.5L9 7l2.6 3.9-1.3 1.3-1.3-1.2-1.3 1.3z" fill="#fff8ec" ${O}/>`,
  ),
  city: wrap(
    `<rect x="3" y="9" width="6" height="12" rx="1" fill="#454a9e" ${O}/><rect x="9" y="4" width="7" height="17" rx="1" fill="#5a60c4" ${O}/><rect x="16" y="11" width="5" height="10" rx="1" fill="#454a9e" ${O}/>` +
      `<g fill="#ffd166"><rect x="11" y="7" width="1.6" height="1.6"/><rect x="13.2" y="7" width="1.6" height="1.6"/><rect x="11" y="10.5" width="1.6" height="1.6"/><rect x="13.2" y="14" width="1.6" height="1.6"/><rect x="5" y="12" width="1.6" height="1.6"/><rect x="17.7" y="14" width="1.6" height="1.6"/></g>`,
  ),
  spaceport: wrap(
    `<path d="M12 2.5c2.8 2.2 3.8 5.4 3.8 9v5H8.2v-5c0-3.6 1-6.8 3.8-9z" fill="#fff8ec" ${O}/><circle cx="12" cy="9.5" r="1.7" fill="#8fe6ff" ${O}/><path d="M8.2 12.5L5.5 16v2.5h2.7M15.8 12.5l2.7 3.5v2.5h-2.7" fill="#f2583e" ${O}/><path d="M9.5 18.5h5l-1 3h-3z" fill="#ffb23c" ${O}/>`,
  ),
};

/** 2.0: Orbit, the seventh area: a ringed planet with a little station. */
export const ORBIT_COLOR = '#5a6ff0';
export const ORBIT_ICON = wrap(
  `<circle cx="11" cy="13" r="6.2" fill="#4fb2ff" ${O}/><path d="M7.4 10.6c1.4-.6 2.6.2 3.6-.4M8 15.8c1.6.4 3.4-.6 5 .2" fill="none" stroke="#7be07f" stroke-width="1.6" stroke-linecap="round"/>` +
    `<path d="M2.5 16.5c3 1.6 13.5-2.4 16.5-6.6" fill="none" stroke="#fff8ec" stroke-width="2.2" stroke-linecap="round"/><path d="M2.5 16.5c3 1.6 13.5-2.4 16.5-6.6" fill="none" ${O}/>` +
    `<rect x="16.5" y="2.5" width="5" height="3.2" rx="1" fill="#fff8ec" ${O}/><path d="M19 5.7v1.8" ${O}/>`,
);

/** A star for the "Beyond" badge. */
export const BEYOND_STAR = wrap(`<path d="M12 2.6l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17l-5.6 3 1.1-6.3L2.9 9.3l6.3-.9z" fill="#ffc533" ${O}/>`);

/** Trophy for the best distance. */
export const TROPHY = wrap(
  `<path d="M7 3.5h10v5a5 5 0 0 1-10 0z" fill="#ffc533" ${O}/><path d="M7 5H4.2a3 3 0 0 0 3.2 4.6M17 5h2.8a3 3 0 0 1-3.2 4.6" fill="none" ${O}/><path d="M10.5 13h3l.7 4h-4.4z" fill="#e08a12" ${O}/><rect x="7.5" y="17" width="9" height="3.6" rx="1.2" fill="#8a5a2e" ${O}/>`,
);

/** Missions: a clipboard. */
export const CLIPBOARD =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="3.5" width="16" height="18.5" rx="2" fill="#fffdf6" stroke="#0a0e2e" stroke-width="2.2"/><rect x="8" y="1.8" width="8" height="4" rx="1" fill="#f2452f" stroke="#0a0e2e" stroke-width="1.8"/><path d="M7.5 11h9M7.5 14.5h9M7.5 18h5" stroke="#0a0e2e" stroke-width="1.8" stroke-linecap="round"/></svg>';
