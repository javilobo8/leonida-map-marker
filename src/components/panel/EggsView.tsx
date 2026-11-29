import { memo, useEffect, useRef } from 'react';
import { useUi, type EggFilter } from '../../state/ui';
import { useAnnotations } from '../../annotations/store';
import { useEggData, loadEggs } from '../../eggs/data';
import { foundOf, useEggCounts, useEggToggleCounts, useVisibleEggList } from '../../eggs/query';
import { openRandomEgg } from '../../eggs/actions';
import { useEggsSeen } from '../../eggs/seen';
import type { EggGroup, EggSort, EggToggle } from '../../eggs/listing';
import { formatDay, formatMonth, formatNumber, useLocale, useT } from '../../i18n';
import { CloseIcon, DiceIcon, EyeOffIcon, SearchIcon, SortIcon, SparkIcon } from '../icons';
import { EggRow } from './EggRow';
import { EggUpdater, useUpdaterAvailable } from './EggUpdater';

const FILTERS = [
  { id: 'all', labelKey: 'eggs.all' },
  { id: 'pending', labelKey: 'eggs.pending' },
  { id: 'found', labelKey: 'eggs.found' },
] as const satisfies readonly { id: EggFilter; labelKey: string }[];

const SORTS = [
  { id: 'pending', labelKey: 'eggs.sort.pending' },
  { id: 'discovered', labelKey: 'eggs.sort.discovered' },
  { id: 'discoveredOld', labelKey: 'eggs.sort.discoveredOld' },
  { id: 'added', labelKey: 'eggs.sort.added' },
  { id: 'zone', labelKey: 'eggs.sort.zone' },
  { id: 'title', labelKey: 'eggs.sort.title' },
] as const satisfies readonly { id: EggSort; labelKey: string }[];

/** "New" has its own notice above, so it isn't a chip. */
const QUICK_FILTERS = [
  { id: 'inView', labelKey: 'eggs.toggle.inView', hintKey: 'eggs.toggle.inViewHint' },
  { id: 'exact', labelKey: 'eggs.toggle.exact', hintKey: 'eggs.toggle.exactHint' },
  { id: 'noReqs', labelKey: 'eggs.toggle.noReqs', hintKey: 'eggs.toggle.noReqsHint' },
  { id: 'confirmed', labelKey: 'eggs.toggle.confirmed', hintKey: 'eggs.toggle.confirmedHint' },
] as const satisfies readonly { id: EggToggle; labelKey: string; hintKey: string }[];

const useFiltered = () =>
  useUi((s) => s.eggSearch.trim() !== '' || s.eggFilter !== 'all' || s.eggToggles.length > 0);

function EggProgress() {
  const t = useT();
  const locale = useLocale();
  const { total, found } = useEggCounts();
  if (total === 0) return null;
  const pct = Math.round((found / total) * 100);
  return (
    <div className="progress progress--egg">
      <div className="progress__text">
        <span className="progress__count">
          {formatNumber(found, locale)}
          <span className="progress__of"> {t('eggs.of', { total: formatNumber(total, locale) })}</span>
        </span>
        <span className="progress__label">{t('eggs.foundLabel')}</span>
        <span className="progress__pct">{pct}%</span>
      </div>
      <div
        className="progress__bar"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-label={t('eggs.progress')}
      >
        <div className="progress__fill" style={{ transform: `scaleX(${pct / 100})` }} />
      </div>
    </div>
  );
}

function EggSearch() {
  const t = useT();
  const search = useUi((s) => s.eggSearch);
  const setSearch = useUi((s) => s.setEggSearch);
  const focusTick = useUi((s) => s.focusSearchTick);
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (focusTick > 0) ref.current?.focus();
  }, [focusTick]);

  return (
    <label className="search">
      <SearchIcon width={17} height={17} className="search__icon" />
      <span className="sr-only">{t('eggs.search')}</span>
      <input
        ref={ref}
        type="search"
        className="search__input"
        placeholder={t('eggs.searchPlaceholder')}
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

function EggFilters() {
  const t = useT();
  const locale = useLocale();
  const filter = useUi((s) => s.eggFilter);
  const setFilter = useUi((s) => s.setEggFilter);
  const counts = useEggCounts();
  const count = { all: counts.total, pending: counts.pending, found: counts.found };

  return (
    <div className="segmented" role="radiogroup" aria-label={t('eggs.filterGroup')}>
      {FILTERS.map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={filter === o.id}
          className={filter === o.id ? 'segmented__btn is-active' : 'segmented__btn'}
          onClick={() => setFilter(o.id)}
        >
          {t(o.labelKey)}
          <span className="segmented__count">{formatNumber(count[o.id], locale)}</span>
        </button>
      ))}
    </div>
  );
}

