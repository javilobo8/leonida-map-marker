import { memo, useEffect, useRef, useState } from 'react';
import { useUi } from '../../state/ui';
import { useCounts } from '../../annotations/query';
import { exportAnnotations, importAnnotations } from '../../annotations/io';
import { ChevronLeftIcon, DownloadIcon, EggIcon, ListIcon, MoreIcon, PinPlusIcon, UploadIcon } from '../icons';
import { ListView } from './ListView';
import { DetailView } from './DetailView';
import { EditorView } from './EditorView';
import { SaveStatus } from './SaveStatus';
import { formatNumber, useLocale, useT } from '../../i18n';
import { LanguageSwitch } from '../LanguageSwitch';
import { GitHubLink } from '../GitHubLink';
import { EggsView } from './EggsView';
import { EggDetailView } from './EggDetailView';
import { useEggCounts } from '../../eggs/query';
import type { PanelTab } from '../../state/ui';

function BrandMark() {
  return (
    <svg className="brand__mark" viewBox="0 0 28 36" aria-hidden="true">
      <path d="M14 1C6.8 1 1 6.6 1 13.6 1 22.8 14 35 14 35s13-12.2 13-21.4C27 6.6 21.2 1 14 1z" />
      <circle cx="14" cy="13.5" r="4.6" />
    </svg>
  );
}

function OverflowMenu() {
  const t = useT();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointer, true);
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('pointerdown', onPointer, true);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [open]);

  return (
    <div className="overflow" ref={ref}>
      <button
        type="button"
        className="icon-btn icon-btn--sm"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        title={t('panel.more')}
      >
        <MoreIcon width={18} height={18} />
        <span className="sr-only">{t('panel.more')}</span>
      </button>
      {open && (
        <div className="overflow__menu glass" role="menu">
          <button
            type="button"
            role="menuitem"
            className="ctx__item"
            onClick={() => {
              setOpen(false);
              exportAnnotations();
            }}
          >
            <DownloadIcon width={17} height={17} />
            {t('panel.export')}
          </button>
          <button
            type="button"
            role="menuitem"
            className="ctx__item"
            onClick={() => {
              setOpen(false);
              fileRef.current?.click();
            }}
          >
            <UploadIcon width={17} height={17} />
            {t('panel.import')}
          </button>
        </div>
      )}
      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void importAnnotations(file);
          e.target.value = '';
        }}
      />
    </div>
  );
}

const TABS = [
  { id: 'annotations', labelKey: 'tabs.annotations' },
  { id: 'eggs', labelKey: 'tabs.eggs' },
] as const satisfies readonly { id: PanelTab; labelKey: string }[];

function PanelTabs() {
  const t = useT();
  const locale = useLocale();
  const tab = useUi((s) => s.tab);
  const setTab = useUi((s) => s.setTab);
  const { total } = useCounts();
  const eggs = useEggCounts();
  const counts = { annotations: total, eggs: eggs.total };

  return (
    <div className="tabs" role="tablist" aria-label={t('tabs.label')}>
      {TABS.map((item) => (
        <button
          key={item.id}
          type="button"
          role="tab"
          id={`tab-${item.id}`}
          aria-selected={tab === item.id}
          aria-controls="panel-body"
          className={tab === item.id ? 'tabs__btn is-active' : 'tabs__btn'}
          onClick={() => setTab(item.id)}
        >
          {item.id === 'eggs' ? <EggIcon width={15} height={15} /> : <ListIcon width={15} height={15} />}
          {t(item.labelKey)}
          <span className="tabs__count">{formatNumber(counts[item.id], locale)}</span>
        </button>
      ))}
    </div>
  );
}

function CompactSummary() {
  const t = useT();
  const locale = useLocale();
  const tab = useUi((s) => s.tab);
  const { total, completed } = useCounts();
  const eggs = useEggCounts();
  if (tab === 'eggs' && eggs.total > 0) {
    return <>{t('eggs.compact', { found: formatNumber(eggs.found, locale), total: formatNumber(eggs.total, locale) })}</>;
  }
  return (
    <>
      {total === 0
        ? t('panel.none')
        : t('panel.progressShort', { done: formatNumber(completed, locale), total: formatNumber(total, locale) })}
    </>
  );
}

