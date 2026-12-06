import { describe, expect, it, vi } from 'vitest';
import { importWithReload, isChunkLoadError, RELOAD_RETRY_WINDOW_MS } from './lazyWithReload';

const chunkError = () => new TypeError('Failed to fetch dynamically imported module: https://x/assets/CreatePage-abc.js');
const FLAG = 'evalmatrix_chunk_reload';
const NOW = 1_000_000_000;

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    map,
  };
}

/** Resolves to 'waiting' if the promise is still pending shortly after. */
const stillPending = (promise: Promise<unknown>) =>
  Promise.race([promise.then(() => 'settled'), new Promise((r) => setTimeout(() => r('waiting'), 10))]);

describe('isChunkLoadError', () => {
  it('recognises browser chunk-load messages', () => {
    expect(isChunkLoadError(chunkError())).toBe(true);
    expect(isChunkLoadError(new TypeError('Importing a module script failed.'))).toBe(true);
    expect(isChunkLoadError(new TypeError('error loading dynamically imported module'))).toBe(true);
  });

  it('ignores other errors', () => {
    expect(isChunkLoadError(new Error('boom'))).toBe(false);
    expect(isChunkLoadError('Failed to fetch dynamically imported module')).toBe(false);
  });
});

describe('importWithReload', () => {
  it('returns the module without reloading', async () => {
    const reload = vi.fn();
    await expect(importWithReload(async () => 'module', { storage: memoryStorage(), reload })).resolves.toBe('module');
    expect(reload).not.toHaveBeenCalled();
  });

  it('keeps the reload time when a chunk loads fine, so another chunk cannot loop', async () => {
    const storage = memoryStorage();
    storage.setItem(FLAG, String(NOW));
    await importWithReload(async () => 'module', { storage, reload: vi.fn(), now: () => NOW + 1000 });
    expect(storage.getItem(FLAG)).toBe(String(NOW));
  });

  it('reloads on a chunk error, records when, and keeps waiting', async () => {
    const storage = memoryStorage();
    const reload = vi.fn();
    const pending = importWithReload(() => Promise.reject(chunkError()), { storage, reload, now: () => NOW });
    expect(await stillPending(pending)).toBe('waiting');
    expect(reload).toHaveBeenCalledTimes(1);
    expect(storage.getItem(FLAG)).toBe(String(NOW));
  });

  it('reports a chunk error soon after a reload instead of reloading again', async () => {
    const storage = memoryStorage();
    storage.setItem(FLAG, String(NOW));
    const reload = vi.fn();
    await expect(
      importWithReload(() => Promise.reject(chunkError()), { storage, reload, now: () => NOW + RELOAD_RETRY_WINDOW_MS - 1 })
    ).rejects.toThrow('Failed to fetch dynamically imported module');
    expect(reload).not.toHaveBeenCalled();
  });

  it('reloads again once the last reload is old (e.g. a later deploy)', async () => {
    const storage = memoryStorage();
    storage.setItem(FLAG, String(NOW));
    const reload = vi.fn();
    const later = NOW + RELOAD_RETRY_WINDOW_MS;
    const pending = importWithReload(() => Promise.reject(chunkError()), { storage, reload, now: () => later });
    expect(await stillPending(pending)).toBe('waiting');
    expect(reload).toHaveBeenCalledTimes(1);
    expect(storage.getItem(FLAG)).toBe(String(later));
  });

  it('treats the old "1" flag value as an old reload', async () => {
    const storage = memoryStorage();
    storage.setItem(FLAG, '1');
    const reload = vi.fn();
    void importWithReload(() => Promise.reject(chunkError()), { storage, reload, now: () => NOW });
    await Promise.resolve();
    await Promise.resolve();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('does not reload for ordinary errors', async () => {
    const reload = vi.fn();
    await expect(
      importWithReload(() => Promise.reject(new Error('boom')), { storage: memoryStorage(), reload })
    ).rejects.toThrow('boom');
    expect(reload).not.toHaveBeenCalled();
  });

  it('does not reload when sessionStorage is unavailable (no loop guard)', async () => {
    const throwing = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
    };
    const reload = vi.fn();
    await expect(importWithReload(() => Promise.reject(chunkError()), { storage: throwing, reload })).rejects.toThrow(
      'Failed to fetch dynamically imported module'
    );
    expect(reload).not.toHaveBeenCalled();
  });
});
