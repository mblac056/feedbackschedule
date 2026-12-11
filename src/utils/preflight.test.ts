import { describe, expect, it } from 'vitest';
import type { SessionSettings } from '../config/timeConfig';
import type { Entrant, Judge, SessionBlock } from '../types';
import { countPreflightIssues, runPreflight, type PreflightInput } from './preflight';

const settings: SessionSettings = {
  startTime: '09:00',
  oneXLongLength: 40,
  threeX20Length: 20,
  threeX10Length: 10,
  moving: 'groups',
  exportName: '2027 Spring Quartet Finals',
  codePrefix: 'ONT',
  timeFormat: '24h',
};

const judge = (id: string, extra: Partial<Judge> = {}): Judge => ({
  id, name: `Judge ${id}`, category: 'MUS', roomNumber: `R${id}`, ...extra,
});

const entrant = (id: string, extra: Partial<Entrant> = {}): Entrant => ({
  id, name: `Group ${id}`, groupsToAvoid: [], preference: '1xLong',
  judgePreference1: '', judgePreference2: '', judgePreference3: '',
  includeInSchedule: true, roomNumber: `G${id}`, overallSF: 1, groupType: 'Quartet', ...extra,
});

const block = (entrantId: string, judgeId?: string): SessionBlock => ({
  id: `${entrantId}-1xlong`, entrantId, entrantName: `Group ${entrantId}`, type: '1xLong',
  isScheduled: judgeId !== undefined, judgeId, startRowIndex: judgeId ? 0 : undefined,
});

const base = (over: Partial<PreflightInput> = {}): PreflightInput => ({
  settings,
  judges: [judge('1')],
  entrants: [entrant('a', { overallF: 2 })],
  allSessionBlocks: [block('a', '1')],
  afterQuartetFinals: null,
  ...over,
});

const byId = (input: PreflightInput, id: string) => runPreflight(input).find(c => c.id === id);

describe('runPreflight', () => {
  it('passes a complete round', () => {
    const checks = runPreflight(base());
    expect(countPreflightIssues(checks)).toBe(0);
    expect(byId(base(), 'title')?.detail).toBe('2027 Spring Quartet Finals');
  });

  it('flags a missing title', () => {
    expect(byId(base({ settings: { ...settings, exportName: '  ' } }), 'title')?.status).toBe('warn');
  });

  it('flags a missing publish code prefix', () => {
    expect(byId(base(), 'codePrefix')).toMatchObject({ status: 'ok', detail: 'ONT' });
    expect(byId(base({ settings: { ...settings, codePrefix: '' } }), 'codePrefix')?.status).toBe('warn');
  });

  it('checks judge rooms when groups move, group rooms when judges move', () => {
    const input = base({
      judges: [judge('1', { roomNumber: '' })],
      entrants: [entrant('a', { overallF: 2, roomNumber: undefined })],
    });
    expect(byId(input, 'rooms')).toMatchObject({ status: 'warn', items: ['Judge 1'] });
    const judgesMove = { ...input, settings: { ...settings, moving: 'judges' as const } };
    expect(byId(judgesMove, 'rooms')).toMatchObject({ status: 'warn', items: ['Group a'] });
  });

  it('ignores excluded groups', () => {
    const input = base({
      entrants: [entrant('a', { overallF: 2 }), entrant('b', { includeInSchedule: false, overallSF: undefined, roomNumber: undefined })],
      settings: { ...settings, moving: 'judges' },
    });
    expect(byId(input, 'rooms')?.status).toBe('ok');
    expect(byId(input, 'oa')?.status).toBe('ok');
  });

  it('flags groups with no O/A', () => {
    const input = base({ entrants: [entrant('a', { overallSF: undefined, groupType: 'Chorus' })] });
    expect(byId(input, 'oa')).toMatchObject({ status: 'warn', items: ['Group a'] });
  });

  it('asks about quartet finals only when no quartet has a finals O/A', () => {
    expect(byId(base(), 'quartetFinals')).toBeUndefined();
    const noFinals = base({ entrants: [entrant('a')] });
    expect(byId(noFinals, 'quartetFinals')?.status).toBe('question');
    expect(byId({ ...noFinals, afterQuartetFinals: 'yes' }, 'quartetFinals')?.status).toBe('warn');
    expect(byId({ ...noFinals, afterQuartetFinals: 'no' }, 'quartetFinals')?.status).toBe('ok');
    const chorusOnly = base({ entrants: [entrant('a', { groupType: 'Chorus', overallSF: undefined, overallF: 3 })] });
    expect(byId(chorusOnly, 'quartetFinals')).toBeUndefined();
  });

  it('flags unscheduled sessions, missing session types, None, uncategorised and idle judges', () => {
    const input = base({
      judges: [judge('1'), judge('2', { category: undefined })],
      entrants: [
        entrant('a', { overallF: 2 }),
        entrant('b', { overallF: 3, preference: null }),
        entrant('c', { overallF: 4, preference: 'None' }),
      ],
      allSessionBlocks: [block('a', '1'), block('b')],
    });
    expect(byId(input, 'unscheduled')).toMatchObject({ status: 'warn', items: ['Group b'] });
    expect(byId(input, 'noPreference')?.items).toEqual(['Group b']);
    expect(byId(input, 'noneSessions')?.items).toEqual(['Group c']);
    expect(byId(input, 'judgeCategory')?.items).toEqual(['Judge 2']);
    expect(byId(input, 'idleJudges')?.items).toEqual(['Judge 2']);
  });

  it('shows the start time as info', () => {
    const input = base({ settings: { ...settings, startTime: '13:30', timeFormat: '12h' } });
    expect(byId(input, 'startTime')).toMatchObject({ status: 'info', label: 'Starts at 1:30 PM' });
  });
});
