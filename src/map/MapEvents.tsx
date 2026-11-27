import { memo, useEffect } from 'react';
import { useMap } from 'react-map-gl/maplibre';
import type { Map as MapLibreMap, MapMouseEvent } from 'maplibre-gl';
import { useUi } from '../state/ui';
import { INTERACTIVE_LAYERS } from '../annotations/AnnotationsLayer';
import { createDraftAt, focusAnnotation } from '../annotations/actions';
import { EGG_INTERACTIVE_LAYERS } from '../eggs/EggsLayer';
import { focusEgg } from '../eggs/actions';

/** Hit-test with a small tolerance so pins are easy to click and tap. */
function pinAt(map: MapLibreMap, e: MapMouseEvent, layerIds: readonly string[] = INTERACTIVE_LAYERS) {
  const tolerance = 6;
  const { x, y } = e.point;
  const layers = layerIds.filter((id) => map.getLayer(id) && map.getLayoutProperty(id, 'visibility') !== 'none');
  if (layers.length === 0) return null;
  const hits = map.queryRenderedFeatures(
    [
      [x - tolerance, y - tolerance],
      [x + tolerance, y + tolerance],
    ],
    { layers },
  );
  return (hits[0]?.properties?.id as string | undefined) ?? null;
}

/**
 * Map-level interactions (click, right-click, placing mode) wired straight to
 * MapLibre events, so none of them re-render the map component.
 */
function MapEventsImpl() {
  const { current: mapRef } = useMap();

  useEffect(() => {
    const map = mapRef?.getMap();
    if (!map) return;

    const onClick = (e: MapMouseEvent) => {
      const ui = useUi.getState();
      ui.closeMenu();
      if (ui.placing) {
        createDraftAt(e.lngLat.lng, e.lngLat.lat);
        return;
      }
      if (ui.draft) {
        // While editing, a click moves the pin there.
        ui.moveDraft(e.lngLat.lng, e.lngLat.lat);
        return;
      }
      const id = pinAt(map, e);
      if (id) {
        focusAnnotation(id, { fly: false });
        return;
      }
      const eggId = pinAt(map, e, EGG_INTERACTIVE_LAYERS);
      if (eggId) focusEgg(eggId, { fly: false });
      else if (ui.selectedId) ui.select(null);
      else if (ui.selectedEggId) ui.selectEgg(null);
    };

    const onContextMenu = (e: MapMouseEvent) => {
      e.preventDefault();
      const ui = useUi.getState();
      const id = ui.draft || ui.placing ? null : pinAt(map, e);
      ui.openMenu({ x: e.point.x, y: e.point.y, lng: e.lngLat.lng, lat: e.lngLat.lat, annotationId: id });
    };

    const onMoveStart = () => useUi.getState().closeMenu();

    map.on('click', onClick);
    map.on('contextmenu', onContextMenu);
    map.on('movestart', onMoveStart);

    // Crosshair cursor while placing.
    const unsubscribe = useUi.subscribe((s, prev) => {
      if (s.placing !== prev.placing) map.getCanvas().style.cursor = s.placing ? 'crosshair' : '';
    });

    return () => {
      map.off('click', onClick);
      map.off('contextmenu', onContextMenu);
      map.off('movestart', onMoveStart);
      unsubscribe();
    };
  }, [mapRef]);

  return null;
}

export const MapEvents = memo(MapEventsImpl);
