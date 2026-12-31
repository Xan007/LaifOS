import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Check, X } from 'lucide-react';
import {
  MUSCLE_GROUPS,
  MUSCLE_LABELS_ES,
  type MuscleFeelStatus,
  type MuscleGroup,
  type MuscleReadiness,
  type MuscleReadinessState,
} from '@laifos/core';
import { Button, Input } from '../../components/ui/Controls';
import { useBackHandler } from '../../lib/navigation-history';
import { EASE_EDITORIAL } from '../../lib/motion';
import { playWorkoutSound } from '../../lib/workout-audio';
import { triggerHaptic } from '../../lib/sound-haptics';

const VALID_MUSCLES = new Set<string>(MUSCLE_GROUPS);
const POPOVER_WIDTH = 196;
const CURSOR_OFFSET = 14;
const VIEWPORT_MARGIN = 12;

export const MUSCLE_FEEL_OPTIONS: readonly {
  status: MuscleFeelStatus;
  readinessState: MuscleReadinessState;
  label: string;
  shortcut: '1' | '2' | '3' | '4';
  dot: string;
}[] = [
  { status: 'fresh', readinessState: 'fresh', label: 'Listo', shortcut: '1', dot: 'var(--tr-muscle-fresh)' },
  { status: 'sore', readinessState: 'recovering', label: 'Recuperando', shortcut: '2', dot: 'var(--tr-muscle-recovering)' },
  { status: 'tired', readinessState: 'fatigued', label: 'Cansado', shortcut: '3', dot: 'var(--tr-muscle-fatigued)' },
  { status: 'pain', readinessState: 'pain', label: 'Molestia', shortcut: '4', dot: 'var(--tr-muscle-pain)' },
];

export interface PopoverPlacement {
  left: number;
  top: number;
  transformOrigin: 'top left' | 'top right' | 'bottom left' | 'bottom right';
}

export function computeMusclePopoverPlacement(params: {
  anchorX: number;
  anchorY: number;
  popoverWidth: number;
  popoverHeight: number;
  viewportWidth: number;
  viewportHeight: number;
}): PopoverPlacement {
  const { anchorX, anchorY, popoverWidth, popoverHeight, viewportWidth, viewportHeight } = params;
  const fitsRight = anchorX + CURSOR_OFFSET + popoverWidth <= viewportWidth - VIEWPORT_MARGIN;
  const rawLeft = fitsRight ? anchorX + CURSOR_OFFSET : anchorX - CURSOR_OFFSET - popoverWidth;
  const left = Math.max(VIEWPORT_MARGIN, Math.min(rawLeft, viewportWidth - popoverWidth - VIEWPORT_MARGIN));
  const originX = fitsRight ? 'left' : 'right';

  const rawTopDown = anchorY - 16;
  const fitsDown = rawTopDown + popoverHeight <= viewportHeight - VIEWPORT_MARGIN;
  const rawTop = fitsDown ? rawTopDown : anchorY - popoverHeight + 16;
  const top = Math.max(VIEWPORT_MARGIN, Math.min(rawTop, viewportHeight - popoverHeight - VIEWPORT_MARGIN));
  const originY = fitsDown ? 'top' : 'bottom';

  return {
    left: Math.round(left),
    top: Math.round(top),
    transformOrigin: `${originY} ${originX}`,
  };
}

export function resolveShortcutStatus(key: string): MuscleFeelStatus | null {
  const match = MUSCLE_FEEL_OPTIONS.find((opt) => opt.shortcut === key);
  return match ? match.status : null;
}

function formatRecentTrainedHint(readiness: MuscleReadiness): string | null {
  if (readiness.source !== 'workout' || !readiness.lastWorkedAt) return null;
  const hours = Math.max(1, Math.round((Date.now() - Date.parse(readiness.lastWorkedAt)) / 3_600_000));
  if (!Number.isFinite(hours)) return null;
  if (hours < 24) return `Hace ${hours} h`;
  const days = Math.round(hours / 24);
  return days === 1 ? 'Hace 1 día' : `Hace ${days} días`;
}

export interface DesktopMuscleSelection {
  muscle: MuscleGroup;
  x: number;
  y: number;
}

