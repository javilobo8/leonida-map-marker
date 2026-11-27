import { memo, useEffect, useId, useRef, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useUi } from '../../state/ui';
import { useAnnotations } from '../../annotations/store';
import { CATEGORIES, DESCRIPTION_MAX, TITLE_MAX, categoryKey } from '../../annotations/types';
import { cancelDraft, deleteAnnotation, saveDraft } from '../../annotations/actions';
import { CheckIcon, TrashIcon } from '../icons';
import { formatCoords } from '../format';
import { useT } from '../../i18n';

function EditorViewImpl() {
  const t = useT();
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
        <h2 className="view-bar__title">{draft.id ? t('editor.edit') : t('editor.new')}</h2>
      </div>

      <div className="editor">
        <div className="field">
          <label className="field__label" htmlFor={ids.title}>
            {t('editor.title')}
          </label>
          <input
            ref={titleRef}
            id={ids.title}
            className={touched && titleMissing ? 'input is-invalid' : 'input'}
            value={title}
            maxLength={TITLE_MAX}
            placeholder={t('editor.titlePlaceholder')}
            onChange={(e) => setTitle(e.target.value)}
            aria-invalid={touched && titleMissing}
            aria-describedby={touched && titleMissing ? ids.error : undefined}
            autoComplete="off"
          />
          {touched && titleMissing && (
            <p id={ids.error} className="field__error">
              {t('editor.titleRequired')}
            </p>
          )}
        </div>

        <div className="field">
          <label className="field__label" htmlFor={ids.desc}>
            {t('editor.description')} <span className="field__optional">{t('editor.optional')}</span>
          </label>
          <textarea
            ref={descRef}
            id={ids.desc}
            className="input input--area"
            value={description}
            maxLength={DESCRIPTION_MAX}
            rows={3}
            placeholder={t('editor.descriptionPlaceholder')}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        <fieldset className="field">
          <legend className="field__label">{t('editor.category')}</legend>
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
                {t(categoryKey(c.id))}
              </label>
            ))}
          </div>
        </fieldset>

        <label className="check-field">
          <input type="checkbox" checked={completed} onChange={(e) => setCompleted(e.target.checked)} />
          <span className="check-field__box" aria-hidden="true">
            <CheckIcon width={13} height={13} strokeWidth={3} />
          </span>
          {t('editor.completed')}
        </label>

        <div className="position-hint">
          <span className="position-hint__coords">{formatCoords(position)}</span>
          <span>{t('editor.moveHint')}</span>
        </div>
      </div>

      <div className="view-actions">
        <button type="submit" className="btn btn--primary">
          {t('editor.save')}
          <kbd className="btn__kbd">Ctrl ↵</kbd>
        </button>
        <button type="button" className="btn btn--ghost" onClick={cancelDraft}>
          {t('editor.cancel')}
        </button>
        {draft.id && (
          <button
            type="button"
            className="btn btn--danger btn--icon"
            onClick={() => draft.id && deleteAnnotation(draft.id)}
            title={t('detail.delete')}
          >
            <TrashIcon width={16} height={16} />
            <span className="sr-only">{t('detail.delete')}</span>
          </button>
        )}
      </div>
    </form>
  );
}

export const EditorView = memo(EditorViewImpl);
