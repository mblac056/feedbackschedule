import UnassignedSessions from "./UnassignedSessions";
import GridSchedule from "./GridSchedule";
import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import type { Judge, SessionBlock } from "../types";
import { clearGrid } from "../utils/localStorage";
import type { DraggedSessionData } from "../types";
import { importWithReload } from "../utils/lazyWithReload";
import { FaChevronDown } from "react-icons/fa";
import { LuRedo2, LuUndo2 } from "react-icons/lu";
import { useSettings } from "../contexts/useSettings";
import { useEntrant } from "../contexts/useEntrant";
import { getSessionDurationMinutes, TIME_CONFIG } from "../config/timeConfig";
import { getPopulateBlockedReason, populateGrid } from "../utils/populateGrid";
import { OVERTIME_THRESHOLD_MINUTES, type ConflictAnalysis } from "../utils/scheduleHelpers";
import PublishControls from "./PublishControls";
import PreflightPanel from "./PreflightPanel";


type SessionsAreaProps = {
    judges: Judge[];
    setJudges: (judges: Judge[]) => void;
    allSessionBlocks: SessionBlock[];
    scheduledSessions: SessionBlock[];
    onSessionBlocksReplace: (blocks: SessionBlock[], options?: { resetHistory?: boolean }) => void;
    entrantJudgeAssignments?: { [entrantId: string]: string[] };
    /** Computed once by useSessionManagement; shared with GridSchedule. */
    conflictAnalysis: ConflictAnalysis;
    onUndo?: () => void;
    onRedo?: () => void;
    canUndo?: boolean;
    canRedo?: boolean;
}

