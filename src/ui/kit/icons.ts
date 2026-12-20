/** Icons as inline SVG, so the game needs no picture files. All use currentColor. */
const svg = (body: string, fill = false): string =>
  `<svg viewBox="0 0 24 24" aria-hidden="true" ${fill ? 'fill="currentColor"' : 'fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"'}>${body}</svg>`;

export const icons = {
  coin: `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#ffc533"/><circle cx="12" cy="12" r="6.6" fill="none" stroke="#e08a12" stroke-width="2"/><path d="M12 8.4v7.2" stroke="#e08a12" stroke-width="2.2" stroke-linecap="round"/></svg>`,
  fuel: `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="6" width="14" height="15" rx="3" fill="#ff5a4a"/><rect x="8" y="2.5" width="6" height="4.5" rx="1.2" fill="#b9372a"/><rect x="5" y="11" width="14" height="4" fill="#fff3dd"/></svg>`,
  play: svg('<path d="M7 4.5v15l13-7.5z"/>', true),
  pause: svg('<path d="M7 5v14M17 5v14"/>'),
  shop: svg('<path d="M4 9h16l-1.4 10.2a1 1 0 0 1-1 .8H6.4a1 1 0 0 1-1-.8zM8.5 9V7a3.5 3.5 0 0 1 7 0v2"/>'),
  settings: svg('<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v2.6M12 18.6v2.6M2.8 12h2.6M18.6 12h2.6M5.5 5.5l1.8 1.8M16.7 16.7l1.8 1.8M5.5 18.5l1.8-1.8M16.7 7.3l1.8-1.8"/>'),
  back: svg('<path d="M14.5 5l-7 7 7 7"/>'),
  close: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  lock: svg('<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>'),
  retry: svg('<path d="M19.5 12a7.5 7.5 0 1 1-2.4-5.5M19.5 4.5v4h-4"/>'),
  home: svg('<path d="M4 11.5L12 4.5l8 7M6.5 10v9.5h11V10"/>'),
  help: svg('<circle cx="12" cy="12" r="9.2"/><path d="M9.4 9.4a2.7 2.7 0 1 1 3.9 2.4c-.9.5-1.3 1-1.3 2M12 17.2v.1"/>'),
  music: svg('<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>'),
  sound: svg('<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4zM15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>'),
  rocket: svg('<path d="M12 2.5c3.5 2.6 5 6.3 5 10.5l2.5 3.5-3.2.5-1.3 2.5h-6l-1.3-2.5-3.2-.5L7 13C7 8.800 8.500 5.100 12 2.500z"/><circle cx="12" cy="10" r="1.8"/>'),
  up: svg('<path d="M5 14.500l7-7 7 7"/>'),
  down: svg('<path d="M5 9.500l7 7 7-7"/>'),
  flame: svg('<path d="M12 3c1 3.500 5 5.500 5 10.500a5 5 0 0 1-10 0c0-2 1-3.200 2-4.500.300 1.500 1 2.200 2 2.500-.500-3 0-6 1-8.500z"/>', true),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  wrench: svg('<path d="M14.5 6.5a4 4 0 0 0 5 5L12 19a2.1 2.1 0 0 1-3-3l7.5-7.5a4 4 0 0 1-2-2zM14.5 6.5L17 4l3 3-2.5 2.5"/>'),
  star: svg('<path d="M12 3.200l2.700 5.600 6.100.8-4.500 4.300 1.100 6.100L12 17.100 6.600 20l1.100-6.100L3.200 9.600l6.100-.8z"/>', true),
} as const;

export type IconName = keyof typeof icons;
