import { useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Pencil, X } from 'lucide-react';
import {
  buildQuickSession,
  getLastExerciseMark,
  inferQuickPattern,
  type BodyFeelAfter,
  type CalisthenicsExercise,
  type QuickSessionDraftItem,
  type QuickSessionPatternId,
  type WorkoutSession,
} from '@laifos/core';
import { Button, IconButton, Input } from '../../components/ui/Controls';
import { MotionSheet } from '../../components/ui/MotionSheet';
import { SPRING_TACTILE } from '../../lib/motion';
import { triggerHaptic } from '../../lib/sound-haptics';
import { matchesExercise, normalizeExerciseText } from './discoveryCatalog';
import { QuickSessionItemRow } from './QuickSessionItemRow';
import { QuickSessionPicker } from './QuickSessionPicker';

const DEFAULT_TITLE = 'Sesión libre';

const FEEL_CHIPS: Array<{ id: BodyFeelAfter; label: string }> = [
  { id: 'energized', label: 'Energía' },
  { id: 'good', label: 'Bien' },
  { id: 'tired', label: 'Cansado' },
  { id: 'drained', label: 'Sin pila' },
];

export function QuickSessionSheet({
  exercises,
  sessions,
  onSave,
  onClose,
}: {
  exercises: readonly CalisthenicsExercise[];
  sessions: readonly WorkoutSession[];
  onSave: (session: WorkoutSession) => void;
  onClose: () => void;
}) {
  const reduced = useReducedMotion();
  const [title, setTitle] = useState(DEFAULT_TITLE);
  const [day, setDay] = useState<'today' | 'yesterday'>('today');
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<QuickSessionDraftItem[]>([]);
  const [adHocPattern, setAdHocPattern] = useState<QuickSessionPatternId>('push');
  const [adHocPatternTouched, setAdHocPatternTouched] = useState(false);
  const [bodyFeelAfter, setBodyFeelAfter] = useState<BodyFeelAfter | undefined>(undefined);

  const recentExerciseOrder = useMemo(() => {
    const order = new Map<string, number>();
    const sorted = [...sessions]
      .filter((s) => !s.deletedAt)
      .sort((a, b) => Date.parse(b.finishedAt) - Date.parse(a.finishedAt));
    for (const s of sorted) {
      for (const e of s.entries) {
        if (!order.has(e.exerciseId)) order.set(e.exerciseId, order.size);
      }
    }
    return order;
  }, [sessions]);

  const addedIds = useMemo(() => new Set(items.map((it) => it.exerciseId)), [items]);

  const suggestions = useMemo(() => {
    const pool = exercises
      .filter((ex) => !ex.deletedAt && !addedIds.has(ex.id))
      .sort((a, b) => {
        const ra = recentExerciseOrder.get(a.id) ?? Number.MAX_SAFE_INTEGER;
        const rb = recentExerciseOrder.get(b.id) ?? Number.MAX_SAFE_INTEGER;
        return ra !== rb ? ra - rb : a.name.localeCompare(b.name, 'es');
      });
    const clean = query.trim();
    if (!clean) return pool.slice(0, 14);
    return pool.filter((ex) => matchesExercise(ex, clean)).slice(0, 12);
  }, [exercises, addedIds, recentExerciseOrder, query]);

  const trimmedQuery = query.trim();
  const normalizedQuery = normalizeExerciseText(trimmedQuery);
  const exactExists =
    !normalizedQuery ||
    exercises.some((ex) => !ex.deletedAt && normalizeExerciseText(ex.name) === normalizedQuery) ||
    items.some((it) => normalizeExerciseText(it.name) === normalizedQuery);

  const activeAdHocPattern: QuickSessionPatternId = adHocPatternTouched
    ? adHocPattern
    : inferQuickPattern(trimmedQuery);

  const addCatalogExercise = (ex: CalisthenicsExercise) => {
    triggerHaptic('selection');
    const mark = getLastExerciseMark(ex.id, sessions, ex.mode);
    setItems((prev) => [
      ...prev,
      {
        exerciseId: ex.id,
        name: ex.name,
        mode: ex.mode,
        setsCount: mark.setsCount,
        repsOrSec: mark.repsOrSec,
        detailed: false,
        detailedSets: [],
        isAdHoc: false,
      },
    ]);
    setQuery('');
    setAdHocPatternTouched(false);
  };

  const addAdHocExercise = () => {
    if (!trimmedQuery) return;
    triggerHaptic('selection');
    setItems((prev) => [
      ...prev,
      {
        exerciseId: `adhoc-${crypto.randomUUID()}`,
        name: trimmedQuery,
        mode: 'reps',
        setsCount: 3,
        repsOrSec: 12,
        detailed: false,
        detailedSets: [],
        isAdHoc: true,
        quickPattern: activeAdHocPattern,
      },
    ]);
    setQuery('');
    setAdHocPatternTouched(false);
  };

  const updateItem = (idx: number, patch: Partial<QuickSessionDraftItem>) => {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  };

  const removeItem = (idx: number) => {
    setItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSave = () => {
    if (items.length === 0) return;
    triggerHaptic('medium');
    const session = buildQuickSession({
      title,
      day,
      items,
      exercises,
      bodyFeelAfter,
    });
    onSave(session);
  };

  return (
    <MotionSheet open label="Sesión libre" size="md" flexLayout onClose={onClose}>
      <div className="training-scope shrink-0 px-4 pt-3 pb-3 sm:px-6 sm:pt-5" data-sheet-grip>
        <div className="mb-2.5 flex justify-center sm:hidden">
          <span className="h-1 w-10 rounded-full bg-[var(--line)]" aria-hidden="true" />
        </div>
        <header className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-1.5">
            <Input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onFocus={(e) => {
                if (e.currentTarget.value === DEFAULT_TITLE) e.currentTarget.select();
              }}
              onBlur={() => {
                if (!title.trim()) setTitle(DEFAULT_TITLE);
              }}
              aria-label="Título de la sesión"
              maxLength={80}
              className="min-w-0 flex-1 truncate rounded-lg bg-transparent px-1 py-0.5 text-lg font-semibold tracking-tight text-[var(--ink)] placeholder:text-[var(--ink-faint)] focus-visible:bg-[var(--bg-inset)]"
            />
            <Pencil size={13} className="shrink-0 text-[var(--ink-faint)]" aria-hidden="true" />
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <div className="relative flex rounded-full bg-[var(--bg-inset)] p-0.5 text-xs" role="group" aria-label="Fecha de la sesión">
              {([['today', 'Hoy'], ['yesterday', 'Ayer']] as const).map(([id, label]) => {
                const active = day === id;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      triggerHaptic('selection');
                      setDay(id);
                    }}
                    className={`relative z-10 !min-h-8 !min-w-0 cursor-pointer rounded-full px-2.5 text-xs font-medium transition-colors ${
                      active ? 'text-[var(--ink)]' : 'text-[var(--ink-soft)]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="quick-session-day"
                        transition={reduced ? { duration: 0 } : SPRING_TACTILE}
                        className="absolute inset-0 -z-10 rounded-full bg-[var(--bg-elevated)]"
                      />
                    )}
                    {label}
                  </button>
                );
              })}
            </div>
            <IconButton
              type="button"
              variant="close"
              aria-label="Cerrar"
              onClick={onClose}
              className="!min-h-9 !min-w-9"
            >
              <X size={16} />
            </IconButton>
          </div>
        </header>
      </div>

      <div className="training-scope min-h-0 min-w-0 flex-1 space-y-3 overflow-y-auto overflow-x-clip overscroll-contain px-4 pb-4 sm:px-6">
        <QuickSessionPicker
          query={query}
          suggestions={suggestions}
          trimmedQuery={trimmedQuery}
          exactExists={exactExists}
          activeAdHocPattern={activeAdHocPattern}
          onQueryChange={(next) => {
            setQuery(next);
            setAdHocPatternTouched(false);
          }}
          onAddCatalog={addCatalogExercise}
          onAddAdHoc={addAdHocExercise}
          onChangeAdHocPattern={(pattern) => {
            setAdHocPattern(pattern);
            setAdHocPatternTouched(true);
          }}
        />

        {items.length > 0 ? (
          <ul className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
            {items.map((item, idx) => (
              <QuickSessionItemRow
                key={item.exerciseId}
                item={item}
                onUpdate={(patch) => updateItem(idx, patch)}
                onRemove={() => removeItem(idx)}
              />
            ))}
          </ul>
        ) : (
          <p className="border-t border-[var(--line)] py-6 text-center text-xs text-[var(--ink-faint)]">
            Toca un ejercicio arriba para añadirlo.
          </p>
        )}
      </div>

      <footer className="training-scope shrink-0 space-y-2.5 border-t border-[var(--line)] bg-[var(--bg-elevated)] px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] sm:px-6 sm:pb-4">
        <div
          data-no-swipe="true"
          className="flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          role="group"
          aria-label="Sensación después"
        >
          {FEEL_CHIPS.map((chip) => {
            const active = bodyFeelAfter === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  triggerHaptic('selection');
                  setBodyFeelAfter((prev) => (prev === chip.id ? undefined : chip.id));
                }}
                className={`tr-press !min-h-8 !min-w-0 shrink-0 cursor-pointer whitespace-nowrap rounded-full px-3 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-[var(--ink)] text-[var(--bg-canvas)]'
                    : 'bg-[var(--bg-inset)] text-[var(--ink-soft)] hover:text-[var(--ink)]'
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>
        <Button
          type="button"
          variant="primary"
          disabled={items.length === 0}
          onClick={handleSave}
          className="min-h-12 w-full rounded-full text-sm font-medium disabled:opacity-45"
        >
          Guardar sesión
        </Button>
      </footer>
    </MotionSheet>
  );
}
