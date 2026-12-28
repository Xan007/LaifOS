import { useDeferredValue, useMemo, useState } from 'react';
import { matchesExercise, normalizeExerciseText } from './discoveryCatalog';
import { motion, useReducedMotion } from 'motion/react';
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

function ExerciseTile({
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
        className="tr-press group flex h-full min-h-[4.25rem] w-full cursor-pointer items-center justify-between gap-3 rounded-2xl bg-[var(--bg-elevated)] px-3.5 py-3 text-left transition-colors hover:bg-[var(--bg-inset)]"
      >
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center gap-2">
            <p className="truncate text-sm font-medium text-[var(--ink)] transition-colors group-hover:text-[var(--accent)]">
              {exercise.name}
            </p>
            {isHold && (
              <span className="shrink-0 rounded-full bg-[var(--bg-inset)] px-2 py-0.5 text-[10px] font-medium text-[var(--ink-soft)] group-hover:bg-[var(--bg-elevated)]">
                Tiempo
              </span>
            )}
          </div>
          {muscleText && (
            <p className="truncate text-xs text-[var(--ink-faint)]">{muscleText}</p>
          )}
        </div>
        <ChevronRight
          size={15}
          className="shrink-0 text-[var(--ink-faint)] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[var(--ink-soft)]"
        />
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
  const reduced = useReducedMotion();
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
      return matchesExercise(ex, q) || normalizeExerciseText(labelByKey.get(cat) ?? '').includes(normalizeExerciseText(q));
    });
    return groupExercisesByCategory(matching);
  }, [exercises, deferredQuery, effectiveCategory]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between md:gap-4">
        <div className="relative md:w-64 lg:w-72 md:shrink-0">
          <Search
            size={14}
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[var(--ink-faint)]"
          />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Buscar ejercicio, músculo o equipo" placeholder="Ejercicio, músculo o equipo"
            className="min-h-10 w-full rounded-xl bg-[var(--bg-inset)] pr-3 pl-9 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)]"
          />
        </div>

        {availableCategories.length > 0 && (
          <div
            data-no-swipe="true"
            role="group"
            aria-label="Filtrar ejercicios por categoría"
            className="flex min-w-0 items-center gap-1.5 overflow-x-auto pr-4 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:flex-1 md:flex-wrap md:justify-end md:gap-2 md:overflow-visible md:pr-0"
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
                  className={`relative isolate inline-flex h-8 shrink-0 cursor-pointer items-center whitespace-nowrap rounded-full px-3 text-xs font-medium transition-colors ${
                    active
                      ? 'text-[var(--ink)]'
                      : 'text-[var(--ink-soft)] hover:bg-[var(--bg-elevated)] hover:text-[var(--ink)]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="exercise-category-chip"
                      transition={reduced ? { duration: 0 } : SPRING_TACTILE}
                      className="absolute inset-0 -z-10 rounded-full bg-[var(--bg-inset)]"
                    />
                  )}
                  <span>{chip.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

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
              className="space-y-2.5"
            >
              <div className="flex items-baseline justify-between gap-2 border-b border-[var(--line)] pb-1.5">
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
              <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {group.items.map((ex) => (
                  <ExerciseTile key={ex.id} exercise={ex} onSelect={onSelectExercise} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
