/** Pictures for the how-to cards, drawn as inline SVG round the rocket's own picture. */
import { rocketPic, starPoints } from '../kit/comic';

const O = 'stroke="#0a0e2e" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"';

/** The first rocket (the picture taken in the game), nose to the right, with a drawn flame. */
const ROCKET = (x: number, y: number, rot: number, s = 1, flame = true): string =>
  `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${s})">` +
  (flame ? `<g class="ht-flame"><path d="M-26 2c-6-9-14-9-20-14 0 6-4 7-12 8 6 3 6 5 2 9 8-1 10 0 14 5 5-5 11-4 16-8z" fill="#ff8a2a" ${O} stroke-width="2.4"/><path d="M-26 2c-6-4-10-5-14-6 0 4-2 4-6 6 5 1 6 3 8 5 4-2 8-2 12-5z" fill="#fff3b0"/></g>` : '') +
  `<image href="${rocketPic('tincan')}" x="-36" y="-26" width="76" height="48"/></g>`;

const svg = (body: string): string => `<svg viewBox="0 0 240 150" aria-hidden="true">${body}</svg>`;

const wedge = (r: number, d0: number, d1: number): string => {
  const p = (d: number): string => `${(56 + r * Math.cos((d * Math.PI) / 180)).toFixed(1)} ${(142 - r * Math.sin((d * Math.PI) / 180)).toFixed(1)}`;
  return `M56 142L${p(d0)}A${r} ${r} 0 0 0 ${p(d1)}Z`;
};
const TAP = (n: number, x: number, y: number, fill: string): string =>
  `<g transform="translate(${x} ${y})"><g class="ht-tap ht-tap--${n}"><polygon points="${starPoints(11, 72, 0.14, n + 2)}" transform="scale(.27)" fill="${fill}" stroke="#0a0e2e" stroke-width="11" stroke-linejoin="round"/><text y="8.5" text-anchor="middle" class="ht-tap-num">${n}</text></g></g>`;

export const ART_LAUNCH = svg(
  // The power bar and the protractor, as in the game.
  `<g ${O}><rect x="16" y="24" width="208" height="32" rx="4" fill="#4cc4ff"/><path d="M68 24h52v32H68z" fill="#63d86c"/><path d="M120 24h52v32h-52z" fill="#ffd23f"/><path d="M172 24h48a4 4 0 0 1 4 4v24a4 4 0 0 1-4 4h-48z" fill="#ff6a3d"/>` +
  `<rect x="160" y="19" width="22" height="42" rx="3" fill="#fff6b8" class="ht-zone"/></g>` +
  `<g class="ht-marker"><rect x="-5" y="10" width="10" height="48" rx="3" fill="#fffdf6" ${O}/></g>` +
  `<path d="${wedge(86, 14, 76)}" fill="#7fd6ff" ${O}/><path d="${wedge(90, 40, 50)}" fill="#ffd83d" ${O} class="ht-zone"/><path d="${wedge(32, 14, 76)}" fill="#fff7e3" ${O}/>` +
  `<g transform="translate(56 142)"><g class="ht-needle"><path d="M0-4L64-2V2L0 4z" fill="#f2452f" ${O} stroke-width="2.4"/><g transform="translate(78 0)">${ROCKET(0, 2, 0, 0.72, false)}</g></g><circle r="8" fill="#ffd83d" ${O}/></g>` +
  TAP(1, 200, 84, '#ffd83d') + TAP(2, 170, 122, '#8fe6ff'),
);

