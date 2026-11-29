import { create } from 'zustand';
import type { MapLayerId } from '../map/config';
import { DEFAULT_CATEGORY, type CategoryId } from '../annotations/types';
import { EGG_SORTS, type EggSort, type EggToggle } from '../eggs/listing';

export type StatusFilter = 'all' | 'pending' | 'completed';
export type PanelTab = 'annotations' | 'eggs';
export type EggFilter = 'all' | 'pending' | 'found';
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

  tab: PanelTab;
  selectedEggId: string | null;
  hoveredEggId: string | null;
  eggSearch: string;
  eggFilter: EggFilter;
  eggSort: EggSort;
  /** Quick filters, all of which must pass. */
  eggToggles: EggToggle[];
  /** Also list eggs shown to be fake. */
  showDebunked: boolean;
  eggsOnMap: boolean;
  /** Zone borders and names on the map. */
  regionsOnMap: boolean;
  /** Eggs whose spoilers are on screen. Never saved: every visit starts hidden. */
  revealed: Record<string, true>;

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

  setTab: (tab: PanelTab) => void;
  selectEgg: (id: string | null) => void;
  setHoveredEgg: (id: string | null) => void;
  setEggSearch: (search: string) => void;
  setEggFilter: (filter: EggFilter) => void;
  setEggSort: (sort: EggSort) => void;
  toggleEggToggle: (toggle: EggToggle, on?: boolean) => void;
  clearEggFilters: () => void;
  setShowDebunked: (show: boolean) => void;
  setEggsOnMap: (show: boolean) => void;
  setRegionsOnMap: (show: boolean) => void;
  setRevealed: (id: string, revealed: boolean) => void;
}

const PREFS_KEY = 'gta6map.prefs.v1';

interface Prefs {
  layer: MapLayerId;
  panelOpen: boolean;
  sort: SortOrder;
  tab: PanelTab;
  eggsOnMap: boolean;
  regionsOnMap: boolean;
  eggSort: EggSort;
}

function readPrefs(): Partial<Prefs> {
  try {
    const raw = JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}') as Partial<Prefs>;
    return {
      layer: raw.layer === 'night' ? 'night' : 'day',
      panelOpen: typeof raw.panelOpen === 'boolean' ? raw.panelOpen : undefined,
      sort: raw.sort === 'title' || raw.sort === 'pending' ? raw.sort : 'recent',
      tab: raw.tab === 'eggs' ? 'eggs' : 'annotations',
      eggsOnMap: typeof raw.eggsOnMap === 'boolean' ? raw.eggsOnMap : undefined,
      regionsOnMap: typeof raw.regionsOnMap === 'boolean' ? raw.regionsOnMap : undefined,
      eggSort: EGG_SORTS.includes(raw.eggSort as EggSort) ? raw.eggSort : undefined,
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

  tab: prefs.tab ?? 'annotations',
  selectedEggId: null,
  hoveredEggId: null,
  eggSearch: '',
  eggFilter: 'all',
  eggSort: prefs.eggSort ?? 'pending',
  eggToggles: [],
  showDebunked: false,
  eggsOnMap: prefs.eggsOnMap ?? true,
  regionsOnMap: prefs.regionsOnMap ?? true,
  revealed: {},

  setLayer: (layer) => set({ layer }),
  setPanelOpen: (panelOpen) => set({ panelOpen }),
  startPlacing: () => set({ placing: true, draft: null, menu: null, tab: 'annotations', selectedEggId: null }),
  cancelPlacing: () => set({ placing: false }),
  openDraft: (draft) =>
    set({ draft, placing: false, panelOpen: true, menu: null, selectedId: draft.id, tab: 'annotations', selectedEggId: null }),
  moveDraft: (lng, lat) => {
    const draft = get().draft;
    if (draft) set({ draft: { ...draft, lng, lat } });
  },
  setDraftCategory: (category) => {
    const draft = get().draft;
    if (draft) set({ draft: { ...draft, category } });
  },
  closeDraft: () => set({ draft: null }),
  select: (selectedId) =>
    set({
      selectedId,
      placing: false,
      ...(selectedId ? { panelOpen: true, tab: 'annotations' as const, selectedEggId: null } : {}),
    }),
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
  focusSearch: () =>
    set((s) => ({
      panelOpen: true,
      selectedId: null,
      selectedEggId: null,
      draft: null,
      focusSearchTick: s.focusSearchTick + 1,
    })),

  setTab: (tab) => {
    if (get().tab === tab) return;
    // Leaving the annotations tab ends placing; an open draft keeps its tab.
    set({ tab, placing: false, menu: null, ...(tab === 'eggs' ? { selectedId: null } : { selectedEggId: null }) });
  },
  selectEgg: (selectedEggId) =>
    set({
      selectedEggId,
      placing: false,
      ...(selectedEggId ? { panelOpen: true, tab: 'eggs' as const, selectedId: null } : {}),
    }),
  setHoveredEgg: (hoveredEggId) => {
    if (get().hoveredEggId !== hoveredEggId) set({ hoveredEggId });
  },
  setEggSearch: (eggSearch) => set({ eggSearch }),
  setEggFilter: (eggFilter) => set({ eggFilter }),
  setEggSort: (eggSort) => set({ eggSort }),
  toggleEggToggle: (toggle, on) => {
    const current = get().eggToggles;
    const active = on ?? !current.includes(toggle);
    if (active === current.includes(toggle)) return;
    set({ eggToggles: active ? [...current, toggle] : current.filter((t) => t !== toggle) });
  },
  clearEggFilters: () => set({ eggSearch: '', eggFilter: 'all', eggToggles: [] }),
  setShowDebunked: (showDebunked) => set({ showDebunked }),
  setEggsOnMap: (eggsOnMap) => set({ eggsOnMap }),
  setRegionsOnMap: (regionsOnMap) => set({ regionsOnMap }),
  setRevealed: (id, revealed) => {
    const next = { ...get().revealed };
    if (revealed) next[id] = true;
    else delete next[id];
    set({ revealed: next });
  },
}));

export const NEW_DRAFT_CATEGORY: CategoryId = DEFAULT_CATEGORY;

// Remember a few view preferences across visits (per browser).
useUi.subscribe((state, prev) => {
  if (
    state.layer === prev.layer &&
    state.panelOpen === prev.panelOpen &&
    state.sort === prev.sort &&
    state.tab === prev.tab &&
    state.eggsOnMap === prev.eggsOnMap &&
    state.regionsOnMap === prev.regionsOnMap &&
    state.eggSort === prev.eggSort
  ) {
    return;
  }
  try {
    const next: Prefs = {
      layer: state.layer,
      panelOpen: state.panelOpen,
      sort: state.sort,
      tab: state.tab,
      eggsOnMap: state.eggsOnMap,
      regionsOnMap: state.regionsOnMap,
      eggSort: state.eggSort,
    };
    localStorage.setItem(PREFS_KEY, JSON.stringify(next));
  } catch {
    /* preferences just aren't remembered */
  }
});
