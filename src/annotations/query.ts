import { useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useAnnotations } from './store';
import { CATEGORIES, type Annotation, type CategoryId } from './types';
import { useUi, type SortOrder, type StatusFilter } from '../state/ui';
import { collator, useLocale, type Locale } from '../i18n';

/** Lower-case and strip accents so "mision" finds "Misión". */
export function normalize(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

const searchIndexCache = new WeakMap<Annotation, string>();

function searchText(a: Annotation): string {
  let text = searchIndexCache.get(a);
  if (text === undefined) {
    text = normalize(`${a.title}\n${a.description}`);
    searchIndexCache.set(a, text);
  }
  return text;
}

export interface Filters {
  search: string;
  statusFilter: StatusFilter;
  categoryFilter: CategoryId[];
}

export function matches(a: Annotation, f: Filters, terms: string[]): boolean {
  if (f.statusFilter === 'pending' && a.completed) return false;
  if (f.statusFilter === 'completed' && !a.completed) return false;
  if (f.categoryFilter.length > 0 && !f.categoryFilter.includes(a.category)) return false;
  if (terms.length > 0) {
    const text = searchText(a);
    for (const term of terms) if (!text.includes(term)) return false;
  }
  return true;
}

export function searchTerms(search: string): string[] {
  return normalize(search).split(/\s+/).filter(Boolean);
}

function sortAnnotations(list: Annotation[], sort: SortOrder, locale: Locale): Annotation[] {
  const out = [...list];
  if (sort === 'title') {
    const c = collator(locale);
    out.sort((a, b) => c.compare(a.title, b.title));
  } else if (sort === 'pending')
    out.sort((a, b) => Number(a.completed) - Number(b.completed) || b.createdAt - a.createdAt);
  else out.sort((a, b) => b.createdAt - a.createdAt);
  return out;
}

export function useFilters(): Filters {
  return useUi(
    useShallow((s) => ({ search: s.search, statusFilter: s.statusFilter, categoryFilter: s.categoryFilter })),
  );
}

export function hasActiveFilters(f: Filters): boolean {
  return f.search.trim() !== '' || f.statusFilter !== 'all' || f.categoryFilter.length > 0;
}

/** Annotations that pass the current filters, in the chosen order. */
export function useVisibleAnnotations(): Annotation[] {
  const annotations = useAnnotations((s) => s.annotations);
  const filters = useFilters();
  const sort = useUi((s) => s.sort);
  const locale = useLocale();
  return useMemo(() => {
    const terms = searchTerms(filters.search);
    return sortAnnotations(
      annotations.filter((a) => matches(a, filters, terms)),
      sort,
      locale,
    );
  }, [annotations, filters, sort, locale]);
}

export interface Counts {
  total: number;
  completed: number;
  pending: number;
  byCategory: Record<CategoryId, number>;
}

export function useCounts(): Counts {
  const annotations = useAnnotations((s) => s.annotations);
  return useMemo(() => {
    const byCategory = Object.fromEntries(CATEGORIES.map((c) => [c.id, 0])) as Record<CategoryId, number>;
    let completed = 0;
    for (const a of annotations) {
      byCategory[a.category]++;
      if (a.completed) completed++;
    }
    return { total: annotations.length, completed, pending: annotations.length - completed, byCategory };
  }, [annotations]);
}

export function useAnnotation(id: string | null): Annotation | null {
  return useAnnotations((s) => (id ? (s.annotations.find((a) => a.id === id) ?? null) : null));
}