/** Eggs added since the last visit: show only them, or mark them as seen. */
function EggNews() {
  const t = useT();
  const { new: count } = useEggToggleCounts();
  const showingNew = useUi((s) => s.eggToggles.includes('new'));
  const toggle = useUi((s) => s.toggleEggToggle);
  const markAllSeen = useEggsSeen((s) => s.markAllSeen);
  if (count === 0) return null;
  return (
    <div className="egg-news" role="status">
      <SparkIcon width={16} height={16} />
      <span className="egg-news__text">{t('eggs.news', { n: count })}</span>
      <span className="egg-news__actions">
        <button type="button" className="text-btn" aria-pressed={showingNew} onClick={() => toggle('new')}>
          {showingNew ? t('eggs.newsAll') : t('eggs.newsShow')}
        </button>
        <button
          type="button"
          className="text-btn"
          onClick={() => {
            toggle('new', false);
            markAllSeen();
          }}
        >
          {t('eggs.newsSeen')}
        </button>
      </span>
    </div>
  );
}

function EggQuickFilters() {
  const t = useT();
  const locale = useLocale();
  const active = useUi((s) => s.eggToggles);
  const toggle = useUi((s) => s.toggleEggToggle);
  const counts = useEggToggleCounts();
  return (
    <div className="chips chips--scroll" role="group" aria-label={t('eggs.quickFilters')}>
      {QUICK_FILTERS.map((option) => {
        const on = active.includes(option.id);
        return (
          <button
            key={option.id}
            type="button"
            aria-pressed={on}
            className={on ? 'chip chip--egg is-active' : 'chip chip--egg'}
            title={t(option.hintKey)}
            onClick={() => toggle(option.id)}
          >
            {t(option.labelKey)}
            <span className="chip__count">{formatNumber(counts[option.id], locale)}</span>
          </button>
        );
      })}
    </div>
  );
}

