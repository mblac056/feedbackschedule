import type { Config } from '@netlify/functions';
import { getStore } from '@netlify/blobs';
import {
  deleteStaleRateLimitBlobs,
  rateLimitBucket,
  RATE_LIMIT_STORE,
  SCHEDULES_STORE,
} from '../../src/utils/rateLimitBlobs';

/**
 * Sweeps rate-limit counters from past windows so they don't pile up.
 * Runs on a schedule (production deploys only) to keep this work off the
 * request path.
 */
export default async () => {
  const bucket = rateLimitBucket();
  const stores = [
    RATE_LIMIT_STORE,
    // Legacy: counters used to share the schedules store. Remove this entry
    // once a sweep has run in production; it only ever matches `_rl:` keys.
    SCHEDULES_STORE,
  ];

  const results = await Promise.allSettled(
    stores.map((name) => deleteStaleRateLimitBlobs(getStore(name), bucket))
  );

  results.forEach((result, index) => {
    if (result.status === 'fulfilled') {
      console.log(`Rate limit cleanup: deleted ${result.value} stale counters from ${stores[index]}`);
    } else {
      console.error(`Rate limit cleanup failed for ${stores[index]}`, result.reason);
    }
  });
};

export const config: Config = {
  schedule: '@hourly',
};
