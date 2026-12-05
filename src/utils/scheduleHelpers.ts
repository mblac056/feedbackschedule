import { TIME_CONFIG, getSessionDurationMinutes } from '../config/timeConfig';
import type { SessionSettings } from '../config/timeConfig';
import type { SessionBlock, DraggedSessionData, Judge, Entrant } from '../types';

export const getSessionDurationInSlots = (
  sessionType: SessionBlock['type'],
  settings: SessionSettings
): number => {
  const durationMinutes = getSessionDurationMinutes(sessionType, settings);
  return Math.ceil(durationMinutes / TIME_CONFIG.MINUTES_PER_SLOT);
};

/**
 * Older saves and exports stored endRowIndex on each block. It is now derived
 * from settings, so drop it on load to keep a single source of truth.
 */
export const stripLegacyEndRowIndex = <T extends object>(block: T): T => {
  if (!('endRowIndex' in block)) return block;
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { endRowIndex, ...rest } = block as T & { endRowIndex?: unknown };
  return rest as T;
};

export const doTimeRangesOverlap = (
  start1: number,
  end1: number,
  start2: number,
  end2: number,
  requireTimePadding?: boolean
): boolean => {
  if (requireTimePadding) {
    return !(start1 > end2 + 2 || end1 + 2 < start2);
  }
  return !(start1 > end2 || end1 < start2);
};

export const normalizeRoomKey = (room: string): string => room.toLowerCase();

export const hasTimeConflict = (
  scheduledSessions: SessionBlock[],
  judgeId: string,
  startRowIndex: number,
  sessionType: SessionBlock['type'],
  settings: SessionSettings,
  excludeSession?: DraggedSessionData
): boolean => {
  const sessionDuration = getSessionDurationInSlots(sessionType, settings);
  const proposedEndRow = startRowIndex + sessionDuration - 1;

  return scheduledSessions.some(session => {
    if (session.judgeId !== judgeId) return false;

    if (
      excludeSession &&
      session.entrantId === excludeSession.entrantId &&
      session.type === excludeSession.type &&
      session.sessionIndex === excludeSession.sessionIndex
    ) {
      return false;
    }

    const existingStartRow = session.startRowIndex ?? 0;
    const existingDuration = getSessionDurationInSlots(session.type, settings);
    const existingEndRow = existingStartRow + existingDuration - 1;

    return doTimeRangesOverlap(startRowIndex, proposedEndRow, existingStartRow, existingEndRow);
  });
};

export const getJudgeAssignedTime = (
  judgeId: string,
  scheduledSessions: SessionBlock[],
  settings: SessionSettings
): number => {
  const judgeSessions = scheduledSessions.filter(session => session.judgeId === judgeId);
  return judgeSessions.reduce((total, session) => {
    const duration = getSessionDurationMinutes(session.type, settings);
    return total + duration;
  }, 0);
};

const getSessionEndTime = (session: SessionBlock, settings: SessionSettings): string => {
  const [startHour, startMinute] = settings.startTime.split(':').map(Number);
  const durationMinutes = getSessionDurationMinutes(session.type, settings);
  const startRowIndex = session.startRowIndex ?? 0;
  const totalMinutes = startMinute + startRowIndex * TIME_CONFIG.MINUTES_PER_SLOT + durationMinutes;
  const hour = startHour + Math.floor(totalMinutes / 60);
  const minute = totalMinutes % 60;
  return `${hour.toString().padStart(2, '0')}:${minute.toString().padStart(2, '0')}`;
};

export const isSessionEndingAfterMidnight = (
  session: SessionBlock,
  settings: SessionSettings
): boolean => {
  const endTime = getSessionEndTime(session, settings);
  const [endHour, endMinute] = endTime.split(':').map(Number);
  // Extended hours: 24:00 is midnight. Ending exactly at midnight is fine.
  return endHour > 24 || (endHour === 24 && endMinute > 0);
};

export type ConflictSeverity = 'red' | 'yellow';

