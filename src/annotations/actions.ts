/*
 * User-level operations shared by the panel, the map, the context menu and
 * keyboard shortcuts, so each behaves the same wherever it is triggered.
 */
import type { Map as MapLibreMap } from 'maplibre-gl';
import { useAnnotations } from './store';
import { DEFAULT_CATEGORY, type Annotation, type CategoryId } from './types';
import { useUi } from '../state/ui';
import { ensureVisible, flyToPoint } from '../map/camera';
import { formatCoords } from '../components/format';
import { t } from '../i18n';

let mapInstance: MapLibreMap | null = null;

export function registerMap(map: MapLibreMap | null) {
  mapInstance = map;
  // Dev-only handle so automated checks can query what the map renders.
  if (import.meta.env.DEV) (window as unknown as { __map?: MapLibreMap | null }).__map = map;
}

export function getMap(): MapLibreMap | null {
  return mapInstance;
}

function newId(): string {
  return typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Opens the editor for a new annotation at a point. */
export function createDraftAt(lng: number, lat: number, category: CategoryId = DEFAULT_CATEGORY) {
  useUi.getState().openDraft({ id: null, lng, lat, category });
  const map = getMap();
  if (map) requestAnimationFrame(() => ensureVisible(map, lng, lat, true));
}

/** Opens the editor for an existing annotation. */
export function editAnnotation(id: string) {
  const annotation = useAnnotations.getState().annotations.find((a) => a.id === id);
  if (!annotation) return;
  useUi.getState().openDraft({
    id,
    lng: annotation.lng,
    lat: annotation.lat,
    category: annotation.category,
  });
}

export interface DraftFields {
  title: string;
  description: string;
  completed: boolean;
}

/** Saves the open draft. Returns the saved annotation id. */
export function saveDraft(fields: DraftFields): string | null {
  const ui = useUi.getState();
  const draft = ui.draft;
  if (!draft) return null;
  const title = fields.title.trim();
  if (!title) return null;
  const store = useAnnotations.getState();

  if (draft.id) {
    store.update(draft.id, {
      title,
      description: fields.description.trim(),
      completed: fields.completed,
      category: draft.category,
      lng: draft.lng,
      lat: draft.lat,
    });
    ui.closeDraft();
    ui.select(draft.id);
    ui.showToast(t('toast.saved'));
    return draft.id;
  }

  const now = Date.now();
  const annotation: Annotation = {
    id: newId(),
    lat: draft.lat,
    lng: draft.lng,
    title,
    description: fields.description.trim(),
    category: draft.category,
    completed: fields.completed,
    createdAt: now,
    updatedAt: now,
    completedAt: fields.completed ? now : null,
  };
  store.add(annotation);
  ui.closeDraft();
  ui.select(annotation.id);
  ui.showToast(t('toast.created'));
  return annotation.id;
}

export function cancelDraft() {
  const ui = useUi.getState();
  const draftId = ui.draft?.id ?? null;
  ui.closeDraft();
  ui.select(draftId);
}

export function toggleCompleted(id: string) {
  const store = useAnnotations.getState();
  const before = store.annotations.find((a) => a.id === id);
  if (!before) return;
  store.toggleCompleted(id);
  useUi
    .getState()
    .showToast(before.completed ? t('toast.markedPending') : t('toast.markedDone'), {
      label: t('toast.undo'),
      run: () => useAnnotations.getState().update(id, { completed: before.completed }),
    });
}

export function deleteAnnotation(id: string) {
  const removed = useAnnotations.getState().remove(id);
  if (!removed) return;
  const ui = useUi.getState();
  if (ui.selectedId === id) ui.select(null);
  if (ui.hoveredId === id) ui.setHovered(null);
  if (ui.draft?.id === id) ui.closeDraft();
  ui.showToast(t('toast.deleted', { title: removed.annotation.title }), {
    label: t('toast.undo'),
    run: () => {
      useAnnotations.getState().restore(removed.annotation, removed.index);
      useUi.getState().select(removed.annotation.id);
    },
  });
}

/** Select an annotation and bring it into view (used from the list). */
export function focusAnnotation(id: string, { fly = true } = {}) {
  const annotation = useAnnotations.getState().annotations.find((a) => a.id === id);
  if (!annotation) return;
  useUi.getState().select(id);
  const map = getMap();
  if (map && fly) flyToPoint(map, annotation.lng, annotation.lat, { panelOpen: true });
}

export async function copyText(text: string, message: string) {
  try {
    await navigator.clipboard.writeText(text);
    useUi.getState().showToast(message);
  } catch {
    useUi.getState().showToast(t('toast.clipboardFailed', { text }));
  }
}

export function copyCoords(lng: number, lat: number) {
  const text = formatCoords({ lng, lat });
  return copyText(text, t('toast.copied', { coords: text }));
}
