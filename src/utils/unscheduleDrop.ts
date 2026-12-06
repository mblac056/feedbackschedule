export type UnscheduleDropPayload = {
  /** Id of the grid session dropped on the unscheduled list. */
  sessionId: string;
};

/** The session to unschedule from a drag's JSON, or null if it isn't a grid session. */
export function parseUnscheduleDropPayload(raw: string): UnscheduleDropPayload | null {
  if (!raw) return null;
  try {
    const dragged = JSON.parse(raw) as { isRemoving?: boolean; sessionId?: string };
    if (!dragged?.isRemoving || !dragged.sessionId) return null;
    return { sessionId: dragged.sessionId };
  } catch {
    return null;
  }
}
