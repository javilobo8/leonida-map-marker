import { memo, useEffect, useId, useRef, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useUi } from '../../state/ui';
import { useAnnotations } from '../../annotations/store';
import { CATEGORIES, DESCRIPTION_MAX, TITLE_MAX } from '../../annotations/types';
import { cancelDraft, deleteAnnotation, saveDraft } from '../../annotations/actions';
import { CheckIcon, TrashIcon } from '../icons';
import { formatCoords } from '../format';

function EditorViewImpl() {
  const draft = useUi(
    useShallow((s) => (s.draft ? { id: s.draft.id, category: s.draft.category } : { id: null, category: null })),
  );
  const position = useUi(useShallow((s) => (s.draft ? { lng: s.draft.lng, lat: s.draft.lat } : null)));
  const setCategory = useUi((s) => s.setDraftCategory);
  const existing = useAnnotations((s) => (draft.id ? s.annotations.find((a) => a.id === draft.id) : undefined));

  const [title, setTitle] = useState(existing?.title ?? '');
  const [description, setDescription] = useState(existing?.description ?? '');
  const [completed, setCompleted] = useState(existing?.completed ?? false);
  const [touched, setTouched] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);
  const descRef = useRef<HTMLTextAreaElement>(null);
  const ids = { title: useId(), desc: useId(), error: useId() };

  useEffect(() => {
    titleRef.current?.focus();
  }, []);

  // Grow the description with its content.
  useEffect(() => {
    const el = descRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 320)}px`;
  }, [description]);

  if (!position || !draft.category) return null;
  const titleMissing = title.trim() === '';

  const submit = () => {
    setTouched(true);
    if (titleMissing) {
      titleRef.current?.focus();
      return;
    }
    saveDraft({ title, description, completed });
  };

  return (
    <form
      className="view view--editor"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          cancelDraft();
        }
        if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
          e.preventDefault();
          submit();
        }
      }}
    >
      <div className="view-bar">
        <h2 className="view-bar__title">{draft.id ? 'Editar anotación' : 'Nueva anotación'}</h2>
      </div>

      <div className="editor">
        <div className="field">
          <label className="field__label" htmlFor={ids.title}>
            Título
          </label>
          <input
            ref={titleRef}
            id={ids.title}
            className={touched && titleMissing ? 'input is-invalid' : 'input'}
            value={title}
            maxLength={TITLE_MAX}
            placeholder="Ej.: Tienda de armas del puerto"
            onChange={(e) => setTitle(e.target.value)}
            aria-invalid={touched && titleMissing}
            aria-describedby={touched && titleMissing ? ids.error : undefined}
            autoComplete="off"
          />
          {touched && titleMissing && (
            <p id={ids.error} className="field__error">
              Escribe un título para guardar la anotación.
            </p>
          )}
        </div>

        <div className="field">
          <label className="field__label" htmlFor={ids.desc}>
            Descripción <span className="field__optional">opcional</span>
          </label>
          <textarea
            ref={descRef}
            id={ids.desc}
            className="input input--area"
            value={description}
            maxLength={DESCRIPTION_MAX}
            rows={3}
            placeholder="Qué hay aquí, cómo llegar, qué falta por hacer…"
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        <fieldset className="field">
          <legend className="field__label">Categoría</legend>
          <div className="cat-picker">
            {CATEGORIES.map((c) => (
              <label key={c.id} className="cat-option" style={{ ['--chip-color' as string]: c.color }}>
                <input
                  type="radio"
                  name="category"
                  value={c.id}
                  checked={draft.category === c.id}
                  onChange={() => setCategory(c.id)}
                />
                <span className="cat-dot" style={{ background: c.color }} aria-hidden="true" />
                {c.label}
              </label>
            ))}
          </div>
        </fieldset>

        <label className="check-field">
          <input type="checkbox" checked={completed} onChange={(e) => setCompleted(e.target.checked)} />
          <span className="check-field__box" aria-hidden="true">
            <CheckIcon width={13} height={13} strokeWidth={3} />
          </span>
          Completada
        </label>

        <div className="position-hint">
          <span className="position-hint__coords">{formatCoords(position)}</span>
          <span>Arrastra el pin o haz clic en el mapa para moverla.</span>
        </div>
      </div>

      <div className="view-actions">
        <button type="submit" className="btn btn--primary">
          Guardar
          <kbd className="btn__kbd">Ctrl ↵</kbd>
        </button>
        <button type="button" className="btn btn--ghost" onClick={cancelDraft}>
          Cancelar
        </button>
        {draft.id && (
          <button
            type="button"
            className="btn btn--danger btn--icon"
            onClick={() => draft.id && deleteAnnotation(draft.id)}
            title="Eliminar anotación"
          >
            <TrashIcon width={16} height={16} />
            <span className="sr-only">Eliminar</span>
          </button>
        )}
      </div>
    </form>
  );
}

export const EditorView = memo(EditorViewImpl);
