import { createHash } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { buildScenario } from '../test/populateGridScenarios';
import { populateGrid } from './populateGrid';

/**
 * Pins populateGrid's exact output over many reproducible random scenarios,
 * so refactors that should not change schedules can prove they don't.
 * If a change is meant to alter schedules, update the snapshot deliberately
 * (`npx vitest run -u`) and say so in the commit.
 */

const SCENARIO_COUNT = 300;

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
