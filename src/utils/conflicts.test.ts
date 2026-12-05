import { describe, expect, it } from 'vitest';
import type { SessionSettings } from '../config/timeConfig';
import type { Entrant, Judge, SessionBlock } from '../types';
import { analyzeConflicts } from './scheduleHelpers';

/**
 * Golden tests for the conflict rules: block colours and banner entries
 * from analyzeConflicts.
 * 3x20 = 4 slots, 3x10 = 2 slots (5-minute slots).
 */

const judgesMoving: SessionSettings = {
  oneXLongLength: 40,
  threeX20Length: 20,
  threeX10Length: 10,
  startTime: '09:00',
  moving: 'judges',
};
const groupsMoving: SessionSettings = { ...judgesMoving, moving: 'groups' };

const judges: Judge[] = [
  { id: 'mus1', name: 'Mus One', category: 'MUS' },
  { id: 'sng1', name: 'Sng One', category: 'SNG' },
  { id: 'per1', name: 'Per One', category: 'PER' },
  { id: 'mus2', name: 'Mus Two', category: 'MUS' },
];

function entrant(id: string, roomNumber = ''): Entrant {
  return {
    id,
    name: id,
    groupsToAvoid: [],
    preference: '3x20',
    judgePreference1: '',
    judgePreference2: '',
    judgePreference3: '',
    includeInSchedule: true,
    roomNumber,
  };
}

let nextId = 0;
function session(
  entrantId: string,
  judgeId: string,
  startRowIndex: number,
  type: SessionBlock['type'] = '3x20'
): SessionBlock {
  nextId += 1;
  return {
    id: `s${nextId}`,
    entrantId,
    entrantName: entrantId,
    type,
    sessionIndex: 0,
    judgeId,
    startRowIndex,
    isScheduled: true,
  };
}

function analyze(sessions: SessionBlock[], entrants: Entrant[], settings = judgesMoving) {
  const { severityBySessionId, details } = analyzeConflicts(sessions, judges, entrants, settings);
  return { severities: sessions.map((s) => severityBySessionId.get(s.id)), details };
}

