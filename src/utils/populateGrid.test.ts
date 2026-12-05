import { describe, expect, it } from 'vitest';
import type { Entrant, Judge, SessionBlock } from '../types';
import type { SessionSettings } from '../config/timeConfig';
import { getPopulateBlockedReason, populateGrid } from './populateGrid';

const settings: SessionSettings = {
  startTime: '09:00',
  oneXLongLength: 40,
  threeX20Length: 20,
  threeX10Length: 10,
  moving: 'groups',
  exportName: '',
  codePrefix: '',
  timeFormat: '24h',
};

const judges: Judge[] = [
  { id: 'j1', name: 'Mus Judge', category: 'MUS' },
  { id: 'j2', name: 'Sng Judge', category: 'SNG' },
  { id: 'j3', name: 'Per Judge', category: 'PER' },
] as Judge[];

const entrant = (id: string): Entrant => ({ id, name: `Group ${id}` }) as Entrant;

const threeX20Blocks = (entrantId: string): SessionBlock[] =>
  [0, 1, 2].map(i => ({
    id: `${entrantId}-3x20-${i}`,
    entrantId,
    entrantName: `Group ${entrantId}`,
    type: '3x20',
    sessionIndex: i,
    isScheduled: false,
  })) as SessionBlock[];

const oneXLongBlock = (entrantId: string): SessionBlock =>
  ({
    id: `${entrantId}-1xlong`,
    entrantId,
    entrantName: `Group ${entrantId}`,
    type: '1xLong',
    isScheduled: false,
  }) as SessionBlock;

describe('populateGrid', () => {
  it('schedules every 3x20 block with a full pod of judges', () => {
    const blocks = threeX20Blocks('e1');
    const result = populateGrid(blocks, judges, [entrant('e1')], settings);
    expect(result.blocks.every(b => b.isScheduled && b.judgeId)).toBe(true);
    expect(new Set(result.blocks.map(b => b.judgeId)).size).toBe(3);
  });

  it('does not throw with fewer than 3 judges and leaves 3x20 blocks unscheduled', () => {
    const blocks = threeX20Blocks('e1');
    const result = populateGrid(blocks, judges.slice(0, 2), [entrant('e1')], settings);
    expect(result.blocks).toHaveLength(3);
    expect(result.blocks.every(b => !b.isScheduled && b.judgeId === undefined)).toBe(true);
    expect(result.judges.map(j => j.id).sort()).toEqual(['j1', 'j2']);
  });

  it('still places 1xLong sessions when there are too few judges for pods', () => {
    const blocks = [...threeX20Blocks('e1'), oneXLongBlock('e2')];
    const result = populateGrid(blocks, judges.slice(0, 2), [entrant('e1'), entrant('e2')], settings);
    const long = result.blocks.find(b => b.type === '1xLong')!;
    expect(long.isScheduled).toBe(true);
    expect(['j1', 'j2']).toContain(long.judgeId);
    expect(result.blocks.filter(b => b.type === '3x20').every(b => !b.isScheduled)).toBe(true);
  });

  it('trims a two-group pod\'s trailing bye so a 1xLong can start right after', () => {
    // Two 3x20 groups share a three-slot pod with a bye. With 20-minute rounds
    // (4 rows) the first pod judge's last round is the bye, so their real
    // sessions end at row 8 and the 1xLong (8 rows) can start there.
    const blocks = [...threeX20Blocks('e1'), ...threeX20Blocks('e2'), oneXLongBlock('e3')];
    const result = populateGrid(blocks, judges, [entrant('e1'), entrant('e2'), entrant('e3')], settings);

    const long = result.blocks.find(b => b.type === '1xLong')!;
    expect(long.isScheduled).toBe(true);
    expect(long.startRowIndex).toBe(8);
    const sameJudge = result.blocks.filter(b => b.judgeId === long.judgeId && b.type === '3x20');
    expect(Math.max(...sameJudge.map(b => b.startRowIndex! + 4))).toBe(8);
    expect(result.blocks.every(b => b.isScheduled)).toBe(true);
  });

  it('does not throw with no judges', () => {
    const blocks = [...threeX20Blocks('e1'), oneXLongBlock('e2')];
    const result = populateGrid(blocks, [], [entrant('e1'), entrant('e2')], settings);
    expect(result.blocks.every(b => !b.isScheduled)).toBe(true);
  });
});