function PanelImpl() {
  const t = useT();
  const panelOpen = useUi((s) => s.panelOpen);
  const setPanelOpen = useUi((s) => s.setPanelOpen);
  const startPlacing = useUi((s) => s.startPlacing);
  const placing = useUi((s) => s.placing);
  const selectedId = useUi((s) => s.selectedId);
  const selectedEggId = useUi((s) => s.selectedEggId);
  const tab = useUi((s) => s.tab);
  const draftKey = useUi((s) => (s.draft ? (s.draft.id ?? 'new') : null));

  if (!panelOpen) {
    return (
      <div className="compact glass">
        <BrandMark />
        <div className="compact__text">
          <span className="brand__name">{t('app.name')}</span>
          <span className="compact__sub">
            <CompactSummary />
          </span>
        </div>
        <button type="button" className="icon-btn icon-btn--sm" onClick={() => setPanelOpen(true)} title={`${t('panel.show')} (L)`}>
          <ListIcon width={18} height={18} />
          <span className="sr-only">{t('panel.show')}</span>
        </button>
        <button
          type="button"
          className={placing ? 'icon-btn icon-btn--sm is-accent is-active' : 'icon-btn icon-btn--sm is-accent'}
          onClick={startPlacing}
          title={`${t('panel.new')} (N)`}
        >
          <PinPlusIcon width={18} height={18} />
          <span className="sr-only">{t('panel.new')}</span>
        </button>
      </div>
    );
  }

  let view: React.ReactNode;
  if (draftKey) view = <EditorView key={draftKey} />;
  else if (tab === 'eggs') view = selectedEggId ? <EggDetailView key={selectedEggId} id={selectedEggId} /> : <EggsView />;
  else if (selectedId) view = <DetailView key={selectedId} id={selectedId} />;
  else view = <ListView />;
  const showCta = !draftKey && tab === 'annotations';

  return (
    <aside className="panel-shell glass" aria-label={t('panel.label')}>
      <header className="panel-head">
        <div className="brand">
          <BrandMark />
          <div className="brand__text">
            <h1 className="brand__name">{t('app.name')}</h1>
            <span className="brand__sub">{t('app.subtitle')}</span>
          </div>
        </div>
        <div className="panel-head__actions">
          {showCta && (
            <button
              type="button"
              className={placing ? 'icon-btn icon-btn--sm is-accent is-active only-narrow' : 'icon-btn icon-btn--sm is-accent only-narrow'}
              onClick={placing ? useUi.getState().cancelPlacing : startPlacing}
              title={t('panel.new')}
            >
              <PinPlusIcon width={18} height={18} />
              <span className="sr-only">{t('panel.new')}</span>
            </button>
          )}
          <OverflowMenu />
          {!draftKey && (
            <button type="button" className="icon-btn icon-btn--sm" onClick={() => setPanelOpen(false)} title={`${t('panel.hide')} (L)`}>
              <ChevronLeftIcon width={18} height={18} />
              <span className="sr-only">{t('panel.hide')}</span>
            </button>
          )}
        </div>
      </header>

      {!draftKey && <PanelTabs />}

      {showCta && (
        <div className="panel-cta">
          <button
            type="button"
            className={placing ? 'btn btn--primary btn--block is-active' : 'btn btn--primary btn--block'}
            onClick={placing ? useUi.getState().cancelPlacing : startPlacing}
            aria-pressed={placing}
          >
            <PinPlusIcon width={18} height={18} />
            {placing ? t('panel.placing') : t('panel.new')}
            {!placing && <kbd className="btn__kbd">N</kbd>}
          </button>
        </div>
      )}

      <div
        className="panel-body"
        id="panel-body"
        role={draftKey ? undefined : 'tabpanel'}
        aria-labelledby={draftKey ? undefined : `tab-${tab}`}
      >
        {view}
      </div>

      <footer className="panel-foot">
        <SaveStatus />
        <div className="panel-foot__end">
          <GitHubLink variant="icon" />
          <LanguageSwitch />
        </div>
      </footer>
    </aside>
  );
}

export const Panel = memo(PanelImpl);
