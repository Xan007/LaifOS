import { useId, useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  MOVEMENT_PATTERN_LABELS_ES, TRAINING_EQUIPMENT_LABELS_ES, type CalisthenicsExercise,
} from '@laifos/core';
import { Button } from '../../components/ui/Controls';
import { SPRING_TACTILE, timing } from '../../lib/motion';
import { ExerciseCatalogList } from './ExerciseCatalogList';
import { discoveryLibrary, forLibrary } from './discoveryCatalog';
import { MusclePickerMap } from './MusclePickerMap';
import { TrainingSheet } from './TrainingSheet';

export function ExerciseLibrary({ exercises, onSelect, save, bodyModel }: {
  exercises: readonly CalisthenicsExercise[];
  onSelect: (id: string) => void;
  save?: (exercise: CalisthenicsExercise) => void;
  bodyModel?: 'male' | 'female';
}) {
  const [explore, setExplore] = useState(!exercises.length && Boolean(save));
  const [previewId, setPreviewId] = useState('');
  const [notice, setNotice] = useState('');
  const suggestions = useMemo(() => discoveryLibrary(exercises), [exercises]);
  const preview = suggestions.find((ex) => ex.id === previewId);
  const reduced = useReducedMotion();
  const pill = useId();

  return (
    <div className="space-y-4">
      {save && (
        <div role="group" aria-label="Biblioteca" className="inline-flex rounded-full bg-[var(--bg-inset)] p-1">
          {['Mis ejercicios', 'Explorar'].map((label, index) => (
            <button type="button" key={label} aria-pressed={explore === Boolean(index)}
              className="relative isolate min-h-11 rounded-full px-4 text-sm font-medium text-[var(--ink-soft)] aria-pressed:text-[var(--ink)]"
              onClick={() => { setExplore(Boolean(index)); setNotice(''); }}>
              {explore === Boolean(index) && <motion.span layoutId={pill} aria-hidden
                transition={reduced ? { duration: 0 } : SPRING_TACTILE}
                className="absolute inset-0 -z-10 rounded-full bg-[var(--bg-elevated)]" />}
              {label}
            </button>
          ))}
        </div>
      )}
      {notice && <p role="status" className="text-sm text-[var(--ink-soft)]">{notice}</p>}
      <motion.div key={String(explore)} initial={reduced ? false : { opacity: 0, y: 5 }}
        animate={{ opacity: 1, y: 0 }} transition={timing.quick}>
        {explore && !suggestions.length ? <p>Ya tienes todos los ejercicios de esta colección.</p> :
          !explore && !exercises.length && save ? <button type="button" className="min-h-12 text-sm" onClick={() => setExplore(true)}>
            Explora la colección para añadir tu primer ejercicio
          </button> :
          <ExerciseCatalogList exercises={explore ? suggestions : exercises} onSelectExercise={explore ? setPreviewId : onSelect} />}
      </motion.div>
      {preview && save && (
        <TrainingSheet size="sm" title={preview.name} close={() => setPreviewId('')}
          footer={<Button type="button" variant="primary" className="w-full rounded-full" onClick={() => {
            save(forLibrary(preview, exercises));
            setNotice(preview.name + ' se añadió a Mis ejercicios.');
            setPreviewId('');
          }}>Añadir a mis ejercicios</Button>}>
          <div className="space-y-4">
            <p className="text-sm text-[var(--ink-soft)]">
              {MOVEMENT_PATTERN_LABELS_ES[preview.pattern]} / {TRAINING_EQUIPMENT_LABELS_ES[preview.equipment]}
            </p>
            <p className="text-sm leading-relaxed">{preview.cue}</p>
            <MusclePickerMap key={preview.id} primaryMuscles={preview.primaryMuscles}
              secondaryMuscles={preview.secondaryMuscles} bodyModel={bodyModel} readOnly compact />
            <p className="text-xs leading-relaxed text-[var(--ink-soft)]">
              El color intenso indica los músculos principales. El tono suave señala los que ayudan.
            </p>
            {[preview.easierId, preview.harderId].map((id, index) => {
              const related = suggestions.find((ex) => ex.id === id);
              return related && <button type="button" key={id} onClick={() => setPreviewId(related.id)}
                className="block min-h-11 text-left text-sm text-[var(--accent)]">
                {index ? 'Más difícil' : 'Más fácil'} / {related.name}
              </button>;
            })}
          </div>
        </TrainingSheet>
      )}
    </div>
  );
}
