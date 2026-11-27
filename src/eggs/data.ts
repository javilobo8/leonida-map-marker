import { create } from 'zustand';
import { emptyEggsDocument, parseEggsDocument } from './schema';
import type { EasterEggsDocument } from './types';

/** Static file written by `npm run eggs:update`; works locally and on GitHub Pages. */
const DATA_URL = `${import.meta.env.BASE_URL}easter-eggs.json`;

export type EggDataStatus = 'loading' | 'ready' | 'error';

interface EggDataState {
  doc: EasterEggsDocument;
  status: EggDataStatus;
  load: () => Promise<void>;
}

export const useEggData = create<EggDataState>()((set, get) => ({
  doc: emptyEggsDocument(),
  status: 'loading',
  load: async () => {
    try {
      const res = await fetch(DATA_URL, { cache: 'no-cache', headers: { Accept: 'application/json' } });
      // No dataset yet (first run pending): an empty list, not an error.
      if (res.status === 404) {
        set({ doc: emptyEggsDocument(), status: 'ready' });
        return;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const doc = parseEggsDocument(await res.json());
      if (!doc) throw new Error('format');
      // Same version as on screen: keep the current objects (no re-render).
      if (doc.updatedAt === get().doc.updatedAt && get().status === 'ready') return;
      set({ doc, status: 'ready' });
    } catch {
      // Keep whatever was loaded before; only the first load can end in error.
      set({ status: get().doc.eggs.length > 0 ? 'ready' : 'error' });
    }
  },
}));

export function loadEggs() {
  void useEggData.getState().load();
}

// An update run from the terminal rewrites the file: pick it up when the
// user comes back to the tab (a small, revalidated request).
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && useEggData.getState().status !== 'loading') loadEggs();
  });
}
