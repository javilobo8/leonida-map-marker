import { memo, useDeferredValue, useEffect, useRef } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { useUi, type SortOrder, type StatusFilter } from '../../state/ui';
import { hasActiveFilters, useCounts, useFilters, useVisibleAnnotations } from '../../annotations/query';
import { CATEGORIES, categoryKey } from '../../annotations/types';
import { formatNumber, useLocale, useT } from '../../i18n';
import { CloseIcon, SearchIcon, SortIcon } from '../icons';
import { AnnotationRow } from './AnnotationRow';

const STATUS_OPTIONS = [
  { id: 'all', labelKey: 'list.all' },
  { id: 'pending', labelKey: 'list.pending' },
  { id: 'completed', labelKey: 'list.done' },
] as const satisfies readonly { id: StatusFilter; labelKey: string }[];

const SORT_OPTIONS = [
  { id: 'recent', labelKey: 'list.sortRecent' },
  { id: 'pending', labelKey: 'list.sortPending' },
  { id: 'title', labelKey: 'list.sortTitle' },
] as const satisfies readonly { id: SortOrder; labelKey: string }[];

function Progress() {
  const t = useT();
  const locale = useLocale();
  const { total, completed } = useCounts();
  if (total === 0) return null;
  const pct = Math.round((completed / total) * 100);
  return (
    <div className="progress">
      <div className="progress__text">
        <span className="progress__count">
          {formatNumber(completed, locale)}
          <span className="progress__of"> {t('list.of', { total: formatNumber(total, locale) })}</span>
        </span>
        <span className="progress__label">{t('list.completed')}</span>
        <span className="progress__pct">{pct}%</span>
      </div>
      <div
        className="progress__bar"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-label={t('list.progress')}
      >
        <div className="progress__fill" style={{ transform: `scaleX(${pct / 100})` }} />
      </div>
    </div>
  );
}

function SearchField() {
  const t = useT();
  const search = useUi((s) => s.search);
  const setSearch = useUi((s) => s.setSearch);
  const focusTick = useUi((s) => s.focusSearchTick);
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (focusTick > 0) ref.current?.focus();
  }, [focusTick]);

  return (
    <label className="search">
      <SearchIcon width={17} height={17} className="search__icon" />
      <span className="sr-only">{t('list.search')}</span>
      <input
        ref={ref}
        type="search"
        className="search__input"
        placeholder={t('list.searchPlaceholder')}
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && search) {
            e.stopPropagation();
            setSearch('');
          }
        }}
        spellCheck={false}
      />
      {search ? (
        <button type="button" className="search__clear" onClick={() => setSearch('')} title={t('list.clearSearch')}>
          <CloseIcon width={15} height={15} />
        </button>
      ) : (
        <kbd className="search__kbd">/</kbd>
      )}
    </label>
  );
}

function Filters() {
  const t = useT();
  const locale = useLocale();
  const statusFilter = useUi((s) => s.statusFilter);
  const setStatusFilter = useUi((s) => s.setStatusFilter);
  const categoryFilter = useUi((s) => s.categoryFilter);
  const toggleCategory = useUi((s) => s.toggleCategoryFilter);
  const counts = useCounts();
  const statusCount = { all: counts.total, pending: counts.pending, completed: counts.completed };

  return (
    <>
      <div className="segmented" role="radiogroup" aria-label={t('list.statusGroup')}>
        {STATUS_OPTIONS.map((o) => (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={statusFilter === o.id}
            className={statusFilter === o.id ? 'segmented__btn is-active' : 'segmented__btn'}
            onClick={() => setStatusFilter(o.id)}
          >
            {t(o.labelKey)}
            <span className="segmented__count">{formatNumber(statusCount[o.id], locale)}</span>
          </button>
        ))}
      </div>
      <div className="chips" role="group" aria-label={t('list.categoriesGroup')}>
        {CATEGORIES.map((c) => {
          const active = categoryFilter.includes(c.id);
          return (
            <button
              key={c.id}
              type="button"
              aria-pressed={active}
              className={active ? 'chip is-active' : 'chip'}
              style={{ ['--chip-color' as string]: c.color }}
              onClick={() => toggleCategory(c.id)}
            >
              <span className="cat-dot" style={{ background: c.color }} aria-hidden="true" />
              {t(categoryKey(c.id))}
              <span className="chip__count">{formatNumber(counts.byCategory[c.id], locale)}</span>
            </button>
          );
        })}
      </div>
    </>
  );
}

function EmptyState({ filtered }: { filtered: boolean }) {
  const t = useT();
  const clearFilters = useUi((s) => s.clearFilters);
  const search = useUi((s) => s.search);

  if (filtered) {
    return (
      <div className="empty">
        <p className="empty__title">
          {search.trim() ? t('list.noMatch', { query: search.trim() }) : t('list.noFilterMatch')}
        </p>
        <button type="button" className="btn btn--ghost" onClick={clearFilters}>
          {t('list.clearFilters')}
        </button>
      </div>
    );
  }
  return (
    <div className="empty">
      <p className="empty__title">{t('list.emptyTitle')}</p>
      <p className="empty__text">{t('list.emptyText')}</p>
    </div>
  );
}

function ListViewImpl() {
  const t = useT();
  // Filtering thousands of rows yields to typing in the search field.
  const visible = useDeferredValue(useVisibleAnnotations());
  const filters = useFilters();
  const filtered = hasActiveFilters(filters);
  const sort = useUi((s) => s.sort);
  const setSort = useUi((s) => s.setSort);
  const scrollRef = useRef<HTMLDivElement>(null);

  const virtualizer = useVirtualizer({
    count: visible.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 84,
    overscan: 8,
    getItemKey: (index) => visible[index].id,
  });

  return (
    <div className="view view--list">
      <div className="list-head">
        <Progress />
        <SearchField />
        <Filters />
        <div className="results">
          <span className="results__count">
            {filtered ? t('list.results', { n: visible.length }) : t('list.count', { n: visible.length })}
          </span>
          <label className="sort">
            <SortIcon width={15} height={15} />
            <span className="sr-only">{t('list.sort')}</span>
            <select value={sort} onChange={(e) => setSort(e.target.value as SortOrder)}>
              {SORT_OPTIONS.map((o) => (
                <option key={o.id} value={o.id}>
                  {t(o.labelKey)}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <div ref={scrollRef} className="list-scroll">
        {visible.length === 0 ? (
          <EmptyState filtered={filtered} />
        ) : (
          <div className="list-inner" style={{ height: virtualizer.getTotalSize() }}>
            {virtualizer.getVirtualItems().map((item) => (
              <div
                key={item.key}
                data-index={item.index}
                ref={virtualizer.measureElement}
                className="list-item"
                style={{ transform: `translateY(${item.start}px)` }}
              >
                <AnnotationRow annotation={visible[item.index]} />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export const ListView = memo(ListViewImpl);
