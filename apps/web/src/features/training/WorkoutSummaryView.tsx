import { SessionBreakdown } from './SessionBreakdown';
import type { CalisthenicsExercise } from '@laifos/core';
import { useState } from 'react';
import { Check, Leaf } from 'lucide-react';
import type {
  BodyFeelAfter,
  MuscleReadinessMap,
  ProgressionSuggestion,
  WorkoutSession,
} from '@laifos/core';
import { TrainingDisclosure } from '../../components/ui/TrainingDisclosure';
import { Button, Input } from '../../components/ui/Controls';
import { playWorkoutSound } from '../../lib/workout-audio';
import { triggerHaptic } from '../../lib/sound-haptics';
import { AnatomicalBodyMap } from './AnatomicalBodyMap';
import { AutoPlantedLeafStrip } from './AutoPlantedLeafStrip';
import type { AutoPlantedLeafInfo } from './types';

export interface SessionPrHighlight {
  exerciseName: string;
  value: number;
  isHold: boolean;
}

const FEEL_AFTER_OPTIONS: Array<{ id: BodyFeelAfter; label: string }> = [
  { id: 'energized', label: 'Con energía' },
  { id: 'good', label: 'Bien' },
  { id: 'tired', label: 'Cansado' },
  { id: 'drained', label: 'Sin pila' },
];

