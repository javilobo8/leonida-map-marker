import { parseDocument } from './schema';
import { useAnnotations } from './store';
import type { AnnotationsDocument } from './types';

const API_URL = `${import.meta.env.BASE_URL}api/annotations`;
/** Static hosting (e.g. GitHub Pages) has no API: skip it and use the browser. */
const API_ENABLED = import.meta.env.VITE_ANNOTATIONS_API !== 'off';
const LOCAL_KEY = 'gta6map.annotations.v1';
const SAVE_DEBOUNCE_MS = 400;
const RETRY_DELAYS_MS = [2000, 5000, 10000, 30000];

function readLocal(): AnnotationsDocument | null {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    return raw ? parseDocument(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

function writeLocal(doc: AnnotationsDocument) {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(doc));
  } catch {
    /* storage full or blocked: the file copy is the source of truth anyway */
  }
}

function clearLocal() {
  try {
    localStorage.removeItem(LOCAL_KEY);
  } catch {
    /* nothing to clear */
  }
}

async function fetchFile(): Promise<AnnotationsDocument | null> {
  if (!API_ENABLED) return null;
  try {
    const res = await fetch(API_URL, { cache: 'no-store', headers: { Accept: 'application/json' } });
    // A static build without the API answers with index.html: not JSON.
    if (!res.ok || !res.headers.get('content-type')?.includes('application/json')) return null;
    return parseDocument(await res.json());
  } catch {
    return null;
  }
}

function currentDocument(): AnnotationsDocument {
  const { annotations, eggs, updatedAt } = useAnnotations.getState();
  return { version: 1, updatedAt, annotations, eggs };
}

let started = false;

/**
 * Loads annotations (file on disk via the dev-server API, falling back to
 * browser storage) and then saves after every user change.
 *
 * Safety rules: nothing is written before the initial load has finished, and
 * hydration itself never triggers a save, so a failed load can't wipe data.
 */
export async function startPersistence() {
  if (started) return;
  started = true;

  const [fileDoc, localDoc] = [await fetchFile(), readLocal()];
  const { hydrate } = useAnnotations.getState();

  if (fileDoc) {
    // Edits made while the file couldn't be written survive in the browser
    // copy; if it is newer, adopt it and write it back to the file.
    const localIsNewer = localDoc !== null && localDoc.updatedAt > fileDoc.updatedAt;
    const doc = localIsNewer ? localDoc : fileDoc;
    hydrate(doc.annotations, doc.eggs, 'file', doc.updatedAt, localIsNewer);
  } else {
    const doc = localDoc ?? { version: 1 as const, updatedAt: 0, annotations: [], eggs: {} };
    hydrate(doc.annotations, doc.eggs, 'browser', doc.updatedAt);
  }

  let timer: number | undefined;
  let retry = 0;
  let pending = false;

  const save = async () => {
    timer = undefined;
    const state = useAnnotations.getState();
    const doc = currentDocument();
    if (state.storage === 'browser') {
      writeLocal(doc);
      pending = false;
      state.setSaveState('saved');
      return;
    }
    state.setSaveState('saving');
    try {
      const res = await fetch(API_URL, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(doc),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      retry = 0;
      // The file is now the newest copy; drop a stale browser fallback.
      clearLocal();
      // Another change may have arrived while this request was in flight.
      if (useAnnotations.getState().updatedAt === doc.updatedAt) {
        pending = false;
        useAnnotations.getState().setSaveState('saved');
      }
    } catch {
      // Keep a browser copy while the file can't be written; it is newer
      // than the file, so the next load adopts it and writes it back.
      writeLocal(doc);
      useAnnotations.getState().setSaveState('error');
      const delay = RETRY_DELAYS_MS[Math.min(retry++, RETRY_DELAYS_MS.length - 1)];
      timer = window.setTimeout(save, delay);
    }
  };

  const schedule = () => {
    pending = true;
    useAnnotations.getState().setSaveState('saving');
    if (timer !== undefined) window.clearTimeout(timer);
    timer = window.setTimeout(save, SAVE_DEBOUNCE_MS);
  };

  // A dirty hydration (newer browser copy) needs writing back right away.
  if (useAnnotations.getState().revision > 0) schedule();

  useAnnotations.subscribe((state, prev) => {
    if (state.loaded && state.revision !== prev.revision) schedule();
  });

  // Flush a pending save when the tab is closed or hidden.
  const flush = () => {
    if (!pending) return;
    const doc = currentDocument();
    writeLocal(doc);
    if (useAnnotations.getState().storage === 'file') {
      navigator.sendBeacon(API_URL, new Blob([JSON.stringify(doc)], { type: 'application/json' }));
    }
  };
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flush();
  });
}
