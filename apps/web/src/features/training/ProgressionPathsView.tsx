import { useDeferredValue, useMemo, useState, useSyncExternalStore } from 'react';
import { ExternalLink } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import type { CalisthenicsExercise } from '@laifos/core';
import { timing } from '../../lib/motion';
import { ExerciseFilters, ExerciseHeading, ExerciseRow, NoExerciseMatches } from './ExerciseBrowser';
import {
  KNOWLEDGE_META,
  PROGRESSION_PATHS,
  SKILL_LEVEL_LABELS_ES,
  matchesExercise,
  resolveKnowledgeExerciseId,
  type SkillLevel,
} from './discoveryCatalog';
import { ProgressionInspector } from './ProgressionInspector';

const inspectorQuery = '(min-width: 64rem)';
function subscribeInspector(notify: () => void) {
  const media = window.matchMedia?.(inspectorQuery);
  media?.addEventListener('change', notify);
  return () => media?.removeEventListener('change', notify);
}
const showInspector = () => Boolean(window.matchMedia?.(inspectorQuery).matches);

const TIER_ORDER: readonly SkillLevel[] = ['inicio', 'base', 'intermedio', 'avanzado'];

export function ProgressionPathsView({
  catalog,
  savedExercises,
  bodyModel,
  query,
  onQueryChange,
  onOpenDetail,
  onQuickAdd,
  onOpenSaved,
}: {
  catalog: readonly CalisthenicsExercise[];
  savedExercises: readonly CalisthenicsExercise[];
  bodyModel?: 'male' | 'female';
  query: string;
  onQueryChange: (next: string) => void;
  onOpenDetail: (id: string) => void;
  onQuickAdd?: (ex: CalisthenicsExercise) => void;
  onOpenSaved: (id: string) => void;
}) {
  const reduced = useReducedMotion();
  const desktop = useSyncExternalStore(subscribeInspector, showInspector, () => false);
  const [activePathId, setActivePathId] = useState(PROGRESSION_PATHS[0]!.id);
  const [inspectedId, setInspectedId] = useState('');
  const deferredQuery = useDeferredValue(query.trim());

  const byId = useMemo(() => new Map(catalog.map((ex) => [ex.id, ex])), [catalog]);
  const savedById = useMemo(() => new Map(savedExercises.map((ex) => [ex.id, ex])), [savedExercises]);
  const savedByKnowledgeId = useMemo(() => {
    const map = new Map<string, CalisthenicsExercise>();
    for (const ex of savedExercises) {
      const kId = resolveKnowledgeExerciseId(ex);
      if (kId && !map.has(kId)) map.set(kId, ex);
    }
    return map;
  }, [savedExercises]);
  const findOwned = (ex: CalisthenicsExercise) =>
    savedById.get(ex.id) ?? savedByKnowledgeId.get(ex.id);

  const activePath = PROGRESSION_PATHS.find((p) => p.id === activePathId) ?? PROGRESSION_PATHS[0]!;
  const pathItems = useMemo(
    () =>
      activePath.exerciseIds
        .map((id) => byId.get(id))
        .filter((ex): ex is CalisthenicsExercise => Boolean(ex)),
    [activePath, byId],
  );

  const searchMatches = useMemo(() => {
    if (!deferredQuery) return null;
    return catalog.filter((ex) => matchesExercise(ex, deferredQuery));
  }, [catalog, deferredQuery]);

  const visibleList = searchMatches ?? pathItems;
  const inspected = visibleList.find((ex) => ex.id === inspectedId) ?? visibleList[0];
  const ownedInPath = pathItems.filter(findOwned);
  const lastOwned = ownedInPath.at(-1);
  const nextStep = pathItems[lastOwned ? pathItems.indexOf(lastOwned) + 1 : 0];

  const groupedTiers = useMemo(() => {
    const groups: Array<{ level: SkillLevel; items: CalisthenicsExercise[] }> = [];
    for (const tier of TIER_ORDER) {
      const items = pathItems.filter((ex) => (KNOWLEDGE_META[ex.id]?.level ?? 'base') === tier);
      if (items.length > 0) groups.push({ level: tier, items });
    }
    return groups;
  }, [pathItems]);

  const jumpToExercise = (id: string) => {
    const ownerPath = PROGRESSION_PATHS.find((p) => p.exerciseIds.includes(id));
    if (ownerPath) {
      onQueryChange('');
      setActivePathId(ownerPath.id);
    } else {
      onQueryChange(byId.get(id)?.name ?? '');
    }
    setInspectedId(id);
  };

  const renderRow = (ex: CalisthenicsExercise) => {
    const meta = KNOWLEDGE_META[ex.id];
    return (
      <ExerciseRow
        key={ex.id}
        exercise={ex}
        selected={inspected?.id === ex.id}
        saved={Boolean(findOwned(ex))}
        next={!searchMatches && nextStep?.id === ex.id}
        level={searchMatches && meta ? SKILL_LEVEL_LABELS_ES[meta.level] : undefined}
        onInspect={desktop ? setInspectedId : undefined}
        onOpen={desktop ? setInspectedId : onOpenDetail}
        onAdd={onQuickAdd}
      />
    );
  };

  return (
    <div className="space-y-4">
      <ExerciseFilters
        query={query}
        onQueryChange={onQueryChange}
        label="Rutas de progresión"
        options={PROGRESSION_PATHS.map((path) => ({ key: path.id, label: path.tabLabel ?? path.title }))}
        active={searchMatches ? null : activePath.id}
        onSelect={(id) => {
          onQueryChange('');
          setInspectedId('');
          setActivePathId(id);
        }}
      />
      {!visibleList.length && <NoExerciseMatches />}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:items-start">
        <div className="min-w-0">
          {searchMatches ? (
            searchMatches.length > 0 && (
              <section className="space-y-1">
                <ExerciseHeading title="Resultados">{searchMatches.length}</ExerciseHeading>
                <ul>{searchMatches.map(renderRow)}</ul>
              </section>
            )
          ) : (
            <motion.div
              key={activePath.id}
              initial={reduced ? false : { opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={timing.quick}
              className="space-y-4"
            >
              <header className="flex items-baseline justify-between gap-3">
                <div>
                  <h3 className="text-base font-semibold text-[var(--ink)]">{activePath.title}</h3>
                  <p className="text-xs text-[var(--ink-soft)]">{activePath.subtitle}</p>
                </div>
                <span className="shrink-0 text-xs text-[var(--ink-soft)] tabular-nums">
                  {ownedInPath.length} de {pathItems.length} en tu lista
                </span>
              </header>
              {groupedTiers.map(({ level, items }) => (
                <section key={level} aria-label={SKILL_LEVEL_LABELS_ES[level]} className="space-y-1">
                  <ExerciseHeading title={SKILL_LEVEL_LABELS_ES[level]}>{items.length}</ExerciseHeading>
                  <ol className="relative before:absolute before:inset-y-8 before:left-4 before:w-px before:bg-[var(--line)]">
                    {items.map(renderRow)}
                  </ol>
                </section>
              ))}
            </motion.div>
          )}

          <p className="mt-5 border-t border-[var(--line)] pt-3 text-xs text-[var(--ink-soft)]">
            <a
              href="https://leverage.fit/es/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 underline decoration-[var(--line)] underline-offset-4 hover:text-[var(--ink)]"
            >
              Ver árbol visual 3D en leverage.fit/es <ExternalLink size={11} aria-hidden="true" />
            </a>
          </p>
        </div>

        {desktop && inspected && (
          <ProgressionInspector
            exercise={inspected}
            owned={findOwned(inspected)}
            bodyModel={bodyModel}
            onQuickAdd={onQuickAdd}
            onOpenSaved={onOpenSaved}
            onSelectById={jumpToExercise}
            byId={byId}
          />
        )}
      </div>
    </div>
  );
}
