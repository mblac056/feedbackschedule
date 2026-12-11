import { useEffect, useMemo, useRef, useState } from 'react';
import { FaCheckCircle, FaChevronDown, FaExclamationTriangle, FaInfoCircle, FaQuestionCircle } from 'react-icons/fa';
import type { SessionSettings } from '../config/timeConfig';
import type { Entrant, Judge, SessionBlock } from '../types';
import {
  countPreflightIssues,
  runPreflight,
  type AfterQuartetFinals,
  type PreflightStatus,
} from '../utils/preflight';

interface PreflightPanelProps {
  settings: SessionSettings;
  /** Active judges only. */
  judges: Judge[];
  entrants: Entrant[];
  allSessionBlocks: SessionBlock[];
}

const STATUS_ICON: Record<PreflightStatus, { icon: typeof FaCheckCircle; className: string; label: string }> = {
  ok: { icon: FaCheckCircle, className: 'text-green-600 dark:text-green-400', label: 'OK' },
  warn: { icon: FaExclamationTriangle, className: 'text-amber-500 dark:text-amber-400', label: 'Check' },
  question: { icon: FaQuestionCircle, className: 'text-blue-600 dark:text-blue-400', label: 'Question' },
  info: { icon: FaInfoCircle, className: 'text-gray-500 dark:text-gray-400', label: 'Info' },
};

const MAX_LISTED = 6;

export default function PreflightPanel({ settings, judges, entrants, allSessionBlocks }: PreflightPanelProps) {
  const [open, setOpen] = useState(false);
  const [afterQuartetFinals, setAfterQuartetFinals] = useState<AfterQuartetFinals>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const checks = useMemo(
    () => runPreflight({ settings, judges, entrants, allSessionBlocks, afterQuartetFinals }),
    [settings, judges, entrants, allSessionBlocks, afterQuartetFinals]
  );
  const issueCount = countPreflightIssues(checks);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  return (
    <div className="relative shrink-0" ref={containerRef}>
      <button
        type="button"
        className={`px-4 py-1.5 rounded-md transition-colors flex items-center gap-2 border-2 bg-white dark:bg-gray-900 ${
          issueCount > 0
            ? 'border-amber-500 text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40'
            : 'border-green-600 text-green-700 dark:text-green-300 hover:bg-green-50 dark:hover:bg-green-950/40'
        }`}
        onClick={() => setOpen(o => !o)}
        aria-expanded={open}
        aria-haspopup="dialog"
        title="Double-check the round before printing"
      >
        {issueCount > 0 ? <FaExclamationTriangle aria-hidden /> : <FaCheckCircle aria-hidden />}
        Preflight
        {issueCount > 0 && (
          <span className="bg-amber-500 text-white text-xs font-bold rounded-full px-1.5 min-w-5 text-center">
            {issueCount}
          </span>
        )}
        <FaChevronDown className={`transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Preflight checklist"
          className="absolute top-full left-0 mt-1 z-50 w-[min(26rem,calc(100vw-2rem))] max-h-[70vh] overflow-y-auto bg-white dark:bg-gray-800 border border-[var(--primary-color)] rounded-md shadow-lg p-3 text-sm text-gray-700 dark:text-gray-200"
        >
          <div className="mb-2">
            <div className="text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">Preflight</div>
            <div className="text-base font-bold text-gray-900 dark:text-gray-100">
              {settings.exportName?.trim() || <span className="italic font-normal text-gray-500">Untitled feedback round</span>}
            </div>
          </div>
          <ul className="space-y-2">
            {checks.map(check => {
              const { icon: Icon, className, label } = STATUS_ICON[check.status];
              const items = check.items ?? [];
              return (
                <li key={check.id} className="flex gap-2">
                  <Icon className={`mt-0.5 shrink-0 ${className}`} aria-label={label} />
                  <div className="min-w-0">
                    <div className="font-medium">{check.label}</div>
                    {check.detail && !(check.id === 'title' && check.status === 'ok') && (
                      <div className="text-xs text-gray-500 dark:text-gray-400">{check.detail}</div>
                    )}
                    {items.length > 0 && (
                      <div className="text-xs text-gray-600 dark:text-gray-300 mt-0.5">
                        {items.slice(0, MAX_LISTED).join(', ')}
                        {items.length > MAX_LISTED && ` and ${items.length - MAX_LISTED} more`}
                      </div>
                    )}
                    {check.id === 'quartetFinals' && (
                      <div className="mt-1 flex items-center gap-2">
                        {check.status === 'question' ? (
                          <>
                            <button
                              type="button"
                              className="px-2 py-0.5 rounded bg-gray-600 hover:bg-gray-800 text-white text-xs"
                              onClick={() => setAfterQuartetFinals('yes')}
                            >
                              Yes
                            </button>
                            <button
                              type="button"
                              className="px-2 py-0.5 rounded bg-gray-600 hover:bg-gray-800 text-white text-xs"
                              onClick={() => setAfterQuartetFinals('no')}
                            >
                              No
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            className="text-xs underline text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200"
                            onClick={() => setAfterQuartetFinals(null)}
                          >
                            Change answer
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="mt-3 pt-2 border-t border-gray-200 dark:border-gray-700 text-xs text-gray-500 dark:text-gray-400">
            Conflicts and preference matches are shown on the grid and in the Preferences pane.
          </p>
        </div>
      )}
    </div>
  );
}
