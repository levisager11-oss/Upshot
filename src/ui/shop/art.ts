/** The shop's drawings: an icon per upgrade track and a side view per rocket body. Inline SVG. */
import type { BodyId, PartId, TrackId } from '../../core/types';
import { BODY_PAINT } from '../../render/style/palette';

const O = 'stroke="#0a0e2e" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"';
const icon = (body: string): string => `<svg viewBox="0 0 48 48" aria-hidden="true">${body}</svg>`;

/** Background of each track's icon tile, and a stronger shade for its accents. */
export const TRACK_COLORS: Record<TrackId, { tile: string; ink: string }> = {
  catapult: { tile: '#ffd59a', ink: '#c9772e' },
  engine: { tile: '#ffb59a', ink: '#e2542f' },
  tank: { tile: '#ffc7bd', ink: '#e8463a' },
  wings: { tile: '#c4f1ff', ink: '#2f9fcf' },
  fins: { tile: '#ddd2ff', ink: '#7a5ce0' },
  hull: { tile: '#c4f2e3', ink: '#2e9e83' },
  magnet: { tile: '#ffd1de', ink: '#d93c66' },
  value: { tile: '#fff0a0', ink: '#d08a10' },
};

export const TRACK_ICONS: Record<TrackId, string> = {
  catapult: icon(
    `<rect x="5" y="35" width="38" height="8" rx="3" fill="#b5713a" ${O}/><path d="M12 38L35 13" stroke="#0a0e2e" stroke-width="8" stroke-linecap="round"/><path d="M12 38L35 13" stroke="#f0b06a" stroke-width="3.6" stroke-linecap="round"/>` +
      `<path d="M29 9a8 8 0 0 0 11 11z" fill="#b5713a" ${O}/><circle cx="37" cy="9.5" r="5" fill="#ff5a4a" ${O}/><circle cx="12" cy="38" r="3.6" fill="#ffc533" ${O}/>`,
  ),
  engine: icon(
    `<path d="M31 30c2 7-2 12-7 15-5-3-9-8-7-15z" fill="#ffb23c" ${O}/><path d="M27.5 31c.8 4-1 6.5-3.5 8.5-2.5-2-4.3-4.5-3.5-8.5z" fill="#fff6d0"/>` +
      `<path d="M16 5h16v9l6 15H10l6-15z" fill="#c9d3e6" ${O}/><path d="M16 14h16" ${O} fill="none"/><path d="M19 18l-3 8" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity=".8"/>`,
  ),
  tank: icon(
    `<rect x="19" y="3.5" width="10" height="7" rx="2" fill="#b9372a" ${O}/><rect x="11" y="9" width="26" height="35" rx="9" fill="#ff5a4a" ${O}/>` +
      `<rect x="11" y="21" width="26" height="10" fill="#fff3dd" ${O}/><path d="M16 14v4" stroke="#fff" stroke-width="2.6" stroke-linecap="round" opacity=".7"/><path d="M22 26h4" stroke="#b9372a" stroke-width="2.6" stroke-linecap="round"/>`,
  ),
  wings: icon(
    `<path d="M5 33L39 9c4-1 6 2 4 5L22 38c-6 3-13 2-17-5z" fill="#8fe6ff" ${O}/><path d="M13 32l23-17" stroke="#fff" stroke-width="2.6" stroke-linecap="round" opacity=".85"/>` +
      `<path d="M8 43h10M26 43h14" stroke="#0a0e2e" stroke-width="2.6" stroke-linecap="round" opacity=".35"/>`,
  ),
  fins: icon(
    `<path d="M9 42L20 9c1.5-4 6-4 7.5 0L39 42z" fill="#b79cff" ${O}/><path d="M16 31h16" stroke="#fff8ec" stroke-width="4" stroke-linecap="round"/>` +
      `<path d="M38 12a12 12 0 0 1 3 9" fill="none" ${O}/><path d="M42 18l-1 4-4-1" fill="none" ${O}/>`,
  ),
  hull: icon(
    `<path d="M24 4l16 6v13c0 10-7 17-16 21C15 40 8 33 8 23V10z" fill="#7fd6c2" ${O}/><path d="M24 9v30" stroke="#0a0e2e" stroke-width="2" opacity=".35"/>` +
      `<g fill="#fff8ec" ${O} stroke-width="1.8"><circle cx="15" cy="15" r="2"/><circle cx="33" cy="15" r="2"/><circle cx="15" cy="27" r="2"/><circle cx="33" cy="27" r="2"/></g>`,
  ),
  magnet: icon(
    `<path d="M9 7h11v18a4 4 0 0 0 8 0V7h11v18a15 15 0 0 1-30 0z" fill="#ff5a6e" ${O}/><path d="M9 7h11v8H9zM28 7h11v8H28z" fill="#e6ecf7" ${O}/>` +
      `<path d="M4 38l4-2M44 38l-4-2M24 46v-3" stroke="#ffc533" stroke-width="3" stroke-linecap="round"/>`,
  ),
  value: icon(
    `<ellipse cx="20" cy="37" rx="13" ry="5" fill="#e08a12" ${O}/><path d="M7 31v6c0 3 6 5 13 5s13-2 13-5v-6" fill="#ffc533" ${O}/><ellipse cx="20" cy="31" rx="13" ry="5" fill="#ffd866" ${O}/>` +
      `<path d="M7 24v6c0 3 6 5 13 5s13-2 13-5v-6" fill="#ffc533" ${O}/><ellipse cx="20" cy="24" rx="13" ry="5" fill="#ffe58f" ${O}/>` +
      `<circle cx="36" cy="13" r="9" fill="#7be07f" ${O}/><path d="M36 8.5v9M31.5 13h9" stroke="#0a0e2e" stroke-width="3" stroke-linecap="round"/>`,
  ),
};