describe('conflict rules', () => {
  it('reports nothing for a clean schedule', () => {
    const sessions = [session('A', 'mus1', 0), session('A', 'sng1', 4), session('A', 'per1', 8)];
    expect(analyze(sessions, [entrant('A', '101')])).toEqual({
      severities: [null, null, null],
      details: [],
    });
  });

  it('flags a group seeing two judges of one category (yellow)', () => {
    const sessions = [session('A', 'mus1', 0), session('A', 'mus2', 4)];
    expect(analyze(sessions, [entrant('A')])).toEqual({
      severities: ['yellow', 'yellow'],
      details: [{ type: 'category', entrantName: 'A', category: 'MUS', severity: 'yellow' }],
    });
  });

  it('flags a double-booked group (red)', () => {
    const sessions = [session('A', 'mus1', 0), session('A', 'sng1', 2)];
    expect(analyze(sessions, [entrant('A')])).toEqual({
      severities: ['red', 'red'],
      details: [{ type: 'entrant', entrantName: 'A', severity: 'red' }],
    });
  });

  it('reports a double-booked group with a room once, as a group overlap', () => {
    const sessions = [session('A', 'mus1', 0), session('A', 'sng1', 2)];
    expect(analyze(sessions, [entrant('A', '101')])).toEqual({
      severities: ['red', 'red'],
      details: [{ type: 'entrant', entrantName: 'A', severity: 'red' }],
    });
  });

  describe('rooms (judges moving)', () => {
    it('flags two groups in one room at once (red)', () => {
      const sessions = [session('A', 'mus1', 0), session('B', 'sng1', 0)];
      expect(analyze(sessions, [entrant('A', '101'), entrant('B', '101')])).toEqual({
        severities: ['red', 'red'],
        details: [{ type: 'room', roomNumber: '101', severity: 'red' }],
      });
    });

    it('allows two 3x10 groups sharing a room with a warning (yellow)', () => {
      const sessions = [session('A', 'mus1', 0, '3x10'), session('B', 'sng1', 0, '3x10')];
      expect(analyze(sessions, [entrant('A', '101'), entrant('B', '101')])).toEqual({
        severities: ['yellow', 'yellow'],
        details: [{ type: 'room', roomNumber: '101', severity: 'yellow' }],
      });
    });

    it('treats a 3x10 overlapping a 3x20 in one room as critical (red)', () => {
      const sessions = [session('A', 'mus1', 0, '3x10'), session('B', 'sng1', 0)];
      expect(analyze(sessions, [entrant('A', '101'), entrant('B', '101')])).toEqual({
        severities: ['red', 'red'],
        details: [{ type: 'room', roomNumber: '101', severity: 'red' }],
      });
    });

    it('warns when a room changes groups without the changeover buffer (yellow)', () => {
      // A ends at row 3; B starts at row 5, inside the 2-slot buffer.
      const sessions = [session('A', 'mus1', 0), session('B', 'sng1', 5)];
      expect(analyze(sessions, [entrant('A', '101'), entrant('B', '101')])).toEqual({
        severities: ['yellow', 'yellow'],
        details: [{ type: 'unpaddedChorusChange', roomNumber: '101', entrantName: 'A', severity: 'yellow' }],
      });
    });

    it('accepts a room change with the full buffer', () => {
      const sessions = [session('A', 'mus1', 0), session('B', 'sng1', 6)];
      expect(analyze(sessions, [entrant('A', '101'), entrant('B', '101')])).toEqual({
        severities: [null, null],
        details: [],
      });
    });

    it('never warns about a group changing over with itself', () => {
      // Back-to-back sessions in the group's own room, plus a category clash
      // so the sessions are already flagged for another reason.
      const sessions = [session('A', 'mus1', 0), session('A', 'sng1', 4), session('A', 'mus2', 8)];
      expect(analyze(sessions, [entrant('A', '101')])).toEqual({
        severities: ['yellow', null, 'yellow'],
        details: [{ type: 'category', entrantName: 'A', category: 'MUS', severity: 'yellow' }],
      });
    });

    it('shows a room as red when any clash in it is red, even after a 3x10 share', () => {
      const sessions = [
        session('A', 'mus1', 0, '3x10'),
        session('B', 'sng1', 0, '3x10'), // 3x10 share: yellow
        session('C', 'mus1', 10),
        session('D', 'sng1', 10), // real clash: red
      ];
      const entrants = ['A', 'B', 'C', 'D'].map((id) => entrant(id, '7'));
      expect(analyze(sessions, entrants)).toEqual({
        severities: ['yellow', 'yellow', 'red', 'red'],
        details: [{ type: 'room', roomNumber: '7', severity: 'red' }],
      });
    });

    it('matches rooms case-insensitively', () => {
      const sessions = [session('A', 'mus1', 0), session('B', 'sng1', 0)];
      const { severities, details } = analyze(sessions, [entrant('A', 'Ballroom'), entrant('B', 'BALLROOM')]);
      expect(severities).toEqual(['red', 'red']);
      expect(details).toEqual([{ type: 'room', roomNumber: 'Ballroom', severity: 'red' }]);
    });

    it('ignores rooms when groups move to judges', () => {
      const sessions = [session('A', 'mus1', 0), session('B', 'sng1', 0)];
      expect(analyze(sessions, [entrant('A', '101'), entrant('B', '101')], groupsMoving)).toEqual({
        severities: [null, null],
        details: [],
      });
    });
  });

  it('warns about sessions ending after midnight, in the banner only', () => {
    const late = { ...judgesMoving, startTime: '23:00' };
    // Row 8 = 23:40, ends 24:00 exactly (fine); row 9 ends 24:05.
    const sessions = [session('A', 'mus1', 8), session('B', 'sng1', 9)];
    expect(analyze(sessions, [entrant('A'), entrant('B')], late)).toEqual({
      severities: [null, null],
      details: [{ type: 'late', entrantName: 'B', severity: 'yellow' }],
    });
  });

  it('warns about a judge assigned more than 120 minutes, in the banner only', () => {
    const sessions = ['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((id, i) => session(id, 'mus1', i * 4));
    const entrants = sessions.map((s) => entrant(s.entrantId));
    expect(analyze(sessions, entrants)).toEqual({
      severities: sessions.map(() => null),
      details: [{ type: 'judgeOvertime', judgeName: 'Mus One', totalMinutes: 140, severity: 'yellow' }],
    });
  });

  it('lists banner entries late first, then by session, then judge overtime', () => {
    const evening = { ...judgesMoving, startTime: '21:00' };
    const sessions = [
      session('A', 'mus1', 0),
      session('A', 'mus2', 4), // category clash for A
      session('B', 'sng1', 0),
      session('C', 'sng1', 5), // unbuffered changeover in room 7
      ...'DEFGHIJ'.split('').map((id, i) => session(id, 'per1', i * 4)), // 140 minutes
      session('K', 'sng1', 34), // 23:50 + 20 min ends after midnight
    ];
    const entrants = [
      entrant('A'),
      entrant('B', '7'),
      entrant('C', '7'),
      ...'DEFGHIJK'.split('').map((id) => entrant(id)),
    ];
    expect(analyze(sessions, entrants, evening).details).toEqual([
      { type: 'late', entrantName: 'K', severity: 'yellow' },
      { type: 'category', entrantName: 'A', category: 'MUS', severity: 'yellow' },
      { type: 'unpaddedChorusChange', roomNumber: '7', entrantName: 'B', severity: 'yellow' },
      { type: 'judgeOvertime', judgeName: 'Per One', totalMinutes: 140, severity: 'yellow' },
    ]);
  });
});