export function WorkoutSummaryView({
  session,
  muscleMap,
  bodyModel = 'male',
  linkedHabitLabel,
  leafRecorded,
  exercises,
  autoPlantedLeaf,
  prHighlights = [],
  suggestions = [],
  onApplySuggestion,
  onSaveFeel,
  onPlantHabitLeaf,
  onAdjustPlantedLeaf,
  onDone,
}: {
  session: WorkoutSession;
  muscleMap: MuscleReadinessMap;
  bodyModel?: 'male' | 'female';
  linkedHabitLabel?: string;
  leafRecorded?: boolean;
  exercises?: readonly CalisthenicsExercise[];
  autoPlantedLeaf?: AutoPlantedLeafInfo | null;
  prHighlights?: readonly SessionPrHighlight[];
  suggestions?: readonly ProgressionSuggestion[];
  onApplySuggestion?: (suggestion: ProgressionSuggestion) => void;
  onSaveFeel: (feel: BodyFeelAfter | undefined, note?: string, title?: string) => void;
  onPlantHabitLeaf?: () => void;
  onAdjustPlantedLeaf?: (habitId: string, date: string, action: 'minimal' | 'full' | 'undo') => void;
  onDone: () => void;
}) {
  const [activity, setActivity] = useState(session.templateName);
  const [feel, setFeel] = useState<BodyFeelAfter | undefined>(session.bodyFeelAfter);
  const [note, setNote] = useState(session.note ?? '');
  const [leafPlanted, setLeafPlanted] = useState(false);
  const [appliedIds, setAppliedIds] = useState<string[]>([]);

  const timerOnly = !session.templateId && !session.entries.length;
  const isMobility = session.kind === 'mobility';
  const completedSets = session.entries.reduce(
    (sum, entry) => sum + entry.sets.filter((s) => s.completed && s.repsOrSec > 0).length,
    0,
  );
  const elapsedMs = Date.parse(session.finishedAt) - Date.parse(session.startedAt);
  const hasDuration = Number.isFinite(elapsedMs) && elapsedMs >= 60_000;
  const durationMin = Math.max(1, Math.round(elapsedMs / 60_000));

  const handleFinish = () => {
    const cleanNote = note.trim() || undefined;
    const title = activity.trim() || session.templateName;
    if (feel || cleanNote !== session.note || title !== session.templateName) {
      onSaveFeel(feel, cleanNote, title);
    }
    onDone();
  };

  return (
    <div className="training-scope tr-summary mx-auto w-full max-w-lg space-y-4 py-2 pb-24 sm:pb-6">
      <div className="space-y-1.5 text-center">
        <h2 className="text-2xl font-semibold tracking-tight text-[var(--ink)]">
          {isMobility && hasDuration ? `Movilidad completada (${durationMin} min)` : 'Sesión guardada'}
        </h2>
        <p className="text-sm tabular-nums text-[var(--ink-soft)]">
          {timerOnly
            ? (hasDuration ? `${durationMin} min` : `${Math.max(0, Math.round(elapsedMs / 1000))} s`)
            : isMobility
              ? `${session.templateName}: sin carga extra en tus músculos ni cambios en tu rotación`
              : `${session.templateName}, ${completedSets} ${completedSets === 1 ? 'serie' : 'series'}${hasDuration ? `, ${durationMin} min` : ''}${session.warmedUp ? ', con calentamiento' : ''}`}
        </p>
        {!isMobility && prHighlights.length > 0 && (
          <p className="pt-1 text-sm font-medium text-[var(--accent)]">
            Nueva marca en{' '}
            {prHighlights.map((pr) => `${pr.exerciseName} (${pr.value}${pr.isHold ? ' s' : ''})`).join(', ')}
          </p>
        )}
      </div>

      {autoPlantedLeaf && (
        <AutoPlantedLeafStrip info={autoPlantedLeaf} onAdjust={onAdjustPlantedLeaf} />
      )}

      {!session.templateId && !timerOnly && (
        <SessionBreakdown session={session} exercises={exercises} />
      )}

      {timerOnly && (
        <label className="block space-y-2 text-sm">
          ¿Qué hiciste?
          <Input className="w-full" maxLength={120} value={activity} onChange={(e) => setActivity(e.target.value)} />
        </label>
      )}

      {!isMobility && suggestions.length > 0 && (
        <section aria-label="Para la próxima" className="space-y-1 border-t border-[var(--line)] pt-3">
          <h3 className="text-xs font-medium tracking-wide uppercase text-[var(--ink-soft)]">
            Para la próxima
          </h3>
          <ul className="divide-y divide-[var(--line)]">
            {suggestions.slice(0, 2).map((s) => {
              const key = `${s.exerciseId}:${s.kind}`;
              const applied = appliedIds.includes(key);
              return (
                <li key={key} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-sm font-medium text-[var(--ink)]">{s.summaryEs}</p>
                    <p className="text-xs text-[var(--ink-soft)]">{s.detailEs}</p>
                  </div>
                  {onApplySuggestion && (
                    <button
                      type="button"
                      disabled={applied}
                      onClick={() => {
                        triggerHaptic('selection');
                        onApplySuggestion(s);
                        setAppliedIds((prev) => [...prev, key]);
                      }}
                      className={`tr-press inline-flex !min-h-8 !min-w-0 shrink-0 cursor-pointer items-center gap-1 rounded-full px-3 text-xs font-medium transition-colors ${
                        applied
                          ? 'bg-[var(--bg-inset)] text-[var(--ink-faint)]'
                          : 'bg-[var(--bg-inset)] text-[var(--ink)] hover:bg-[var(--bg-elevated)]'
                      }`}
                    >
                      {applied ? <><Check size={12} /> Aplicado</> : 'Aplicar'}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {!isMobility && !timerOnly && (
        <TrainingDisclosure label="Mapa muscular">
          <AnatomicalBodyMap muscleMap={muscleMap} bodyModel={bodyModel} compact />
        </TrainingDisclosure>
      )}

      <div className="space-y-3 border-t border-[var(--line)] pt-4">
        {!isMobility && (
          <>
            <div className="space-y-0.5">
              <p className="text-sm font-medium text-[var(--ink)]">¿Cómo te dejó la sesión?</p>
              <p className="text-xs text-[var(--ink-soft)]">Ajusta tu estimación de recuperación.</p>
            </div>
            <div className="grid grid-cols-2 gap-2 min-[480px]:grid-cols-4">
              {FEEL_AFTER_OPTIONS.map((opt) => {
                const active = feel === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      triggerHaptic('selection');
                      setFeel(opt.id);
                    }}
                    aria-pressed={active}
                    className={`tr-press !min-h-11 cursor-pointer rounded-full px-2 text-sm font-medium transition-colors ${
                      active
                        ? 'bg-[var(--ink)] text-[var(--bg-canvas)]'
                        : 'bg-[var(--bg-inset)] text-[var(--ink-soft)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </>
        )}
        <input
          aria-label="Nota breve"
          maxLength={1000}
          type="text"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Nota breve (opcional)"
          className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg-inset)] px-3 py-2 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)]"
        />
      </div>

      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        {!autoPlantedLeaf && linkedHabitLabel && onPlantHabitLeaf && (
          leafPlanted || leafRecorded ? (
            <p className="flex min-w-0 items-center gap-2 text-sm text-[var(--ink-soft)]">
              <Leaf size={16} className="shrink-0 text-[var(--accent)]" />
              <span className="break-words">Hoja plantada en {linkedHabitLabel}</span>
            </p>
          ) : (
            <Button
              type="button"
              onClick={() => {
                onPlantHabitLeaf();
                setLeafPlanted(true);
                void playWorkoutSound('confirm');
                triggerHaptic('medium');
              }}
              className="inline-flex min-h-14 items-center justify-center gap-2 rounded-full bg-[var(--bg-inset)] px-4 text-sm text-[var(--ink)] hover:bg-[var(--bg-elevated)]"
            >
              <Leaf size={15} className="text-[var(--accent)]" />
              {`Plantar hoja en ${linkedHabitLabel}`}
            </Button>
          )
        )}
        <Button
          type="button"
          variant="primary"
          onClick={handleFinish}
          className="tr-main-action min-h-14 rounded-full px-6 text-sm font-medium sm:ml-auto"
        >
          Volver a Entreno
        </Button>
      </div>
    </div>
  );
}
