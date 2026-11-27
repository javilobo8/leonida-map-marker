import type { Map as MapLibreMap } from 'maplibre-gl';

export const PANEL_WIDTH = 360;
export const PANEL_GAP = 16;

export function prefersReducedMotion(): boolean {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

export function isNarrowViewport(): boolean {
  return window.matchMedia('(max-width: 720px)').matches;
}

/**
 * Pixel offset that moves the camera target into the part of the map not
 * covered by the side panel (desktop) or the bottom sheet (mobile).
 */
export function panelOffset(map: MapLibreMap, panelOpen: boolean): [number, number] {
  if (!panelOpen) return [0, 0];
  if (isNarrowViewport()) {
    const sheet = document.querySelector<HTMLElement>('.panel-shell');
    return [0, -(sheet?.offsetHeight ?? map.getContainer().clientHeight * 0.55) / 2];
  }
  return [(PANEL_WIDTH + PANEL_GAP) / 2, 0];
}

export function flyToPoint(
  map: MapLibreMap,
  lng: number,
  lat: number,
  { panelOpen, minZoom = 13 }: { panelOpen: boolean; minZoom?: number },
) {
  map.flyTo({
    center: [lng, lat],
    zoom: Math.max(map.getZoom(), minZoom),
    offset: panelOffset(map, panelOpen),
    duration: prefersReducedMotion() ? 0 : 900,
    essential: true,
  });
}

/** Pans only if the point is hidden behind the panel or too close to an edge. */
export function ensureVisible(map: MapLibreMap, lng: number, lat: number, panelOpen: boolean) {
  const p = map.project([lng, lat]);
  const { clientWidth: w, clientHeight: h } = map.getContainer();
  const margin = 60;
  const left = panelOpen && !isNarrowViewport() ? PANEL_WIDTH + PANEL_GAP * 2 : 0;
  const bottom = panelOpen && isNarrowViewport() ? h * 0.58 : 0;
  if (p.x < left + margin || p.x > w - margin || p.y < margin || p.y > h - bottom - margin) {
    map.easeTo({
      center: [lng, lat],
      offset: panelOffset(map, panelOpen),
      duration: prefersReducedMotion() ? 0 : 500,
    });
  }
}
