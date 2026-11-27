import { create } from 'zustand';
import type { MapLayerId } from '../map/config';
import { DEFAULT_CATEGORY, type CategoryId } from '../annotations/types';

export type StatusFilter = 'all' | 'pending' | 'completed';
export type SortOrder = 'recent' | 'title' | 'pending';

export interface Draft {
  /** null while creating a new annotation. */
  id: string | null;
  lat: number;
  lng: number;
  category: CategoryId;
}

export interface MenuState {
  x: number;
  y: number;
  lng: number;
  lat: number;
  /** Set when the menu was opened on an annotation pin. */
  annotationId: string | null;
}

export interface ToastState {
  id: number;
  text: string;
  action?: { label: string; run: () => void };
}

interface UiState {
  layer: MapLayerId;
  panelOpen: boolean;
  /** Waiting for a click on the map to place a new annotation. */
  placing: boolean;
  draft: Draft | null;
  selectedId: string | null;
  hoveredId: string | null;
  search: string;
  statusFilter: StatusFilter;
  categoryFilter: CategoryId[];
  sort: SortOrder;
  menu: MenuState | null;
  toast: ToastState | null;
  /** Incremented to ask the search field to take focus. */
  focusSearchTick: number;

  setLayer: (layer: MapLayerId) => void;
  setPanelOpen: (open: boolean) => void;
  startPlacing: () => void;
  cancelPlacing: () => void;
  openDraft: (draft: Draft) => void;
  moveDraft: (lng: number, lat: number) => void;
  setDraftCategory: (category: CategoryId) => void;
  closeDraft: () => void;
  select: (id: string | null) => void;
  setHovered: (id: string | null) => void;
  setSearch: (search: string) => void;
  setStatusFilter: (filter: StatusFilter) => void;
  toggleCategoryFilter: (category: CategoryId) => void;
  clearFilters: () => void;
  setSort: (sort: SortOrder) => void;
  openMenu: (menu: MenuState) => void;
  closeMenu: () => void;
  showToast: (text: string, action?: ToastState['action']) => void;
  dismissToast: () => void;
  focusSearch: () => void;
}

const PREFS_KEY = 'gta6map.prefs.v1';

interface Prefs {
  layer: MapLayerId;
  panelOpen: boolean;
  sort: SortOrder;
}

function readPrefs(): Partial<Prefs> {
  try {
    const raw = JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}') as Partial<Prefs>;
    return {
      layer: raw.layer === 'night' ? 'night' : 'day',
      panelOpen: typeof raw.panelOpen === 'boolean' ? raw.panelOpen : undefined,
      sort: raw.sort === 'title' || raw.sort === 'pending' ? raw.sort : 'recent',
    };
  } catch {
    return {};
  }
}

const prefs = readPrefs();
const isNarrow = typeof window !== 'undefined' && window.matchMedia('(max-width: 720px)').matches;

export const useUi = create<UiState>()((set, get) => ({
  layer: prefs.layer ?? 'day',
  // On phones the panel is a bottom sheet over the map: always start closed.
  panelOpen: isNarrow ? false : (prefs.panelOpen ?? true),
  placing: false,
  draft: null,
  selectedId: null,
  hoveredId: null,
  search: '',
  statusFilter: 'all',
  categoryFilter: [],
  sort: prefs.sort ?? 'recent',
  menu: null,
  toast: null,
  focusSearchTick: 0,

  setLayer: (layer) => set({ layer }),
  setPanelOpen: (panelOpen) => set({ panelOpen }),
  startPlacing: () => set({ placing: true, draft: null, menu: null }),
  cancelPlacing: () => set({ placing: false }),
  openDraft: (draft) => set({ draft, placing: false, panelOpen: true, menu: null, selectedId: draft.id }),
  moveDraft: (lng, lat) => {
    const draft = get().draft;
    if (draft) set({ draft: { ...draft, lng, lat } });
  },
  setDraftCategory: (category) => {
    const draft = get().draft;
    if (draft) set({ draft: { ...draft, category } });
  },
  closeDraft: () => set({ draft: null }),
  select: (selectedId) => set({ selectedId, placing: false, ...(selectedId ? { panelOpen: true } : {}) }),
  setHovered: (hoveredId) => {
    if (get().hoveredId !== hoveredId) set({ hoveredId });
  },
  setSearch: (search) => set({ search }),
  setStatusFilter: (statusFilter) => set({ statusFilter }),
  toggleCategoryFilter: (category) => {
    const current = get().categoryFilter;
    set({
      categoryFilter: current.includes(category)
        ? current.filter((c) => c !== category)
        : [...current, category],
    });
  },
  clearFilters: () => set({ search: '', statusFilter: 'all', categoryFilter: [] }),
  setSort: (sort) => set({ sort }),
  openMenu: (menu) => set({ menu }),
  closeMenu: () => {
    if (get().menu) set({ menu: null });
  },
  showToast: (text, action) => set({ toast: { id: Date.now() + Math.random(), text, action } }),
  dismissToast: () => set({ toast: null }),
  focusSearch: () => set((s) => ({ panelOpen: true, selectedId: null, draft: null, focusSearchTick: s.focusSearchTick + 1 })),
}));

export const NEW_DRAFT_CATEGORY: CategoryId = DEFAULT_CATEGORY;

// Remember a few view preferences across visits (per browser).
useUi.subscribe((state, prev) => {
  if (state.layer === prev.layer && state.panelOpen === prev.panelOpen && state.sort === prev.sort) return;
  try {
    const next: Prefs = { layer: state.layer, panelOpen: state.panelOpen, sort: state.sort };
    localStorage.setItem(PREFS_KEY, JSON.stringify(next));
  } catch {
    /* preferences just aren't remembered */
  }
});
