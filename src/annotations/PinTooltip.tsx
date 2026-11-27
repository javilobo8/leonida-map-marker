import { memo } from 'react';
import { Popup } from 'react-map-gl/maplibre';
import { useUi } from '../state/ui';
import { useAnnotation } from './query';
import { CATEGORY_BY_ID } from './types';

/** Title on hover. One DOM element, only while something is hovered. */
function PinTooltipImpl() {
  const hoveredId = useUi((s) => s.hoveredId);
  const hidden = useUi((s) => s.draft !== null || s.placing);
  const annotation = useAnnotation(hoveredId);
  if (!annotation || hidden) return null;
  const category = CATEGORY_BY_ID[annotation.category];

  return (
    <Popup
      longitude={annotation.lng}
      latitude={annotation.lat}
      anchor="bottom"
      offset={50}
      closeButton={false}
      closeOnClick={false}
      className="pin-tooltip"
      maxWidth="280px"
    >
      <span className="pin-tooltip__dot" style={{ background: category.color }} aria-hidden="true" />
      <span className={annotation.completed ? 'pin-tooltip__title is-done' : 'pin-tooltip__title'}>
        {annotation.title}
      </span>
    </Popup>
  );
}

export const PinTooltip = memo(PinTooltipImpl);
