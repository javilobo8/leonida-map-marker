import { useMemo } from 'react';
import { useAnnotations } from '../annotations/store';
import { normalize } from '../annotations/query';
import { useUi, type EggFilter } from '../state/ui';
import { collator, useLocale, type Locale } from '../i18n';
import { useEggData } from './data';
import type { EggProgress } from '../annotations/types';
import type { EasterEgg, Localized } from './types';

export const text = (value: Localized, locale: Locale) => value[locale] || value.es || value.en;

/** "Downtown, Vice City": the two most specific parts of the area. */
export function areaLabel(egg: EasterEgg): string | null {
  if (egg.area.length === 0) return null;
  return egg.area.slice(-2).reverse().join(', ');
}

/**
 * What search may look at. Spoilers only once the user revealed them for
 * that egg: otherwise typing a guess would confirm it.
 */
function searchableText(egg: EasterEgg, locale: Locale, revealed: boolean): string {
  const parts = [text(egg.label, locale), text(egg.start, locale), ...egg.area];
  for (const requirement of egg.requirements) parts.push(text(requirement.text, locale));
  if (revealed) parts.push(text(egg.name, locale), text(egg.summary, locale));
  return normalize(parts.join(' '));
}

export function useEggs(): EasterEgg[] {
  return useEggData((s) => s.doc.eggs);
}

export function useEgg(id: string | null): EasterEgg | null {
  return useEggData((s) => (id ? (s.doc.eggs.find((egg) => egg.id === id) ?? null) : null));
}

/** Progress for an egg, also under the ids of duplicates merged into it. */
export function foundOf(egg: EasterEgg, found: Record<string, EggProgress>): EggProgress | undefined {
  return found[egg.id] ?? egg.aliases.map((alias) => found[alias]).find(Boolean);
}

export function useEggFound(egg: EasterEgg): EggProgress | undefined {
  return useAnnotations((s) => foundOf(egg, s.eggs));
}

/** Eggs that count: debunked ones only when asked for. */
function inScope(egg: EasterEgg, showDebunked: boolean) {
  return showDebunked || egg.status !== 'debunked';
}

export function useEggCounts() {
  const eggs = useEggs();
  const found = useAnnotations((s) => s.eggs);
  return useMemo(() => {
    let total = 0;
    let done = 0;
    let debunked = 0;
    for (const egg of eggs) {
      if (egg.status === 'debunked') {
        debunked++;
        continue;
      }
      total++;
      if (foundOf(egg, found)) done++;
    }
    return { total, found: done, pending: total - done, debunked };
  }, [eggs, found]);
}

const statusOrder = { confirmed: 0, unconfirmed: 1, debunked: 2 } as const;

/** The list as shown in the panel: filtered, then pending first, then by label. */
export function useVisibleEggs(): EasterEgg[] {
  const eggs = useEggs();
  const found = useAnnotations((s) => s.eggs);
  const search = useUi((s) => s.eggSearch);
  const filter = useUi((s) => s.eggFilter);
  const showDebunked = useUi((s) => s.showDebunked);
  const revealed = useUi((s) => s.revealed);
  const locale = useLocale();

  return useMemo(() => {
    const terms = normalize(search).split(/\s+/).filter(Boolean);
    const compare = collator(locale).compare;
    return eggs
      .filter((egg) => inScope(egg, showDebunked) && matchesFilter(Boolean(foundOf(egg, found)), filter))
      .filter((egg) => {
        if (terms.length === 0) return true;
        const haystack = searchableText(egg, locale, Boolean(revealed[egg.id]));
        return terms.every((term) => haystack.includes(term));
      })
      .sort(
        (a, b) =>
          Number(Boolean(foundOf(a, found))) - Number(Boolean(foundOf(b, found))) ||
          statusOrder[a.status] - statusOrder[b.status] ||
          compare(text(a.label, locale), text(b.label, locale)),
      );
  }, [eggs, found, search, filter, showDebunked, revealed, locale]);
}

function matchesFilter(isFound: boolean, filter: EggFilter) {
  if (filter === 'pending') return !isFound;
  if (filter === 'found') return isFound;
  return true;
}
