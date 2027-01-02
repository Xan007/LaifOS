import { useMemo, useState } from 'react';
import { Check, Leaf, Pencil } from 'lucide-react';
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
import { Button, Input } from '../../components/ui/Controls';
import { PastDatePicker } from '../../components/ui/PastDatePicker';
import { Sheet } from '../../components/ui/Sheet';
import { triggerHaptic } from '../../lib/sound-haptics';
import { civil } from '../schedule/calendar';
import { matchesExercise, normalizeExerciseText } from './discoveryCatalog';
import { QuickSessionItemRow } from './QuickSessionItemRow';
import { QuickSessionPicker } from './QuickSessionPicker';

const DEFAULT_TITLE = 'Sesión libre';

const FEEL_CHIPS: Array<{ id: BodyFeelAfter; label: string }> = [
  { id: 'energized', label: 'Con energía' },
  { id: 'good', label: 'Bien' },
  { id: 'tired', label: 'Cansado' },
  { id: 'drained', label: 'Exigido' },
];

export function QuickSessionSheet({
  exercises,
  sessions,
  linkedHabitSummary,
  onSave,
  onAutoLinkSession,
  onClose,
}: {
  exercises: readonly CalisthenicsExercise[];
  sessions: readonly WorkoutSession[];
  linkedHabitSummary?: { label: string; quotaLabel?: string };
  onSave: (session: WorkoutSession, options?: { skipLink?: boolean }) => void;
  onAutoLinkSession?: (session: WorkoutSession, options?: { gentle?: boolean; skipLink?: boolean }) => void;
  onClose: () => void;
}) {
  const today = useMemo(() => civil(), []);
  const [title, setTitle] = useState(DEFAULT_TITLE);
  const [date, setDate] = useState<string>(today);
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<QuickSessionDraftItem[]>([]);
  const [adHocPattern, setAdHocPattern] = useState<QuickSessionPatternId>('push');
  const [adHocPatternTouched, setAdHocPatternTouched] = useState(false);
  const [bodyFeelAfter, setBodyFeelAfter] = useState<BodyFeelAfter | undefined>(undefined);
  const [linkToHabit, setLinkToHabit] = useState(true);

  const recentExerciseOrder = useMemo(() => {
    const order = new Map<string, number>();
    const sorted = [...sessions]
      .filter((s) => !s.deletedAt)
      .sort((a, b) => Date.parse(b.finishedAt) - Date.parse(a.finishedAt));
    for (const s of sorted) {
      for (const e of s.entries) if (!order.has(e.exerciseId)) order.set(e.exerciseId, order.size);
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
    return clean ? pool.filter((ex) => matchesExercise(ex, clean)).slice(0, 12) : pool.slice(0, 14);
  }, [exercises, addedIds, recentExerciseOrder, query]);

  const trimmedQuery = query.trim();
  const normalizedQuery = normalizeExerciseText(trimmedQuery);
  const exactExists =
    !normalizedQuery ||
    exercises.some((ex) => !ex.deletedAt && normalizeExerciseText(ex.name) === normalizedQuery) ||
    items.some((it) => normalizeExerciseText(it.name) === normalizedQuery);
  const activeAdHocPattern: QuickSessionPatternId = adHocPatternTouched ? adHocPattern : inferQuickPattern(trimmedQuery);

  const addCatalogExercise = (ex: CalisthenicsExercise) => {
    triggerHaptic('selection');
    const mark = getLastExerciseMark(ex.id, sessions, ex.mode);
    setItems((prev) => [
      ...prev,
      { exerciseId: ex.id, name: ex.name, mode: ex.mode, setsCount: mark.setsCount, repsOrSec: mark.repsOrSec, detailed: false, detailedSets: [], isAdHoc: false },
    ]);
    setQuery('');
    setAdHocPatternTouched(false);
  };

  const addAdHocExercise = () => {
    if (!trimmedQuery) return;
    triggerHaptic('selection');
    setItems((prev) => [
      ...prev,
      { exerciseId: `adhoc-${crypto.randomUUID()}`, name: trimmedQuery, mode: 'reps', setsCount: 3, repsOrSec: 12, detailed: false, detailedSets: [], isAdHoc: true, quickPattern: activeAdHocPattern },
    ]);
    setQuery('');
    setAdHocPatternTouched(false);
  };

  const updateItem = (idx: number, patch: Partial<QuickSessionDraftItem>) =>
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  const removeItem = (idx: number) => setItems((prev) => prev.filter((_, i) => i !== idx));

  const handleSave = () => {
    if (items.length === 0) return;
    triggerHaptic('medium');
    const session = buildQuickSession({ title, date, items, exercises, bodyFeelAfter });
    const skipLink = !linkToHabit;
    onAutoLinkSession?.(session, { skipLink });
    onSave(session, { skipLink });
  };

  return (
    <Sheet
      open
      label="Sesión libre"
      onClose={onClose}
      footer={(
        <div className="training-scope space-y-2.5">
          <div data-no-swipe="true" role="group" aria-label="Sensación después"
            className="flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {FEEL_CHIPS.map((chip) => {
              const active = bodyFeelAfter === chip.id;
              return (
                <button key={chip.id} type="button" aria-pressed={active}
                  onClick={() => { triggerHaptic('selection'); setBodyFeelAfter((prev) => (prev === chip.id ? undefined : chip.id)); }}
                  className={`tr-press !min-h-8 !min-w-0 shrink-0 cursor-pointer whitespace-nowrap rounded-full px-3 text-xs font-medium transition-colors ${
                    active ? 'bg-[var(--ink)] text-[var(--bg-canvas)]' : 'bg-[var(--bg-inset)] text-[var(--ink-soft)] hover:text-[var(--ink)]'
                  }`}>
                  {chip.label}
                </button>
              );
            })}
          </div>

          {linkedHabitSummary && (
            <button type="button" role="checkbox" aria-checked={linkToHabit}
              onClick={() => { triggerHaptic('selection'); setLinkToHabit((prev) => !prev); }}
              className="flex !min-h-9 w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-1 text-left text-xs text-[var(--ink-soft)] transition-colors hover:text-[var(--ink)]">
              <span className="inline-flex min-w-0 items-center gap-2">
                <span className={`grid size-4 shrink-0 place-items-center rounded-[4px] border transition-colors ${
                  linkToHabit ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]' : 'border-[var(--line)] bg-transparent'
                }`}>
                  {linkToHabit && <Check size={10} strokeWidth={2.8} />}
                </span>
                <Leaf size={13} className="shrink-0 text-[var(--accent)]" aria-hidden="true" />
                <span className="truncate font-medium text-[var(--ink)]">Sumar hoja en {linkedHabitSummary.label}</span>
              </span>
              {linkedHabitSummary.quotaLabel && (
                <span className="shrink-0 tabular-nums text-[11px] text-[var(--ink-faint)]">{linkedHabitSummary.quotaLabel}</span>
              )}
            </button>
          )}

          <Button type="button" variant="primary" disabled={items.length === 0} onClick={handleSave}
            className="min-h-12 w-full rounded-full text-sm font-medium disabled:opacity-45">
            Guardar sesión
          </Button>
        </div>
      )}
    >
      <div className="training-scope space-y-3">
        <div className="space-y-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <Input
              type="text" value={title} maxLength={80} aria-label="Título de la sesión"
              onChange={(e) => setTitle(e.target.value)}
              onFocus={(e) => { if (e.currentTarget.value === DEFAULT_TITLE) e.currentTarget.select(); }}
              onBlur={() => { if (!title.trim()) setTitle(DEFAULT_TITLE); }}
              className="min-w-0 flex-1 truncate rounded-lg bg-transparent px-1 py-0.5 text-lg font-semibold tracking-tight text-[var(--ink)] placeholder:text-[var(--ink-faint)] focus-visible:bg-[var(--bg-inset)]"
            />
            <Pencil size={13} className="shrink-0 text-[var(--ink-faint)]" aria-hidden="true" />
          </div>
          <PastDatePicker value={date} onChange={setDate} max={today} ariaLabel="Fecha de la sesión" compact />
        </div>

        <QuickSessionPicker
          query={query} suggestions={suggestions} trimmedQuery={trimmedQuery} exactExists={exactExists}
          activeAdHocPattern={activeAdHocPattern}
          onQueryChange={(next) => { setQuery(next); setAdHocPatternTouched(false); }}
          onAddCatalog={addCatalogExercise} onAddAdHoc={addAdHocExercise}
          onChangeAdHocPattern={(pattern) => { setAdHocPattern(pattern); setAdHocPatternTouched(true); }}
        />

        {items.length > 0 ? (
          <ul className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
            {items.map((item, idx) => (
              <QuickSessionItemRow
                key={item.exerciseId} item={item}
                onUpdate={(patch) => updateItem(idx, patch)} onRemove={() => removeItem(idx)}
              />
            ))}
          </ul>
        ) : (
          <p className="border-t border-[var(--line)] py-6 text-center text-xs text-[var(--ink-faint)]">
            Toca un ejercicio arriba para añadirlo.
          </p>
        )}
      </div>
    </Sheet>
  );
}
