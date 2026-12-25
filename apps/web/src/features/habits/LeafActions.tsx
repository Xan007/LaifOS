import { Check, Leaf, Minus, Plus, Undo2 } from 'lucide-react';
import { Button } from '../../components/ui/Controls';
import { Bloom } from '../../components/ui/Completion';
import { dayKey, type Habit, type RecordAction } from './habits';
import { color, leafFor } from './leaves';

interface Props {
  habit: Habit;
  date?: string;
  compact?: boolean;
  record: (action: RecordAction) => void;
}

export function LeafActions({ habit, date = dayKey(), compact, record }: Props) {
  const marks = habit.log[date] ?? [];
  const leaf = leafFor(marks);
  const negative = marks.filter((m) => m === 'neg').length;
  const fullActive = leaf === 'full';
  const minimalActive = leaf === 'minimal';
  const baseBtn =
    'inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-full text-xs font-semibold ';

  if (compact) {
    return (
      <>
        {leaf ? (
          <Button
            className={baseBtn + 'px-3 text-[var(--ink-soft)] hover:bg-[var(--bg-inset)]'}
            onClick={() => record('undo')}
            aria-label={`Quitar hoja ${fullActive ? 'completa' : 'mínima'} de ${habit.label}`}
          >
            <span className="relative grid size-5 place-items-center">
              <Leaf size={18} fill={color(habit, leaf)} color={color(habit, leaf)} />
              <Bloom color={color(habit, leaf)} />
            </span>
            <Undo2 size={14} />
          </Button>
        ) : (
          <>
            <Button
              className={baseBtn + 'bg-[var(--bg-inset)] text-[var(--accent)]'}
              title={habit.successDefinition || habit.positiveLabel || 'Hoja completa'}
              aria-label={`Hoja completa de ${habit.label}`}
              onClick={() => record('pos')}
            >
              <Plus size={16} />
            </Button>
            <Button
              className={baseBtn}
              aria-label={`Hoja mínima de ${habit.label}`}
              title={habit.minimalDefinition || 'Hoja mínima'}
              onClick={() => record('minimal')}
            >
              <Leaf size={16} color={color(habit, 'minimal')} fill={color(habit, 'minimal')} />
            </Button>
          </>
        )}
      </>
    );
  }

  return (
    <>
      <Button
        aria-pressed={fullActive}
        title={
          fullActive
            ? 'Tocar para quitar'
            : habit.successDefinition || habit.positiveLabel || 'Hoja completa'
        }
        aria-label={
          fullActive
            ? `Quitar hoja completa de ${habit.label}`
            : `Hoja completa de ${habit.label}`
        }
        onClick={() => record(fullActive ? 'undo' : 'pos')}
        className={
          baseBtn +
          (fullActive
            ? 'border border-[var(--line)] bg-[var(--bg-elevated)] px-4 text-[var(--ink)]'
            : leaf
              ? 'bg-[var(--bg-inset)] px-4 text-[var(--ink-soft)] hover:text-[var(--ink)]'
              : 'bg-[var(--accent)] px-4 text-[var(--accent-ink)]')
        }
      >
        {fullActive ? (
          <Check size={15} strokeWidth={2.4} color={color(habit, 'full')} />
        ) : !leaf ? (
          <Plus size={15} />
        ) : null}
        <span>Hoja completa</span>
      </Button>

      <Button
        aria-pressed={minimalActive}
        title={
          minimalActive
            ? 'Tocar para quitar'
            : habit.minimalDefinition || 'Hoja mínima'
        }
        aria-label={
          minimalActive
            ? `Quitar hoja mínima de ${habit.label}`
            : `Hoja mínima de ${habit.label}`
        }
        onClick={() => record(minimalActive ? 'undo' : 'minimal')}
        className={
          baseBtn +
          (minimalActive
            ? 'border border-[var(--line)] bg-[var(--bg-elevated)] px-4 text-[var(--ink)]'
            : 'bg-[var(--bg-inset)] px-4 text-[var(--ink)]')
        }
      >
        {minimalActive ? (
          <Check size={15} strokeWidth={2.4} color={color(habit, 'minimal')} />
        ) : !leaf ? (
          <Plus size={15} />
        ) : null}
        <span>Hoja mínima</span>
      </Button>

      {habit.kind !== 'positive' && (
        <>
          <Button
            className={baseBtn + 'px-3 text-[var(--ink-soft)] hover:bg-[var(--bg-inset)]'}
            aria-label={`Anotar tropiezo de ${habit.label}`}
            onClick={() => record('neg')}
          >
            <Minus size={15} />
            <span>{habit.negativeLabel || 'Tropiezo'}</span>
            {negative ? <span className="tabular-nums">{negative}</span> : null}
          </Button>
          {!!negative && (
            <Button className={baseBtn} aria-label="Deshacer tropiezo" onClick={() => record('undoNegative')}>
              <Undo2 size={14} />
            </Button>
          )}
        </>
      )}
    </>
  );
}
