import { describe, expect, it } from 'vitest';
import type { SessionSettings } from '../config/timeConfig';
import type { Entrant, SessionBlock } from '../types';
import { analyzeConflicts } from './scheduleHelpers';

/**
 * Golden tests for the groups-to-avoid rule: a group that asked to avoid
 * another must not have feedback at the same time as it.
 * 3x20 = 4 slots, 3x10 = 2 slots (5-minute slots).
 */

const settings: SessionSettings = {
  oneXLongLength: 40,
  threeX20Length: 20,
  threeX10Length: 10,
  startTime: '09:00',
  moving: 'groups',
};

function entrant(id: string, groupsToAvoid: string[] = []): Entrant {
  return {
    id,
    name: `Group ${id}`,
    groupsToAvoid,
    preference: '3x20',
    judgePreference1: '',
    judgePreference2: '',
    judgePreference3: '',
    includeInSchedule: true,
  };
}

let nextId = 0;
function session(entrantId: string, startRowIndex: number, type: SessionBlock['type'] = '3x20'): SessionBlock {
  nextId += 1;
  return {
    id: `s${nextId}`,
    entrantId,
    entrantName: `Group ${entrantId}`,
    type,
    sessionIndex: 0,
    judgeId: `j${nextId}`,
    startRowIndex,
    isScheduled: true,
  };
}

const overlapsFor = (sessions: SessionBlock[], entrants: Entrant[], s: SessionSettings = settings) =>
  analyzeConflicts(sessions, [], entrants, s).avoidedGroupOverlaps;

const conflict = (entrantId: string, otherId: string, row: number) => ({
  entrantId,
  entrantName: `Group ${entrantId}`,
  conflictingGroup: `Group ${otherId}`,
  conflictingEntrantId: otherId,
  conflictingEntrantName: `Group ${otherId}`,
  timeSlot: `Row ${row}`,
});

describe('groups to avoid', () => {
  it('flags overlapping sessions from the avoiding side only', () => {
    const sessions = [session('A', 0), session('B', 2)];
    expect(overlapsFor(sessions, [entrant('A', ['B']), entrant('B')])).toEqual([conflict('A', 'B', 0)]);
  });

  it('flags both sides when both asked to avoid each other', () => {
    const sessions = [session('A', 0), session('B', 2)];
    expect(overlapsFor(sessions, [entrant('A', ['B']), entrant('B', ['A'])])).toEqual([
      conflict('A', 'B', 0),
      conflict('B', 'A', 2),
    ]);
  });

  it('allows back-to-back sessions', () => {
    const sessions = [session('A', 0), session('B', 4)];
    expect(overlapsFor(sessions, [entrant('A', ['B']), entrant('B')])).toEqual([]);
  });

  it('ignores groups that are not on the avoid list', () => {
    const sessions = [session('A', 0), session('B', 0), session('C', 0)];
    expect(overlapsFor(sessions, [entrant('A', ['B']), entrant('B'), entrant('C')])).toEqual([
      conflict('A', 'B', 0),
    ]);
  });

  it('reports each overlapping pair of sessions', () => {
    const sessions = [session('A', 0), session('A', 4), session('B', 2)];
    expect(overlapsFor(sessions, [entrant('A', ['B']), entrant('B')])).toEqual([
      conflict('A', 'B', 0),
      conflict('A', 'B', 4),
    ]);
  });

  it('ignores avoid-list entries for groups that no longer exist', () => {
    const sessions = [session('A', 0), session('B', 0)];
    expect(overlapsFor(sessions, [entrant('A', ['gone'])])).toEqual([]);
  });

  it('uses session lengths from settings, rounded up to whole slots', () => {
    const sessions = [session('A', 0, '3x10'), session('B', 2, '3x10')];
    const entrants = [entrant('A', ['B']), entrant('B')];
    expect(overlapsFor(sessions, entrants)).toEqual([]);
    expect(overlapsFor(sessions, entrants, { ...settings, threeX10Length: 15 })).toEqual([conflict('A', 'B', 0)]);
  });

  it('lists conflicts in entrant order, then session order', () => {
    const sessions = [session('B', 0), session('A', 0), session('C', 0)];
    expect(overlapsFor(sessions, [entrant('C', ['A']), entrant('A', ['C', 'B']), entrant('B')])).toEqual([
      conflict('C', 'A', 0),
      conflict('A', 'B', 0),
      conflict('A', 'C', 0),
    ]);
  });
});