function EggResults({ shown, eggs }: { shown: number; eggs: Parameters<typeof openRandomEgg>[0] }) {
  const t = useT();
  const sort = useUi((s) => s.eggSort);
  const setSort = useUi((s) => s.setEggSort);
  const filtered = useFiltered();
  return (
    <div className="results egg-results">
      <span className="results__count">{filtered ? t('eggs.results', { n: shown }) : t('eggs.count', { n: shown })}</span>
      <span className="egg-results__end">
        <label className="sort">
          <SortIcon width={15} height={15} />
          <span className="sr-only">{t('eggs.sort')}</span>
          <select value={sort} onChange={(e) => setSort(e.target.value as EggSort)}>
            {SORTS.map((o) => (
              <option key={o.id} value={o.id}>
                {t(o.labelKey)}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className="icon-btn icon-btn--sm egg-random"
          onClick={() => openRandomEgg(eggs)}
          disabled={shown === 0}
          title={t('eggs.randomHint')}
        >
          <DiceIcon width={17} height={17} />
          <span className="sr-only">{t('eggs.random')}</span>
        </button>
      </span>
    </div>
  );
}

function EggOptions() {
  const t = useT();
  const eggsOnMap = useUi((s) => s.eggsOnMap);
  const setEggsOnMap = useUi((s) => s.setEggsOnMap);
  const showDebunked = useUi((s) => s.showDebunked);
  const setShowDebunked = useUi((s) => s.setShowDebunked);
  const { debunked } = useEggCounts();

  return (
    <div className="egg-options">
      <div className="egg-options__toggles">
        {debunked > 0 && (
          <label className="switch">
            <input type="checkbox" checked={showDebunked} onChange={(e) => setShowDebunked(e.target.checked)} />
            <span className="switch__track" aria-hidden="true" />
            {t('eggs.showDebunked', { n: debunked })}
          </label>
        )}
        <label className="switch">
          <input type="checkbox" checked={eggsOnMap} onChange={(e) => setEggsOnMap(e.target.checked)} />
          <span className="switch__track" aria-hidden="true" />
          {t('eggs.mapLayer')}
        </label>
      </div>
    </div>
  );
}

/** Section heading: a day, a month, or a zone with its progress. Never anything about the eggs themselves. */
function EggGroupHeading({ group }: { group: EggGroup }) {
  const t = useT();
  const locale = useLocale();
  const found = useAnnotations((s) => group.eggs.filter((egg) => foundOf(egg, s.eggs)).length);
  if (group.kind === 'all') return null;

  let title: string;
  let sub: string | null = null;
  let hint: string | undefined;
  if (group.kind === 'day') title = formatDay(group.time, locale);
  else if (group.kind === 'month') title = formatMonth(group.time, locale);
  else if (group.kind === 'zone') {
    title = group.area;
    sub = group.county;
  } else if (group.kind === 'nozone') title = t('eggs.group.nozone');
  else {
    title = t('eggs.group.unknown');
    hint = t('eggs.group.unknownHint');
  }
  const total = group.eggs.length;

  return (
    <h3 className="egg-group" title={hint}>
      <span className="egg-group__title">{title}</span>
      {sub && <span className="egg-group__sub">{sub}</span>}
      <span className="egg-group__count" title={t('eggs.group.progress', { found, total })}>
        <span className="sr-only">{t('eggs.group.progress', { found, total })}</span>
        <span aria-hidden="true">
          {formatNumber(found, locale)}/{formatNumber(total, locale)}
        </span>
      </span>
    </h3>
  );
}

function EggsEmpty() {
  const t = useT();
  const status = useEggData((s) => s.status);
  const total = useEggData((s) => s.doc.eggs.length);
  const updater = useUpdaterAvailable();
  const filtered = useFiltered();
  const search = useUi((s) => s.eggSearch.trim());

  if (status === 'loading') return <div className="empty" aria-busy="true" />;
  if (status === 'error') {
    return (
      <div className="empty">
        <p className="empty__title">{t('eggs.loadFailed')}</p>
        <button type="button" className="btn btn--ghost" onClick={loadEggs}>
          {t('eggs.retry')}
        </button>
      </div>
    );
  }
  if (total > 0 && filtered) {
    return (
      <div className="empty">
        <p className="empty__title">{search ? t('eggs.noMatch', { query: search }) : t('eggs.noFilterMatch')}</p>
        <button
          type="button"
          className="btn btn--ghost"
          onClick={() => useUi.getState().clearEggFilters()}
        >
          {t('eggs.clearFilters')}
        </button>
      </div>
    );
  }
  return (
    <div className="empty">
      <p className="empty__title">{t('eggs.emptyTitle')}</p>
      <p className="empty__text">{updater ? t('eggs.emptyLocal') : t('eggs.emptyStatic')}</p>
    </div>
  );
}

function EggsViewImpl() {
  const t = useT();
  const { eggs: visible, groups } = useVisibleEggList();
  const hasEggs = useEggData((s) => s.doc.eggs.length > 0);

  return (
    <div className="view view--list view--eggs">
      <div className="list-head">
        <EggProgress />
        <EggUpdater />
        {hasEggs && (
          <>
            <p className="egg-note">
              <EyeOffIcon width={15} height={15} />
              {t('eggs.spoilerNote')}
            </p>
            <EggNews />
            <EggSearch />
            <EggFilters />
            <EggQuickFilters />
            <EggResults shown={visible.length} eggs={visible} />
            <EggOptions />
          </>
        )}
      </div>
      <div className="list-scroll list-scroll--plain">
        {visible.length === 0 ? (
          <EggsEmpty />
        ) : (
          groups.map((group) => (
            <section key={group.key} className="egg-section-list">
              <EggGroupHeading group={group} />
              {group.eggs.map((egg) => (
                <div key={egg.id} className="list-item list-item--static">
                  <EggRow egg={egg} />
                </div>
              ))}
            </section>
          ))
        )}
      </div>
    </div>
  );
}

export const EggsView = memo(EggsViewImpl);
