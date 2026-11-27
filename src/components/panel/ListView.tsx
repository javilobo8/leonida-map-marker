import { memo, useDeferredValue, useEffect, useRef } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { useUi, type SortOrder, type StatusFilter } from '../../state/ui';
import { hasActiveFilters, useCounts, useFilters, useVisibleAnnotations } from '../../annotations/query';
import { CATEGORIES } from '../../annotations/types';
import { CloseIcon, SearchIcon, SortIcon } from '../icons';
import { AnnotationRow } from './AnnotationRow';
import { plural } from '../format';

const STATUS_OPTIONS: { id: StatusFilter; label: string }[] = [
  { id: 'all', label: 'Todas' },
  { id: 'pending', label: 'Pendientes' },
  { id: 'completed', label: 'Completadas' },
];

const SORT_OPTIONS: { id: SortOrder; label: string }[] = [
  { id: 'recent', label: 'Más recientes' },
  { id: 'pending', label: 'Pendientes primero' },
  { id: 'title', label: 'Por nombre' },
];

function Progress() {
  const { total, completed } = useCounts();
  const pct = total === 0 ? 0 : Math.round((completed / total) * 100);
  if (total === 0) return null;
  return (
    <div className="progress">
      <div className="progress__text">
        <span className="progress__count">
          {completed.toLocaleString('es')}
          <span className="progress__of"> de {total.toLocaleString('es')}</span>
        </span>
        <span className="progress__label">completadas</span>
        <span className="progress__pct">{pct}%</span>
      </div>
      <div className="progress__bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Progreso">
        <div className="progress__fill" style={{ transform: `scaleX(${pct / 100})` }} />
      </div>
    </div>
  );
}

function SearchField() {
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
      <span className="sr-only">Buscar anotaciones</span>
      <input
        ref={ref}
        type="search"
        className="search__input"
        placeholder="Buscar por título o descripción"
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
        <button type="button" className="search__clear" onClick={() => setSearch('')} title="Borrar búsqueda">
          <CloseIcon width={15} height={15} />
        </button>
      ) : (
        <kbd className="search__kbd">/</kbd>
      )}
    </label>
  );
}

function Filters() {
  const statusFilter = useUi((s) => s.statusFilter);
  const setStatusFilter = useUi((s) => s.setStatusFilter);
  const categoryFilter = useUi((s) => s.categoryFilter);
  const toggleCategory = useUi((s) => s.toggleCategoryFilter);
  const counts = useCounts();
  const statusCount = { all: counts.total, pending: counts.pending, completed: counts.completed };

  return (
    <>
      <div className="segmented" role="radiogroup" aria-label="Estado">
        {STATUS_OPTIONS.map((o) => (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={statusFilter === o.id}
            className={statusFilter === o.id ? 'segmented__btn is-active' : 'segmented__btn'}
            onClick={() => setStatusFilter(o.id)}
          >
            {o.label}
            <span className="segmented__count">{statusCount[o.id].toLocaleString('es')}</span>
          </button>
        ))}
      </div>
      <div className="chips" role="group" aria-label="Categorías">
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
              {c.label}
              <span className="chip__count">{counts.byCategory[c.id]}</span>
            </button>
          );
        })}
      </div>
    </>
  );
}

function EmptyState({ filtered }: { filtered: boolean }) {
  const clearFilters = useUi((s) => s.clearFilters);
  const search = useUi((s) => s.search);

  if (filtered) {
    return (
      <div className="empty">
        <p className="empty__title">
          {search.trim() ? `Ninguna anotación coincide con «${search.trim()}»` : 'Ninguna anotación con estos filtros'}
        </p>
        <button type="button" className="btn btn--ghost" onClick={clearFilters}>
          Quitar filtros
        </button>
      </div>
    );
  }
  return (
    <div className="empty">
      <p className="empty__title">Aún no hay anotaciones</p>
      <p className="empty__text">
        Pulsa «Nueva anotación» y haz clic en el mapa, o haz clic derecho en cualquier punto.
      </p>
    </div>
  );
}

function ListViewImpl() {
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
            {filtered ? plural(visible.length, 'resultado', 'resultados') : plural(visible.length, 'anotación', 'anotaciones')}
          </span>
          <label className="sort">
            <SortIcon width={15} height={15} />
            <span className="sr-only">Ordenar</span>
            <select value={sort} onChange={(e) => setSort(e.target.value as SortOrder)}>
              {SORT_OPTIONS.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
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
