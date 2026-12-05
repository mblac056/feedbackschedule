export const RATE_LIMIT_KEY_PREFIX = '_rl:';
/** Rate-limit counters live in their own store, apart from published schedules. */
export const RATE_LIMIT_STORE = 'rate-limits';
export const SCHEDULES_STORE = 'published-schedules';
/** Each counter covers one fixed window of this length. */
export const RATE_WINDOW_MS = 60_000;
/** Keep concurrent blob deletes bounded when a sweep finds many stale keys. */
const DELETE_BATCH_SIZE = 50;

type BlobStore = {
  list: (options: { prefix: string }) => Promise<{ blobs: { key: string }[] }>;
  delete: (key: string) => Promise<unknown>;
};

export function rateLimitBucket(nowMs: number = Date.now()): number {
  return Math.floor(nowMs / RATE_WINDOW_MS);
}

export function parseRateLimitBucket(key: string): number | null {
  const parts = key.split(':');
  if (parts.length !== 4 || parts[0] !== '_rl') return null;
  const bucket = Number(parts[3]);
  return Number.isInteger(bucket) ? bucket : null;
}

export function staleRateLimitKeys(keys: string[], currentBucket: number): string[] {
  return keys.filter((key) => {
    const bucket = parseRateLimitBucket(key);
    return bucket !== null && bucket < currentBucket;
  });
}

/** Deletes counters from windows before `currentBucket`; returns how many were deleted. */
export async function deleteStaleRateLimitBlobs(
  store: BlobStore,
  currentBucket: number
): Promise<number> {
  const { blobs } = await store.list({ prefix: RATE_LIMIT_KEY_PREFIX });
  const stale = staleRateLimitKeys(blobs.map((blob) => blob.key), currentBucket);
  for (let i = 0; i < stale.length; i += DELETE_BATCH_SIZE) {
    await Promise.all(stale.slice(i, i + DELETE_BATCH_SIZE).map((key) => store.delete(key)));
  }
  return stale.length;
}
