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
import { Button, IconButton, Input } from '../../components/ui/Controls';
import { PastDatePicker } from '../../components/ui/PastDatePicker';
import { Sheet } from '../../components/ui/Sheet';
import { triggerHaptic } from '../../lib/sound-haptics';
import { civil } from '../schedule/calendar';
import { matchesExercise, normalizeExerciseText } from './discoveryCatalog';
import { QuickSessionItemRow } from './QuickSessionItemRow';
import type { TrainingAiContext } from './types';
import { QuickAiAction } from './QuickAiAction';
import { QuickEntry } from './QuickEntry';
import { findQuickExercise, parseQuickText, quickCatalog, quickExercise } from './quickSessionText';
import { QuickSessionPicker } from './QuickSessionPicker';

const DEFAULT_TITLE = 'Sesión libre';

const FEEL_CHIPS: Array<{ id: BodyFeelAfter; label: string }> = [
  { id: 'energized', label: 'Con energía' },
  { id: 'good', label: 'Bien' },
  { id: 'tired', label: 'Cansado' },
  { id: 'drained', label: 'Exigido' },
];

export function QuickSessionSheet({
  exercises, ai,
  sessions,
  linkedHabitSummary,
  onSave,
  onAutoLinkSession,
  onClose,
}: {
  ai?: TrainingAiContext;
  exercises: readonly CalisthenicsExercise[];
  sessions: readonly WorkoutSession[];
  linkedHabitSummary?: { label: string; quotaLabel?: string };
  onSave: (session: WorkoutSession, additions?: CalisthenicsExercise[], options?: { skipLink?: boolean }) => void;
  onAutoLinkSession?: (session: WorkoutSession, options?: { gentle?: boolean; skipLink?: boolean }) => void;
  onClose: () => void;
}) {
  const today = useMemo(() => civil(), []);
  const [title, setTitle] = useState(DEFAULT_TITLE);
  const [editingTitle, setEditingTitle] = useState(false);
  const [unmatched, setUnmatched] = useState(false);
  const [date, setDate] = useState<string>(today);
  const [busy, setBusy] = useState(false);
  const [drafts, setDrafts] = useState<CalisthenicsExercise[]>([]);
  const catalog = useMemo(() => quickCatalog([...exercises, ...drafts]), [exercises, drafts]);
  const [text, setText] = useState('');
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
    const pool = catalog
      .filter((ex) => !ex.deletedAt && !addedIds.has(ex.id))
      .sort((a, b) => {
        const ra = recentExerciseOrder.get(a.id) ?? Number.MAX_SAFE_INTEGER;
        const rb = recentExerciseOrder.get(b.id) ?? Number.MAX_SAFE_INTEGER;
        return ra !== rb ? ra - rb : a.name.localeCompare(b.name, 'es');
      });
    const clean = query.trim();
    if (!clean) return pool.slice(0, 14);
    const match = findQuickExercise(clean, pool);
    return [...(match ? [match] : []), ...pool.filter(ex => ex !== match && matchesExercise(ex, clean))].slice(0, 12);
  }, [catalog, addedIds, recentExerciseOrder, query]);

  const trimmedQuery = query.trim();
  const normalizedQuery = normalizeExerciseText(trimmedQuery);
  const exactExists =
    !normalizedQuery ||
    !!findQuickExercise(trimmedQuery, catalog) ||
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

  const parseLocal = () => {
    const result = parseQuickText(text, catalog, items);
    setItems(result.items);
    setText(result.pending);
    setUnmatched(Boolean(result.pending));
    if (!result.pending) setQuery('');
  };

  const save = (rows = items, pool = catalog, selectedDate = date, feel = bodyFeelAfter) => {
    if (!rows.length) return;
    const additions = rows.filter(it => !exercises.some(ex => ex.id === it.exerciseId))
      .map(it => it.isAdHoc ? quickExercise(it) : pool.find(ex => ex.id === it.exerciseId)!);
    triggerHaptic('medium');
    const session = buildQuickSession({ title, date: selectedDate, items: rows, exercises: [...exercises, ...additions], bodyFeelAfter: feel });
    const skipLink = !linkToHabit;
    onAutoLinkSession?.(session, { skipLink });
    onSave(session, additions, { skipLink });
  };

  return (
    <Sheet
      open
      label="Sesión libre"
      heading={title}
      headerAction={(
        <IconButton
          type="button"
          aria-label="Cambiar nombre"
          onClick={() => setEditingTitle((prev) => !prev)}
          className="grid size-9 shrink-0 place-items-center rounded-full text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
        >
          <Pencil size={15} aria-hidden="true" />
        </IconButton>
      )}
      onClose={onClose}
      footer={(
        <div inert={busy} className="training-scope space-y-2.5">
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

          {!text.trim() && (
            <Button type="button" variant="primary" disabled={items.length === 0} onClick={() => save()}
              className="min-h-12 w-full rounded-full text-sm font-medium disabled:opacity-45">
              Guardar sesión
            </Button>
          )}
        </div>
      )}
    >
      <div className="training-scope space-y-3">
        <div inert={busy} className="space-y-2">
          {editingTitle && (
            <Input
              autoFocus
              type="text"
              value={title}
              maxLength={80}
              aria-label="Título de la sesión"
              onChange={(e) => setTitle(e.target.value)}
              onFocus={(e) => { if (e.currentTarget.value === DEFAULT_TITLE) e.currentTarget.select(); }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === 'Escape') {
                  if (!title.trim()) setTitle(DEFAULT_TITLE);
                  setEditingTitle(false);
                }
              }}
              onBlur={() => {
                if (!title.trim()) setTitle(DEFAULT_TITLE);
                setEditingTitle(false);
              }}
              className="min-h-10 w-full rounded-xl bg-[var(--bg-inset)] px-3 text-sm font-medium text-[var(--ink)] placeholder:text-[var(--ink-faint)]"
            />
          )}
          <PastDatePicker value={date} onChange={setDate} max={today} ariaLabel="Fecha de la sesión" compact />
        </div>
        <QuickEntry busy={busy} unmatched={unmatched} onClearUnmatched={() => setUnmatched(false)} onParseLocal={parseLocal} aiAction={ai?.hasConfiguredModel && (
          <QuickAiAction ai={ai} text={text} catalog={catalog} items={items} busy={busy} setBusy={setBusy}
            onParseLocal={parseLocal}
            apply={({ items: rows, additions, day: aiDay, feel }, direct) => {
              const selectedFeel = bodyFeelAfter ?? feel ?? undefined;
              let selectedDate = date;
              if (aiDay === 'today') selectedDate = today;
              else if (aiDay === 'yesterday') {
                const y = new Date(`${today}T12:00:00`);
                y.setDate(y.getDate() - 1);
                selectedDate = civil(y);
              }
              if (direct) return save(rows, [...catalog, ...additions], selectedDate, selectedFeel);
              setDrafts([...drafts, ...additions]);
              setItems(rows);
              setDate(selectedDate);
              setBodyFeelAfter(selectedFeel);
              setText('');
            }} />
        )} text={text} setText={setText} day={date === today ? 'today' : 'yesterday'} catalog={catalog}
          items={items} setItems={setItems} query={query} setQuery={setQuery}>
        <QuickSessionPicker
          query={query} suggestions={suggestions} trimmedQuery={trimmedQuery} exactExists={exactExists}
          activeAdHocPattern={activeAdHocPattern}
          onQueryChange={(next) => { setQuery(next); setAdHocPatternTouched(false); }}
          onAddCatalog={addCatalogExercise} onAddAdHoc={addAdHocExercise}
          onChangeAdHocPattern={(pattern) => { setAdHocPattern(pattern); setAdHocPatternTouched(true); }}
        />
        </QuickEntry>

        {items.length > 0 && (
          <ul inert={busy} className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
            {items.map((item, idx) => (
              <QuickSessionItemRow
                key={item.exerciseId} item={item}
                onUpdate={(patch) => updateItem(idx, patch)} onRemove={() => removeItem(idx)}
              />
            ))}
          </ul>
        )}
      </div>
    </Sheet>
  );
}
