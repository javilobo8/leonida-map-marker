import { create } from 'zustand';
import { MESSAGES, type Locale, type MessageKey } from './messages';

export type { Locale, MessageKey };

const LOCALE_KEY = 'gta6map.locale';
export const LOCALES: readonly Locale[] = ['es', 'en'];

/** Saved choice first, then the browser languages: Spanish if any is `es`, else English. */
function detectLocale(): Locale {
  try {
    const saved = localStorage.getItem(LOCALE_KEY);
    if (saved === 'es' || saved === 'en') return saved;
  } catch {
    /* storage unavailable */
  }
  const langs = typeof navigator !== 'undefined' ? (navigator.languages ?? [navigator.language]) : [];
  return langs.some((l) => l?.toLowerCase().startsWith('es')) ? 'es' : 'en';
}

interface LocaleState {
  locale: Locale;
  setLocale: (locale: Locale) => void;
}

export const useLocaleStore = create<LocaleState>()((set) => ({
  locale: detectLocale(),
  setLocale: (locale) => {
    try {
      localStorage.setItem(LOCALE_KEY, locale);
    } catch {
      /* the choice just isn't remembered */
    }
    set({ locale });
  },
}));

function applyDocumentLocale(locale: Locale) {
  document.documentElement.lang = locale;
  document.title = MESSAGES[locale]['app.title'];
}
applyDocumentLocale(useLocaleStore.getState().locale);
useLocaleStore.subscribe((s) => applyDocumentLocale(s.locale));

/* ---------- Formatting (cached per locale) ---------- */

const numberFormats = new Map<Locale, Intl.NumberFormat>();
const dateFormats = new Map<Locale, Intl.DateTimeFormat>();
const shortDateFormats = new Map<Locale, Intl.DateTimeFormat>();
const relativeFormats = new Map<Locale, Intl.RelativeTimeFormat>();
const collators = new Map<Locale, Intl.Collator>();

function cached<T>(map: Map<Locale, T>, locale: Locale, make: () => T): T {
  let value = map.get(locale);
  if (!value) {
    value = make();
    map.set(locale, value);
  }
  return value;
}

export function formatNumber(n: number, locale = useLocaleStore.getState().locale): string {
  return cached(numberFormats, locale, () => new Intl.NumberFormat(locale)).format(n);
}

export function formatDate(ms: number, locale = useLocaleStore.getState().locale): string {
  return cached(dateFormats, locale, () => new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' })).format(ms);
}

const dayFormats = new Map<Locale, Intl.DateTimeFormat>();
const monthFormats = new Map<Locale, Intl.DateTimeFormat>();

/** "19 nov 2026": a calendar day, no time. */
export function formatDay(ms: number, locale = useLocaleStore.getState().locale): string {
  return cached(dayFormats, locale, () => new Intl.DateTimeFormat(locale, { dateStyle: 'medium' })).format(ms);
}

/** "agosto de 2026". */
export function formatMonth(ms: number, locale = useLocaleStore.getState().locale): string {
  return cached(monthFormats, locale, () => new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' })).format(ms);
}

/** "5 minutes ago", "yesterday"… falls back to a date after a week. */
export function formatRelative(ms: number, locale = useLocaleStore.getState().locale, now = Date.now()): string {
  const diff = (ms - now) / 1000;
  const abs = Math.abs(diff);
  if (abs < 45) return MESSAGES[locale]['time.now'];
  const rtf = cached(relativeFormats, locale, () => new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }));
  if (abs < 3600) return rtf.format(Math.round(diff / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), 'hour');
  if (abs < 7 * 86400) return rtf.format(Math.round(diff / 86400), 'day');
  return cached(shortDateFormats, locale, () => new Intl.DateTimeFormat(locale, { dateStyle: 'medium' })).format(ms);
}

export function collator(locale = useLocaleStore.getState().locale): Intl.Collator {
  return cached(collators, locale, () => new Intl.Collator(locale, { sensitivity: 'base', numeric: true }));
}

/* ---------- Translation ---------- */

type Messages = (typeof MESSAGES)['es'];
type Value<K extends MessageKey> = Messages[K];
/** Parameters a message takes, minus `f` (the number formatter, injected). */
type Params<K extends MessageKey> = Value<K> extends (p: infer P) => string ? Omit<P, 'f'> : never;
type Args<K extends MessageKey> = Value<K> extends string ? [] : [params: Params<K>];

export type Translate = <K extends MessageKey>(key: K, ...args: Args<K>) => string;

function translator(locale: Locale): Translate {
  const messages = MESSAGES[locale];
  const f = (n: number) => formatNumber(n, locale);
  return ((key: MessageKey, params?: Record<string, unknown>) => {
    const value = messages[key] as string | ((p: Record<string, unknown>) => string);
    return typeof value === 'string' ? value : value({ ...params, f });
  }) as Translate;
}

const translators: Record<Locale, Translate> = { es: translator('es'), en: translator('en') };

/** Translate outside React (toasts, exports…), in the current locale. */
export const t: Translate = ((key: MessageKey, ...args: unknown[]) =>
  (translators[useLocaleStore.getState().locale] as (k: MessageKey, ...a: unknown[]) => string)(
    key,
    ...args,
  )) as Translate;

/** Translate inside React. Re-renders the component when the language changes. */
export function useT(): Translate {
  return translators[useLocaleStore((s) => s.locale)];
}

export function useLocale(): Locale {
  return useLocaleStore((s) => s.locale);
}
