import { memo, useEffect, useRef, useState } from 'react';
import { useUi } from '../../state/ui';
import { useCounts } from '../../annotations/query';
import { exportAnnotations, importAnnotations } from '../../annotations/io';
import { ChevronLeftIcon, DownloadIcon, ListIcon, MoreIcon, PinPlusIcon, UploadIcon } from '../icons';
import { ListView } from './ListView';
import { DetailView } from './DetailView';
import { EditorView } from './EditorView';
import { SaveStatus } from './SaveStatus';

function BrandMark() {
  return (
    <svg className="brand__mark" viewBox="0 0 28 36" aria-hidden="true">
      <path d="M14 1C6.8 1 1 6.6 1 13.6 1 22.8 14 35 14 35s13-12.2 13-21.4C27 6.6 21.2 1 14 1z" />
      <circle cx="14" cy="13.5" r="4.6" />
    </svg>
  );
}

function OverflowMenu() {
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
        title="Más opciones"
      >
        <MoreIcon width={18} height={18} />
        <span className="sr-only">Más opciones</span>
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
            Exportar a JSON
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
            Importar desde JSON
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

function PanelImpl() {
  const panelOpen = useUi((s) => s.panelOpen);
  const setPanelOpen = useUi((s) => s.setPanelOpen);
  const startPlacing = useUi((s) => s.startPlacing);
  const placing = useUi((s) => s.placing);
  const selectedId = useUi((s) => s.selectedId);
  const draftKey = useUi((s) => (s.draft ? (s.draft.id ?? 'new') : null));
  const { total, completed } = useCounts();

  if (!panelOpen) {
    return (
      <div className="compact glass">
        <BrandMark />
        <div className="compact__text">
          <span className="brand__name">Leonida</span>
          <span className="compact__sub">
            {total === 0 ? 'Sin anotaciones' : `${completed.toLocaleString('es')} de ${total.toLocaleString('es')} completadas`}
          </span>
        </div>
        <button type="button" className="icon-btn icon-btn--sm" onClick={() => setPanelOpen(true)} title="Mostrar anotaciones (L)">
          <ListIcon width={18} height={18} />
          <span className="sr-only">Mostrar anotaciones</span>
        </button>
        <button
          type="button"
          className={placing ? 'icon-btn icon-btn--sm is-accent is-active' : 'icon-btn icon-btn--sm is-accent'}
          onClick={startPlacing}
          title="Nueva anotación (N)"
        >
          <PinPlusIcon width={18} height={18} />
          <span className="sr-only">Nueva anotación</span>
        </button>
      </div>
    );
  }

  let view: React.ReactNode;
  if (draftKey) view = <EditorView key={draftKey} />;
  else if (selectedId) view = <DetailView key={selectedId} id={selectedId} />;
  else view = <ListView />;

  return (
    <aside className="panel-shell glass" aria-label="Anotaciones">
      <header className="panel-head">
        <div className="brand">
          <BrandMark />
          <div className="brand__text">
            <h1 className="brand__name">Leonida</h1>
            <span className="brand__sub">Mis anotaciones</span>
          </div>
        </div>
        <div className="panel-head__actions">
          {!draftKey && (
            <button
              type="button"
              className={placing ? 'icon-btn icon-btn--sm is-accent is-active only-narrow' : 'icon-btn icon-btn--sm is-accent only-narrow'}
              onClick={placing ? useUi.getState().cancelPlacing : startPlacing}
              title="Nueva anotación"
            >
              <PinPlusIcon width={18} height={18} />
              <span className="sr-only">Nueva anotación</span>
            </button>
          )}
          <OverflowMenu />
          {!draftKey && (
            <button type="button" className="icon-btn icon-btn--sm" onClick={() => setPanelOpen(false)} title="Ocultar panel (L)">
              <ChevronLeftIcon width={18} height={18} />
              <span className="sr-only">Ocultar panel</span>
            </button>
          )}
        </div>
      </header>

      {!draftKey && (
        <div className="panel-cta">
          <button
            type="button"
            className={placing ? 'btn btn--primary btn--block is-active' : 'btn btn--primary btn--block'}
            onClick={placing ? useUi.getState().cancelPlacing : startPlacing}
            aria-pressed={placing}
          >
            <PinPlusIcon width={18} height={18} />
            {placing ? 'Haz clic en el mapa…' : 'Nueva anotación'}
            {!placing && <kbd className="btn__kbd">N</kbd>}
          </button>
        </div>
      )}

      <div className="panel-body">{view}</div>

      <footer className="panel-foot">
        <SaveStatus />
      </footer>
    </aside>
  );
}

export const Panel = memo(PanelImpl);
