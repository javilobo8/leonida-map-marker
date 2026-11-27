import { create } from 'zustand';
import type { Annotation, EggProgress } from './types';

export type StorageKind = 'file' | 'browser';
export type SaveState = 'idle' | 'saving' | 'saved' | 'error';

interface AnnotationsState {
  annotations: Annotation[];
  /** False until the initial load finished. Nothing is ever saved before. */
  loaded: boolean;
  storage: StorageKind;
  saveState: SaveState;
  /**
   * Bumped by user mutations only (never by hydration), so persistence saves
   * exactly when the user changed something.
   */
  revision: number;
  updatedAt: number;
  /** Easter eggs the user marked as found, by egg id. Saved with the annotations. */
  eggs: Record<string, EggProgress>;

  hydrate: (
    annotations: Annotation[],
    eggs: Record<string, EggProgress>,
    storage: StorageKind,
    updatedAt: number,
    dirty?: boolean,
  ) => void;
  setSaveState: (state: SaveState) => void;
  add: (annotation: Annotation) => void;
  update: (id: string, patch: Partial<Omit<Annotation, 'id' | 'createdAt'>>) => void;
  toggleCompleted: (id: string) => void;
  remove: (id: string) => { annotation: Annotation; index: number } | null;
  restore: (annotation: Annotation, index: number) => void;
  importMany: (incoming: Annotation[], eggs?: Record<string, EggProgress>) => { added: number; updated: number };
  setEggFound: (id: string, found: boolean) => void;
}

export const useAnnotations = create<AnnotationsState>()((set, get) => {
  /** Applies a user mutation: new list, bumped revision and timestamp. */
  const commit = (annotations: Annotation[]) =>
    set((s) => ({ annotations, revision: s.revision + 1, updatedAt: Date.now() }));

  return {
    annotations: [],
    loaded: false,
    storage: 'browser',
    saveState: 'idle',
    revision: 0,
    updatedAt: 0,
    eggs: {},

    hydrate: (annotations, eggs, storage, updatedAt, dirty = false) =>
      set((s) => ({
        annotations,
        eggs,
        storage,
        updatedAt,
        loaded: true,
        revision: dirty ? s.revision + 1 : s.revision,
      })),

    setSaveState: (saveState) => set({ saveState }),

    add: (annotation) => commit([annotation, ...get().annotations]),

    update: (id, patch) => {
      const now = Date.now();
      commit(
        get().annotations.map((a) => {
          if (a.id !== id) return a;
          const next = { ...a, ...patch, updatedAt: now };
          if (patch.completed !== undefined && patch.completed !== a.completed) {
            next.completedAt = patch.completed ? now : null;
          }
          return next;
        }),
      );
    },

    toggleCompleted: (id) => {
      const target = get().annotations.find((a) => a.id === id);
      if (target) get().update(id, { completed: !target.completed });
    },

    remove: (id) => {
      const list = get().annotations;
      const index = list.findIndex((a) => a.id === id);
      if (index === -1) return null;
      const annotation = list[index];
      commit(list.filter((a) => a.id !== id));
      return { annotation, index };
    },

    restore: (annotation, index) => {
      const list = get().annotations.filter((a) => a.id !== annotation.id);
      list.splice(Math.min(index, list.length), 0, annotation);
      commit(list);
    },

    importMany: (incoming, eggs) => {
      const byId = new Map(get().annotations.map((a) => [a.id, a]));
      let added = 0;
      let updated = 0;
      for (const a of incoming) {
        if (byId.has(a.id)) updated++;
        else added++;
        byId.set(a.id, a);
      }
      if (eggs) set({ eggs: { ...get().eggs, ...eggs } });
      commit([...byId.values()]);
      return { added, updated };
    },

    setEggFound: (id, found) => {
      const current = get().eggs;
      if (Boolean(current[id]) === found) return;
      const eggs = { ...current };
      if (found) eggs[id] = { foundAt: Date.now() };
      else delete eggs[id];
      set((s) => ({ eggs, revision: s.revision + 1, updatedAt: Date.now() }));
    },
  };
});
