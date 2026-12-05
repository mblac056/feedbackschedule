import { createHash } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Entrant, Judge, SessionBlock } from '../types';
import type { SessionSettings } from '../config/timeConfig';
import { SessionService } from '../services/SessionService';
import { populateGrid } from './populateGrid';

/**
 * Pins populateGrid's exact output over many reproducible random scenarios,
 * so refactors that should not change schedules can prove they don't.
 * If a change is meant to alter schedules, update the snapshot deliberately
 * (`npx vitest run -u`) and say so in the commit.
 */

const SCENARIO_COUNT = 300;

/** Small seeded PRNG (mulberry32) so scenarios are identical on every run. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CATEGORIES = ['SNG', 'MUS', 'PER'] as const;
const PREFERENCES = ['1xLong', '3x20', '3x10'] as const;
const LENGTHS = [
  { oneXLongLength: 40, threeX20Length: 20, threeX10Length: 10 },
  { oneXLongLength: 45, threeX20Length: 25, threeX10Length: 15 },
  { oneXLongLength: 30, threeX20Length: 15, threeX10Length: 10 },
  { oneXLongLength: 60, threeX20Length: 20, threeX10Length: 5 },
];

function buildScenario(seed: number) {
  const random = rng(seed);
  const pick = <T,>(items: readonly T[]): T => items[Math.floor(random() * items.length)];
  const int = (min: number, max: number) => min + Math.floor(random() * (max - min + 1));

  const judgeCount = int(3, 12);
  const judges: Judge[] = Array.from({ length: judgeCount }, (_, i) => {
    // Mostly balanced categories, sometimes skewed or missing.
    const roll = random();
    const category = roll < 0.75 ? CATEGORIES[i % 3] : roll < 0.95 ? pick(CATEGORIES) : undefined;
    return { id: `j${i}`, name: `Judge ${i}`, category, active: true };
  });

  const entrantCount = int(0, 24);
  const entrants: Entrant[] = Array.from({ length: entrantCount }, (_, i) => ({
    id: `e${i}`,
    name: `Group ${i}`,
    groupsToAvoid: [],
    preference: pick(PREFERENCES),
    judgePreference1: random() < 0.7 ? pick(judges).id : '',
    judgePreference2: random() < 0.5 ? pick(judges).id : '',
    judgePreference3: random() < 0.4 ? pick(judges).id : '',
    includeInSchedule: random() < 0.95,
  }));
  entrants.forEach((entrant) => {
    if (random() < 0.3 && entrants.length > 1) {
      const other = pick(entrants);
      if (other.id !== entrant.id) entrant.groupsToAvoid.push(other.id);
    }
  });

  const blocks: SessionBlock[] = SessionService.generateSessionBlocks(entrants).map((block) =>
    // Some blocks start scheduled, as when re-populating an edited grid.
    random() < 0.1
      ? { ...block, isScheduled: true, judgeId: pick(judges).id, startRowIndex: int(0, 30) }
      : block
  );

  const settings: SessionSettings = {
    startTime: '09:00',
    moving: 'groups',
    timeFormat: '24h',
    ...pick(LENGTHS),
  };

  return { judges, entrants, blocks, settings };
}

function describeResult(result: ReturnType<typeof populateGrid>): string {
  const judges = result.judges.map((j) => j.id).join(',');
  const blocks = result.blocks
    .map((b) => `${b.id}:${b.isScheduled ? `${b.judgeId}@${b.startRowIndex}` : '-'}`)
    .join(',');
  return `${judges}|${blocks}`;
}

describe('populateGrid characterization', () => {
  beforeAll(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterAll(() => {
    vi.restoreAllMocks();
  });

  it(`produces the pinned schedule for ${SCENARIO_COUNT} random scenarios`, () => {
    const digests: string[] = [];
    let scheduled = 0;
    for (let seed = 1; seed <= SCENARIO_COUNT; seed++) {
      const { judges, entrants, blocks, settings } = buildScenario(seed);
      const result = populateGrid(blocks, judges, entrants, settings);
      scheduled += result.blocks.filter((b) => b.isScheduled).length;
      const text = describeResult(result);
      digests.push(`${seed}:${createHash('sha1').update(text).digest('hex').slice(0, 12)}`);
    }

    // Guards against a generator that silently stops exercising the scheduler.
    expect(scheduled).toBeGreaterThan(SCENARIO_COUNT * 10);
    expect(digests).toMatchSnapshot();
  });
});