const hex = (n: number): string => `#${n.toString(16).padStart(6, '0')}`;
const S = 'stroke="#0a0e2e" stroke-width="2.4" stroke-linejoin="round"';

function bodyArt(id: BodyId): string {
  const p = BODY_PAINT[id];
  const main = hex(p.main);
  const second = hex(p.second);
  const trim = hex(p.trim);
  const flame = `<path class="bx-flame" d="M14 30c-6-6-12-4-13 0 1 4 7 6 13 0z" fill="#ffb23c"/>`;
  switch (id) {
    case 'tincan':
      return (
        flame +
        `<path d="M30 17L20 4c-2-2-6-1-5 2l5 11z" fill="${main}" ${S}/><path d="M30 43L20 56c-2 2-6 1-5-2l5-11z" fill="${main}" ${S}/>` +
        `<rect x="12" y="22" width="10" height="16" rx="3" fill="#c9d3e6" ${S}/>` +
        `<rect x="20" y="16" width="66" height="28" rx="9" fill="${main}" ${S}/><rect x="42" y="16" width="9" height="28" fill="${second}" ${S}/>` +
        `<path d="M84 16c14 0 25 8 28 14-3 6-14 14-28 14z" fill="${second}" ${S}/><circle cx="70" cy="30" r="6" fill="#8fe6ff" stroke="${trim}" stroke-width="3"/>`
      );
    case 'kite':
      return (
        flame +
        `<path d="M44 24L66 2c3-2 8 0 7 4L64 24z" fill="${main}" ${S}/><path d="M44 36L66 58c3 2 8 0 7-4L64 36z" fill="${main}" ${S}/>` +
        `<rect x="14" y="24" width="8" height="12" rx="3" fill="#c9d3e6" ${S}/>` +
        `<path d="M20 22h70c10 0 20 5 24 8-4 3-14 8-24 8H20z" fill="${second}" ${S}/><path d="M48 22h8v16h-8z" fill="${trim}" ${S}/>` +
        `<path d="M22 22l-8-10 12 2 6 8z" fill="${main}" ${S}/><circle cx="84" cy="30" r="4" fill="#8fe6ff" ${S} stroke-width="2"/>`
      );
    case 'dart':
      return (
        flame +
        `<path d="M24 25L14 15l16 2 6 8z" fill="${trim}" ${S}/><path d="M24 35L14 45l16-2 6-8z" fill="${trim}" ${S}/>` +
        `<rect x="12" y="25" width="10" height="10" rx="2" fill="#c9d3e6" ${S}/>` +
        `<path d="M18 23h62c14 0 28 4 38 7-10 3-24 7-38 7H18z" fill="${main}" ${S}/><path d="M60 23h7v14h-7z" fill="${second}" ${S}/><path d="M86 26l14 4-14 4z" fill="${second}"/>`
      );
    case 'pebble':
      return (
        flame +
        `<path d="M30 18l-8-9c-2-2-6 0-4 3l4 9z" fill="${trim}" ${S}/><path d="M30 42l-8 9c-2 2-6 0-4-3l4-9z" fill="${trim}" ${S}/>` +
        `<rect x="12" y="23" width="10" height="14" rx="3" fill="#c9d3e6" ${S}/>` +
        `<ellipse cx="62" cy="30" rx="44" ry="22" fill="${main}" ${S}/><path d="M24 22c10 4 30 5 40 1" fill="none" stroke="${second}" stroke-width="5" stroke-linecap="round"/><circle cx="78" cy="30" r="7" fill="#8fe6ff" stroke="${second}" stroke-width="3"/>`
      );
    case 'anvil':
      return (
        flame +
        `<rect x="8" y="17" width="14" height="11" rx="3" fill="#c9d3e6" ${S}/><rect x="8" y="32" width="14" height="11" rx="3" fill="#c9d3e6" ${S}/>` +
        `<path d="M20 12h74l18 8v20l-18 8H20z" fill="${main}" ${S}/><path d="M20 12h74l18 8H20z" fill="${second}" ${S}/>` +
        `<rect x="44" y="20" width="10" height="28" fill="${trim}" ${S}/><g fill="${second}"><circle cx="30" cy="40" r="2.2"/><circle cx="84" cy="40" r="2.2"/></g>`
      );
    case 'comet':
      return (
        flame +
        `<path d="M26 26L10 12l22 6 8 8z" fill="${trim}" ${S}/><path d="M26 34L10 48l22-6 8-8z" fill="${trim}" ${S}/>` +
        `<rect x="12" y="25" width="10" height="10" rx="3" fill="#c9d3e6" ${S}/>` +
        `<path d="M18 24h56c18 0 32 3 42 6-10 3-24 6-42 6H18z" fill="${main}" ${S}/><path d="M40 24h26v12H40z" fill="${second}" ${S}/>` +
        `<path d="M74 24c18 0 32 3 42 6-10 3-24 6-42 6z" fill="${second}" ${S}/><circle cx="84" cy="30" r="3.6" fill="#8fe6ff" ${S} stroke-width="2"/>`
      );
    case 'shuttle':
      return (
        flame +
        `<path d="M30 30L52 8c3-2 8 0 7 4l-6 18z" fill="${second}" ${S}/><path d="M18 20l-6-12 14 4 8 10z" fill="${trim}" ${S}/>` +
        `<rect x="12" y="24" width="10" height="13" rx="3" fill="#c9d3e6" ${S}/>` +
        `<path d="M18 21h66c14 0 26 5 30 9-4 4-16 10-30 10H18z" fill="${main}" ${S}/><path d="M20 34h80c-4 3-10 6-16 6H20z" fill="${second}" ${S}/>` +
        `<path d="M78 24h10l6 5H80z" fill="#8fe6ff" ${S} stroke-width="2"/><path d="M30 38L52 56c3 2 8 0 7-4l-6-16z" fill="${second}" ${S}/>`
      );
  }
}

