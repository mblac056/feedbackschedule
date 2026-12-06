import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** In-memory blob stores by name. */
const stores = new Map<string, Map<string, string>>();
const storeNamed = (name: string) => {
  if (!stores.has(name)) stores.set(name, new Map());
  return stores.get(name)!;
};
const blobs = storeNamed('published-schedules');
const rateLimitBlobs = storeNamed('rate-limits');
const listCalls: string[] = [];

vi.mock('@netlify/blobs', () => ({
  getStore: (name: string) => {
    const store = storeNamed(name);
    return {
      get: async (key: string) => {
        const raw = store.get(key);
        return raw === undefined ? null : JSON.parse(raw);
      },
      set: async (key: string, value: string, opts?: { onlyIfNew?: boolean }) => {
        if (opts?.onlyIfNew && store.has(key)) return { modified: false };
        store.set(key, value);
        return { modified: true };
      },
      setJSON: async (key: string, value: unknown) => {
        store.set(key, JSON.stringify(value));
      },
      delete: async (key: string) => {
        store.delete(key);
      },
      list: async () => {
        listCalls.push(name);
        return { blobs: [] };
      },
    };
  },
}));

const purgeCache = vi.fn<(options: { tags: string[] }) => Promise<void>>(async () => {});
vi.mock('@netlify/functions', () => ({ purgeCache }));

const { default: handler } = await import('../../netlify/functions/schedules');

const DAY = 24 * 60 * 60 * 1000;
const CODE = 'ABC234';
const OWNER = 'a'.repeat(48);
const STRANGER = 'b'.repeat(48);

const emptyPayload = {
  version: 1,
  exportName: 'Fall Contest',
  settings: { startTime: '09:00', oneXLongLength: 6, threeX20Length: 2, threeX10Length: 1, moving: 'judges' },
  judges: [],
  entrants: [],
  sessions: [],
  slugs: {},
  slugIndex: {},
};

