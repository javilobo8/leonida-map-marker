import { memo, useEffect, useRef } from 'react';
import { useUi } from '../../state/ui';
import { useAnnotation } from '../../annotations/query';
import { CATEGORY_BY_ID } from '../../annotations/types';
import {
  copyCoords,
  deleteAnnotation,
  editAnnotation,
  focusAnnotation,
  toggleCompleted,
} from '../../annotations/actions';
import { ArrowLeftIcon, CheckIcon, CopyIcon, CrosshairIcon, EditIcon, TrashIcon } from '../icons';
import { formatCoords, formatDate } from '../format';

function DetailViewImpl({ id }: { id: string }) {
  const annotation = useAnnotation(id);
  const select = useUi((s) => s.select);
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, [id]);

  if (!annotation) return null;
  const category = CATEGORY_BY_ID[annotation.category];

  return (
    <div className="view view--detail">
      <div className="view-bar">
        <button type="button" className="text-btn" onClick={() => select(null)}>
          <ArrowLeftIcon width={17} height={17} />
          Anotaciones
        </button>
      </div>

      <div className="detail">
        <span className="cat-pill" style={{ ['--chip-color' as string]: category.color }}>
          <span className="cat-dot" style={{ background: category.color }} aria-hidden="true" />
          {category.label}
        </span>
        <h2 ref={headingRef} tabIndex={-1} className={annotation.completed ? 'detail__title is-done' : 'detail__title'}>
          {annotation.title}
        </h2>

        <button
          type="button"
          className={annotation.completed ? 'done-btn is-done' : 'done-btn'}
          aria-pressed={annotation.completed}
          onClick={() => toggleCompleted(annotation.id)}
        >
          <span className="done-btn__check">
            <CheckIcon width={15} height={15} strokeWidth={3} />
          </span>
          <span className="done-btn__label">
            {annotation.completed ? 'Completada' : 'Marcar como completada'}
            {annotation.completed && annotation.completedAt && (
              <span className="done-btn__sub">{formatDate(annotation.completedAt)}</span>
            )}
          </span>
          {annotation.completed && <span className="done-btn__undo">Desmarcar</span>}
        </button>

        {annotation.description ? (
          <p className="detail__desc">{annotation.description}</p>
        ) : (
          <p className="detail__desc is-empty">Sin descripción.</p>
        )}

        <dl className="meta">
          <div className="meta__row">
            <dt>Coordenadas</dt>
            <dd>
              <button
                type="button"
                className="meta__copy"
                onClick={() => copyCoords(annotation.lng, annotation.lat)}
                title="Copiar coordenadas"
              >
                {formatCoords(annotation)}
                <CopyIcon width={14} height={14} />
              </button>
            </dd>
          </div>
          <div className="meta__row">
            <dt>Creada</dt>
            <dd>{formatDate(annotation.createdAt)}</dd>
          </div>
          {annotation.updatedAt - annotation.createdAt > 1000 && (
            <div className="meta__row">
              <dt>Modificada</dt>
              <dd>{formatDate(annotation.updatedAt)}</dd>
            </div>
          )}
        </dl>
      </div>

      <div className="view-actions">
        <button type="button" className="btn btn--primary" onClick={() => editAnnotation(annotation.id)}>
          <EditIcon width={16} height={16} />
          Editar
        </button>
        <button type="button" className="btn btn--ghost" onClick={() => focusAnnotation(annotation.id)}>
          <CrosshairIcon width={16} height={16} />
          Centrar
        </button>
        <button
          type="button"
          className="btn btn--danger btn--icon"
          onClick={() => deleteAnnotation(annotation.id)}
          title="Eliminar anotación"
        >
          <TrashIcon width={16} height={16} />
          <span className="sr-only">Eliminar</span>
        </button>
      </div>
    </div>
  );
}

export const DetailView = memo(DetailViewImpl);