/** A side view of a rocket body, nose to the right. */
export function bodySvg(id: BodyId): string {
  return `<svg viewBox="-2 0 124 60" aria-hidden="true">${bodyArt(id)}</svg>`;
}

/** Wrench for the Upgrades tab. */
export const WRENCH = `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 6.5a4 4 0 0 0 5 5L12 19a2.1 2.1 0 0 1-3-3l7.5-7.5a4 4 0 0 1-2-2zM14.5 6.5L17 4l3 3-2.5 2.5"/></svg>`;

/** 2.0: a picture per part, and the colours of its tile. */
export const PART_COLORS: Record<PartId, { tile: string; ink: string }> = {
  booster: { tile: '#ffd0c4', ink: '#e2542f' },
  chute: { tile: '#ffc7bd', ink: '#d93c3c' },
  floats: { tile: '#fff0a0', ink: '#c9900e' },
  sparetank: { tile: '#ffe0d0', ink: '#e8463a' },
  afterburner: { tile: '#ffd59a', ink: '#e2742f' },
  scoop: { tile: '#c4f1ff', ink: '#2f9fcf' },
  solar: { tile: '#cfe0ff', ink: '#2f6fbf' },
  shield: { tile: '#c4f2e3', ink: '#2e9e83' },
};

export const PART_ICONS: Record<PartId, string> = {
  booster: icon(
    `<path d="M14 38c-3 5-1 8 2 9 1-3 3-5 3-8z" fill="#ffb23c"/><path d="M26 38c3 5 1 8-2 9-1-3-3-5-3-8z" fill="#ffb23c"/>` +
      `<path d="M20 4c5 4 7 10 7 18v16H13V22c0-8 2-14 7-18z" fill="#fff8ec" ${O}/><path d="M13 26h14v6H13z" fill="#ff5a4a" ${O}/><path d="M13 38h14l2 5H11z" fill="#2b3050" ${O}/>` +
      `<path d="M30 30l10-6v14l-10 2z" fill="#c9d3e6" ${O}/>`,
  ),
  chute: icon(
    `<path d="M5 22C5 11 13 5 24 5s19 6 19 17c-3-2-6-2-9 0-3-2-7-2-10 0-3-2-7-2-10 0-3-2-6-2-9 0z" fill="#ff5a4a" ${O}/>` +
      `<path d="M17 7c-2 4-3 9-3 13M31 7c2 4 3 9 3 13" fill="none" stroke="#fff8ec" stroke-width="4"/>` +
      `<path d="M6 22l16 18M42 22L26 40M15 22l7 18M33 22l-7 18" fill="none" stroke="#0a0e2e" stroke-width="1.8"/><rect x="19" y="38" width="10" height="7" rx="2" fill="#c9d3e6" ${O}/>`,
  ),
  floats: icon(
    `<path d="M3 40c4-3 8-3 12 0s8 3 12 0 8-3 12 0 5 2 6 1v6H3z" fill="#5cc6e8" ${O}/>` +
      `<rect x="6" y="26" width="36" height="9" rx="4.5" fill="#ffc533" ${O}/><path d="M12 26v-6M36 26v-6" ${O}/><rect x="9" y="12" width="30" height="9" rx="4.5" fill="#f2583e" ${O}/>` +
      `<path d="M14 30.5h20" stroke="#fff8ec" stroke-width="2.4" stroke-linecap="round" opacity=".8"/>`,
  ),
  sparetank: icon(
    `<rect x="9" y="12" width="30" height="20" rx="10" fill="#fff8ec" ${O}/><rect x="19" y="12" width="8" height="20" fill="#ff5a4a" ${O}/>` +
      `<path d="M14 36l-4 8M34 36l4 8" ${O}/><path d="M24 34v4" ${O}/><path d="M36 6l4 4-4 4" fill="none" stroke="#e8463a" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`,
  ),
  afterburner: icon(
    `<path d="M30 24c10-6 16-2 16 0s-6 6-16 0z" fill="#ff7a4d"/><path d="M30 24c6-3 11-1 11 0s-5 3-11 0z" fill="#fff0a0"/>` +
      `<path d="M4 16h18l8 4v8l-8 4H4z" fill="#c9d3e6" ${O}/><ellipse cx="30" cy="24" rx="3" ry="8" fill="#ff7a4d" ${O}/><path d="M9 16v16M15 16v16" ${O}/>`,
  ),
  scoop: icon(
    `<path d="M10 16c6-6 22-6 28 0v16c-6 6-22 6-28 0z" fill="#4fb2ff" ${O}/><ellipse cx="38" cy="24" rx="4" ry="9" fill="#0a0e2e"/><ellipse cx="38" cy="24" rx="2.5" ry="6" fill="#8fe6ff"/>` +
      `<path d="M2 18h8M2 24h10M2 30h8" stroke="#8fe6ff" stroke-width="3" stroke-linecap="round"/><circle cx="22" cy="24" r="5" fill="#ff5a4a" ${O}/>`,
  ),
  solar: icon(
    `<circle cx="38" cy="10" r="5" fill="#ffc533" ${O}/><path d="M38 1v2M47 10h-2M44 4l-1.5 1.5" stroke="#ffc533" stroke-width="2.4" stroke-linecap="round"/>` +
      `<path d="M3 32l12-14h18L21 32z" fill="#2f6fbf" ${O}/><path d="M9 25h18M12 32l9-14M18 32l9-14" stroke="#8fe6ff" stroke-width="1.6"/><path d="M21 32v10M15 42h12" ${O}/>`,
  ),
  shield: icon(
    `<path d="M24 4c8 0 15 6 17 14-3 12-10 20-17 24-7-4-14-12-17-24 2-8 9-14 17-14z" fill="#7fd6c2" ${O}/>` +
      `<path d="M24 10c5 0 9 3 11 8" fill="none" stroke="#fff8ec" stroke-width="3" stroke-linecap="round" opacity=".85"/><circle cx="24" cy="24" r="6" fill="#ff7a4d" ${O}/>`,
  ),
};