export default function SessionsArea({judges, setJudges, scheduledSessions, allSessionBlocks, onSessionBlocksReplace, entrantJudgeAssignments, conflictAnalysis, onUndo, onRedo, canUndo = false, canRedo = false }: SessionsAreaProps) {
    const { settings } = useSettings();
    const { entrants } = useEntrant();
    const [draggedSessionData, setDraggedSessionData] = useState<DraggedSessionData | null>(null);
    const draggedSessionDataRef = useRef<DraggedSessionData | null>(null);
    const [totalDuration, setTotalDuration] = useState<number>(0);
    const [showPrintDropdown, setShowPrintDropdown] = useState<boolean>(false);
    const [printing, setPrinting] = useState(false);
    const [printError, setPrintError] = useState('');
    // Guards against a second click landing before the disabled state renders.
    const printingRef = useRef(false);

    const beginSessionDrag = useCallback((sessionData: DraggedSessionData) => {
      // Keep ref sync for drop-target logic; defer React state so dragstart
      // re-renders do not enlarge Chrome's drag image to the whole grid.
      draggedSessionDataRef.current = sessionData;
      queueMicrotask(() => {
        setDraggedSessionData(sessionData);
      });
    }, []);

    const endSessionDrag = useCallback(() => {
      draggedSessionDataRef.current = null;
      setDraggedSessionData(null);
    }, []);
  const activeJudges = useMemo(() => judges.filter(j => j.active !== false), [judges]);
  const populateBlockedReason = useMemo(
    () => getPopulateBlockedReason(allSessionBlocks, activeJudges.length),
    [allSessionBlocks, activeJudges.length]
  );
  const hasRedConflicts = useMemo(
    () => conflictAnalysis.details.some(conflict => conflict.severity === 'red'),
    [conflictAnalysis]
  );

    useEffect(() => {
        if (scheduledSessions.length === 0) {
            setTotalDuration(0);
            return;
        }

        // Helper function to get session duration in minutes using settings
        const getSessionDurationMinutesFromSettings = (sessionType: string): number => {
            return getSessionDurationMinutes(sessionType as '1xLong' | '3x20' | '3x10', settings);
        };

        // Find the earliest start row and latest end row
        let earliestStartRow = Infinity;
        let latestEndRow = -Infinity;

        scheduledSessions.forEach(session => {
            const startRow = session.startRowIndex!;
            const sessionDuration = getSessionDurationMinutesFromSettings(session.type);
            const sessionDurationRows = Math.ceil(sessionDuration / TIME_CONFIG.MINUTES_PER_SLOT);
            const endRow = startRow + sessionDurationRows - 1;

            earliestStartRow = Math.min(earliestStartRow, startRow);
            latestEndRow = Math.max(latestEndRow, endRow);
        });

        // Convert row span back to minutes for display
        const totalSpanRows = latestEndRow - earliestStartRow + 1;
        const totalSpanMinutes = totalSpanRows * TIME_CONFIG.MINUTES_PER_SLOT;
        setTotalDuration(totalSpanMinutes);
    }, [scheduledSessions, settings]);

  useEffect(() => {
    if (hasRedConflicts) {
      setShowPrintDropdown(false);
    }
  }, [hasRedConflicts]);
    
      const handleJudgesReorder = (reorderedActiveJudges: Judge[]) => {
        const inactiveJudges = judges.filter(j => j.active === false);
        const merged = [...reorderedActiveJudges, ...inactiveJudges];
        setJudges(merged);
      };
    
        const handleGlobalDragStart = (e: React.DragEvent) => {
            // Prefer data already set synchronously via beginSessionDrag; fall back to DataTransfer.
            if (draggedSessionDataRef.current) return;
            try {
              const sessionData = e.dataTransfer.getData('application/json');
              if (sessionData) {
                beginSessionDrag(JSON.parse(sessionData) as DraggedSessionData);
              }
            } catch {
              // Not a session drag, ignore
            }
          };
        
          const handleGlobalDragOver = () => {
            if (draggedSessionDataRef.current && !draggedSessionData) {
              setDraggedSessionData(draggedSessionDataRef.current);
            }
          };
        
          const handleGlobalDragEnd = () => {
            endSessionDrag();
          };

    const reportOptions = [
        { id: 'matrix', label: 'Feedback Matrix' },
        { id: 'preferenceCheck', label: 'Preference Check' },
        { id: 'judgeSchedules', label: 'Judge Schedules' },
        { id: 'entrantSchedules', label: 'Entrant Schedules' },
        { id: 'entrantSchedLabels', label: 'Entrant Sched. Labels' },
        { id: 'flowDocument', label: 'Flow Document' },
        { id: 'feedbackAnnouncements', label: 'Feedback Announcements' },
        ...(settings.moving === 'judges'
          ? [{ id: 'sharedRoomGuide', label: 'Shared Room Guide' }]
          : []),
    ];

    // The PDF libraries are large: load them on first print, not with the editor.
    const loadGeneratePDF = async () => (await importWithReload(() => import("../utils/printFiles"))).generatePDF;

    /** Builds and downloads one report; one at a time, with any failure shown. */
    const printReport = async (reportId: string) => {
        if (printingRef.current) return;
        printingRef.current = true;
        setShowPrintDropdown(false);
        setPrintError('');
        setPrinting(true);
        try {
            const generatePDF = await loadGeneratePDF();
            await generatePDF(scheduledSessions, activeJudges, [reportId], entrantJudgeAssignments, allSessionBlocks, conflictAnalysis.avoidedGroupOverlaps);
        } catch (error) {
            console.error('Print failed:', error);
            setPrintError("Couldn't create the PDF. Check your connection and try again.");
        } finally {
            printingRef.current = false;
            setPrinting(false);
        }
    };
    const printDisabled = hasRedConflicts || printing;

    // Close dropdown when clicking outside
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (showPrintDropdown) {
                const target = event.target as Element;
                if (!target.closest('.print-dropdown-container')) {
                    setShowPrintDropdown(false);
                }
            }
        };

        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [showPrintDropdown]);

    return (
        <div className="w-full px-4 sm:px-6 lg:px-8 py-8"
        onDragStart={handleGlobalDragStart}
        onDragOver={handleGlobalDragOver}
        onDragEnd={handleGlobalDragEnd}>
          <div className="flex flex-row flex-wrap items-center gap-4 mb-4 ml-10">
            {/* Button row */}
            <div className="flex flex-row flex-wrap items-center gap-4">
              {scheduledSessions.length > 0 ? (
                <>
                  <button
                    type="button"
                    className={`px-3 py-2 rounded-md transition-colors ${
                      canUndo
                        ? 'bg-gray-600 hover:bg-gray-800 text-white'
                        : 'bg-gray-300 dark:bg-gray-700 text-gray-500 dark:text-gray-400 cursor-not-allowed opacity-70'
                    }`}
                    onClick={() => onUndo?.()}
                    disabled={!canUndo}
                    title="Undo (Ctrl+Z)"
                    aria-label="Undo (Ctrl+Z)"
                  >
                    <LuUndo2 className="w-4 h-4" strokeWidth={1.75} />
                  </button>
                  <button
                    type="button"
                    className={`px-3 py-2 rounded-md transition-colors ${
                      canRedo
                        ? 'bg-gray-600 hover:bg-gray-800 text-white'
                        : 'bg-gray-300 dark:bg-gray-700 text-gray-500 dark:text-gray-400 cursor-not-allowed opacity-70'
                    }`}
                    onClick={() => onRedo?.()}
                    disabled={!canRedo}
                    title="Redo (Ctrl+Y)"
                    aria-label="Redo (Ctrl+Y)"
                  >
                    <LuRedo2 className="w-4 h-4" strokeWidth={1.75} />
                  </button>
                  <button className="bg-[var(--primary-color)] text-white px-4 py-2 rounded-md hover:bg-[var(--primary-color-dark)] focus:ring-2 focus:ring-[var(--primary-color)] focus:ring-offset-2 transition-colors" onClick={() => {
                  // Confirm with user before clearing the grid
                  const confirm = window.confirm('Are you sure you want to clear the grid? This action cannot be undone.');
                  if (!confirm) return;
                    onSessionBlocksReplace(clearGrid(allSessionBlocks), { resetHistory: true });
                  }}>
                    Clear Grid
                  </button>
                </>) : (
                  <button
                    type="button"
                    className={`px-4 py-2 rounded-md transition-colors ${
                      populateBlockedReason
                        ? 'bg-gray-300 dark:bg-gray-700 text-gray-500 dark:text-gray-400 cursor-not-allowed opacity-70'
                        : 'bg-[var(--primary-color)] text-white hover:bg-[var(--primary-color-dark)] focus:ring-2 focus:ring-[var(--primary-color)] focus:ring-offset-2'
                    }`}
                    disabled={populateBlockedReason !== null}
                    title={populateBlockedReason ?? undefined}
                    onClick={() => {
                    if (populateBlockedReason) return;
                    const result = populateGrid(allSessionBlocks, activeJudges, entrants, settings);
                    onSessionBlocksReplace(result.blocks, { resetHistory: true });
                    if (result.judges.length > 0) {
                      handleJudgesReorder(result.judges);
                    }
                  }}>
                    Populate Grid
                  </button>
                  )}
                <PreflightPanel
                  settings={settings}
                  judges={activeJudges}
                  entrants={entrants}
                  allSessionBlocks={allSessionBlocks}
                />
                <div className="relative print-dropdown-container shrink-0">
                  <div className="flex">
                    <button 
                      className={`px-4 py-2 rounded-l-md transition-colors ${
                        printDisabled
                          ? `bg-gray-300 dark:bg-gray-700 text-gray-500 dark:text-gray-400 opacity-70 ${printing ? 'cursor-wait' : 'cursor-not-allowed'}`
                          : 'bg-gray-600 hover:bg-gray-800 text-white'
                      }`} 
                      onClick={() => {
                        if (printDisabled) return;
                        void printReport('matrix');
                      }}
                      disabled={printDisabled}
                      aria-busy={printing}
                    >
                      {printing ? 'Preparing…' : 'Print'}
                    </button>
                    <button 
                      className={`px-2 py-2 rounded-r-md transition-colors border-l ${
                        printDisabled
                          ? `bg-gray-300 dark:bg-gray-700 text-gray-500 dark:text-gray-400 border-gray-200 dark:border-gray-600 opacity-70 ${printing ? 'cursor-wait' : 'cursor-not-allowed'}`
                          : 'bg-gray-600 hover:bg-gray-800 text-white border-gray-300 dark:border-gray-500'
                      }`}
                      onClick={() => {
                        if (printDisabled) return;
                        setPrintError('');
                        setShowPrintDropdown(!showPrintDropdown);
                      }}
                      disabled={printDisabled}
                      aria-label="More reports"
                    >
                      <FaChevronDown className={`transition-transform ${showPrintDropdown ? 'rotate-180' : ''}`} />
                    </button>
                  </div>
                  
                  {showPrintDropdown && (
                    <div className="absolute top-full z-50 left-0 mt-1 bg-white dark:bg-gray-800 border border-[var(--primary-color)] rounded-md shadow-lg min-w-64 w-max">
                      <div className="p-1">
                        {reportOptions.map(option => (
                          <button
                            key={option.id}
                            onClick={() => void printReport(option.id)}
                            className="w-full text-left px-3 my-1 py-0 text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 rounded transition-colors whitespace-nowrap"
                          >
                            {option.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  {printError && !showPrintDropdown && (
                    // Inline position: index.css pins every `.absolute` in this container (the menu).
                    <p
                      className="z-40 mt-1 whitespace-nowrap text-sm text-red-600 dark:text-red-400"
                      style={{ position: 'absolute', top: '100%', left: 0 }}
                      role="alert"
                    >
                      {printError}
                    </p>
                  )}
                </div>
                {/* Shown with 0 sessions too: publishing then posts a "coming soon" page. */}
                <PublishControls
                    disabled={hasRedConflicts}
                    judges={judges}
                    entrants={entrants}
                    sessionBlocks={allSessionBlocks}
                    settings={settings}
                  />
              </div>
              
          </div>
          <div className="content-start mx-12 mb-4">
            <div className="text-gray-600 dark:text-gray-400 text-lg">
              Session Format:{' '}
              <span className={`font-bold ${settings.moving === 'groups' ? 'text-green-600 dark:text-green-400' : 'text-blue-600 dark:text-blue-400'} font-bold`}>
                {settings.moving === 'groups' ? 'Groups moving to Judges' : 'Judges moving to Groups'}
              </span>
            </div>            
            {totalDuration > 0 && (
              <div className={`text-gray-600 dark:text-gray-400 text-lg ${totalDuration > OVERTIME_THRESHOLD_MINUTES && 'text-red-500 dark:text-red-400'} w-full md:w-auto`}>
                Total Length: <span className="font-bold">{Math.floor(totalDuration / 60) !== 0 && `${Math.floor(totalDuration / 60)}h `}{totalDuration % 60 !== 0 && `${totalDuration % 60}m`}</span>
              </div>
            )}
          </div>
        <div className="mobile-scroll-container">
          <GridSchedule 
            judges={activeJudges} 
            onJudgesReorder={handleJudgesReorder}
            draggedSessionData={draggedSessionData}
            draggedSessionDataRef={draggedSessionDataRef}
            scheduledSessions={scheduledSessions}
            allSessionBlocks={allSessionBlocks}
            conflictAnalysis={conflictAnalysis}
            onSessionBlocksReplace={onSessionBlocksReplace}
            onSessionDragStart={beginSessionDrag}
          />
        </div>
      
      <div className="mobile-scroll-container">
        <UnassignedSessions 
          allSessionBlocks={allSessionBlocks}
          onSessionDragStart={beginSessionDrag}
          onSessionUnscheduled={(sessionData) => {
            // Find the session block and unschedule it instead of removing it
            const sessionBlock = allSessionBlocks.find(block => block.id === sessionData.sessionId);
            
            if (sessionBlock) {
              onSessionBlocksReplace(allSessionBlocks.map((block) => (
                block.id === sessionBlock.id
                  ? {
                      ...block,
                      isScheduled: false,
                      startRowIndex: undefined,
                      judgeId: undefined
                    }
                  : block
              )));
            }
          }}
          onSessionBlocksReplace={onSessionBlocksReplace}
        />
      </div>
      </div>
    )
}