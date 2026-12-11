import type { SessionSettings } from '../config/timeConfig';
import type { Entrant, Judge, SessionBlock } from '../types';
import { formatTimeForDisplay } from './printHelpers';

/**
 * Preflight: a pre-print checklist for things the conflict banners and the
 * preferences pane do not flag (missing title, room numbers, O/As, ...).
 */

export type PreflightStatus = 'ok' | 'warn' | 'question' | 'info';

export interface PreflightCheck {
  id: string;
  status: PreflightStatus;
  label: string;
  detail?: string;
  /** Names of the judges / groups the check is about, when it fails. */
  items?: string[];
}

/** Answer to "Is this feedback round after the quartet finals?" */
export type AfterQuartetFinals = 'yes' | 'no' | null;

export interface PreflightInput {
  settings: SessionSettings;
  /** Active judges only. */
  judges: Judge[];
  entrants: Entrant[];
  allSessionBlocks: SessionBlock[];
  afterQuartetFinals: AfterQuartetFinals;
}

const hasValue = (value: string | undefined): boolean => (value ?? '').trim() !== '';
const hasNumber = (value: number | undefined): boolean => typeof value === 'number' && !Number.isNaN(value);
const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

export function runPreflight({
  settings,
  judges,
  entrants,
  allSessionBlocks,
  afterQuartetFinals,
}: PreflightInput): PreflightCheck[] {
  const checks: PreflightCheck[] = [];
  const included = entrants.filter(e => e.includeInSchedule);
  const scheduled = allSessionBlocks.filter(b => b.isScheduled);

  // 1. Feedback round title
  const title = settings.exportName?.trim() ?? '';
  checks.push(
    title
      ? { id: 'title', status: 'ok', label: 'Feedback round title', detail: title }
      : {
          id: 'title',
          status: 'warn',
          label: 'No feedback round title',
          detail: 'Set it in Settings → Feedback Round. Printouts and published pages use it.',
        }
  );

  // 1b. Publish code prefix (optional, but easy to forget before publishing)
  const prefix = settings.codePrefix?.trim() ?? '';
  checks.push(
    prefix
      ? { id: 'codePrefix', status: 'ok', label: 'Publish code prefix', detail: prefix }
      : {
          id: 'codePrefix',
          status: 'warn',
          label: 'No publish code prefix',
          detail: 'Set it in Settings → Publish code prefix so new codes start with it.',
        }
  );

  // 2. Room numbers for whoever stays put
  if (settings.moving === 'groups') {
    const missing = judges.filter(j => !hasValue(j.roomNumber)).map(j => j.name);
    checks.push(
      missing.length === 0
        ? { id: 'rooms', status: 'ok', label: 'Every judge has a room number', detail: 'Groups move to judges.' }
        : {
            id: 'rooms',
            status: 'warn',
            label: `${plural(missing.length, 'judge')} without a room number`,
            detail: 'Groups move to judges, so each judge needs a room.',
            items: missing,
          }
    );
  } else {
    const missing = included.filter(e => !hasValue(e.roomNumber)).map(e => e.name);
    checks.push(
      missing.length === 0
        ? { id: 'rooms', status: 'ok', label: 'Every group has a room number', detail: 'Judges move to groups.' }
        : {
            id: 'rooms',
            status: 'warn',
            label: `${plural(missing.length, 'group')} without a room number`,
            detail: 'Judges move to groups, so each group needs a room.',
            items: missing,
          }
    );
  }

  // 3. O/As (order of appearance). Choruses have one round (finals); quartets
  //    have semifinals and, after the quartet finals, finals.
  const missingOA = included
    .filter(e => !hasNumber(e.overallSF) && !hasNumber(e.overallF))
    .map(e => e.name);
  checks.push(
    missingOA.length === 0
      ? { id: 'oa', status: 'ok', label: 'Every group has an O/A' }
      : {
          id: 'oa',
          status: 'warn',
          label: `${plural(missingOA.length, 'group')} without an O/A`,
          detail: 'Add it in Entrants, or re-import the DRCJ report.',
          items: missingOA,
        }
  );

  // 4. Quartet finals O/As
  const quartets = included.filter(e => e.groupType === 'Quartet');
  if (quartets.length > 0 && !quartets.some(q => hasNumber(q.overallF))) {
    if (afterQuartetFinals === 'yes') {
      checks.push({
        id: 'quartetFinals',
        status: 'warn',
        label: 'No quartet finals O/As',
        detail: 'This round is after the quartet finals, but no quartet has a finals O/A. Add them in Entrants.',
      });
    } else if (afterQuartetFinals === 'no') {
      checks.push({
        id: 'quartetFinals',
        status: 'ok',
        label: 'Quartet semifinal O/As only',
        detail: 'Before the quartet finals, so no finals O/As are expected.',
      });
    } else {
      checks.push({
        id: 'quartetFinals',
        status: 'question',
        label: 'Is this feedback round after the quartet finals?',
        detail: 'No quartet has a finals O/A yet.',
      });
    }
  }

  // 5. Sessions still sitting in the unscheduled area
  const unscheduledEntrants = [
    ...new Set(allSessionBlocks.filter(b => !b.isScheduled).map(b => b.entrantName)),
  ];
  if (allSessionBlocks.length > 0) {
    checks.push(
      unscheduledEntrants.length === 0
        ? { id: 'unscheduled', status: 'ok', label: 'Every session is on the grid' }
        : {
            id: 'unscheduled',
            status: 'warn',
            label: `${plural(unscheduledEntrants.length, 'group')} with sessions not on the grid`,
            detail: "Unscheduled sessions don't appear on any printout.",
            items: unscheduledEntrants,
          }
    );
  }

  // 6. Session type: no preference silently becomes 3x20; "None" means no feedback at all.
  const noPreference = included.filter(e => !e.preference).map(e => e.name);
  if (noPreference.length > 0) {
    checks.push({
      id: 'noPreference',
      status: 'warn',
      label: `${plural(noPreference.length, 'group')} with no session type chosen`,
      detail: 'These default to 3×20. Confirm that is what they want.',
      items: noPreference,
    });
  }
  const noneSessions = included.filter(e => e.preference === 'None').map(e => e.name);
  if (noneSessions.length > 0) {
    checks.push({
      id: 'noneSessions',
      status: 'warn',
      label: `${plural(noneSessions.length, 'group')} included but set to “None”`,
      detail: 'They get no sessions. Untick Include if they are not taking feedback.',
      items: noneSessions,
    });
  }

  // 7. Judges: categories (category clashes can't be detected without one), and idle judges.
  const noCategory = judges.filter(j => !j.category).map(j => j.name);
  if (noCategory.length > 0) {
    checks.push({
      id: 'judgeCategory',
      status: 'warn',
      label: `${plural(noCategory.length, 'judge')} without a category`,
      detail: 'Same-category clashes can’t be checked for them.',
      items: noCategory,
    });
  }
  if (scheduled.length > 0) {
    const busyJudgeIds = new Set(scheduled.map(b => b.judgeId));
    const idle = judges.filter(j => !busyJudgeIds.has(j.id)).map(j => j.name);
    if (idle.length > 0) {
      checks.push({
        id: 'idleJudges',
        status: 'warn',
        label: `${plural(idle.length, 'active judge')} with no sessions`,
        detail: 'Mark them inactive in Judges if they are not giving feedback.',
        items: idle,
      });
    }
  }

  // 8. Start time: easy to leave at the default.
  checks.push({
    id: 'startTime',
    status: 'info',
    label: `Starts at ${formatTimeForDisplay(settings.startTime, settings.timeFormat)}`,
    detail: 'Double-check against the event schedule.',
  });

  return checks;
}

/** Checks that need attention: warnings and unanswered questions. */
export function countPreflightIssues(checks: PreflightCheck[]): number {
  return checks.filter(c => c.status === 'warn' || c.status === 'question').length;
}
