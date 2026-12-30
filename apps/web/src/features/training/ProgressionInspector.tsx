import { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  MOVEMENT_PATTERN_LABELS_ES,
  MUSCLE_LABELS_ES,
  TRAINING_EQUIPMENT_LABELS_ES,
  type CalisthenicsExercise,
} from '@laifos/core';
import { Button } from '../../components/ui/Controls';
import { timing } from '../../lib/motion';
import { triggerHaptic } from '../../lib/sound-haptics';
import { KNOWLEDGE_META, SKILL_LEVEL_LABELS_ES } from './discoveryCatalog';
import { ExerciseTechniqueDisclosure } from './ExerciseTechniqueDisclosure';
import { ExerciseMotionDemo, getExerciseMotion } from './motion';
import { MusclePickerMap } from './MusclePickerMap';

export function ProgressionInspector({
  exercise,
  owned,
  bodyModel,
  onQuickAdd,
  onOpenSaved,
  onSelectById,
  byId,
}: {
  exercise: CalisthenicsExercise;
  owned?: CalisthenicsExercise;
  bodyModel?: 'male' | 'female';
  onQuickAdd?: (ex: CalisthenicsExercise) => void;
  onOpenSaved: (id: string) => void;
  onSelectById: (id: string) => void;
  byId: ReadonlyMap<string, CalisthenicsExercise>;
}) {
  const reduced = useReducedMotion();
  const asideRef = useRef<HTMLElement>(null);
  const [visualMode, setVisualMode] = useState<'motion' | 'muscles'>('motion');
  const meta = KNOWLEDGE_META[exercise.id];
  const motionSpec = getExerciseMotion(exercise);
  const easier = exercise.easierId ? byId.get(exercise.easierId) : undefined;
  const harder = exercise.harderId ? byId.get(exercise.harderId) : undefined;
  const showingMotion = Boolean(motionSpec && visualMode === 'motion');

  useEffect(() => {
    asideRef.current?.scrollTo({ top: 0 });
  }, [exercise.id]);

  return (
    <aside
      ref={asideRef}
      aria-label="Detalle del ejercicio"
      className="sticky top-[72px] hidden max-h-[calc(100svh-88px)] min-h-[min(600px,calc(100svh-88px))] overflow-y-auto overscroll-contain border-l border-[var(--line)] pl-6 [overflow-anchor:none] lg:block"
    >
      <motion.div
        key={exercise.id}
        initial={reduced ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={timing.quick}
        className="space-y-4"
      >
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-lg font-semibold tracking-[-0.02em] text-[var(--ink)]">
            {exercise.name}
          </h3>
          {meta && (
            <span className="shrink-0 rounded-full bg-[var(--bg-inset)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--ink-soft)]">
              {SKILL_LEVEL_LABELS_ES[meta.level]}
            </span>
          )}
        </div>
        <p className="text-xs text-[var(--ink-faint)]">
          {MOVEMENT_PATTERN_LABELS_ES[exercise.pattern]} / {TRAINING_EQUIPMENT_LABELS_ES[exercise.equipment]}
          {exercise.mode === 'hold' ? ' / Por tiempo' : ''}
        </p>
      </div>

      {motionSpec && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-end gap-3">
            {(['motion', 'muscles'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                aria-pressed={visualMode === mode}
                onClick={() => setVisualMode(mode)}
                className={`!min-h-7 !min-w-0 cursor-pointer px-1 text-xs font-medium transition-colors ${
                  visualMode === mode
                    ? 'text-[var(--ink)] underline underline-offset-4'
                    : 'text-[var(--ink-faint)] hover:text-[var(--ink-soft)]'
                }`}
              >
                {mode === 'motion' ? 'Movimiento' : 'Músculos'}
              </button>
            ))}
          </div>

          {showingMotion ? (
            <div className="space-y-2">
              <ExerciseMotionDemo spec={motionSpec} exerciseName={exercise.name} />
              {(exercise.primaryMuscles.length > 0 || exercise.secondaryMuscles.length > 0) && (
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--ink-soft)]">
                  {exercise.primaryMuscles.length > 0 && (
                    <span className="inline-flex items-center gap-1.5">
                      <span className="size-2 rounded-full bg-[var(--tr-muscle-primary)]" aria-hidden="true" />
                      {exercise.primaryMuscles.map((m) => MUSCLE_LABELS_ES[m]).join(', ')}
                    </span>
                  )}
                  {exercise.secondaryMuscles.length > 0 && (
                    <span className="inline-flex items-center gap-1.5">
                      <span className="size-2 rounded-full bg-[var(--tr-muscle-secondary)]" aria-hidden="true" />
                      {exercise.secondaryMuscles.map((m) => MUSCLE_LABELS_ES[m]).join(', ')}
                    </span>
                  )}
                </div>
              )}
            </div>
          ) : (
            <MusclePickerMap
              key={exercise.id}
              primaryMuscles={exercise.primaryMuscles}
              secondaryMuscles={exercise.secondaryMuscles}
              bodyModel={bodyModel}
              readOnly
              compact
            />
          )}
        </div>
      )}

      {!motionSpec && (
        <MusclePickerMap
          key={exercise.id}
          primaryMuscles={exercise.primaryMuscles}
          secondaryMuscles={exercise.secondaryMuscles}
          bodyModel={bodyModel}
          readOnly
          compact
        />
      )}

      <p className="text-sm leading-relaxed text-[var(--ink-soft)]">{exercise.cue}</p>

      {meta?.readyWhen && (
        <p className="text-xs leading-relaxed text-[var(--ink-soft)]">
          <span className="font-medium text-[var(--ink)]">Cuándo subir:</span> {meta.readyWhen}.
        </p>
      )}

      <ExerciseTechniqueDisclosure exercise={exercise} />

      {(easier || harder) && (
        <div className="flex flex-wrap gap-1.5 border-t border-[var(--line)] pt-3">
          {easier && (
            <button
              type="button"
              onClick={() => onSelectById(easier.id)}
              className="tr-press !min-h-8 !min-w-0 cursor-pointer rounded-full bg-[var(--bg-inset)] px-3 text-xs text-[var(--ink-soft)] hover:text-[var(--ink)]"
            >
              Anterior: {easier.name}
            </button>
          )}
          {harder && (
            <button
              type="button"
              onClick={() => onSelectById(harder.id)}
              className="tr-press !min-h-8 !min-w-0 cursor-pointer rounded-full bg-[var(--bg-inset)] px-3 text-xs text-[var(--ink-soft)] hover:text-[var(--ink)]"
            >
              Siguiente: {harder.name}
            </button>
          )}
        </div>
      )}

      <div className="pt-1">
        {owned ? (
          <Button
            type="button"
            variant="quiet"
            onClick={() => onOpenSaved(owned.id)}
            className="w-full rounded-full"
          >
            Abrir en mis ejercicios
          </Button>
        ) : onQuickAdd ? (
          <Button
            type="button"
            variant="primary"
            onClick={() => {
              triggerHaptic('selection');
              onQuickAdd(exercise);
            }}
            className="w-full rounded-full"
          >
            Añadir a mis ejercicios
          </Button>
        ) : null}
      </div>
      </motion.div>
    </aside>
  );
}
