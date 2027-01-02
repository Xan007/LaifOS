import { useEffect, useMemo, useState } from 'react';
import {
  getSupersetGroups,
  type CalisthenicsExercise,
  type WorkoutTemplate,
} from '@laifos/core';

const MOBILE_PREVIEW_LIMIT = 3;

export function TrainingExercisePreviewList({
  template,
  exercises,
  todayOverrides,
  isDesktop = true,
  onHoverExercise,
  onSelectExercise,
}: {
  template: WorkoutTemplate;
  exercises: readonly CalisthenicsExercise[];
  todayOverrides: Readonly<Record<number, string>>;
  isDesktop?: boolean;
  onHoverExercise?: (ex: CalisthenicsExercise | null) => void;
  onSelectExercise?: (id: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    setExpanded(false);
  }, [template.id]);

  const exById = useMemo(() => new Map(exercises.map((e) => [e.id, e])), [exercises]);
  const groupMap = useMemo(() => getSupersetGroups(template.exercises), [template.exercises]);
  const isMobility = template.kind === 'mobility';

  if (template.exercises.length === 0) {
    return (
      <p className="py-3 text-sm text-[var(--ink-faint)]">
        Aún no hay ejercicios en esta rutina.
      </p>
    );
  }

  const limit = isDesktop ? 6 : MOBILE_PREVIEW_LIMIT;
  const shouldTruncate = !expanded && template.exercises.length > limit;
  const visibleItems = shouldTruncate
    ? template.exercises.slice(0, limit)
    : template.exercises;

  return (
    <div className="space-y-1.5">
      <ul
        className="divide-y divide-[var(--line)] border-y border-[var(--line)]"
        onPointerLeave={() => onHoverExercise?.(null)}
      >
        {visibleItems.map((item, idx) => {
          const resolvedId = todayOverrides[idx] ?? item.exerciseId;
          const ex = exById.get(resolvedId);
          const isHold = isMobility || ex?.mode === 'hold';
          const metric = isMobility
            ? `${item.targetRepsOrSec} s`
            : isHold
              ? `${item.targetSets} × ${item.targetRepsOrSec} s`
              : `${item.targetSets} × ${item.targetRepsOrSec}`;
          const groupInfo = groupMap.get(idx);

          return (
            <li
              key={`${resolvedId}-${idx}`}
              onPointerEnter={(e) => {
                if (e.pointerType === 'mouse' && window.matchMedia?.('(hover: hover)').matches) {
                  onHoverExercise?.(ex ?? null);
                }
              }}
              className={groupInfo ? 'border-l-2 border-l-[var(--accent)]/60 pl-3' : ''}
            >
              <button
                type="button"
                disabled={!ex || !onSelectExercise}
                onClick={() => ex && onSelectExercise?.(ex.id)}
                className="tr-exercise-line group flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 rounded-lg py-2.5 text-left transition-colors hover:text-[var(--ink)] disabled:cursor-default lg:min-h-10 lg:py-2"
              >
                <span aria-hidden className="text-xs text-[var(--ink-soft)]">{String(idx + 1).padStart(2, '0')}</span>
                <div className="min-w-0 flex-1">
                  {groupInfo?.isFirst && (
                    <span className="mb-0.5 block text-xs font-medium tracking-[0.06em] uppercase text-[var(--accent)]">
                      {groupInfo.labelEs}
                    </span>
                  )}
                  <span className="block break-words text-sm sm:text-base text-[var(--ink)] group-hover:text-[var(--accent)]">
                    {ex?.name ?? 'Ejercicio'}
                  </span>
                </div>
                <span className="shrink-0 text-sm font-medium tabular-nums text-[var(--ink-soft)]">
                  {metric}
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      {shouldTruncate && (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="min-h-11 cursor-pointer text-sm text-[var(--ink-soft)] transition-colors hover:text-[var(--ink)] hover:underline"
        >
          Ver los {template.exercises.length} ejercicios
        </button>
      )}
    </div>
  );
}
