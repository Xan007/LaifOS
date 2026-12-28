import { useMemo } from 'react';
import type { CalisthenicsExercise } from '@laifos/core';
import { discoveryLibrary, forLibrary, matchesExercise, normalizeExerciseText } from '../discoveryCatalog';

export function useRoutineSearch(
  index: ReadonlyMap<string, CalisthenicsExercise>, query: string, items: readonly { exerciseId: string }[], mobility: boolean, canImport: boolean,
) {
  const pool = useMemo(() => {
    const saved = Array.from(index.values());
    if (mobility) return saved.sort((a, b) => Number(b.pattern === 'mobility') - Number(a.pattern === 'mobility'));
    if (!canImport) return saved;
    const examples = discoveryLibrary(saved).map((ex) => forLibrary(ex, saved));
    const basics = ['ex-incline-pushup', 'ex-australian-row', 'ex-squat', 'ex-plank'];
    const rank = (exercise: CalisthenicsExercise) => {
      const position = basics.indexOf(exercise.id);
      return position === -1 ? basics.length : position;
    };
    return [...saved, ...examples.sort((a, b) => rank(a) - rank(b))];
  }, [index, mobility, canImport]);
  const text = normalizeExerciseText(query);
  const exact = (ex: CalisthenicsExercise) => normalizeExerciseText(ex.name) === text;
  const matches = pool.filter((ex) =>
    !items.some(item => item.exerciseId === ex.id) && matchesExercise(ex, text))
    .sort((a, b) => Number(exact(b)) - Number(exact(a))).slice(0, text ? 6 : 4);
  return { matches, exactExists: !text || pool.some(exact) };
}
