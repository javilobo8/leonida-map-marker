import { memo } from 'react';
import { Marker } from 'react-map-gl/maplibre';
import { useShallow } from 'zustand/react/shallow';
import { useUi } from '../state/ui';
import { CATEGORY_BY_ID } from './types';
import { useT } from '../i18n';

/** The pin being placed or edited: a single draggable DOM marker. */
function DraftMarkerImpl() {
  const draft = useUi(
    useShallow((s) => (s.draft ? { lng: s.draft.lng, lat: s.draft.lat, category: s.draft.category } : null)),
  );
  const moveDraft = useUi((s) => s.moveDraft);
  const t = useT();
  if (!draft) return null;

  return (
    <Marker
      longitude={draft.lng}
      latitude={draft.lat}
      anchor="bottom"
      draggable
      onDrag={(e) => moveDraft(e.lngLat.lng, e.lngLat.lat)}
      onDragEnd={(e) => moveDraft(e.lngLat.lng, e.lngLat.lat)}
      style={{ zIndex: 3 }}
    >
      <div
        className="draft-pin"
        style={{ ['--pin-color' as string]: CATEGORY_BY_ID[draft.category].color }}
        title={t('editor.dragPin')}
      >
        <svg viewBox="0 0 30 40" aria-hidden="true">
          <path
            className="draft-pin__body"
            d="M15 37 C15 37 3.2 24.5 3.2 15.2 A11.8 11.8 0 1 1 26.8 15.2 C26.8 24.5 15 37 15 37Z"
          />
          <circle className="draft-pin__dot" cx="15" cy="15" r="4.6" />
        </svg>
        <span className="draft-pin__shadow" />
      </div>
    </Marker>
  );
}

export const DraftMarker = memo(DraftMarkerImpl);
