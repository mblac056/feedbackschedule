import { lazy, type ComponentType } from 'react';

/**
 * After a deploy, a tab still running the old build asks for chunk files
 * that no longer exist. Reload to pick up the new build; if a chunk still
 * fails soon after that reload, let the error through (to the ErrorBoundary,
 * or to the caller) instead of reloading again.
 *
 * The flag holds the time of the last reload. It is not cleared when some
 * other chunk loads fine, since that would let a chunk that keeps failing
 * reload the page on every attempt.
 */
const RELOAD_FLAG_KEY = 'evalmatrix_chunk_reload';
/** A chunk failure this soon after a guard reload is reported, not retried. */
export const RELOAD_RETRY_WINDOW_MS = 60_000;

const CHUNK_ERROR_PATTERN =
  /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Unable to preload CSS/i;

export function isChunkLoadError(error: unknown): boolean {
  return error instanceof Error && CHUNK_ERROR_PATTERN.test(error.message);
}

type ReloadDeps = {
  storage: Pick<Storage, 'getItem' | 'setItem'>;
  reload: () => void;
  now?: () => number;
};

const browserDeps = (): ReloadDeps => ({
  storage: window.sessionStorage,
  reload: () => window.location.reload(),
});

export async function importWithReload<T>(load: () => Promise<T>, deps: ReloadDeps = browserDeps()): Promise<T> {
  try {
    return await load();
  } catch (error) {
    if (!isChunkLoadError(error)) throw error;
    const now = (deps.now ?? Date.now)();
    const lastReload = Number(safely(() => deps.storage.getItem(RELOAD_FLAG_KEY)) ?? NaN);
    if (now - lastReload < RELOAD_RETRY_WINDOW_MS) throw error;
    // Without a saved flag we could not stop a reload loop, so don't start one.
    const flagSaved = safely(() => {
      deps.storage.setItem(RELOAD_FLAG_KEY, String(now));
      return true;
    });
    if (!flagSaved) throw error;
    deps.reload();
    // Keep Suspense waiting while the page reloads.
    return new Promise<T>(() => {});
  }
}

export function lazyWithReload<T extends ComponentType>(load: () => Promise<{ default: T }>) {
  return lazy(() => importWithReload(load));
}

/** sessionStorage can throw (privacy modes); null means the call failed. */
function safely<T>(fn: () => T): T | null {
  try {
    return fn();
  } catch {
    return null;
  }
}