export const ART_FLY = svg(
  `<path d="M10 130C60 120 70 50 120 50s70 50 110 30" fill="none" stroke="#fff8ec" stroke-width="4" stroke-dasharray="2 12" stroke-linecap="round" opacity=".85" class="ht-dash"/>` +
  `<g class="ht-cloud"><ellipse cx="40" cy="40" rx="22" ry="10" fill="#fff8ec" opacity=".85"/><ellipse cx="54" cy="34" rx="14" ry="10" fill="#fff8ec" opacity=".85"/></g>` +
  `<g class="ht-cloud ht-cloud--2"><ellipse cx="196" cy="118" rx="20" ry="8" fill="#fff8ec" opacity=".7"/><ellipse cx="208" cy="112" rx="12" ry="8" fill="#fff8ec" opacity=".7"/></g>` +
  `<g class="ht-flyer">${ROCKET(120, 56, -18, 1.25)}</g>` +
  `<path d="M150 22a26 26 0 0 1 10 22" fill="none" stroke="#7be07f" stroke-width="5" stroke-linecap="round"/><path d="M164 38l-4 8-7-5" fill="none" stroke="#7be07f" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>` +
  `<path d="M86 96a26 26 0 0 0 10 22" fill="none" stroke="#ff8a5c" stroke-width="5" stroke-linecap="round"/><path d="M100 112l-4 8-7-4" fill="none" stroke="#ff8a5c" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`,
);

export const ART_SKIP = svg(
  `<path d="M0 112c20-8 40-8 60 0s40 8 60 0 40-8 60 0 40 8 60 0V150H0z" fill="#2f9fe8" ${O}/>` +
  `<path d="M0 124c20-6 40-6 60 0s40 6 60 0 40-6 60 0 40 6 60 0" fill="none" stroke="#bff0ff" stroke-width="3" stroke-linecap="round" opacity=".8"/>` +
  `<path d="M8 64C40 92 60 108 70 108c14-24 34-24 48 0 10-16 24-16 34 0 7-9 16-9 22 0" fill="none" stroke="#fff8ec" stroke-width="4" stroke-dasharray="2 10" stroke-linecap="round" class="ht-dash"/>` +
  `<g fill="#bff0ff" ${O} stroke-width="2"><path d="M62 106l-6-14 10 8 2-14 6 14 8-8-4 14z" class="ht-splash"/><path d="M112 106l-4-10 7 6 2-10 4 10 6-6-3 10z" class="ht-splash ht-splash--2"/><path d="M148 106l-3-7 5 4 2-7 3 7 4-4-2 7z" class="ht-splash ht-splash--3"/></g>` +
  `<g class="ht-skipper">${ROCKET(196, 96, -8, 0.95)}</g>`,
);

export const ART_SHOP = svg(
  `<g class="ht-coins"><circle cx="38" cy="66" r="18" fill="#ffc533" ${O}/><circle cx="38" cy="66" r="10" fill="none" stroke="#e08a12" stroke-width="3"/><circle cx="58" cy="44" r="14" fill="#ffc533" ${O}/><circle cx="58" cy="44" r="7" fill="none" stroke="#e08a12" stroke-width="2.6"/></g>` +
  `<path d="M82 66h26M98 56l12 10-12 10" fill="none" stroke="#fff8ec" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>` +
  `<g class="ht-upgraded">${ROCKET(158, 62, -12, 1.45)}</g>` +
  `<g transform="translate(130 104)">${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => `<rect x="${i * 10}" y="0" width="8" height="11" rx="2.5" fill="${i < 6 ? '#ffc533' : '#0d1238'}" stroke="#0a0e2e" stroke-width="2" class="${i === 5 ? 'ht-pip' : ''}"/>`).join('')}</g>` +
  `<g transform="translate(196 18)"><path d="M0 0v44" stroke="#0a0e2e" stroke-width="5" stroke-linecap="round"/><path d="M0 0v44" stroke="#e6ecf7" stroke-width="2.4" stroke-linecap="round"/><path d="M2 2h30l-7 9 7 9H2z" fill="#b79cff" ${O} stroke-width="2.4" class="ht-flag"/></g>`,
);

export const RING = `<svg viewBox="0 0 60 40" aria-hidden="true">${[0, 1, 2].map((i) => `<ellipse cx="${12 + i * 18}" cy="20" rx="7" ry="16" fill="none" stroke="#0a0e2e" stroke-width="7"/><ellipse cx="${12 + i * 18}" cy="20" rx="7" ry="16" fill="none" stroke="${['#fff2b0', '#ffd166', '#ff9a3c'][i]}" stroke-width="3.6"/>`).join('')}</svg>`;