describe('populateGrid 1xLong preferences', () => {
  // Three judges, 40-minute 1xLongs (8 rows). Judge numbers follow MUS / SNG /
  // PER, so j1, j2 and j3 own the 1st, 2nd and 3rd 1xLong slots at row 0 and a
  // fourth 1xLong queues on j1 at row 8.
  const longGroup = (id: string, extra: Partial<Entrant> = {}): Entrant => ({
    id,
    name: `Group ${id}`,
    groupsToAvoid: [],
    preference: '1xLong',
    judgePreference1: '',
    judgePreference2: '',
    judgePreference3: '',
    includeInSchedule: true,
    ...extra,
  });
  const placement = (result: ReturnType<typeof populateGrid>, entrantId: string) => {
    const block = result.blocks.find(b => b.entrantId === entrantId)!;
    return `${block.judgeId}@${block.startRowIndex}`;
  };
  const run = (groups: Entrant[]) =>
    populateGrid(groups.map(g => oneXLongBlock(g.id)), judges, groups, settings);

  it('moves a 1xLong to a free 1st-choice judge', () => {
    const result = run([longGroup('a', { judgePreference1: 'j3' })]);
    expect(placement(result, 'a')).toBe('j3@0');
  });

  it('leaves a group with its 1st choice where it is', () => {
    const result = run([longGroup('a', { judgePreference1: 'j1' })]);
    expect(placement(result, 'a')).toBe('j1@0');
  });

  it('does not move a 1xLong if that would lengthen the day', () => {
    // b takes j2's slot; a also wants j2, but after b it would end at row 16.
    const result = run([
      longGroup('b', { judgePreference1: 'j2' }),
      longGroup('a', { judgePreference1: 'j2' }),
      longGroup('c'),
    ]);
    expect(placement(result, 'b')).toBe('j2@0');
    expect(placement(result, 'a')).toBe('j1@0');
  });

  // b takes j2's slot; a starts on j1 with d queued behind it, then moves to
  // j2 after b (rows 8-16), which the day (16 rows) allows.
  const queued = (extra: { a?: Partial<Entrant>; d?: Partial<Entrant> } = {}) => [
    longGroup('b', { judgePreference1: 'j2' }),
    longGroup('a', { judgePreference1: 'j2', ...extra.a }),
    longGroup('c'),
    longGroup('d', extra.d),
  ];

  it('moves a 1xLong within the day and closes the gap it leaves', () => {
    const result = run(queued());
    expect(placement(result, 'a')).toBe('j2@8');
    expect(placement(result, 'd')).toBe('j1@0');
  });

  it('keeps the gap when closing it would overlap a group to avoid', () => {
    // Moving d up to rows 0-8 would put it alongside b, which d avoids.
    const result = run(queued({ d: { groupsToAvoid: ['b'] } }));
    expect(placement(result, 'a')).toBe('j2@8');
    expect(placement(result, 'd')).toBe('j1@8');
  });

  it('does not move a 1xLong if every option adds a groups-to-avoid overlap', () => {
    // a at rows 8-16 would overlap d (avoided) unless d moves up, which overlaps b.
    const result = run(queued({ a: { groupsToAvoid: ['d'] }, d: { groupsToAvoid: ['b'] } }));
    expect(placement(result, 'a')).toBe('j1@0');
    expect(placement(result, 'd')).toBe('j1@8');
  });
});

describe('getPopulateBlockedReason', () => {
  it('blocks 3x20 sessions with fewer than 3 active judges', () => {
    expect(getPopulateBlockedReason(threeX20Blocks('e1'), 2)).toMatch(/at least 3 active judges/);
    expect(getPopulateBlockedReason(threeX20Blocks('e1'), 3)).toBeNull();
  });

  it('allows 1xLong-only schedules with any active judge', () => {
    expect(getPopulateBlockedReason([oneXLongBlock('e1')], 1)).toBeNull();
    expect(getPopulateBlockedReason([oneXLongBlock('e1')], 0)).toMatch(/at least one active judge/);
  });

  it('does not block when there is nothing to schedule', () => {
    expect(getPopulateBlockedReason([], 0)).toBeNull();
  });
});