export type ConflictDetail =
  | {
      type: 'category';
      entrantName: string;
      category: string;
      severity: ConflictSeverity;
    }
  | {
      type: 'entrant';
      entrantName: string;
      severity: ConflictSeverity;
    }
  | {
      type: 'room';
      roomNumber: string;
      severity: ConflictSeverity;
    }
  | {
    type: 'late';
    entrantName: string;
    severity: ConflictSeverity;
  }
  | {
      type: 'judgeOvertime';
      judgeName: string;
      totalMinutes: number;
      severity: ConflictSeverity;
    }
  | {
    type: 'unpaddedChorusChange';
    roomNumber: string;
    entrantName: string;
    severity: ConflictSeverity;
  };


type SessionConflictReason =
  | { type: 'category'; category: string }
  | { type: 'entrant' }
  | { type: 'room'; severity: ConflictSeverity }
  | { type: 'unpaddedChorusChange' };

/** A group has feedback at the same time as a group it asked to avoid. */
export interface SessionConflict {
  entrantId: string;
  entrantName: string;
  conflictingGroup: string;
  conflictingEntrantId: string;
  conflictingEntrantName: string;
  timeSlot: string;
}

export type ConflictAnalysis = {
  /** Block colour for every scheduled session (null = no conflict). */
  severityBySessionId: Map<string, ConflictSeverity | null>;
  /** Banner entries: late sessions first, then per-session issues, then judge overtime. */
  details: ConflictDetail[];
  /**
   * Groups-to-avoid overlaps, one per overlapping pair of sessions, from the
   * avoiding group's side. Drives the preference pills, not block colours.
   */
  avoidedGroupOverlaps: SessionConflict[];
};

/** Judges assigned more than this many minutes get an overtime warning. */
export const OVERTIME_THRESHOLD_MINUTES = 120;

type RowRange = { start: number; end: number };

const groupBy = <T>(items: T[], keyOf: (item: T) => string | undefined): Map<string, T[]> => {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const key = keyOf(item);
    if (key === undefined) continue;
    const group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key, [item]);
  }
  return groups;
};

/**
 * Every scheduling-conflict rule in one place. Block colours and banner
 * entries are both derived from the same per-session reasons, so they
 * cannot disagree.
 */
