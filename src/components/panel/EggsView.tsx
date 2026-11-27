import { memo, useEffect, useRef } from 'react';
import { useUi, type EggFilter } from '../../state/ui';
import { useEggData, loadEggs } from '../../eggs/data';
import { useEggCounts, useVisibleEggs } from '../../eggs/query';
import { formatNumber, useLocale, useT } from '../../i18n';
import { CloseIcon, EyeOffIcon, SearchIcon } from '../icons';
import { EggRow } from './EggRow';
import { EggUpdater, useUpdaterAvailable } from './EggUpdater';

const FILTERS = [
  { id: 'all', labelKey: 'eggs.all' },
  { id: 'pending', labelKey: 'eggs.pending' },
  { id: 'found', labelKey: 'eggs.found' },
] as const satisfies readonly { id: EggFilter; labelKey: string }[];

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

function EggOptions({ shown }: { shown: number }) {
  const t = useT();
  const eggsOnMap = useUi((s) => s.eggsOnMap);
  const setEggsOnMap = useUi((s) => s.setEggsOnMap);
  const showDebunked = useUi((s) => s.showDebunked);
  const setShowDebunked = useUi((s) => s.setShowDebunked);
  const { debunked } = useEggCounts();
  const filtered = useUi((s) => s.eggSearch.trim() !== '' || s.eggFilter !== 'all');

  return (
    <div className="egg-options">
      <span className="results__count">{filtered ? t('eggs.results', { n: shown }) : t('eggs.count', { n: shown })}</span>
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

function EggsEmpty() {
  const t = useT();
  const status = useEggData((s) => s.status);
  const total = useEggData((s) => s.doc.eggs.length);
  const updater = useUpdaterAvailable();
  const filtered = useUi((s) => s.eggSearch.trim() !== '' || s.eggFilter !== 'all');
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
          onClick={() => {
            useUi.getState().setEggSearch('');
            useUi.getState().setEggFilter('all');
          }}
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
  const visible = useVisibleEggs();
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
            <EggSearch />
            <EggFilters />
            <EggOptions shown={visible.length} />
          </>
        )}
      </div>
      <div className="list-scroll list-scroll--plain">
        {visible.length === 0 ? (
          <EggsEmpty />
        ) : (
          visible.map((egg) => (
            <div key={egg.id} className="list-item list-item--static">
              <EggRow egg={egg} />
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export const EggsView = memo(EggsViewImpl);
