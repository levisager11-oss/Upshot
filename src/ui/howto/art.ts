/** Pictures for the how-to cards, drawn as inline SVG. */
const O = 'stroke="#0a0e2e" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"';

const ROCKET = (x: number, y: number, rot: number, s = 1, flame = true): string =>
  `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${s})">` +
  (flame ? `<path class="ht-flame" d="M-20 0c-10-8-20-6-24 0 4 6 14 8 24 0z" fill="#ffb23c"/><path d="M-20 0c-5-4-10-3-12 0 2 3 7 4 12 0z" fill="#fff6d0"/>` : '') +
  `<path d="M-14-9l-8-9 12 2 6 7zM-14 9l-8 9 12-2 6-7z" fill="#f2583e" ${O} stroke-width="2.4"/>` +
  `<rect x="-20" y="-10" width="34" height="20" rx="6" fill="#f2583e" ${O} stroke-width="2.4"/><path d="M12-10c10 0 16 6 18 10-2 4-8 10-18 10z" fill="#fff3dd" ${O} stroke-width="2.4"/>` +
  `<rect x="-8" y="-10" width="6" height="20" fill="#fff3dd"/><circle cx="6" cy="0" r="3.6" fill="#8fe6ff" stroke="#ffc533" stroke-width="2"/></g>`;

const svg = (body: string): string => `<svg viewBox="0 0 240 150" aria-hidden="true">${body}</svg>`;

export const ART_LAUNCH = svg(
  // Power bar
  `<rect x="18" y="26" width="204" height="30" rx="15" fill="#0d1238" ${O}/>` +
  `<rect x="21" y="29" width="198" height="24" rx="12" fill="url(#htPow)"/>` +
  `<defs><linearGradient id="htPow"><stop offset="0" stop-color="#7be07f"/><stop offset=".6" stop-color="#ffc533"/><stop offset="1" stop-color="#ff5a4a"/></linearGradient></defs>` +
  `<rect x="160" y="22" width="22" height="38" rx="6" fill="none" stroke="#fff8ec" stroke-width="3" stroke-dasharray="4 4" class="ht-zone"/>` +
  `<g class="ht-marker"><path d="M0 16l-9-14h18z" fill="#fff8ec" ${O} stroke-width="2.4"/><rect x="-2.5" y="18" width="5" height="44" rx="2.5" fill="#fff8ec" ${O} stroke-width="2"/></g>` +
  // Angle dial
  `<path d="M60 140a70 70 0 0 1 70-70" fill="none" stroke="#0d1238" stroke-width="16" stroke-linecap="round"/>` +
  `<path d="M60 140a70 70 0 0 1 70-70" fill="none" stroke="#8fe6ff" stroke-width="9" stroke-linecap="round" opacity=".85"/>` +
  `<path d="M84 92a50 50 0 0 1 14-12" fill="none" stroke="#fff8ec" stroke-width="13" stroke-linecap="round" opacity=".9" class="ht-zone"/>` +
  `<g transform="translate(130 140)"><g class="ht-needle"><path d="M0 0L-58 0" stroke="#0a0e2e" stroke-width="9" stroke-linecap="round"/><path d="M0 0L-58 0" stroke="#ff7a4d" stroke-width="4.5" stroke-linecap="round"/></g><circle r="8" fill="#ffc533" ${O}/></g>` +
  // Taps
  `<g class="ht-tap ht-tap--1"><circle cx="200" cy="96" r="20" fill="#ffc533" ${O}/><text x="200" y="104" text-anchor="middle" class="ht-tap-num">1</text></g>` +
  `<g class="ht-tap ht-tap--2"><circle cx="200" cy="134" r="0" fill="none"/><circle cx="160" cy="124" r="20" fill="#8fe6ff" ${O}/><text x="160" y="132" text-anchor="middle" class="ht-tap-num">2</text></g>`,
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
  `<path d="M0 112c20-8 40-8 60 0s40 8 60 0 40-8 60 0 40 8 60 0V150H0z" fill="#3aa7d8" ${O}/>` +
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
