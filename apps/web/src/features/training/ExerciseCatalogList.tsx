import { useDeferredValue, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { ChevronRight, Search } from 'lucide-react';
import {
  MUSCLE_LABELS_ES,
  type CalisthenicsExercise,
  type MovementPattern,
} from '@laifos/core';
import { Input } from '../../components/ui/Controls';
import { SPRING_TACTILE } from '../../lib/motion';

export type ExerciseCategoryKey = 'push' | 'pull' | 'legs' | 'core' | 'mobility' | 'other';

export interface ExerciseCategoryGroup {
  key: ExerciseCategoryKey;
  label: string;
  items: CalisthenicsExercise[];
}

export const EXERCISE_CATEGORIES: ReadonlyArray<{ key: ExerciseCategoryKey; label: string }> = [
  { key: 'push', label: 'Empuje' },
  { key: 'pull', label: 'Tirón' },
  { key: 'legs', label: 'Pierna' },
  { key: 'core', label: 'Core' },
  { key: 'mobility', label: 'Movilidad' },
  { key: 'other', label: 'Otros' },
];

export function categoryForPattern(pattern: MovementPattern): ExerciseCategoryKey {
  if (pattern === 'push_h' || pattern === 'push_v') return 'push';
  if (pattern === 'pull_v' || pattern === 'pull_h') return 'pull';
  if (pattern === 'legs') return 'legs';
  if (pattern === 'core') return 'core';
  if (pattern === 'mobility') return 'mobility';
  return 'other';
}

export function groupExercisesByCategory(
  exercises: readonly CalisthenicsExercise[],
): ExerciseCategoryGroup[] {
  const buckets = new Map<ExerciseCategoryKey, CalisthenicsExercise[]>();
  for (const ex of exercises) {
    const key = categoryForPattern(ex.pattern);
    const list = buckets.get(key);
    if (list) list.push(ex);
    else buckets.set(key, [ex]);
  }
  return EXERCISE_CATEGORIES.flatMap((cat) => {
    const items = buckets.get(cat.key);
    return items && items.length > 0 ? [{ key: cat.key, label: cat.label, items }] : [];
  });
}

function ExerciseRow({
  exercise,
  onSelect,
}: {
  exercise: CalisthenicsExercise;
  onSelect: (id: string) => void;
}) {
  const muscleText = exercise.primaryMuscles.map((m) => MUSCLE_LABELS_ES[m]).join(', ');
  const isHold = exercise.mode === 'hold';

  return (
    <li>
      <button
        type="button"
        onClick={() => onSelect(exercise.id)}
        className="group flex min-h-14 w-full cursor-pointer items-center justify-between gap-3 py-2.5 text-left"
      >
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-[var(--ink)] transition-colors group-hover:text-[var(--accent)]">
            {exercise.name}
          </p>
          {(muscleText || isHold) && (
            <div className="mt-0.5 flex items-center gap-2">
              {muscleText && (
                <span className="truncate text-xs text-[var(--ink-faint)]">{muscleText}</span>
              )}
              {isHold && (
                <span className="shrink-0 rounded-full bg-[var(--bg-inset)] px-2 py-0.5 text-[10px] font-medium text-[var(--ink-soft)]">
                  Tiempo
                </span>
              )}
            </div>
          )}
        </div>
        <ChevronRight size={16} className="shrink-0 text-[var(--ink-faint)]" />
      </button>
    </li>
  );
}

export function ExerciseCatalogList({
  exercises,
  onSelectExercise,
}: {
  exercises: readonly CalisthenicsExercise[];
  onSelectExercise: (id: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'all' | ExerciseCategoryKey>('all');
  const deferredQuery = useDeferredValue(query);

  const availableCategories = useMemo(() => {
    const present = new Set<ExerciseCategoryKey>(exercises.map((ex) => categoryForPattern(ex.pattern)));
    return EXERCISE_CATEGORIES.filter((cat) => present.has(cat.key));
  }, [exercises]);

  const effectiveCategory =
    selectedCategory === 'all' || availableCategories.some((cat) => cat.key === selectedCategory)
      ? selectedCategory
      : 'all';

  const filteredSections = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    const labelByKey = new Map(EXERCISE_CATEGORIES.map((c) => [c.key, c.label.toLowerCase()]));
    const matching = exercises.filter((ex) => {
      const cat = categoryForPattern(ex.pattern);
      if (effectiveCategory !== 'all' && cat !== effectiveCategory) return false;
      if (!q) return true;
      return (
        ex.name.toLowerCase().includes(q) ||
        Boolean(ex.alias?.toLowerCase().includes(q)) ||
        (labelByKey.get(cat) ?? '').includes(q) ||
        ex.primaryMuscles.some((m) => MUSCLE_LABELS_ES[m].toLowerCase().includes(q)) ||
        ex.secondaryMuscles.some((m) => MUSCLE_LABELS_ES[m].toLowerCase().includes(q))
      );
    });
    return groupExercisesByCategory(matching);
  }, [exercises, deferredQuery, effectiveCategory]);

  return (
    <div className="space-y-4">
      <div className="relative">
        <Search
          size={14}
          className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[var(--ink-faint)]"
        />
        <Input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar ejercicio o músculo"
          className="min-h-10 w-full rounded-xl bg-[var(--bg-inset)] pr-3 pl-9 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)]"
        />
      </div>

      {availableCategories.length > 0 && (
        <div
          data-no-swipe="true"
          role="group"
          aria-label="Filtrar ejercicios por categoría"
          className="flex min-w-0 items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {[
            { key: 'all' as const, label: 'Todos' },
            ...availableCategories,
          ].map((chip) => {
            const active = effectiveCategory === chip.key;
            return (
              <button
                key={chip.key}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedCategory(chip.key)}
                className={`relative inline-flex h-8 shrink-0 cursor-pointer items-center whitespace-nowrap rounded-full px-3 text-xs font-medium transition-colors ${
                  active
                    ? 'text-[var(--ink)]'
                    : 'text-[var(--ink-soft)] hover:bg-[var(--bg-elevated)] hover:text-[var(--ink)]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="exercise-category-chip"
                    transition={SPRING_TACTILE}
                    className="absolute inset-0 -z-10 rounded-full bg-[var(--bg-inset)]"
                  />
                )}
                <span>{chip.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {filteredSections.length === 0 ? (
        <p className="py-10 text-center text-sm text-[var(--ink-faint)]">
          No hay ejercicios que coincidan.
        </p>
      ) : (
        <div className="space-y-6">
          {filteredSections.map((group) => (
            <section
              key={group.key}
              aria-labelledby={`exercise-group-${group.key}`}
              className="space-y-1.5"
            >
              <div className="flex items-baseline justify-between gap-2">
                <h3
                  id={`exercise-group-${group.key}`}
                  className="text-xs font-medium text-[var(--ink-soft)]"
                >
                  {group.label}
                </h3>
                <span className="text-[11px] tabular-nums text-[var(--ink-faint)]">
                  {group.items.length}
                </span>
              </div>
              <ul className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
                {group.items.map((ex) => (
                  <ExerciseRow key={ex.id} exercise={ex} onSelect={onSelectExercise} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
