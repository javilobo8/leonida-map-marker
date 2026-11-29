import type { Map as MapLibreMap } from 'maplibre-gl';
import { useAnnotations } from '../annotations/store';
import { getMap } from '../annotations/actions';
import { useUi } from '../state/ui';
import { PANEL_GAP, PANEL_WIDTH, flyToPoint, isNarrowViewport, prefersReducedMotion } from '../map/camera';
import { t } from '../i18n';
import { useEggData } from './data';
import { foundOf } from './query';
import type { EasterEgg } from './types';

function findEgg(id: string): EasterEgg | undefined {
  return useEggData.getState().doc.eggs.find((egg) => egg.id === id);
}

/** Frames an area circle (zoom to fit it) or flies to an exact point. */
function showOnMap(map: MapLibreMap, egg: EasterEgg) {
  const location = egg.location;
  if (!location) return;
  if (location.precision === 'exact' || location.radius === 0) {
    flyToPoint(map, location.lng, location.lat, { panelOpen: true, minZoom: 14 });
    return;
  }
  // Fit the area into the part of the map the panel (or bottom sheet) leaves free.
  const r = location.radius;
  const padding = { top: 56, right: 56, bottom: 56, left: 56 };
  if (useUi.getState().panelOpen) {
    if (isNarrowViewport()) {
      const sheet = document.querySelector<HTMLElement>('.panel-shell');
      padding.top = 24;
      padding.bottom = (sheet?.offsetHeight ?? map.getContainer().clientHeight * 0.6) + 24;
    } else {
      padding.left += PANEL_WIDTH + PANEL_GAP;
    }
  }
  map.fitBounds(
    [
      [location.lng - r, location.lat - r],
      [location.lng + r, location.lat + r],
    ],
    { padding, maxZoom: 14, duration: prefersReducedMotion() ? 0 : 900 },
  );
}

/**
 * Opens an egg in the panel; from the list it also moves the map to it.
 * With the "in map view" filter on, the list is what's in view: moving the
 * camera would refilter the list under the user's feet, so only an explicit
 * "show on map" (`always`) moves it.
 */
export function focusEgg(id: string, { fly = true, always = false } = {}) {
  const egg = findEgg(id);
  if (!egg) return;
  const ui = useUi.getState();
  ui.selectEgg(id);
  if (!ui.eggsOnMap && egg.location) ui.setEggsOnMap(true);
  const map = getMap();
  const keepView = !always && ui.eggToggles.includes('inView');
  if (map && fly && !keepView) showOnMap(map, egg);
}

/** Opens a random pending egg from the given list (other than the open one). */
export function openRandomEgg(eggs: readonly EasterEgg[]) {
  const found = useAnnotations.getState().eggs;
  const current = useUi.getState().selectedEggId;
  const pool = eggs.filter((egg) => egg.id !== current && !foundOf(egg, found));
  if (pool.length === 0) {
    useUi.getState().showToast(t('eggs.randomNone'));
    return;
  }
  focusEgg(pool[Math.floor(Math.random() * pool.length)].id);
}

/** Marks found under the egg's own id; unmarking also clears merged duplicates. */
function setFound(egg: EasterEgg, found: boolean) {
  const store = useAnnotations.getState();
  if (!found) for (const alias of egg.aliases) store.setEggFound(alias, false);
  store.setEggFound(egg.id, found);
}

export function toggleEggFound(id: string) {
  const egg = findEgg(id);
  if (!egg) return;
  const wasFound = Boolean(foundOf(egg, useAnnotations.getState().eggs));
  setFound(egg, !wasFound);
  useUi.getState().showToast(wasFound ? t('eggs.toastPending') : t('eggs.toastFound'), {
    label: t('toast.undo'),
    run: () => setFound(egg, wasFound),
  });
}
