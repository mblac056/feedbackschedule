export interface Judge {
  id: string;
  category?: 'SNG' | 'MUS' | 'PER'
  name: string;
  roomNumber?: string;
  /** If false, judge is excluded from session grid and assignments; still appears in preference dropdown and judges modal. Default true. */
  active?: boolean;
}

export interface Entrant {
  id: string;
  name: string;
  groupsToAvoid: string[];
  preference: '1xLong' | '3x20' | '3x10' | 'None' | null;
  judgePreference1: string;
  judgePreference2: string;
  judgePreference3: string;
  includeInSchedule: boolean;
  roomNumber?: string;
  overallSF?: number;
  overallF?: number;
  score?: number;
  groupType?: 'Chorus' | 'Quartet' | null;
  pos?: number | null;
  evalOnly?: boolean;
}


// New interface for all session blocks (both scheduled and unscheduled)
export interface SessionBlock {
  id: string;
  entrantId: string;
  entrantName: string;
  groupType?: 'Chorus' | 'Quartet' | null;
  type: '1xLong' | '3x20' | '3x10';
  sessionIndex?: number;
  // Scheduling information (only present for scheduled sessions)
  // End row is not stored: it is startRowIndex + session length (from settings) - 1.
  startRowIndex?: number; // Row index where the session starts (0-based)
  judgeId?: string;
  isScheduled?: boolean;
}



  export interface DraggedSessionData {
    entrantId: string;
    entrantName: string;
    type:  '1xLong' | '3x20' | '3x10';
    sessionIndex?: number;
    /** The dragged block's id; lookups use this, never entrant/type/index. */
    sessionId: string;
    isRemoving?: boolean;
    // Optional metadata for multi-session group moves in the grid.
    groupSessionIds?: string[];
    groupAnchorSessionId?: string;
  }

export interface EntrantJudgeAssignments {
  [entrantId: string]: string[];
}