function call(method: string, body?: unknown, ip = `ip-${Math.random()}`) {
  return handler(
    new Request(`https://feedbackschedule.com/api/schedules/${CODE}`, {
      method,
      headers: { 'Content-Type': 'application/json', 'x-nf-client-connection-ip': ip },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  );
}

const publish = (editToken: string) => call('PUT', { editToken, payload: emptyPayload });
const status = (editToken: string) => call('POST', { editToken });

describe('schedules function', () => {
  beforeEach(() => {
    stores.forEach((store) => store.clear());
    listCalls.length = 0;
    purgeCache.mockReset();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
  });
  afterEach(() => vi.useRealTimers());

  it('accepts an empty schedule and returns a 90-day expiry', async () => {
    const res = await publish(OWNER);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.expiresAt).toBe('2026-04-01T00:00:00.000Z');
  });

  it('keeps the schedule live at day 89 and expires it after day 90', async () => {
    await publish(OWNER);
    vi.setSystemTime(Date.now() + 89 * DAY);
    expect((await call('GET')).status).toBe(200);
    vi.setSystemTime(Date.now() + 2 * DAY);
    expect((await call('GET')).status).toBe(404);
  });

  it('extends expiry on republish', async () => {
    await publish(OWNER);
    vi.setSystemTime(Date.now() + 60 * DAY);
    await publish(OWNER);
    vi.setSystemTime(Date.now() + 60 * DAY);
    expect((await call('GET')).status).toBe(200);
  });

  it('reports status to the owner only', async () => {
    await publish(OWNER);
    const ok = await status(OWNER);
    expect(ok.status).toBe(200);
    expect(await ok.json()).toMatchObject({ expiresAt: '2026-04-01T00:00:00.000Z', sessionCount: 0 });
    expect((await status(STRANGER)).status).toBe(403);
  });

  it('status check does not extend expiry', async () => {
    await publish(OWNER);
    vi.setSystemTime(Date.now() + 80 * DAY);
    await status(OWNER);
    vi.setSystemTime(Date.now() + 11 * DAY);
    expect((await call('GET')).status).toBe(404);
  });

  it('blocks takeover of an expired code inside the reclaim window', async () => {
    await publish(OWNER);
    vi.setSystemTime(Date.now() + 100 * DAY);
    expect((await call('GET')).status).toBe(404);
    expect(JSON.parse(blobs.get(CODE)!).payload).toBeNull();
    expect((await publish(STRANGER)).status).toBe(403);
    const ownerStatus = await status(OWNER);
    expect(ownerStatus.status).toBe(404);
    expect(await ownerStatus.json()).toMatchObject({ expired: true });
    expect(await (await status(STRANGER)).json()).not.toHaveProperty('expired');
  });

  it('blocks takeover even if nobody viewed the expired code', async () => {
    await publish(OWNER);
    vi.setSystemTime(Date.now() + 100 * DAY);
    expect((await publish(STRANGER)).status).toBe(403);
  });

  it('lets the owner restore an expired code with a fresh 90 days', async () => {
    await publish(OWNER);
    vi.setSystemTime(Date.now() + 100 * DAY);
    await call('GET');
    expect((await publish(OWNER)).status).toBe(200);
    expect((await call('GET')).status).toBe(200);
    expect((await status(OWNER)).status).toBe(200);
  });

  it('frees the code after the reclaim window', async () => {
    await publish(OWNER);
    vi.setSystemTime(Date.now() + (90 + 366) * DAY);
    expect((await publish(STRANGER)).status).toBe(200);
    expect((await status(STRANGER)).status).toBe(200);
    expect((await status(OWNER)).status).toBe(403);
  });

  it('treats legacy records without expiresAt as expiring 90 days after updatedAt', async () => {
    blobs.set(
      CODE,
      JSON.stringify({ payload: emptyPayload, editTokenHash: 'x', updatedAt: '2026-01-01T00:00:00Z', expiresAt: '' })
    );
    vi.setSystemTime(Date.now() + 30 * DAY);
    expect((await call('GET')).status).toBe(200);
  });

  it('returns 404 for status on an unknown code', async () => {
    expect((await status(OWNER)).status).toBe(404);
  });

  describe('CDN caching', () => {
    it('lets the CDN cache a live schedule under its code tag', async () => {
      await publish(OWNER);
      const res = await call('GET');
      expect(res.status).toBe(200);
      expect(res.headers.get('Cache-Control')).toBe('public, max-age=0, must-revalidate');
      expect(res.headers.get('Netlify-CDN-Cache-Control')).toBe(
        'public, s-maxage=60, stale-while-revalidate=300, durable'
      );
      expect(res.headers.get('Netlify-Cache-Tag')).toBe(`schedule-${CODE}`);
      expect(res.headers.get('Netlify-Vary')).toBe('header=Origin');
      expect(res.headers.get('Pragma')).toBeNull();
    });

    it('never caches misses, so a code published later is visible at once', async () => {
      const res = await call('GET');
      expect(res.status).toBe(404);
      expect(res.headers.get('Cache-Control')).toBe('no-store');
      expect(res.headers.get('Netlify-CDN-Cache-Control')).toBeNull();
    });

    it('never caches status checks or publishes', async () => {
      const put = await publish(OWNER);
      const post = await status(OWNER);
      for (const res of [put, post]) {
        expect(res.headers.get('Cache-Control')).toBe('no-store');
        expect(res.headers.get('Netlify-CDN-Cache-Control')).toBeNull();
      }
    });

    it('purges the code tag on publish and republish', async () => {
      await publish(OWNER);
      await publish(OWNER);
      expect(purgeCache).toHaveBeenCalledTimes(2);
      expect(purgeCache).toHaveBeenCalledWith({ tags: [`schedule-${CODE}`] });
    });

    it('does not purge when the publish is rejected', async () => {
      await publish(OWNER);
      purgeCache.mockClear();
      expect((await publish(STRANGER)).status).toBe(403);
      expect(purgeCache).not.toHaveBeenCalled();
    });

    it('still publishes when the purge fails', async () => {
      purgeCache.mockRejectedValueOnce(new Error('no token'));
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      expect((await publish(OWNER)).status).toBe(200);
      expect(errorSpy).toHaveBeenCalledWith('CDN cache purge failed', expect.anything());
      errorSpy.mockRestore();
    });
  });

  describe('GET rate limit', () => {
    const SHARED_IP = '203.0.113.7';

    it('does not limit viewers of a live schedule behind one IP', async () => {
      await publish(OWNER);
      for (let i = 0; i < 100; i++) {
        expect((await call('GET', undefined, SHARED_IP)).status).toBe(200);
      }
      expect([...rateLimitBlobs.keys()].some((key) => key.startsWith('_rl:GET'))).toBe(false);
    });

    it('limits repeated misses from one IP', async () => {
      for (let i = 0; i < 60; i++) {
        expect((await call('GET', undefined, SHARED_IP)).status).toBe(404);
      }
      const limited = await call('GET', undefined, SHARED_IP);
      expect(limited.status).toBe(429);
      expect(limited.headers.get('Retry-After')).toBe('60');
    });

    it('keeps counters out of the schedules store', async () => {
      await call('GET', undefined, SHARED_IP);
      await publish(OWNER);
      expect([...rateLimitBlobs.keys()].every((key) => key.startsWith('_rl:'))).toBe(true);
      expect(rateLimitBlobs.size).toBe(2);
      expect([...blobs.keys()]).toEqual([CODE]);
    });

    it('does no cleanup listing on the request path', async () => {
      await call('GET');
      await publish(OWNER);
      await status(OWNER);
      expect(listCalls).toEqual([]);
    });
  });
});
