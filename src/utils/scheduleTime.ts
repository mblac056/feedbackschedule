import { TIME_CONFIG, getSessionDurationMinutes, type SessionSettings } from '../config/timeConfig';
import type { SessionBlock } from '../types';

/**
 * Schedule times are "HH:MM" strings in an extended-hour clock: a schedule that
 * runs past midnight keeps counting (24:10, 25:15) so times still sort as strings.
 */

export function rowIndexToTime(rowIndex: number, startTime: string): string {
  const [startHour, startMinute] = startTime.split(':').map(Number);
  const totalMinutes = startMinute + rowIndex * TIME_CONFIG.MINUTES_PER_SLOT;
  const hour = startHour + Math.floor(totalMinutes / 60);
  const minute = totalMinutes % 60;
  return `${hour.toString().padStart(2, '0')}:${minute.toString().padStart(2, '0')}`;
}

export function addMinutesToTime(timeStr: string, minutes: number): string {
  const [hours, mins] = timeStr.split(':').map(Number);
  const totalMinutes = hours * 60 + mins + minutes;
  const newHours = Math.floor(totalMinutes / 60);
  const newMins = totalMinutes % 60;
  return `${newHours.toString().padStart(2, '0')}:${newMins.toString().padStart(2, '0')}`;
}

export interface ScheduleBye {
  startTime: string;
  endTime: string;
  duration: number;
}

/**
 * Gaps between consecutive sessions (already sorted by start time).
 * `wrapMidnight` matches judge schedules: negative gaps wrap by 24h, and a gap
 * from the last session back to the first is added when the schedule wraps.
 */
export function findByes(
  sortedSessions: Array<{ startTime: string; endTime: string }>,
  { wrapMidnight }: { wrapMidnight: boolean }
): ScheduleBye[] {
  const toMinutes = (time: string) => {
    const [h, m] = time.split(':').map(Number);
    return h * 60 + m;
  };

  const byes: ScheduleBye[] = [];
  for (let i = 0; i < sortedSessions.length - 1; i++) {
    const currentEnd = sortedSessions[i].endTime;
    const nextStart = sortedSessions[i + 1].startTime;
    if (currentEnd === nextStart) continue;

    let duration = toMinutes(nextStart) - toMinutes(currentEnd);
    if (wrapMidnight && duration < 0) duration += 24 * 60;
    byes.push({ startTime: currentEnd, endTime: nextStart, duration });
  }

  if (wrapMidnight && sortedSessions.length > 1) {
    const lastEnd = sortedSessions[sortedSessions.length - 1].endTime;
    const firstStart = sortedSessions[0].startTime;
    if (toMinutes(lastEnd) < toMinutes(firstStart)) {
      byes.push({
        startTime: lastEnd,
        endTime: firstStart,
        duration: toMinutes(firstStart) - toMinutes(lastEnd),
      });
    }
  }

  return byes;
}

/**
 * Calculate total bye length (in minutes) for a group between their first session start and last session end.
 * This represents the total time the group spends in breaks/byes.
 * 
 * @param entrantSessions - Scheduled sessions for the entrant
 * @param settings - Session settings containing startTime and session durations
 * @returns Total bye length in minutes, or 0 if no sessions or only one session
 */
export function calculateTotalByeLength(
  entrantSessions: SessionBlock[],
  settings: SessionSettings
): number {
  // Filter to only scheduled sessions with valid row indices
  const scheduledSessions = entrantSessions.filter(
    s => s.isScheduled && s.startRowIndex !== undefined
  );
  
  if (scheduledSessions.length === 0 || scheduledSessions.length === 1) {
    return 0; // No byes if no sessions or only one session
  }
  
  // Helper function to convert row index to time string
  const rowIndexToTime = (rowIndex: number): string => {
    const startTime = settings.startTime;
    const [startHour, startMinute] = startTime.split(':').map(Number);
    const totalMinutes = startMinute + (rowIndex * TIME_CONFIG.MINUTES_PER_SLOT);
    const hour = (startHour + Math.floor(totalMinutes / 60));
    const minute = totalMinutes % 60;
    return `${hour.toString().padStart(2, '0')}:${minute.toString().padStart(2, '0')}`;
  };
  
  // Helper function to get session duration in minutes
  const getSessionDuration = (sessionType: string): number => {
    return getSessionDurationMinutes(sessionType as '1xLong' | '3x20' | '3x10', settings);
  };
  
  // Helper function to add minutes to time string
  const addMinutesToTime = (timeStr: string, minutes: number): string => {
    const [hours, mins] = timeStr.split(':').map(Number);
    const totalMinutes = hours * 60 + mins + minutes;
    const newHours = Math.floor(totalMinutes / 60);
    const newMins = totalMinutes % 60;
    return `${newHours.toString().padStart(2, '0')}:${newMins.toString().padStart(2, '0')}`;
  };
  
  // Find first session start time and last session end time
  let firstStartTime: string | null = null;
  let lastEndTime: string | null = null;
  let totalSessionTime = 0;
  
  scheduledSessions.forEach(session => {
    const startTime = rowIndexToTime(session.startRowIndex!);
    const duration = getSessionDuration(session.type);
    const endTime = addMinutesToTime(startTime, duration);
    
    if (firstStartTime === null || startTime < firstStartTime) {
      firstStartTime = startTime;
    }
    
    if (lastEndTime === null || endTime > lastEndTime) {
      lastEndTime = endTime;
    }
    
    totalSessionTime += duration;
  });
  
  if (!firstStartTime || !lastEndTime) {
    return 0;
  }
  
  // Calculate total span between first start and last end
  // TypeScript assertion: we've already checked these are non-null
  const startTime = firstStartTime as string;
  const endTime = lastEndTime as string;
  const [firstStartHours, firstStartMins] = startTime.split(':').map(Number);
  const [lastEndHours, lastEndMins] = endTime.split(':').map(Number);
  const firstStartMinutes = firstStartHours * 60 + firstStartMins;
  const lastEndMinutes = lastEndHours * 60 + lastEndMins;
  
  let totalSpanMinutes = lastEndMinutes - firstStartMinutes;
  // Handle midnight wraparound
  if (totalSpanMinutes < 0) {
    totalSpanMinutes += 24 * 60;
  }
  
  // Total bye = total span - total session time
  return totalSpanMinutes - totalSessionTime;
}
