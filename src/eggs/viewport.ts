import { create } from 'zustand';
import type { Map as MapLibreMap } from 'maplibre-gl';
import { useUi } from '../state/ui';
import { isNarrowViewport } from '../map/camera';
import type { Bounds } from './listing';

/** The part of the map the user can actually see, for the "in map view" filter. */
export const useEggViewport = create<{ bounds: Bounds | null }>()(() => ({ bounds: null }));

/** The map's box minus whatever the side panel (or bottom sheet) covers. */
function visibleBounds(map: MapLibreMap): Bounds {
  const container = map.getContainer().getBoundingClientRect();
  let left = 0;
  let bottom = container.height;
  const panel = useUi.getState().panelOpen ? document.querySelector<HTMLElement>('.panel-shell') : null;
  if (panel) {
    const rect = panel.getBoundingClientRect();
    if (isNarrowViewport()) bottom = Math.max(40, Math.min(bottom, rect.top - container.top));
    else left = Math.min(container.width - 40, Math.max(0, rect.right - container.left));
  }
  const topLeft = map.unproject([left, 0]);
  const bottomRight = map.unproject([container.width, bottom]);
  return { west: topLeft.lng, north: topLeft.lat, east: bottomRight.lng, south: bottomRight.lat };
}

/** Keeps `useEggViewport` in step with the map. Returns a cleanup function. */
export function trackEggViewport(map: MapLibreMap): () => void {
  const update = () => useEggViewport.setState({ bounds: visibleBounds(map) });
  map.on('moveend', update);
  map.on('resize', update);
  // The panel opening or closing changes what is visible, not the camera.
  const unsubscribe = useUi.subscribe((state, prev) => {
    if (state.panelOpen !== prev.panelOpen) requestAnimationFrame(update);
  });
  if (map.loaded()) update();
  else map.once('load', update);
  return () => {
    map.off('moveend', update);
    map.off('resize', update);
    unsubscribe();
  };
}