export const analyzeConflicts = (
  scheduledSessions: SessionBlock[],
  judges: Judge[],
  entrants: Entrant[],
  settings: SessionSettings
): ConflictAnalysis => {
  const judgeById = new Map(judges.map(judge => [judge.id, judge]));
  const entrantById = new Map(entrants.map(entrant => [entrant.id, entrant]));
  const roomOf = (session: SessionBlock): string | undefined =>
    entrantById.get(session.entrantId)?.roomNumber || undefined;

  const rangeById = new Map<string, RowRange>();
  for (const session of scheduledSessions) {
    const start = session.startRowIndex ?? 0;
    rangeById.set(session.id, { start, end: start + getSessionDurationInSlots(session.type, settings) - 1 });
  }
  const rangeOf = (session: SessionBlock): RowRange => rangeById.get(session.id)!;
  const overlaps = (a: SessionBlock, b: SessionBlock, requireTimePadding = false): boolean => {
    const ra = rangeOf(a);
    const rb = rangeOf(b);
    return doTimeRangesOverlap(ra.start, ra.end, rb.start, rb.end, requireTimePadding);
  };

  const sessionsByEntrant = groupBy(scheduledSessions, session => session.entrantId);
  // Rooms only matter when judges move between groups that stay in their rooms.
  const sessionsByRoom =
    settings.moving === 'judges'
      ? groupBy(scheduledSessions, session => {
          const room = roomOf(session);
          return room ? normalizeRoomKey(room) : undefined;
        })
      : new Map<string, SessionBlock[]>();

  const reasonsFor = (session: SessionBlock): SessionConflictReason[] => {
    const reasons: SessionConflictReason[] = [];
    const ownOtherSessions = (sessionsByEntrant.get(session.entrantId) ?? []).filter(
      other => other.id !== session.id
    );

    const category = judgeById.get(session.judgeId ?? '')?.category;
    if (category && ownOtherSessions.some(other => judgeById.get(other.judgeId ?? '')?.category === category)) {
      reasons.push({ type: 'category', category });
    }

    if (ownOtherSessions.some(other => overlaps(session, other))) {
      reasons.push({ type: 'entrant' });
    }

    const room = roomOf(session);
    if (room) {
      // A group's own sessions are covered by the entrant rule above and need
      // no changeover buffer, so only other groups in the room count here.
      const otherGroupsInRoom = (sessionsByRoom.get(normalizeRoomKey(room)) ?? []).filter(
        other => other.entrantId !== session.entrantId
      );
      let roomSeverity: ConflictSeverity | null = null;
      let missingChangeoverBuffer = false;
      for (const other of otherGroupsInRoom) {
        if (overlaps(session, other)) {
          // Two 3x10 groups can share a room; anything longer cannot.
          const bothThreeByTen = session.type === '3x10' && other.type === '3x10';
          roomSeverity = bothThreeByTen ? roomSeverity ?? 'yellow' : 'red';
          if (roomSeverity === 'red') break;
        } else if (overlaps(session, other, true)) {
          missingChangeoverBuffer = true;
        }
      }
      if (roomSeverity) reasons.push({ type: 'room', severity: roomSeverity });
      else if (missingChangeoverBuffer) reasons.push({ type: 'unpaddedChorusChange' });
    }

    return reasons;
  };

  const severityBySessionId = new Map<string, ConflictSeverity | null>();
  const details: ConflictDetail[] = [];
  const detailByKey = new Map<string, ConflictDetail>();
  const addDetail = (key: string, detail: ConflictDetail) => {
    const existing = detailByKey.get(key);
    if (!existing) {
      detailByKey.set(key, detail);
      details.push(detail);
    } else if (detail.severity === 'red') {
      // The banner shows the worst instance (e.g. a room with both a 3x10
      // share and a real clash), so red always blocks printing/publishing.
      existing.severity = 'red';
    }
  };

  const lateSessions = scheduledSessions.filter(session => isSessionEndingAfterMidnight(session, settings));
  if (lateSessions.length > 0) {
    details.push({
      type: 'late',
      entrantName: lateSessions.map(session => session.entrantName).join(', '),
      severity: 'yellow',
    });
  }

  for (const session of scheduledSessions) {
    const reasons = reasonsFor(session);
    const isRed = reasons.some(
      reason => reason.type === 'entrant' || (reason.type === 'room' && reason.severity === 'red')
    );
    severityBySessionId.set(session.id, isRed ? 'red' : reasons.length > 0 ? 'yellow' : null);

    const room = roomOf(session) ?? '';
    for (const reason of reasons) {
      switch (reason.type) {
        case 'category':
          addDetail(`category-${session.entrantId}-${reason.category}`, {
            type: 'category',
            entrantName: session.entrantName,
            category: reason.category,
            severity: 'yellow',
          });
          break;
        case 'entrant':
          addDetail(`entrant-${session.entrantId}`, {
            type: 'entrant',
            entrantName: session.entrantName,
            severity: 'red',
          });
          break;
        case 'room':
          addDetail(`room-${normalizeRoomKey(room)}`, {
            type: 'room',
            roomNumber: room,
            severity: reason.severity,
          });
          break;
        case 'unpaddedChorusChange':
          addDetail(`unpaddedChorusChange-${normalizeRoomKey(room)}`, {
            type: 'unpaddedChorusChange',
            roomNumber: room,
            entrantName: session.entrantName,
            severity: 'yellow',
          });
          break;
      }
    }
  }

  const minutesByJudgeId = new Map<string, number>();
  for (const session of scheduledSessions) {
    if (!session.judgeId) continue;
    minutesByJudgeId.set(
      session.judgeId,
      (minutesByJudgeId.get(session.judgeId) ?? 0) + getSessionDurationMinutes(session.type, settings)
    );
  }
  for (const judge of judges) {
    const totalMinutes = minutesByJudgeId.get(judge.id) ?? 0;
    if (totalMinutes > OVERTIME_THRESHOLD_MINUTES) {
      details.push({ type: 'judgeOvertime', judgeName: judge.name, totalMinutes, severity: 'yellow' });
    }
  }

  const avoidedGroupOverlaps: SessionConflict[] = [];
  for (const entrant of entrants) {
    if (!entrant.groupsToAvoid?.length) continue;
    const avoided = new Set(entrant.groupsToAvoid);
    const avoidedSessions = scheduledSessions.filter(
      other => other.entrantId !== entrant.id && avoided.has(other.entrantId) && entrantById.has(other.entrantId)
    );
    for (const session of sessionsByEntrant.get(entrant.id) ?? []) {
      for (const other of avoidedSessions) {
        if (!overlaps(session, other)) continue;
        const otherEntrant = entrantById.get(other.entrantId)!;
        avoidedGroupOverlaps.push({
          entrantId: entrant.id,
          entrantName: entrant.name,
          conflictingGroup: otherEntrant.name,
          conflictingEntrantId: otherEntrant.id,
          conflictingEntrantName: otherEntrant.name,
          timeSlot: `Row ${rangeOf(session).start}`,
        });
      }
    }
  }

  return { severityBySessionId, details, avoidedGroupOverlaps };
};

