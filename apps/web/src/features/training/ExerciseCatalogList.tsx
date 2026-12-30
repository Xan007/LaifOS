import { useDeferredValue, useMemo, useState } from 'react';
import { matchesExercise, normalizeExerciseText } from './discoveryCatalog';
import type { CalisthenicsExercise, MovementPattern } from '@laifos/core';
import { ExerciseFilters, ExerciseHeading, ExerciseRow, NoExerciseMatches } from './ExerciseBrowser';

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
    const q = normalizeExerciseText(deferredQuery.trim());
    const labelByKey = new Map(EXERCISE_CATEGORIES.map((c) => [c.key, normalizeExerciseText(c.label)]));
    const matching = exercises.filter((ex) => {
      const cat = categoryForPattern(ex.pattern);
      if (effectiveCategory !== 'all' && cat !== effectiveCategory) return false;
      if (!q) return true;
      return matchesExercise(ex, q) || labelByKey.get(cat)?.includes(q);
    });
    return groupExercisesByCategory(matching);
  }, [exercises, deferredQuery, effectiveCategory]);

  return (
    <div className="space-y-4">
      <ExerciseFilters<'all' | ExerciseCategoryKey>
        query={query}
        onQueryChange={setQuery}
        label="Filtrar ejercicios por categoría"
        options={[{ key: 'all', label: 'Todos' }, ...availableCategories]}
        active={effectiveCategory}
        onSelect={setSelectedCategory}
      />
      {!filteredSections.length && <NoExerciseMatches />}
      {filteredSections.map((group) => (
        <section key={group.key} aria-label={group.label} className="space-y-1">
          <ExerciseHeading title={group.label}>{group.items.length}</ExerciseHeading>
          <ul className="grid grid-cols-1 gap-x-5 sm:grid-cols-2 lg:grid-cols-3">
            {group.items.map((ex) => (
              <ExerciseRow key={ex.id} exercise={ex} onOpen={onSelectExercise} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
