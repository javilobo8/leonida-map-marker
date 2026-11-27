import { memo } from 'react';
import { useUi } from '../../state/ui';
import { CATEGORY_BY_ID, type Annotation } from '../../annotations/types';
import { focusAnnotation, toggleCompleted } from '../../annotations/actions';
import { CompleteToggle } from './CompleteToggle';
import { formatRelative } from '../format';

interface AnnotationRowProps {
  annotation: Annotation;
}

function AnnotationRowImpl({ annotation: a }: AnnotationRowProps) {
  const hovered = useUi((s) => s.hoveredId === a.id);
  const selected = useUi((s) => s.selectedId === a.id);
  const category = CATEGORY_BY_ID[a.category];

  const className = [
    'row',
    a.completed && 'is-done',
    hovered && 'is-hovered',
    selected && 'is-selected',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      className={className}
      onMouseEnter={() => useUi.getState().setHovered(a.id)}
      onMouseLeave={() => useUi.getState().setHovered(null)}
    >
      <CompleteToggle
        checked={a.completed}
        onToggle={() => toggleCompleted(a.id)}
        label={a.completed ? `Marcar «${a.title}» como pendiente` : `Marcar «${a.title}» como completada`}
      />
      <button type="button" className="row__main" onClick={() => focusAnnotation(a.id)}>
        <span className="row__title">{a.title}</span>
        {a.description && <span className="row__desc">{a.description}</span>}
        <span className="row__meta">
          <span className="row__cat">
            <span className="cat-dot" style={{ background: category.color }} aria-hidden="true" />
            {category.label}
          </span>
          <span className="row__time">{formatRelative(a.completed && a.completedAt ? a.completedAt : a.createdAt)}</span>
        </span>
      </button>
    </div>
  );
}

export const AnnotationRow = memo(AnnotationRowImpl);
