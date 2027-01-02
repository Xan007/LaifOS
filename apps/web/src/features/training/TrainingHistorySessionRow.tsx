import { useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { CalendarDays, ChevronDown, Leaf, Trash2 } from 'lucide-react';
import {
  MUSCLE_LABELS_ES,
  resolveEntryMuscles,
  sessionCivilDate,
  updateSessionDate,
  type BodyFeelAfter,
  type CalisthenicsExercise,
  type MuscleGroup,
  type WorkoutSession,
} from '@laifos/core';
import { PastDatePicker } from '../../components/ui/PastDatePicker';
import { EASE_EDITORIAL } from '../../lib/motion';
import { triggerHaptic } from '../../lib/sound-haptics';
import { civil } from '../schedule/calendar';

const FEEL_LABELS: Record<BodyFeelAfter, string> = {
  energized: 'Con energía',
  good: 'Bien',
  tired: 'Cansado',
  drained: 'Exigido',
};

export function TrainingHistorySessionRow({
  session, exercisesById, linkedHabitLabel, onUpdateSession, onRequestDelete,
}: {
  session: WorkoutSession;
  exercisesById: ReadonlyMap<string, CalisthenicsExercise>;
  linkedHabitLabel?: string;
  onUpdateSession?: (next: WorkoutSession) => void;
  onRequestDelete?: (session: WorkoutSession) => void;
}) {
  const reduced = useReducedMotion();
  const [expanded, setExpanded] = useState(false);
  const [editingDate, setEditingDate] = useState(false);
  const currentCivil = sessionCivilDate(session);
  const [draftDate, setDraftDate] = useState(currentCivil);
  const today = civil();

  const completedSets = useMemo(
    () => session.entries.reduce((acc, e) => acc + e.sets.filter((st) => st.completed && st.repsOrSec > 0).length, 0),
    [session.entries],
  );
  const musclesWorked = useMemo(() => {
    const seen = new Set<MuscleGroup>();
    for (const entry of session.entries) {
      const { primary, secondary } = resolveEntryMuscles(entry, exercisesById.get(entry.exerciseId));
      primary.forEach((m) => seen.add(m));
      secondary.forEach((m) => seen.add(m));
    }
    return Array.from(seen).map((m) => MUSCLE_LABELS_ES[m]);
  }, [session.entries, exercisesById]);

  const elapsedMs = Date.parse(session.finishedAt) - Date.parse(session.startedAt);
  const durationMin = Number.isFinite(elapsedMs) && elapsedMs >= 60_000 ? Math.max(1, Math.round(elapsedMs / 60_000)) : null;
  const dateText = new Date(session.finishedAt).toLocaleDateString('es', { day: 'numeric', month: 'short' });

  const handleSaveDate = () => {
    if (!onUpdateSession) return;
    triggerHaptic('medium');
    if (draftDate !== currentCivil) onUpdateSession(updateSessionDate(session, draftDate));
    setEditingDate(false);
  };

  return (
    <li className="py-2.5 text-sm">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button" aria-expanded={expanded}
          onClick={() => { triggerHaptic('selection'); setExpanded((p) => { if (p) setEditingDate(false); return !p; }); }}
          className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center justify-between gap-3 rounded-xl px-1 text-left transition-colors hover:bg-[var(--bg-inset)]/60"
        >
          <div className="min-w-0 space-y-0.5">
            <div className="flex items-center gap-2">
              <p className="truncate font-medium text-[var(--ink)]">{session.templateName}</p>
              {linkedHabitLabel && (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--bg-inset)] px-2 py-0.5 text-[11px] font-medium text-[var(--ink-soft)]">
                  <Leaf size={11} className="text-[var(--accent)]" aria-hidden="true" />
                  <span className="max-w-24 truncate">{linkedHabitLabel}</span>
                </span>
              )}
            </div>
            <p className="text-xs tabular-nums text-[var(--ink-faint)]">
              {session.kind === 'mobility' ? `Movilidad, ${dateText}` : `${completedSets} ${completedSets === 1 ? 'serie' : 'series'}, ${dateText}`}
              {durationMin ? `, ${durationMin} min` : ''}
            </p>
          </div>
          <ChevronDown size={15} aria-hidden="true" className={`shrink-0 text-[var(--ink-faint)] transition-transform duration-150 ${expanded ? 'rotate-180 text-[var(--ink)]' : ''}`} />
        </button>
        {onRequestDelete && (
          <button type="button" aria-label={`Borrar sesión ${session.templateName}`} onClick={() => onRequestDelete(session)}
            className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-full text-[var(--ink-faint)] transition-colors hover:bg-[var(--bg-inset)] hover:text-[var(--tr-muscle-pain)]">
            <Trash2 size={14} />
          </button>
        )}
      </div>

      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
            transition={{ duration: reduced ? 0 : 0.18, ease: EASE_EDITORIAL }}
            className="mt-2 space-y-2.5 border-t border-[var(--line)] pt-2.5 pl-1 text-xs"
          >
            {session.entries.length > 0 && (
              <ul className="space-y-1">
                {session.entries.map((entry, idx) => {
                  const ex = exercisesById.get(entry.exerciseId);
                  const done = entry.sets.filter((st) => st.completed && st.repsOrSec > 0);
                  const unit = ex?.mode === 'hold' ? ' s' : '';
                  const summary = done.length > 0
                    ? done.every((s) => s.repsOrSec === done[0]?.repsOrSec)
                      ? `${done.length} × ${done[0]!.repsOrSec}${unit}`
                      : done.map((s) => `${s.repsOrSec}${unit}`).join(', ')
                    : 'Sin series';
                  return (
                    <li key={`${entry.exerciseId}-${idx}`} className="flex items-baseline justify-between gap-3">
                      <span className="min-w-0 truncate text-[var(--ink)]">{entry.exerciseName ?? ex?.name ?? 'Ejercicio'}</span>
                      <span className="shrink-0 tabular-nums text-[var(--ink-soft)]">{summary}</span>
                    </li>
                  );
                })}
              </ul>
            )}

            {musclesWorked.length > 0 && (
              <p className="leading-relaxed text-[var(--ink-soft)]">
                <span className="text-[var(--ink-faint)]">Músculos: </span>{musclesWorked.join(', ')}
              </p>
            )}

            {session.bodyFeelAfter && (
              <p className="text-[var(--ink-soft)]">
                <span className="text-[var(--ink-faint)]">Sensación: </span>{FEEL_LABELS[session.bodyFeelAfter]}
              </p>
            )}
            {session.note && <p className="italic text-[var(--ink-soft)]">“{session.note}”</p>}

            {onUpdateSession && (
              <div className="pt-1">
                {!editingDate ? (
                  <button type="button" onClick={() => { setDraftDate(currentCivil); setEditingDate(true); }}
                    className="inline-flex !min-h-8 !min-w-0 cursor-pointer items-center gap-1.5 rounded-full bg-[var(--bg-inset)] px-3 text-xs font-medium text-[var(--ink-soft)] transition-colors hover:text-[var(--ink)]">
                    <CalendarDays size={13} aria-hidden="true" /> Cambiar fecha
                  </button>
                ) : (
                  <div className="space-y-2 pt-1">
                    <PastDatePicker value={draftDate} onChange={setDraftDate} max={today} ariaLabel="Nueva fecha de sesión" compact />
                    <div className="flex items-center gap-2">
                      <button type="button" onClick={handleSaveDate}
                        className="tr-press !min-h-8 !min-w-0 cursor-pointer rounded-full bg-[var(--accent)] px-3 text-xs font-medium text-[var(--accent-ink)]">
                        Guardar fecha
                      </button>
                      <button type="button" onClick={() => setEditingDate(false)}
                        className="!min-h-8 !min-w-0 cursor-pointer rounded-full px-2.5 text-xs text-[var(--ink-soft)] hover:text-[var(--ink)]">
                        Cancelar
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </li>
  );
}
