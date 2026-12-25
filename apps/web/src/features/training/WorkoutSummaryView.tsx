import { useState } from 'react';
import { Leaf } from 'lucide-react';
import type {
  BodyFeelAfter,
  MuscleReadinessMap,
  WorkoutSession,
} from '@laifos/core';
import { Button } from '../../components/ui/Controls';
import { AnatomicalBodyMap } from './AnatomicalBodyMap';
import { playLeafPlant, triggerHaptic } from '../../lib/sound-haptics';

export interface SessionPrHighlight {
  exerciseName: string;
  value: number;
  isHold: boolean;
}

const FEEL_AFTER_OPTIONS: Array<{ id: BodyFeelAfter; label: string }> = [
  { id: 'energized', label: 'Con energía' },
  { id: 'good', label: 'Bien' },
  { id: 'tired', label: 'Cansado' },
  { id: 'drained', label: 'Exigido' },
];

export function WorkoutSummaryView({
  session,
  muscleMap,
  bodyModel = 'male',
  linkedHabitLabel,
  prHighlights = [],
  onSaveFeel,
  onPlantHabitLeaf,
  onDone,
}: {
  session: WorkoutSession;
  muscleMap: MuscleReadinessMap;
  bodyModel?: 'male' | 'female';
  linkedHabitLabel?: string;
  prHighlights?: readonly SessionPrHighlight[];
  onSaveFeel: (feel: BodyFeelAfter | undefined, note?: string) => void;
  onPlantHabitLeaf?: () => void;
  onDone: () => void;
}) {
  const [feel, setFeel] = useState<BodyFeelAfter | undefined>(session.bodyFeelAfter);
  const [note, setNote] = useState(session.note ?? '');
  const [leafPlanted, setLeafPlanted] = useState(false);

  const isMobility = session.kind === 'mobility';
  const completedSets = session.entries.reduce(
    (sum, entry) => sum + entry.sets.filter((s) => s.completed).length,
    0,
  );
  const durationMin = Math.max(
    1,
    Math.round((Date.parse(session.finishedAt) - Date.parse(session.startedAt)) / 60_000),
  );

  const handleFinish = () => {
    const cleanNote = note.trim() || undefined;
    if (feel || cleanNote !== session.note) {
      onSaveFeel(feel, cleanNote);
    }
    onDone();
  };

  return (
    <div className="training-scope mx-auto w-full max-w-2xl space-y-5 py-2 pb-24 sm:pb-6">
      <div className="space-y-1.5 text-center">
        <h2 className="text-2xl font-semibold tracking-tight text-[var(--ink)]">
          {isMobility ? `Movilidad completada — ${durationMin} min` : 'Sesión guardada'}
        </h2>
        <p className="text-sm tabular-nums text-[var(--ink-soft)]">
          {isMobility
            ? `${session.templateName} — sin carga extra en tus músculos ni cambios en tu rotación`
            : `${session.templateName}, ${completedSets} ${completedSets === 1 ? 'serie' : 'series'}, ${durationMin} min${session.warmedUp ? ', con calentamiento' : ''}`}
        </p>
        {!isMobility && prHighlights.length > 0 && (
          <p className="pt-1 text-xs font-medium text-[var(--accent)]">
            Nueva marca en{' '}
            {prHighlights
              .map((pr) => `${pr.exerciseName} (${pr.value}${pr.isHold ? ' s' : ''})`)
              .join(', ')}
          </p>
        )}
      </div>

      {!isMobility && <AnatomicalBodyMap muscleMap={muscleMap} bodyModel={bodyModel} compact />}

      <div className="space-y-3 border-t border-[var(--line)] pt-4">
        {!isMobility && (
          <>
            <div className="space-y-0.5">
              <p className="text-sm font-medium text-[var(--ink)]">¿Cómo te dejó la sesión?</p>
              <p className="text-xs text-[var(--ink-soft)]">
                Ajusta el tiempo estimado de recuperación de los músculos trabajados.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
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
                    className={`tr-press min-h-9 cursor-pointer rounded-full px-3.5 text-xs font-medium transition-colors ${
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
          type="text"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Nota breve (opcional)"
          className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg-inset)] px-3 py-2 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)]"
        />
      </div>

      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        {linkedHabitLabel && onPlantHabitLeaf && (
          <Button
            type="button"
            disabled={leafPlanted}
            onClick={() => {
              onPlantHabitLeaf();
              setLeafPlanted(true);
              playLeafPlant('full');
              triggerHaptic('medium');
            }}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-[var(--bg-inset)] px-4 text-sm text-[var(--ink)] hover:bg-[var(--bg-elevated)]"
          >
            <Leaf size={15} className="text-[var(--accent)]" />
            {leafPlanted ? `Hoja plantada en ${linkedHabitLabel}` : `Plantar hoja en ${linkedHabitLabel}`}
          </Button>
        )}
        <Button
          type="button"
          variant="primary"
          onClick={handleFinish}
          className="min-h-11 rounded-full px-6 text-sm font-medium sm:ml-auto"
        >
          Volver a Entreno
        </Button>
      </div>
    </div>
  );
}
