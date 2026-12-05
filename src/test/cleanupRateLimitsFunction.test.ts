import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const stores = new Map<string, Map<string, string>>();
const storeNamed = (name: string) => {
  if (!stores.has(name)) stores.set(name, new Map());
  return stores.get(name)!;
};
let failingStore: string | null = null;

vi.mock('@netlify/blobs', () => ({
  getStore: (name: string) => {
    const store = storeNamed(name);
    return {
      list: async ({ prefix }: { prefix: string }) => {
        if (name === failingStore) throw new Error('list failed');
        return { blobs: [...store.keys()].filter((key) => key.startsWith(prefix)).map((key) => ({ key })) };
      },
      delete: async (key: string) => {
        store.delete(key);
      },
    };
  },
}));

const { default: cleanup, config } = await import('../../netlify/functions/cleanup-rate-limits');

// 2026-01-01T00:00:00Z in one-minute buckets.
const NOW_BUCKET = Math.floor(Date.parse('2026-01-01T00:00:00Z') / 60_000);
const counter = (kind: string, bucket: number) => `_rl:${kind}:abc123def4567890:${bucket}`;

describe('cleanup-rate-limits scheduled function', () => {
  beforeEach(() => {
    stores.clear();
    failingStore = null;
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('runs hourly', () => {
    expect(config.schedule).toBe('@hourly');
  });

  it('deletes past-window counters and keeps the current window', async () => {
    const rateLimits = storeNamed('rate-limits');
    rateLimits.set(counter('GET', NOW_BUCKET), '{"n":1}');
    rateLimits.set(counter('GET', NOW_BUCKET - 1), '{"n":1}');
    rateLimits.set(counter('PUT', NOW_BUCKET - 90), '{"n":1}');

    await cleanup();

    expect([...rateLimits.keys()]).toEqual([counter('GET', NOW_BUCKET)]);
  });

  it('sweeps legacy counters from the schedules store without touching schedules', async () => {
    const schedules = storeNamed('published-schedules');
    schedules.set('ABC234', '{}');
    schedules.set(counter('GET', NOW_BUCKET - 5), '{"n":1}');

    await cleanup();

    expect([...schedules.keys()]).toEqual(['ABC234']);
  });

  it('still sweeps one store when the other fails', async () => {
    failingStore = 'published-schedules';
    const rateLimits = storeNamed('rate-limits');
    rateLimits.set(counter('GET', NOW_BUCKET - 1), '{"n":1}');

    await expect(cleanup()).resolves.toBeUndefined();

    expect(rateLimits.size).toBe(0);
    expect(console.error).toHaveBeenCalledWith(
      'Rate limit cleanup failed for published-schedules',
      expect.any(Error)
    );
  });
});