export const buildSessionSwapUpdates = (
  sourceSession: SessionBlock,
  targetSession: SessionBlock
): [SessionBlock, SessionBlock] => {
  const updatedSource: SessionBlock = {
    ...sourceSession,
    startRowIndex: targetSession.startRowIndex,
    judgeId: targetSession.judgeId,
    isScheduled: true
  };

  const updatedTarget: SessionBlock = {
    ...targetSession,
    startRowIndex: sourceSession.startRowIndex,
    judgeId: sourceSession.judgeId,
    isScheduled: true
  };

  return [updatedSource, updatedTarget];
};

interface SessionSchedulingState {
  isScheduled: boolean;
  judgeId?: string;
  startRowIndex?: number;
}

const captureSchedulingState = (session: SessionBlock): SessionSchedulingState => ({
  isScheduled: session.isScheduled === true,
  judgeId: session.judgeId,
  startRowIndex: session.startRowIndex
});

const applySchedulingState = (
  session: SessionBlock,
  state: SessionSchedulingState
): SessionBlock => {
  if (state.isScheduled && state.startRowIndex !== undefined && state.judgeId) {
    return {
      ...session,
      isScheduled: true,
      judgeId: state.judgeId,
      startRowIndex: state.startRowIndex
    };
  }

  return {
    ...session,
    isScheduled: false,
    judgeId: undefined,
    startRowIndex: undefined
  };
};

export const buildEntrantSwapUpdates = (
  sourceSessions: SessionBlock[],
  targetSessions: SessionBlock[]
): SessionBlock[] => {
  if (sourceSessions.length === 0 || targetSessions.length === 0) {
    return [];
  }

  const targetByIndex = new Map<number, SessionBlock>();
  targetSessions.forEach(session => {
    const key = session.sessionIndex ?? 0;
    targetByIndex.set(key, session);
  });

  const updates: SessionBlock[] = [];
  const processed = new Set<number>();

  sourceSessions.forEach(sourceSession => {
    const key = sourceSession.sessionIndex ?? 0;
    if (processed.has(key)) return;
    const matchingTarget = targetByIndex.get(key);
    if (!matchingTarget) return;

    const sourceState = captureSchedulingState(sourceSession);
    const targetState = captureSchedulingState(matchingTarget);

    const updatedSource = applySchedulingState(sourceSession, targetState);
    const updatedTarget = applySchedulingState(matchingTarget, sourceState);

    updates.push(updatedSource, updatedTarget);
    processed.add(key);
  });

  return updates;
};

