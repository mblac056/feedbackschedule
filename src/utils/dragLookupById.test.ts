import { describe, expect, it } from 'vitest';
import type { SessionSettings } from '../config/timeConfig';
import type { SessionBlock } from '../types';
import { hasTimeConflict } from './scheduleHelpers';
import { parseUnscheduleDropPayload } from './unscheduleDrop';

const settings: SessionSettings = {
  startTime: '09:00',
  oneXLongLength: 40,
  threeX20Length: 20,
  threeX10Length: 10,
  moving: 'groups',
};

// Two 3x20 blocks of one group with no sessionIndex, as in older saved data:
// matching by entrant, type and index cannot tell them apart.
const placed = (id: string, startRowIndex: number): SessionBlock => ({
  id,
  entrantId: 'e1',
  entrantName: 'Group 1',
  type: '3x20',
  isScheduled: true,
  judgeId: 'j1',
  startRowIndex,
});

describe('hasTimeConflict', () => {
  const sessions = [placed('first', 0), placed('second', 8)];

  it('ignores the session being moved, by id', () => {
    // Moving "second" from row 8 to row 6 overlaps only its own old position.
    expect(hasTimeConflict(sessions, 'j1', 6, '3x20', settings, 'second')).toBe(false);
  });

  it('still counts other sessions of the same group and format', () => {
    // Moving "second" to row 2 overlaps "first" (rows 0-3).
    expect(hasTimeConflict(sessions, 'j1', 2, '3x20', settings, 'second')).toBe(true);
  });

  it('counts every session when nothing is being moved', () => {
    expect(hasTimeConflict(sessions, 'j1', 6, '3x20', settings)).toBe(true);
  });
});

describe('parseUnscheduleDropPayload', () => {
  it('returns the id of a session dragged off the grid', () => {
    const raw = JSON.stringify({ isRemoving: true, sessionId: 'second', entrantId: 'e1', type: '3x20' });
    expect(parseUnscheduleDropPayload(raw)).toEqual({ sessionId: 'second' });
  });

  it('ignores drags from the unscheduled list and malformed data', () => {
    expect(parseUnscheduleDropPayload(JSON.stringify({ isRemoving: false, sessionId: 'x' }))).toBeNull();
    expect(parseUnscheduleDropPayload(JSON.stringify({ isRemoving: true }))).toBeNull();
    expect(parseUnscheduleDropPayload('not json')).toBeNull();
    expect(parseUnscheduleDropPayload('')).toBeNull();
  });
});