export function MuscleFeelPopover({
  selection,
  readiness,
  onSave,
  onClose,
}: {
  selection: DesktopMuscleSelection | null;
  readiness: MuscleReadiness | null;
  onSave: (muscle: MuscleGroup, status: MuscleFeelStatus, note?: string) => void;
  onClose: () => void;
}) {
  const reduced = useReducedMotion();
  const popoverRef = useRef<HTMLDivElement>(null);
  const [painOpen, setPainOpen] = useState(false);
  const [note, setNote] = useState('');
  const [measuredHeight, setMeasuredHeight] = useState(212);

  useBackHandler(Boolean(selection), onClose, 'muscle-feel-popover');

  useEffect(() => {
    setPainOpen(false);
    setNote('');
  }, [selection?.muscle]);

  useLayoutEffect(() => {
    if (!selection || !popoverRef.current) return;
    const h = popoverRef.current.getBoundingClientRect().height;
    if (h > 0) setMeasuredHeight(Math.round(h));
  }, [selection, painOpen]);

  const isOpen = Boolean(selection);
  useLayoutEffect(() => {
    const panel = popoverRef.current;
    if (!isOpen || !panel) return;
    const previous = document.activeElement;
    panel.focus({ preventScroll: true });
    return () => {
      if (previous instanceof HTMLElement && previous.isConnected && panel.contains(document.activeElement)) {
        previous.focus({ preventScroll: true });
      }
    };
  }, [isOpen]);

  const commit = useCallback(
    (status: MuscleFeelStatus, painNote?: string) => {
      if (!selection) return;
      void playWorkoutSound('confirm');
      triggerHaptic('selection');
      onSave(selection.muscle, status, painNote?.trim() || undefined);
      setPainOpen(false);
      setNote('');
      onClose();
    },
    [onClose, onSave, selection],
  );

  useEffect(() => {
    if (!selection) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Element | null;
      if (popoverRef.current?.contains(target)) return;
      const muscleSlug = target?.closest?.('.training-body-svg path')?.getAttribute('id') ?? '';
      if (VALID_MUSCLES.has(muscleSlug)) return;
      onClose();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
        return;
      }
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      const status = resolveShortcutStatus(e.key);
      if (!status) return;
      e.preventDefault();
      if (status === 'pain') setPainOpen(true);
      else commit(status);
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, [commit, onClose, selection]);

  if (typeof document === 'undefined' || !document.body) return null;

  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const placement = selection
    ? computeMusclePopoverPlacement({
        anchorX: selection.x,
        anchorY: selection.y,
        popoverWidth: POPOVER_WIDTH,
        popoverHeight: measuredHeight,
        viewportWidth: vw,
        viewportHeight: vh,
      })
    : null;

  const recentHint = readiness ? formatRecentTrainedHint(readiness) : null;

  return createPortal(
    <AnimatePresence>
      {selection && readiness && placement && (
        <motion.div
          key="muscle-feel-popover"
          ref={popoverRef}
          role="dialog"
          tabIndex={-1}
          aria-label={`Estado de ${MUSCLE_LABELS_ES[selection.muscle]}`}
          initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.96, transition: { duration: 0.11, ease: EASE_EDITORIAL } }}
          transition={reduced ? { duration: 0.01 } : { duration: 0.15, ease: EASE_EDITORIAL }}
          style={{
            position: 'fixed',
            left: placement.left,
            top: placement.top,
            width: POPOVER_WIDTH,
            transformOrigin: placement.transformOrigin,
          }}
          className="training-scope z-50 max-h-[calc(100dvh-24px)] max-w-[calc(100vw-24px)] overflow-y-auto overscroll-contain rounded-2xl border border-[var(--line)] bg-[var(--bg-elevated)] p-2 text-[var(--ink)]"
        >
          <div className="mb-1 flex items-start justify-between gap-2 px-2 pt-1 pb-1.5">
            <div className="min-w-0">
              <p className="truncate text-[13px] font-semibold leading-tight text-[var(--ink)]">
                {MUSCLE_LABELS_ES[selection.muscle]}
              </p>
              {readiness.nextTransitionEs ? (
                <p className="mt-0.5 text-[11px] leading-snug text-[var(--ink-soft)]">
                  {readiness.nextTransitionEs}
                </p>
              ) : recentHint ? (
                <p className="mt-0.5 text-[11px] leading-tight text-[var(--ink-faint)]">{recentHint}</p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar"
              className="grid size-6 shrink-0 cursor-pointer place-items-center rounded-md text-[var(--ink-faint)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
            >
              <X size={13} />
            </button>
          </div>

          <div className="space-y-0.5">
            {MUSCLE_FEEL_OPTIONS.map((opt) => {
              const isCurrent = readiness.state === opt.readinessState;
              const isPainExpanded = painOpen && opt.status === 'pain';
              return (
                <button
                  key={opt.status}
                  type="button"
                  onClick={() => {
                    if (opt.status === 'pain') setPainOpen((v) => !v);
                    else commit(opt.status);
                  }}
                  className={`flex h-9 w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 text-left text-[13px] transition-colors ${
                    isPainExpanded
                      ? 'bg-[var(--bg-inset)] font-medium text-[var(--ink)]'
                      : isCurrent
                        ? 'bg-[var(--bg-inset)]/70 font-medium text-[var(--ink)]'
                        : 'text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]'
                  }`}
                >
                  <span
                    className="size-2 shrink-0 rounded-full"
                    style={{ backgroundColor: opt.dot }}
                    aria-hidden="true"
                  />
                  <span className="min-w-0 flex-1 truncate">{opt.label}</span>
                  {isCurrent && <Check size={13} className="shrink-0 text-[var(--accent)]" aria-hidden="true" />}
                  <kbd className="shrink-0 font-sans text-[10px] text-[var(--ink-faint)]">{opt.shortcut}</kbd>
                </button>
              );
            })}
          </div>

          {painOpen && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                commit('pain', note);
              }}
              className="mt-1.5 space-y-1.5 border-t border-[var(--line)] px-1 pt-2"
            >
              <Input
                type="text"
                autoFocus
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={240}
                placeholder="Nota breve (opcional)"
                className="h-8 w-full rounded-lg border border-[var(--line)] bg-[var(--bg-canvas)] px-2.5 text-xs text-[var(--ink)] placeholder:text-[var(--ink-faint)]"
              />
              <Button type="submit" variant="primary" className="h-8 w-full rounded-lg text-xs font-medium">
                Guardar molestia
              </Button>
            </form>
          )}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
