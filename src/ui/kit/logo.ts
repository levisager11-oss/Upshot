/**
 * The masthead: UPSHOT in fat comic lettering that climbs to the right, yellow with printing dots,
 * a red side and an ink line. One SVG, so that it scales to any width. index.html holds a copy of it
 * for the first moment (npm run build does not change it): tools/logo.mjs writes it there.
 */
const H = 262;
/** Letter, x, base line, size, turn. */
const LETTERS: [string, number, number, number, number][] = [
  ['U', 22, 226, 150, -9],
  ['P', 116, 214, 158, -7],
  ['S', 202, 211, 172, -4],
  ['H', 302, 204, 184, -3],
  ['O', 414, 201, 196, -1],
  ['T', 524, 198, 208, 2],
];

const glyphs = (extra: string, dx = 0, dy = 0): string =>
  LETTERS.map(([c, x, y, s, r], i) => `<text class="mh-l" style="--i:${i}" x="${x + dx}" y="${y + dy}" font-size="${s}" transform="rotate(${r} ${x + 45} ${y - 60})"${extra}>${c}</text>`).join('');

/** `id` keeps two mastheads on one page apart. */
export function masthead(id = 'mh'): string {
  const dots: string[] = [];
  for (let row = 0; row < 15; row++) {
    const y = 66 + row * 11;
    const r = Math.min(5.6, 0.5 + row * 0.42);
    for (const x of row % 2 ? [6.5] : [0, 13]) dots.push(`<circle cx="${x}" cy="${y}" r="${r.toFixed(2)}"/>`);
  }
  const side: string[] = [];
  for (let k = 6; k >= 1; k--) side.push(glyphs(' fill="#d9281b" stroke="#d9281b" stroke-width="5"', k * 1.7, k * 2.3));
  return (
    `<svg class="mh" viewBox="8 42 660 226" aria-hidden="true" font-family="'Upshot Logo', Bangers, system-ui, sans-serif" stroke-linejoin="round">` +
    `<defs><linearGradient id="${id}f" gradientUnits="userSpaceOnUse" x1="0" y1="40" x2="0" y2="226"><stop offset="0" stop-color="#fff58a"/><stop offset=".42" stop-color="#ffd93b"/><stop offset="1" stop-color="#ffab1f"/></linearGradient>` +
    `<pattern id="${id}d" patternUnits="userSpaceOnUse" width="13" height="${H}"><g fill="#ff6a1f" opacity=".62">${dots.join('')}</g></pattern></defs>` +
    `<g fill="#0a0e2e" stroke="#0a0e2e" stroke-width="26">${glyphs('', 6, 8)}${glyphs('', 14, 19)}</g>${side.join('')}` +
    `<g stroke="#0a0e2e" stroke-width="12" fill="#0a0e2e">${glyphs('')}</g><g fill="#fffdf0">${glyphs('')}</g>` +
    `<g fill="url(#${id}f)">${glyphs('', 2.6, 3)}</g><g fill="url(#${id}d)">${glyphs('', 2.6, 3)}</g></svg>`
  );
}
