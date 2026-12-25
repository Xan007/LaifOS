import { useState } from 'react';
import { motion } from 'motion/react';
import {
  MOVEMENT_PATTERNS,
  MOVEMENT_PATTERN_LABELS_ES,
  TRAINING_EQUIPMENT,
  TRAINING_EQUIPMENT_LABELS_ES,
  type CalisthenicsExercise,
  type ExerciseMode,
  type MovementPattern,
  type MuscleGroup,
  type TrainingEquipment,
  type TrainingMediaLink,
} from '@laifos/core';
import { TrainingSheet } from './TrainingSheet';
import { Button, Input } from '../../components/ui/Controls';
import { SPRING_TACTILE } from '../../lib/motion';
import { MusclePickerMap } from './MusclePickerMap';
import { MediaLinksField } from './MediaLinksField';
import { TrainingConfirmDeleteSheet } from './TrainingConfirmDeleteSheet';

export function ExerciseEditorSheet({
  exercise,
  allExercises,
  bodyModel = 'male',
  initialMediaLinks = [],
  initialTitle = '',
  onSave,
  onDelete,
  onClose,
}: {
  exercise?: CalisthenicsExercise | null;
  allExercises: readonly CalisthenicsExercise[];
  bodyModel?: 'male' | 'female';
  initialMediaLinks?: TrainingMediaLink[];
  initialTitle?: string;
  onSave: (exercise: CalisthenicsExercise) => void;
  onDelete?: (id: string) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(exercise?.name ?? initialTitle);
  const [mode, setMode] = useState<ExerciseMode>(exercise?.mode ?? 'reps');
  const [pattern, setPattern] = useState<MovementPattern>(exercise?.pattern ?? 'other');
  const [equipment, setEquipment] = useState<TrainingEquipment>(exercise?.equipment ?? 'none');
  const [primaryMuscles, setPrimaryMuscles] = useState<MuscleGroup[]>(exercise?.primaryMuscles ?? []);
  const [secondaryMuscles, setSecondaryMuscles] = useState<MuscleGroup[]>(exercise?.secondaryMuscles ?? []);
  const [notes, setNotes] = useState(exercise?.notes ?? exercise?.cue ?? '');
  const [mediaLinks, setMediaLinks] = useState<TrainingMediaLink[]>(exercise?.mediaLinks ?? initialMediaLinks);
  const [easierId, setEasierId] = useState(exercise?.easierId ?? '');
  const [harderId, setHarderId] = useState(exercise?.harderId ?? '');
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const otherExercises = allExercises.filter((e) => e.id !== exercise?.id);

  const handleSubmit = () => {
    const cleanName = name.trim();
    if (!cleanName) return;
    const now = new Date().toISOString();
    const firstLine = notes.trim().split('\n')[0]?.slice(0, 180) || undefined;
    onSave({
      id: exercise?.id ?? crypto.randomUUID(),
      name: cleanName,
      alias: exercise?.alias,
      pattern,
      mode,
      equipment,
      primaryMuscles,
      secondaryMuscles,
      cue: firstLine,
      notes: notes.trim() || undefined,
      mediaLinks,
      easierId: easierId || undefined,
      harderId: harderId || undefined,
      createdAt: exercise?.createdAt ?? now,
      updatedAt: now,
      deletedAt: null,
    });
    onClose();
  };

  return (
    <>
    <TrainingSheet
      title={exercise ? 'Editar ejercicio' : 'Nuevo ejercicio'}
      close={onClose}
      size="lg"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3">
          {exercise && onDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDeleteOpen(true)}
              className="cursor-pointer text-xs font-medium text-[var(--tr-muscle-pain)] hover:underline"
            >
              Borrar ejercicio
            </button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button type="button" variant="quiet" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="button" variant="primary" disabled={!name.trim()} onClick={handleSubmit}>
              Guardar
            </Button>
          </div>
        </div>
      }
    >
      <div className="training-scope space-y-5">
        <Input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Nombre del ejercicio"
          className="w-full border-b border-[var(--line)] bg-transparent px-0 py-2 text-lg font-medium text-[var(--ink)] placeholder:text-[var(--ink-faint)] focus-visible:outline-none"
        />

        {/* Matte Repeticiones | Tiempo segmented toggle */}
        <div className="relative flex w-fit rounded-full bg-[var(--bg-inset)] p-0.5 text-xs">
          {([
            { id: 'reps', label: 'Repeticiones' },
            { id: 'hold', label: 'Tiempo' },
          ] as const).map((opt) => {
            const active = mode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setMode(opt.id)}
                aria-pressed={active}
                className={`relative z-10 cursor-pointer rounded-full px-4 py-1.5 font-medium transition-colors ${
                  active ? 'text-[var(--ink)]' : 'text-[var(--ink-faint)]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="exercise-mode-pill"
                    transition={SPRING_TACTILE}
                    className="absolute inset-0 -z-10 rounded-full bg-[var(--bg-elevated)]"
                  />
                )}
                {opt.label}
              </button>
            );
          })}
        </div>

        <MusclePickerMap
          primaryMuscles={primaryMuscles}
          secondaryMuscles={secondaryMuscles}
          bodyModel={bodyModel}
          onChange={({ primaryMuscles: nextP, secondaryMuscles: nextS }) => {
            setPrimaryMuscles(nextP);
            setSecondaryMuscles(nextS);
          }}
        />

        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={2}
          placeholder="Nota breve (opcional)"
          className="w-full resize-none rounded-xl border border-[var(--line)] bg-[var(--bg-inset)] px-3 py-2.5 text-sm leading-relaxed text-[var(--ink)] placeholder:text-[var(--ink-faint)]"
        />

        <MediaLinksField links={mediaLinks} onChange={setMediaLinks} />

        {/* Collapsed progressive disclosure */}
        <details className="tr-disclosure border-t border-[var(--line)] pt-3">
          <summary className="cursor-pointer text-xs font-medium text-[var(--ink-soft)] hover:text-[var(--ink)]">
            + Más detalles
          </summary>
          <div className="mt-4 space-y-4">
            <div className="space-y-1.5">
              <span className="text-[11px] text-[var(--ink-faint)]">Patrón</span>
              <div className="flex flex-wrap gap-1.5">
                {MOVEMENT_PATTERNS.map((p) => {
                  const active = pattern === p;
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPattern(p)}
                      className={`cursor-pointer rounded-full px-3 py-1 text-xs transition-colors ${
                        active
                          ? 'bg-[var(--accent)] font-medium text-[var(--accent-ink)]'
                          : 'bg-[var(--bg-inset)] text-[var(--ink-soft)] hover:text-[var(--ink)]'
                      }`}
                    >
                      {MOVEMENT_PATTERN_LABELS_ES[p]}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-[11px] text-[var(--ink-faint)]">Equipo</span>
              <div className="flex flex-wrap gap-1.5">
                {TRAINING_EQUIPMENT.map((eq) => {
                  const active = equipment === eq;
                  return (
                    <button
                      key={eq}
                      type="button"
                      onClick={() => setEquipment(eq)}
                      className={`cursor-pointer rounded-full px-3 py-1 text-xs transition-colors ${
                        active
                          ? 'bg-[var(--accent)] font-medium text-[var(--accent-ink)]'
                          : 'bg-[var(--bg-inset)] text-[var(--ink-soft)] hover:text-[var(--ink)]'
                      }`}
                    >
                      {TRAINING_EQUIPMENT_LABELS_ES[eq]}
                    </button>
                  );
                })}
              </div>
            </div>

            {otherExercises.length > 0 && (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <span className="text-[11px] text-[var(--ink-faint)]">Más fácil</span>
                  <div className="flex flex-wrap gap-1.5">
                    {otherExercises.slice(0, 12).map((e) => {
                      const active = easierId === e.id;
                      return (
                        <button
                          key={e.id}
                          type="button"
                          onClick={() => setEasierId(active ? '' : e.id)}
                          className={`cursor-pointer rounded-full px-2.5 py-1 text-xs transition-colors ${
                            active
                              ? 'bg-[var(--accent)] font-medium text-[var(--accent-ink)]'
                              : 'bg-[var(--bg-inset)] text-[var(--ink-soft)]'
                          }`}
                        >
                          {e.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="space-y-1.5">
                  <span className="text-[11px] text-[var(--ink-faint)]">Más difícil</span>
                  <div className="flex flex-wrap gap-1.5">
                    {otherExercises.slice(0, 12).map((e) => {
                      const active = harderId === e.id;
                      return (
                        <button
                          key={e.id}
                          type="button"
                          onClick={() => setHarderId(active ? '' : e.id)}
                          className={`cursor-pointer rounded-full px-2.5 py-1 text-xs transition-colors ${
                            active
                              ? 'bg-[var(--accent)] font-medium text-[var(--accent-ink)]'
                              : 'bg-[var(--bg-inset)] text-[var(--ink-soft)]'
                          }`}
                        >
                          {e.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        </details>
      </div>
    </TrainingSheet>
    <TrainingConfirmDeleteSheet
      spec={
        confirmDeleteOpen && exercise && onDelete
          ? {
              title: '¿Borrar este ejercicio?',
              description: `Se quitará "${exercise.name}" de tus ejercicios y de las rutinas donde aparezca.`,
              confirmLabel: 'Borrar ejercicio',
              onConfirm: () => {
                onDelete(exercise.id);
                onClose();
              },
            }
          : null
      }
      onClose={() => setConfirmDeleteOpen(false)}
    />
    </>
  );
}
