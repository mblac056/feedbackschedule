import { lazy, type ComponentType } from 'react';

/**
 * After a deploy, a tab still running the old build asks for chunk files
 * that no longer exist. Reload once to pick up the new build; if the chunk
 * still fails, let the error reach the ErrorBoundary.
 */
const RELOAD_FLAG_KEY = 'evalmatrix_chunk_reload';

const CHUNK_ERROR_PATTERN =
  /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Unable to preload CSS/i;

export function isChunkLoadError(error: unknown): boolean {
  return error instanceof Error && CHUNK_ERROR_PATTERN.test(error.message);
}

type ReloadDeps = {
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
  reload: () => void;
};

const browserDeps = (): ReloadDeps => ({
  storage: window.sessionStorage,
  reload: () => window.location.reload(),
});

export async function importWithReload<T>(load: () => Promise<T>, deps: ReloadDeps = browserDeps()): Promise<T> {
  try {
    const module = await load();
    safely(() => deps.storage.removeItem(RELOAD_FLAG_KEY));
    return module;
  } catch (error) {
    const alreadyReloaded = safely(() => deps.storage.getItem(RELOAD_FLAG_KEY)) !== null;
    if (!isChunkLoadError(error) || alreadyReloaded) throw error;
    // Without a saved flag we could not stop a reload loop, so don't start one.
    const flagSaved = safely(() => {
      deps.storage.setItem(RELOAD_FLAG_KEY, '1');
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
