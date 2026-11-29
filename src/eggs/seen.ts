import { create } from 'zustand';
import { useEggData } from './data';

/*
 * "New since your last visit". Remembers which version of the list this
 * browser last had on screen; eggs added after it are new. Reloading within
 * VISIT_GAP_MS counts as the same visit, so the badges don't vanish on a
 * refresh. A first visit has nothing to compare with: nothing is new.
 */
const KEY = 'gta6map.eggsSeen.v1';
const VISIT_GAP_MS = 30 * 60 * 1000;

interface Stored {
  /** `updatedAt` of the list last on screen. */
  seen: number;
  /** The baseline of the visit that wrote it. */
  prev: number | null;
  at: number;
}

function read(): Stored | null {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Stored> | null;
    if (!raw || typeof raw.seen !== 'number' || typeof raw.at !== 'number') return null;
    return { seen: raw.seen, prev: typeof raw.prev === 'number' ? raw.prev : null, at: raw.at };
  } catch {
    return null;
  }
}

function write(value: Stored) {
  try {
    localStorage.setItem(KEY, JSON.stringify(value));
  } catch {
    /* nothing is remembered: every visit is a first one */
  }
}

const stored = typeof window !== 'undefined' ? read() : null;
const startedAt = Date.now();
const baseline = !stored ? null : startedAt - stored.at < VISIT_GAP_MS ? stored.prev : stored.seen;

interface SeenState {
  /** Eggs added after this are new; null when there is nothing to compare with. */
  newSince: number | null;
  markAllSeen: () => void;
}

export const useEggsSeen = create<SeenState>()((set) => ({
  newSince: baseline,
  markAllSeen: () => {
    const seen = useEggData.getState().doc.updatedAt;
    write({ seen, prev: seen, at: Date.now() });
    set({ newSince: seen });
  },
}));

// Remember the version on screen, keeping this visit's baseline.
useEggData.subscribe((state) => {
  if (state.status !== 'ready' || !state.doc.updatedAt) return;
  write({ seen: state.doc.updatedAt, prev: useEggsSeen.getState().newSince, at: Date.now() });
});
