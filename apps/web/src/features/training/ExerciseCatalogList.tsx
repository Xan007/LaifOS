import { useDeferredValue, useId, useMemo, useState } from 'react';
import { matchesExercise, normalizeExerciseText } from './discoveryCatalog';
import type { CalisthenicsExercise, MovementPattern } from '@laifos/core';
import { ChevronDown } from 'lucide-react';
import { ExerciseSearch, ExerciseHeading, ExerciseRow, NoExerciseMatches } from './ExerciseBrowser';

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
  const [expanded, setExpanded] = useState<ExerciseCategoryKey | null>(null);
  const id = useId();
  const deferredQuery = useDeferredValue(query);
  const searching = Boolean(deferredQuery.trim());

  const filteredSections = useMemo(() => {
    const q = normalizeExerciseText(deferredQuery.trim());
    const labelByKey = new Map(EXERCISE_CATEGORIES.map((c) => [c.key, normalizeExerciseText(c.label)]));
    const matching = exercises.filter((ex) => {
      const cat = categoryForPattern(ex.pattern);
      if (!q) return true;
      return matchesExercise(ex, q) || labelByKey.get(cat)?.includes(q);
    });
    return groupExercisesByCategory(matching);
  }, [exercises, deferredQuery]);

  return (
    <div className="space-y-3">
      <ExerciseSearch query={query} onQueryChange={setQuery} />
      {!filteredSections.length && <NoExerciseMatches />}
      <div className="divide-y divide-[var(--line)]">
        {filteredSections.map((group) => {
          const collapsible = !searching && filteredSections.length > 1 && exercises.length > 6;
          const open = !collapsible || expanded === group.key;
          const listId = id + group.key;
          return (
            <section key={group.key} aria-label={group.label}>
              {collapsible ? (
                <button
                  type="button"
                  aria-expanded={open}
                  aria-controls={listId}
                  onClick={() => setExpanded(open ? null : group.key)}
                  className="flex !min-h-12 w-full cursor-pointer items-center gap-3 rounded-xl px-2 text-sm font-medium hover:bg-[var(--bg-inset)] aria-expanded:text-[var(--accent)]"
                >
                  {group.label}
                  <span className="ml-auto text-xs tabular-nums text-[var(--ink-soft)]">{group.items.length}</span>
                  <ChevronDown aria-hidden size={16} className={open ? 'rotate-180' : ''} />
                </button>
              ) : (
                <div className="pt-2"><ExerciseHeading title={group.label}>{group.items.length}</ExerciseHeading></div>
              )}
              <ul id={listId} className={`${open ? 'grid' : 'hidden'} tr-exercise-grid grid-cols-1 gap-x-5 sm:grid-cols-2 lg:grid-cols-3`} hidden={!open}>
                {group.items.map((ex) => (
                  <ExerciseRow key={ex.id} exercise={ex} onOpen={onSelectExercise} />
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
