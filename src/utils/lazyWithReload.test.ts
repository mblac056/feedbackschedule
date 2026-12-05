import { describe, expect, it, vi } from 'vitest';
import { importWithReload, isChunkLoadError } from './lazyWithReload';

const chunkError = () => new TypeError('Failed to fetch dynamically imported module: https://x/assets/CreatePage-abc.js');

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
    map,
  };
}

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
  it('returns the module and clears the reload flag', async () => {
    const storage = memoryStorage();
    storage.setItem('evalmatrix_chunk_reload', '1');
    const reload = vi.fn();
    await expect(importWithReload(async () => 'module', { storage, reload })).resolves.toBe('module');
    expect(storage.map.size).toBe(0);
    expect(reload).not.toHaveBeenCalled();
  });

  it('reloads once on a chunk error and keeps waiting', async () => {
    const storage = memoryStorage();
    const reload = vi.fn();
    const pending = importWithReload(() => Promise.reject(chunkError()), { storage, reload });
    const settled = await Promise.race([pending.then(() => 'settled'), new Promise((r) => setTimeout(() => r('waiting'), 10))]);
    expect(settled).toBe('waiting');
    expect(reload).toHaveBeenCalledTimes(1);
    expect(storage.getItem('evalmatrix_chunk_reload')).toBe('1');
  });

  it('gives up after one reload so the ErrorBoundary can show', async () => {
    const storage = memoryStorage();
    storage.setItem('evalmatrix_chunk_reload', '1');
    const reload = vi.fn();
    await expect(importWithReload(() => Promise.reject(chunkError()), { storage, reload })).rejects.toThrow(
      'Failed to fetch dynamically imported module'
    );
    expect(reload).not.toHaveBeenCalled();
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
      removeItem: () => {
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
