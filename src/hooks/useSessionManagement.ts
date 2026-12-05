import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import type { Judge, Entrant, EntrantJudgeAssignments, SessionBlock } from '../types';
import { getJudges, getEntrants } from '../utils/localStorage';
import { SessionService } from '../services/SessionService';
import { useEntrant } from '../contexts/useEntrant';
import { useSettings } from '../contexts/useSettings';
import { analyzeConflicts, type ConflictAnalysis } from '../utils/scheduleHelpers';
import {
  clearGridHistory,
  createGridHistory,
  pushGridHistory,
  redoGridHistory,
  undoGridHistory,
  type SessionBlocksReplaceOptions,
} from '../utils/gridHistory';

interface UseSessionManagementReturn {
  judges: Judge[];
  allSessionBlocks: SessionBlock[];
  scheduledSessions: SessionBlock[];
  entrantJudgeAssignments: EntrantJudgeAssignments;
  /** All schedule conflicts, computed once per change (active judges only). */
  conflictAnalysis: ConflictAnalysis;
  setJudges: (judges: Judge[]) => void;
  generateAllSessionBlocks: (entrants: Entrant[]) => void;
  handleSessionBlockUpdate: (updatedSessionBlock: SessionBlock) => void;
  handleSessionBlocksReplace: (blocks: SessionBlock[], options?: SessionBlocksReplaceOptions) => void;
  handleClearGrid: () => void;
  handleUndoGridChange: () => void;
  handleRedoGridChange: () => void;
  canUndo: boolean;
  canRedo: boolean;
}

export const useSessionManagement = (): UseSessionManagementReturn => {
  const { entrants } = useEntrant();
  const { settings } = useSettings();
  const [judges, setJudges] = useState<Judge[]>([]);
  const [allSessionBlocks, setAllSessionBlocks] = useState<SessionBlock[]>([]);
  const persistTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestBlocksRef = useRef<SessionBlock[] | null>(null);
  const historyRef = useRef(createGridHistory());
  const blocksRef = useRef<SessionBlock[]>([]);
  blocksRef.current = allSessionBlocks;
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);

  const syncHistoryFlags = useCallback(() => {
    setCanUndo(historyRef.current.past.length > 0);
    setCanRedo(historyRef.current.future.length > 0);
  }, []);

  const scheduledSessions: SessionBlock[] = useMemo(() => {
    return SessionService.getScheduledSessions(allSessionBlocks);
  }, [allSessionBlocks]);

  const activeJudges = useMemo(() => judges.filter(judge => judge.active !== false), [judges]);

  // Derived, not stored: recomputed whenever blocks, judges, entrants or settings change.
  const conflictAnalysis = useMemo(
    () => analyzeConflicts(scheduledSessions, activeJudges, entrants, settings),
    [scheduledSessions, activeJudges, entrants, settings]
  );

  const entrantJudgeAssignments = useMemo(
    () => SessionService.updateEntrantJudgeAssignments(scheduledSessions, entrants),
    [scheduledSessions, entrants]
  );

  const flushPersist = useCallback(() => {
    if (persistTimerRef.current != null) {
      clearTimeout(persistTimerRef.current);
      persistTimerRef.current = null;
    }
    if (latestBlocksRef.current) {
      SessionService.saveSessionBlocks(latestBlocksRef.current);
      latestBlocksRef.current = null;
    }
  }, []);

  const schedulePersist = useCallback((blocks: SessionBlock[]) => {
    latestBlocksRef.current = blocks;
    if (persistTimerRef.current != null) return;
    persistTimerRef.current = setTimeout(() => {
      persistTimerRef.current = null;
      if (latestBlocksRef.current) {
        SessionService.saveSessionBlocks(latestBlocksRef.current);
        latestBlocksRef.current = null;
      }
    }, 0);
  }, []);

  useEffect(() => () => flushPersist(), [flushPersist]);

  useEffect(() => {
    const onFlush = () => flushPersist();
    window.addEventListener('evalmatrix:flush-persist', onFlush);
    window.addEventListener('beforeunload', onFlush);
    return () => {
      window.removeEventListener('evalmatrix:flush-persist', onFlush);
      window.removeEventListener('beforeunload', onFlush);
    };
  }, [flushPersist]);

  const generateAllSessionBlocks = useCallback((entrants: Entrant[]) => {
    const sessionBlocks = SessionService.generateSessionBlocks(entrants);
    historyRef.current = clearGridHistory();
    syncHistoryFlags();
    setAllSessionBlocks(sessionBlocks);
    SessionService.saveSessionBlocks(sessionBlocks);
  }, [syncHistoryFlags]);

  const applyBlocks = useCallback((blocks: SessionBlock[]) => {
    flushPersist();
    setAllSessionBlocks(blocks);
    SessionService.saveSessionBlocks(blocks);
  }, [flushPersist]);

  const handleSessionBlockUpdate = useCallback((updatedSessionBlock: SessionBlock) => {
    historyRef.current = pushGridHistory(historyRef.current, blocksRef.current);
    syncHistoryFlags();
    setAllSessionBlocks(prev => {
      const updated = SessionService.updateSessionBlock(prev, updatedSessionBlock);
      schedulePersist(updated);
      return updated;
    });
  }, [schedulePersist, syncHistoryFlags]);

  const handleSessionBlocksReplace = useCallback((blocks: SessionBlock[], options?: SessionBlocksReplaceOptions) => {
    if (options?.resetHistory) {
      historyRef.current = clearGridHistory();
    } else {
      historyRef.current = pushGridHistory(historyRef.current, blocksRef.current);
    }
    syncHistoryFlags();
    applyBlocks(blocks);
  }, [applyBlocks, syncHistoryFlags]);

  const handleClearGrid = useCallback(() => {
    historyRef.current = clearGridHistory();
    syncHistoryFlags();
    applyBlocks(SessionService.clearGrid(blocksRef.current));
  }, [applyBlocks, syncHistoryFlags]);

  const handleUndoGridChange = useCallback(() => {
    const result = undoGridHistory(historyRef.current, blocksRef.current);
    if (!result) return;
    historyRef.current = result.history;
    syncHistoryFlags();
    applyBlocks(result.present);
  }, [applyBlocks, syncHistoryFlags]);

  const handleRedoGridChange = useCallback(() => {
    const result = redoGridHistory(historyRef.current, blocksRef.current);
    if (!result) return;
    historyRef.current = result.history;
    syncHistoryFlags();
    applyBlocks(result.present);
  }, [applyBlocks, syncHistoryFlags]);

  useEffect(() => {
    const storedJudges = getJudges();
    const storedEntrants = getEntrants();
    const storedSessionBlocks = SessionService.getSessionBlocks();
    
    setJudges(storedJudges);
    
    const validSessionBlocks = SessionService.cleanSessionBlocks(storedSessionBlocks, storedEntrants);
    
    if (validSessionBlocks.length !== storedSessionBlocks.length) {
      SessionService.saveSessionBlocks(validSessionBlocks);
    }
    
    if (validSessionBlocks.length > 0) {
      setAllSessionBlocks(validSessionBlocks);
    } else {
      generateAllSessionBlocks(storedEntrants);
    }
  }, [generateAllSessionBlocks]);

  return {
    judges,
    allSessionBlocks,
    scheduledSessions,
    entrantJudgeAssignments,
    conflictAnalysis,
    setJudges,
    generateAllSessionBlocks,
    handleSessionBlockUpdate,
    handleSessionBlocksReplace,
    handleClearGrid,
    handleUndoGridChange,
    handleRedoGridChange,
    canUndo,
    canRedo,
  };
};