export const MOUSE = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="6" y="3" width="12" height="18" rx="6"/><path d="M12 3v7M6 10h12" /><path d="M6.5 9.5V9a5.5 5.5 0 0 1 5.5-5.5v6z" fill="currentColor"/></svg>';
export const HAND = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11V5a1.8 1.8 0 0 1 3.6 0v5.5M12.6 9.5a1.8 1.8 0 0 1 3.6 0v2M16.2 10.5a1.8 1.8 0 0 1 3.4.8V15a6 6 0 0 1-6 6h-1.4a6 6 0 0 1-4.6-2.2L4.6 15.5a1.8 1.8 0 0 1 2.8-2.2L9 15"/></svg>';

/** 2.0: a mission ticket with a tick and coins. */
export const ART_MISSIONS = svg(
  `<rect x="58" y="16" width="124" height="122" rx="14" fill="#fff8ec" ${O}/><rect x="96" y="8" width="48" height="18" rx="6" fill="#ff7a4d" ${O}/>` +
  `<g ${O} stroke-width="2.4"><circle cx="82" cy="52" r="9" fill="#7be07f"/><circle cx="82" cy="82" r="9" fill="#7be07f"/><circle cx="82" cy="112" r="9" fill="#fff8ec" stroke-dasharray="4 4"/></g>` +
  `<path d="M77 52l4 4 7-8M77 82l4 4 7-8" fill="none" stroke="#0a0e2e" stroke-width="3"/>` +
  `<path d="M100 52h58M100 82h48M100 112h54" stroke="#9aa3c7" stroke-width="7" stroke-linecap="round"/>` +
  `<g class="ht-coin"><circle cx="196" cy="44" r="16" fill="#ffc533" ${O}/><circle cx="196" cy="44" r="9" fill="none" stroke="#e08a12" stroke-width="3"/></g>` +
  `<g class="ht-coin" style="animation-delay:.3s"><circle cx="210" cy="84" r="12" fill="#ffc533" ${O}/></g>`,
);

/** 2.0: the planet's curve, the Orbit Station's ring and a rocket on its way. */
export const ART_ORBIT = svg(
  `<rect x="0" y="0" width="240" height="150" fill="#0b1235"/>` +
  `<g fill="#fff8ec"><circle cx="30" cy="20" r="1.6"/><circle cx="120" cy="14" r="1.2"/><circle cx="200" cy="30" r="1.6"/><circle cx="160" cy="60" r="1"/><circle cx="60" cy="56" r="1.2"/></g>` +
  `<path d="M-20 150C40 104 200 104 260 150z" fill="#2f6fbf"/><path d="M-20 150C40 104 200 104 260 150" fill="none" stroke="#8fe6ff" stroke-width="5" opacity=".8"/>` +
  `<path d="M40 136c20-6 40-8 60-4M150 128c18-2 34 2 46 8" stroke="#eaf4ff" stroke-width="6" stroke-linecap="round" opacity=".7"/>` +
  `<g transform="translate(184 58)"><rect x="-6" y="-38" width="30" height="20" fill="#2f6fbf" ${O} stroke-width="2"/><rect x="-6" y="18" width="30" height="20" fill="#2f6fbf" ${O} stroke-width="2"/>` +
  `<rect x="0" y="-10" width="44" height="20" rx="8" fill="#fff8ec" ${O} stroke-width="2.4"/><ellipse cx="0" cy="0" rx="9" ry="26" fill="none" stroke="#fff8ec" stroke-width="7"/><ellipse cx="0" cy="0" rx="9" ry="26" fill="none" stroke="#7be07f" stroke-width="2.6"/></g>` +
  ROCKET(92, 72, -14, 0.9) +
  `<g fill="#9a8670" ${O} stroke-width="2"><path d="M130 30l10-4 8 6-2 9-10 2-7-6z"/><path d="M40 92l7-2 4 5-3 6-7-1-2-5z"/></g>`,
);
