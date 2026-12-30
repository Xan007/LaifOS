import { useId, useRef, useState, type ReactNode } from 'react';
import { Check, ChevronDown, ChevronRight, Plus, Search, X } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { MUSCLE_LABELS_ES, TRAINING_EQUIPMENT_LABELS_ES, type CalisthenicsExercise } from '@laifos/core';
import { SearchInput } from '../../components/ui/Controls';
import { SPRING_TACTILE } from '../../lib/motion';
import { triggerHaptic } from '../../lib/sound-haptics';

export function ExerciseSearch({ query, onQueryChange }: {
  query: string;
  onQueryChange: (query: string) => void;
}) {
  const search = useRef<HTMLInputElement>(null);
  return (
    <div className="relative min-w-0 flex-1">
      <Search size={15} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[var(--ink-soft)]" />
      <SearchInput
        ref={search}
        type="search"
        value={query}
        onValueChange={onQueryChange}
        aria-label="Buscar ejercicio, músculo o equipo"
        placeholder="Buscar ejercicio"
        className="min-h-11 w-full rounded-full bg-[var(--bg-inset)] pr-10 pl-9 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)] [&::-webkit-search-cancel-button]:hidden"
      />
      {query && (
        <button
          type="button"
          aria-label="Limpiar búsqueda"
          onClick={() => { onQueryChange(''); search.current?.focus(); }}
          className="absolute top-1/2 right-0 grid size-10 -translate-y-1/2 cursor-pointer place-items-center rounded-full text-[var(--ink-soft)] hover:text-[var(--ink)]"
        >
          <X size={15} />
        </button>
      )}
    </div>
  );
}

export function ExerciseFilters<K extends string>({
  query, onQueryChange, label, options, active, onSelect,
}: {
  query: string;
  onQueryChange: (query: string) => void;
  label: string;
  options: readonly { key: K; label: string }[];
  active: K | null;
  onSelect: (key: K) => void;
}) {
  const pill = useId();
  const filtersId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const [expanded, setExpanded] = useState(false);
  const current = options.find((option) => option.key === active)?.label ?? 'Rutas';
  const reduced = useReducedMotion();


  return (
    <div className="flex flex-wrap items-center gap-2"
      onKeyDown={(event) => {
        if (expanded && event.key === 'Escape') {
          event.stopPropagation();
          setExpanded(false);
          trigger.current?.focus();
        }
      }}>
      <ExerciseSearch query={query} onQueryChange={onQueryChange} />
      <button
        type="button"
        ref={trigger}
        aria-label={label + ', ' + current}
        aria-expanded={expanded}
        aria-controls={filtersId}
        onClick={() => setExpanded(!expanded)}
        className="inline-flex min-h-11 max-w-[45%] items-center gap-1 rounded-full bg-[var(--bg-inset)] px-3 text-sm text-[var(--ink)]"
      >
        <span className="truncate">{current}</span>
        <ChevronDown size={16} className={expanded ? 'shrink-0 rotate-180' : 'shrink-0'} />
      </button>
      <div
        id={filtersId}
        role="group"
        aria-label={label}
        data-no-swipe="true"
        className={`${expanded ? 'flex' : 'hidden'} w-full min-w-0 flex-wrap gap-1 py-1`}
      >
        {options.map((option) => (
          <button
            key={option.key}
            type="button"
            aria-pressed={option.key === active}
            onClick={() => {
              if (expanded) {
                setExpanded(false);
                trigger.current?.focus();
              }
              triggerHaptic('selection');
              onSelect(option.key);
            }}
            className="tr-press relative isolate !min-h-11 md:!min-h-9 !min-w-0 shrink-0 cursor-pointer rounded-full px-3 text-xs font-medium whitespace-nowrap text-[var(--ink-soft)] transition-colors hover:text-[var(--ink)] aria-pressed:text-[var(--ink)] sm:text-sm"
          >
            {option.key === active && (
              <motion.span
                aria-hidden
                layoutId={reduced ? undefined : pill}
                transition={SPRING_TACTILE}
                className="absolute inset-0 -z-10 rounded-full bg-[var(--bg-inset)]"
              />
            )}
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function ExerciseHeading({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-2 border-b border-[var(--line)] pb-2 text-xs text-[var(--ink-soft)]">
      <h3 className="font-medium">{title}</h3>
      <span className="tabular-nums">{children}</span>
    </div>
  );
}

export function NoExerciseMatches() {
  return <p role="status" className="py-10 text-center text-sm text-[var(--ink-soft)]">No hay ejercicios que coincidan.</p>;
}

export function ExerciseRow({
  exercise, onOpen, onInspect, selected, saved, next, onAdd, level,
}: {
  exercise: CalisthenicsExercise;
  onOpen: (id: string) => void;
  onInspect?: (id: string) => void;
  selected?: boolean;
  saved?: boolean;
  next?: boolean;
  onAdd?: (exercise: CalisthenicsExercise) => void;
  level?: string;
}) {
  const muscles = exercise.primaryMuscles.map((m) => MUSCLE_LABELS_ES[m]).join(', ');
  const equipment = TRAINING_EQUIPMENT_LABELS_ES[exercise.equipment];
  const detail = saved !== undefined ? [level, muscles, equipment].filter(Boolean).join(' / ') : muscles || equipment;
  const add = !saved && onAdd;

  return (
    <li className="relative flex min-w-0 items-center gap-1">
      <button
        type="button"
        aria-current={selected ? 'true' : undefined}
        onFocus={onInspect && (() => onInspect(exercise.id))}
        onClick={() => onOpen(exercise.id)}
        className={`group flex h-full min-h-14 min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-2xl px-2 py-2.5 text-left transition-colors hover:bg-[var(--bg-elevated)] ${selected ? 'lg:bg-[var(--bg-elevated)]' : ''}`}
      >
        {saved !== undefined && (
          <span className={`relative grid size-4 shrink-0 place-items-center rounded-full border ${saved
            ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
            : next ? 'border-2 border-[var(--accent)] bg-[var(--bg-canvas)]'
              : 'border-[var(--line)] bg-[var(--bg-canvas)]'}`}>
            {saved && <><Check size={10} strokeWidth={3} /><span className="sr-only">En mis ejercicios</span></>}
          </span>
        )}
        <span className="min-w-0 flex-1 space-y-0.5">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className={`text-sm font-medium [overflow-wrap:anywhere] group-hover:text-[var(--accent)] ${selected ? 'lg:text-[var(--accent)]' : ''}`}>
              {exercise.name}
            </span>
            {exercise.mode === 'hold' && <span className="text-[11px] text-[var(--ink-soft)]">Tiempo</span>}
            {next && <span className="text-[11px] font-medium text-[var(--accent)]">Siguiente</span>}
          </span>
          <span className="block text-xs text-[var(--ink-soft)]">{detail}</span>
        </span>
        {!add && <ChevronRight size={15} className="shrink-0 text-[var(--ink-faint)]" />}
      </button>
      {add && (
        <button
          type="button"
          aria-label={`Añadir ${exercise.name}`}
          onClick={() => { triggerHaptic('selection'); add(exercise); }}
          className="tr-press grid size-11 shrink-0 cursor-pointer place-items-center rounded-full text-[var(--ink-soft)] hover:text-[var(--accent)]"
        >
          <span className="grid size-8 place-items-center rounded-full bg-[var(--bg-inset)]"><Plus size={15} /></span>
        </button>
      )}
    </li>
  );
}
