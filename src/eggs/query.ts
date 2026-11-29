import { useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useAnnotations } from '../annotations/store';
import { normalize } from '../annotations/query';
import { useUi, type EggFilter } from '../state/ui';
import { collator, useLocale, type Locale } from '../i18n';
import { useEggData } from './data';
import type { EggProgress } from '../annotations/types';
import type { EasterEgg, Localized } from './types';
import { EGG_TOGGLES, groupEggs, passesToggles, sortEggs, type Bounds, type EggGroup, type EggToggle } from './listing';
import { useEggsSeen } from './seen';
import { useEggViewport } from './viewport';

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

interface FilterInputs {
  eggs: EasterEgg[];
  found: Record<string, EggProgress>;
  search: string;
  filter: EggFilter;
  showDebunked: boolean;
  revealed: Record<string, true>;
  locale: Locale;
  toggles: readonly EggToggle[];
  newSince: number | null;
  bounds: Bounds | null;
}

/** The list's filters, in one place, so the panel and the map always agree. */
function filterEggs(inputs: FilterInputs, { ignoreView = false } = {}): EasterEgg[] {
  const terms = normalize(inputs.search).split(/\s+/).filter(Boolean);
  const toggles = new Set(inputs.toggles.filter((toggle) => !(ignoreView && toggle === 'inView')));
  const options = { toggles, newSince: inputs.newSince, bounds: inputs.bounds };
  return inputs.eggs.filter((egg) => {
    if (!inScope(egg, inputs.showDebunked)) return false;
    if (!matchesFilter(Boolean(foundOf(egg, inputs.found)), inputs.filter)) return false;
    if (toggles.size > 0 && !passesToggles(egg, options)) return false;
    if (terms.length === 0) return true;
    const haystack = searchableText(egg, inputs.locale, Boolean(inputs.revealed[egg.id]));
    return terms.every((term) => haystack.includes(term));
  });
}

function useFilterInputs(bounds: Bounds | null): FilterInputs {
  const eggs = useEggs();
  const found = useAnnotations((s) => s.eggs);
  const locale = useLocale();
  const newSince = useEggsSeen((s) => s.newSince);
  const ui = useUi(
    useShallow((s) => ({
      search: s.eggSearch,
      filter: s.eggFilter,
      showDebunked: s.showDebunked,
      revealed: s.revealed,
      toggles: s.eggToggles,
    })),
  );
  // useShallow hands back the same `ui` object while its fields are unchanged.
  return useMemo(() => ({ eggs, found, locale, newSince, bounds, ...ui }), [eggs, found, locale, newSince, bounds, ui]);
}

export interface EggList {
  /** Filtered and sorted, in display order. */
  eggs: EasterEgg[];
  /** The same eggs in headed sections (a single one for sorts without headings). */
  groups: EggGroup[];
}

/** The list as shown in the panel: filtered, sorted and grouped. */
export function useVisibleEggList(): EggList {
  const inView = useUi((s) => s.eggToggles.includes('inView'));
  const bounds = useEggViewport((s) => (inView ? s.bounds : null));
  const inputs = useFilterInputs(bounds);
  const sort = useUi((s) => s.eggSort);

  return useMemo(() => {
    const compare = collator(inputs.locale).compare;
    const sorted = sortEggs(filterEggs(inputs), sort, {
      isFound: (egg) => Boolean(foundOf(egg, inputs.found)),
      label: (egg) => text(egg.label, inputs.locale),
      compare,
    });
    return { eggs: sorted, groups: groupEggs(sorted, sort) };
  }, [inputs, sort]);
}

export function useVisibleEggs(): EasterEgg[] {
  return useVisibleEggList().eggs;
}

/**
 * Ids the map should draw, or null for all of them. Same filters as the
 * list except "in map view", which would only hide pins at the edges.
 */
export function useMapEggIds(): string[] | null {
  const inputs = useFilterInputs(null);
  return useMemo(() => {
    const filtered =
      inputs.filter !== 'all' || inputs.search.trim() !== '' || inputs.toggles.some((toggle) => toggle !== 'inView');
    return filtered ? filterEggs(inputs, { ignoreView: true }).map((egg) => egg.id) : null;
  }, [inputs]);
}

/** How many eggs each quick filter ("new" included) would keep on its own. */
export function useEggToggleCounts(): Record<EggToggle, number> {
  const eggs = useEggs();
  const showDebunked = useUi((s) => s.showDebunked);
  const newSince = useEggsSeen((s) => s.newSince);
  const bounds = useEggViewport((s) => s.bounds);
  return useMemo(() => {
    const counts = Object.fromEntries(EGG_TOGGLES.map((toggle) => [toggle, 0])) as Record<EggToggle, number>;
    for (const egg of eggs) {
      if (!inScope(egg, showDebunked)) continue;
      for (const toggle of EGG_TOGGLES) {
        if (passesToggles(egg, { toggles: new Set([toggle]), newSince, bounds })) counts[toggle]++;
      }
    }
    return counts;
  }, [eggs, showDebunked, newSince, bounds]);
}

function matchesFilter(isFound: boolean, filter: EggFilter) {
  if (filter === 'pending') return !isFound;
  if (filter === 'found') return isFound;
  return true;
}
