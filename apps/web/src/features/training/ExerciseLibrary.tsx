import { useId, useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  MOVEMENT_PATTERN_LABELS_ES, MUSCLE_LABELS_ES, TRAINING_EQUIPMENT_LABELS_ES, type CalisthenicsExercise,
} from '@laifos/core';
import { Button } from '../../components/ui/Controls';
import { SPRING_TACTILE, timing } from '../../lib/motion';
import { ExerciseCatalogList } from './ExerciseCatalogList';
import { ExerciseTechniqueDisclosure } from './ExerciseTechniqueDisclosure';
import {
  KNOWLEDGE_META,
  SKILL_LEVEL_LABELS_ES,
  forLibrary,
  fullKnowledgeCatalog,
  resolveKnowledgeExerciseId,
} from './discoveryCatalog';
import { ExerciseMotionDemo, getExerciseMotion } from './motion';
import { MusclePickerMap } from './MusclePickerMap';
import { ProgressionPathsView } from './ProgressionPathsView';
import { TrainingSheet } from './TrainingSheet';

export function ExerciseLibrary({ exercises, onSelect, save, bodyModel }: {
  exercises: readonly CalisthenicsExercise[];
  onSelect: (id: string) => void;
  save?: (exercise: CalisthenicsExercise) => void;
  bodyModel?: 'male' | 'female';
}) {
  const [explore, setExplore] = useState(!exercises.length && Boolean(save));
  const [query, setQuery] = useState('');
  const [previewId, setPreviewId] = useState('');
  const [previewTab, setPreviewTab] = useState<'motion' | 'muscles'>('motion');
  const [notice, setNotice] = useState('');
  const catalog = useMemo(() => fullKnowledgeCatalog(), []);
  const preview = catalog.find((ex) => ex.id === previewId);
  const previewMeta = preview ? KNOWLEDGE_META[preview.id] : undefined;
  const previewMotion = preview ? getExerciseMotion(preview) : undefined;
  const previewOwned = preview
    ? exercises.find((ex) => ex.id === preview.id || resolveKnowledgeExerciseId(ex) === preview.id)
    : undefined;
  const reduced = useReducedMotion();
  const pill = useId();

  const handleQuickAdd = (ex: CalisthenicsExercise) => {
    if (!save) return;
    save(forLibrary(ex, exercises));
    setNotice(ex.name + ' se añadió a Mis ejercicios.');
  };

  return (
    <div className={explore ? 'space-y-3' : 'mx-auto max-w-3xl space-y-3'}>
      {save && (
        <div role="group" aria-label="Biblioteca" className="inline-flex rounded-full bg-[var(--bg-inset)] p-1">
          {['Mis ejercicios', 'Progresiones'].map((label, index) => (
            <button
              type="button"
              key={label}
              aria-pressed={explore === Boolean(index)}
              className="relative isolate !min-h-9 !min-w-0 cursor-pointer rounded-full px-3.5 text-xs font-medium text-[var(--ink-soft)] aria-pressed:text-[var(--ink)] sm:text-sm"
              onClick={() => { setExplore(Boolean(index)); setNotice(''); }}
            >
              {explore === Boolean(index) && (
                <motion.span
                  layoutId={pill}
                  aria-hidden
                  transition={reduced ? { duration: 0 } : SPRING_TACTILE}
                  className="absolute inset-0 -z-10 rounded-full bg-[var(--bg-elevated)]"
                />
              )}
              {label}
            </button>
          ))}
        </div>
      )}

      <span role="status" className="sr-only">{notice}</span>

      <motion.div
        key={String(explore)}
        initial={reduced ? false : { opacity: 0, y: 5 }}
        animate={{ opacity: 1, y: 0 }}
        transition={timing.quick}
      >
        {explore ? (
          <ProgressionPathsView
            catalog={catalog}
            savedExercises={exercises}
            bodyModel={bodyModel}
            query={query}
            onQueryChange={setQuery}
            onOpenDetail={setPreviewId}
            onQuickAdd={save ? handleQuickAdd : undefined}
            onOpenSaved={onSelect}
          />
        ) : !exercises.length && save ? (
          <button
            type="button"
            className="min-h-12 cursor-pointer text-sm text-[var(--accent)] hover:underline"
            onClick={() => setExplore(true)}
          >
            Explora las progresiones para añadir tu primer ejercicio
          </button>
        ) : (
          <ExerciseCatalogList exercises={exercises} onSelectExercise={onSelect} />
        )}
      </motion.div>

      {preview && save && (
        <TrainingSheet
          size="sm"
          title={preview.name}
          close={() => setPreviewId('')}
          footer={
            previewOwned ? (
              <Button
                type="button"
                variant="quiet"
                className="w-full rounded-full"
                onClick={() => {
                  const id = previewOwned.id;
                  setPreviewId('');
                  onSelect(id);
                }}
              >
                Abrir en mis ejercicios
              </Button>
            ) : (
              <Button
                type="button"
                variant="primary"
                className="w-full rounded-full"
                onClick={() => {
                  handleQuickAdd(preview);
                  setPreviewId('');
                }}
              >
                Añadir a mis ejercicios
              </Button>
            )
          }
        >
          <div className="space-y-4">
            <p className="text-sm text-[var(--ink-soft)]">
              {[
                previewMeta ? SKILL_LEVEL_LABELS_ES[previewMeta.level] : null,
                MOVEMENT_PATTERN_LABELS_ES[preview.pattern],
                TRAINING_EQUIPMENT_LABELS_ES[preview.equipment],
              ].filter(Boolean).join(' / ')}
            </p>
            <p className="text-sm leading-relaxed text-[var(--ink)]">{preview.cue}</p>
            {previewMeta?.readyWhen && (
              <p className="text-xs leading-relaxed text-[var(--ink-soft)]">
                <span className="font-medium text-[var(--ink)]">Cuándo subir:</span> {previewMeta.readyWhen}.
              </p>
            )}
            <ExerciseTechniqueDisclosure exercise={preview} />
            {previewMotion ? (
              <div className="space-y-2.5">
                <div className="flex items-center justify-end gap-3">
                  {(['motion', 'muscles'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      aria-pressed={previewTab === mode}
                      onClick={() => setPreviewTab(mode)}
                      className={`!min-h-7 !min-w-0 cursor-pointer px-1 text-xs font-medium transition-colors ${
                        previewTab === mode
                          ? 'text-[var(--ink)] underline underline-offset-4'
                          : 'text-[var(--ink-faint)]'
                      }`}
                    >
                      {mode === 'motion' ? 'Movimiento' : 'Músculos'}
                    </button>
                  ))}
                </div>
                {previewTab === 'motion' ? (
                  <div className="space-y-2">
                    <ExerciseMotionDemo spec={previewMotion} exerciseName={preview.name} compact />
                    {(preview.primaryMuscles.length > 0 || preview.secondaryMuscles.length > 0) && (
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--ink-soft)]">
                        {preview.primaryMuscles.length > 0 && (
                          <span className="inline-flex items-center gap-1.5">
                            <span className="size-2 rounded-full bg-[var(--tr-muscle-primary)]" aria-hidden="true" />
                            {preview.primaryMuscles.map((m) => MUSCLE_LABELS_ES[m]).join(', ')}
                          </span>
                        )}
                        {preview.secondaryMuscles.length > 0 && (
                          <span className="inline-flex items-center gap-1.5">
                            <span className="size-2 rounded-full bg-[var(--tr-muscle-secondary)]" aria-hidden="true" />
                            {preview.secondaryMuscles.map((m) => MUSCLE_LABELS_ES[m]).join(', ')}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <MusclePickerMap
                    key={preview.id}
                    primaryMuscles={preview.primaryMuscles}
                    secondaryMuscles={preview.secondaryMuscles}
                    bodyModel={bodyModel}
                    readOnly
                    compact
                  />
                )}
              </div>
            ) : (
              <MusclePickerMap
                key={preview.id}
                primaryMuscles={preview.primaryMuscles}
                secondaryMuscles={preview.secondaryMuscles}
                bodyModel={bodyModel}
                readOnly
                compact
              />
            )}
            {(preview.easierId || preview.harderId) && (
              <div className="flex flex-wrap gap-2 border-t border-[var(--line)] pt-3">
                {[preview.easierId, preview.harderId].map((id, index) => {
                  const related = catalog.find((ex) => ex.id === id);
                  return related && (
                    <button
                      type="button"
                      key={id}
                      onClick={() => setPreviewId(related.id)}
                      className="tr-press !min-h-9 !min-w-0 cursor-pointer rounded-full bg-[var(--bg-inset)] px-3 text-xs text-[var(--ink)] hover:text-[var(--accent)]"
                    >
                      {index ? 'Siguiente' : 'Anterior'}: {related.name}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </TrainingSheet>
      )}
    </div>
  );
}
