import { Play } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { triggerHaptic } from '../../lib/sound-haptics';
import { useState } from 'react';
import {
  buildShortSessionTemplate, isExerciseCompatibleWithEquipment,
  type CalisthenicsExercise, type TodayEquipmentSelection, type WorkoutTemplate,
} from '@laifos/core';
import { Button } from '../../components/ui/Controls';
import { TrainingSheet } from './TrainingSheet';

const places = [
  { label: 'Mi equipo', gear: null },
  { label: 'Solo suelo', gear: ['none'] },
  { label: 'Parque', gear: ['none', 'pullup_bar', 'parallettes'] },
] as const;

export function WorkoutCheck({ template, exercises, equipment, close, start }: {
  template: WorkoutTemplate;
  exercises: readonly CalisthenicsExercise[];
  equipment: TodayEquipmentSelection;
  close: () => void;
  start: (routine: WorkoutTemplate, gentle?: boolean) => void;
}) {
  const reduced = useReducedMotion();
  const [place, select] = useState(0);
  const [soft, setSoft] = useState(false);
  const preset = places[place]?.gear;
  const gear = preset ? [...preset] : equipment;
  const routine = soft ? buildShortSessionTemplate(template, exercises) : template;
  const skipped: string[] = [];
  const items = routine.exercises.flatMap((item, index) => {
    const exercise = exercises.find(ex => ex.id === item.exerciseId);
    if (!exercise || isExerciseCompatibleWithEquipment(exercise, gear)) return [item];
    const original = exercises.find(ex => ex.id === template.exercises[index]?.exerciseId);
    if (original && isExerciseCompatibleWithEquipment(original, gear)) {
      return [{ ...item, exerciseId: original.id }];
    }
    skipped.push(original?.name ?? exercise.name);
    return [];
  });
  const choices = (label: string, options: string[], index: number, choose: (i: number) => void) => (
    <div role="group" aria-label={label}>
      <p className="mb-1 text-sm text-[var(--ink-soft)]">{label}</p>
      <div className="flex rounded-full bg-[var(--bg-inset)] p-1">
        {options.map((option, i) => (
          <button key={option} type="button" aria-pressed={index === i}
            className="relative min-h-11 flex-1 rounded-full text-sm text-[var(--ink-soft)] aria-pressed:text-[var(--ink)]"
            onClick={event => {
              if (index === i) return;
              if (event.detail) triggerHaptic('selection');
              choose(i);
            }}>
            {index === i && <motion.span layoutId={reduced ? undefined : 'today-' + label}
              transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
              className="absolute inset-0 rounded-full bg-[var(--bg-elevated)]" />}
            <span className="relative">{option}</span>
          </button>
        ))}
      </div>
    </div>
  );
  return (
    <TrainingSheet size="sm" title="Adaptar hoy" close={close}
      footer={<Button variant="primary" className="tr-press flex w-full items-center justify-center gap-2 disabled:opacity-50"
        disabled={!items.length} onClick={() => start({ ...routine, exercises: items }, soft)}>
        <Play size={15} />{soft ? 'Empezar suave' : 'Empezar'}
      </Button>}>
      <div className="space-y-4">
        {choices('Lugar', places.map(p => p.label), place, select)}
        {choices('Energía', ['Normal', 'Baja'], Number(soft), i => setSoft(!!i))}
        <div aria-live="polite" className="space-y-1 text-sm text-[var(--ink-soft)]">
          <p className="font-medium text-[var(--ink)]">{items.length ? items.length + (items.length === 1 ? ' ejercicio' : ' ejercicios') : 'Prueba con otro equipo'}</p>
          {items.length > 0 && soft && <p>Máximo dos series, con menos repeticiones o tiempo.</p>}
          {items.length > 0 && skipped.length > 0 && <details>
            <summary className="cursor-pointer">Sin equipo para {skipped.length}</summary>
            <p>{skipped.join(', ')}</p>
          </details>}
        </div>
      </div>
    </TrainingSheet>
  );
}
