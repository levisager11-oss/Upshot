/**
 * The language of the texts: English or German. Chosen once when the game starts, from the
 * setting in the save ('auto' follows the browser). Changing the setting reloads the game.
 * Every text file in this folder picks its words with L({ en, de }).
 */
import { SAVE_KEY } from '../core/constants';

export type Lang = 'en' | 'de';

function detect(): Lang {
  try {
    const raw = (globalThis as { localStorage?: Storage }).localStorage?.getItem(SAVE_KEY);
    const set = raw ? (JSON.parse(raw) as { settings?: { language?: unknown } }).settings?.language : undefined;
    if (set === 'en' || set === 'de') return set;
  } catch {
    /* no storage or a broken save: follow the browser */
  }
  try {
    const nav = (globalThis as { navigator?: Navigator }).navigator;
    const list = nav ? [...(nav.languages ?? []), nav.language] : [];
    const first = list.find((l) => typeof l === 'string' && l.length > 0);
    if (first && first.toLowerCase().startsWith('de')) return 'de';
  } catch {
    /* ignore */
  }
  return 'en';
}

export const LANG: Lang = detect();
/** For numbers: 1,234 and 1.5 in English; 1.234 and 1,5 in German. */
export const LOCALE = LANG === 'de' ? 'de-DE' : 'en-US';

/** The words for the language in use. Both are always given, so a missing translation is a type error. */
export function L<T>(t: { en: T; de: NoInfer<T> }): T {
  return LANG === 'de' ? t.de : t.en;
}

/* The formatters are made once: toLocaleString makes a new one on every call, and the HUD
   formats numbers every frame. */
const INT = typeof Intl !== 'undefined' ? new Intl.NumberFormat(LOCALE) : null;
const DEC: Intl.NumberFormat[] = [];

/** A whole number with thousands separators. */
export function int(v: number): string {
  return INT ? INT.format(Math.floor(v)) : Math.floor(v).toLocaleString(LOCALE);
}

/** A number with a fixed count of decimals ("1.5" / "1,5"). */
export function dec(v: number, digits: number): string {
  if (typeof Intl === 'undefined') return v.toLocaleString(LOCALE, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const f = (DEC[digits] ??= new Intl.NumberFormat(LOCALE, { minimumFractionDigits: digits, maximumFractionDigits: digits }));
  return f.format(v);
}
