/*
 * "Check for new ones": asks the local server (see scripts/vite-eggs-update.ts)
 * to run the research script, then polls until it finishes. Static hosting
 * has no server, so there the button simply doesn't appear.
 */
import { create } from 'zustand';
import { useUi } from '../state/ui';
import { t } from '../i18n';
import { loadEggs } from './data';

const API_URL = `${import.meta.env.BASE_URL}api/easter-eggs/update`;
const API_ENABLED = import.meta.env.VITE_ANNOTATIONS_API !== 'off';
const POLL_MS = 2500;

export interface UpdaterStatus {
  running: boolean;
  startedAt: number | null;
  finishedAt: number | null;
  ok: boolean | null;
  searches: number;
  pages: number;
  added: number;
  updated: number;
  error: string | null;
}

interface UpdaterState {
  /** null until probed; false on static hosting. */
  available: boolean | null;
  status: UpdaterStatus | null;
  starting: boolean;
}

export const useUpdater = create<UpdaterState>()(() => ({ available: null, status: null, starting: false }));

let pollTimer: number | undefined;

async function fetchStatus(): Promise<UpdaterStatus | null> {
  const res = await fetch(API_URL, { cache: 'no-store', headers: { Accept: 'application/json' } });
  if (!res.ok || !res.headers.get('content-type')?.includes('application/json')) return null;
  return (await res.json()) as UpdaterStatus;
}

function applyStatus(next: UpdaterStatus) {
  const previous = useUpdater.getState().status;
  useUpdater.setState({ available: true, status: next });
  if (previous?.running && !next.running) {
    loadEggs();
    useUi
      .getState()
      .showToast(next.ok ? t('eggs.checkDone', { added: next.added, updated: next.updated }) : t('eggs.checkFailed'));
  }
  window.clearTimeout(pollTimer);
  if (next.running) pollTimer = window.setTimeout(poll, POLL_MS);
}

async function poll() {
  try {
    const next = await fetchStatus();
    if (next) applyStatus(next);
    else pollTimer = window.setTimeout(poll, POLL_MS * 2);
  } catch {
    // Server restarting: keep trying while a run was in progress.
    if (useUpdater.getState().status?.running) pollTimer = window.setTimeout(poll, POLL_MS * 2);
  }
}

let probed = false;

export async function probeUpdater() {
  if (probed) return;
  probed = true;
  if (!API_ENABLED) {
    useUpdater.setState({ available: false });
    return;
  }
  try {
    const status = await fetchStatus();
    if (status) applyStatus(status);
    else useUpdater.setState({ available: false });
  } catch {
    useUpdater.setState({ available: false });
  }
}

export async function startUpdate() {
  if (useUpdater.getState().status?.running || useUpdater.getState().starting) return;
  useUpdater.setState({ starting: true });
  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      // A custom header keeps other websites from triggering a run.
      headers: { 'Content-Type': 'application/json', 'X-Leonida-Map': '1' },
      body: '{}',
    });
    const status = (await res.json()) as UpdaterStatus;
    applyStatus(status);
  } catch {
    useUi.getState().showToast(t('eggs.checkFailed'));
  } finally {
    useUpdater.setState({ starting: false });
  }
}
