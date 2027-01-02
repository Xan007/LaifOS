import { ArrowUpRight, Minus, Plus, Undo2 } from 'lucide-react';
import { Button, IconButton } from '../../components/ui/Controls';
import { dayKey, type Habit, type RecordAction } from '../habits/habits';
import { leafFor, leaves } from '../habits/leaves';
import { GardenTree } from '../habits/GardenTree';
import { LeafChoices, type LeafKind } from './LeafChoices';

type Props = {
  pinnedHabits: Habit[];
  onLogPositive: (id: string, action?: RecordAction) => void;
  onLogNegative: (id: string) => void;
  onCreateHabit?: () => void;
  onOpenHabits: (habitId?: string) => void;
  onInspectHabit: (habit: Habit, kind?: LeafKind) => void;
};

export function PinnedHabits({
  pinnedHabits, onLogPositive, onLogNegative, onOpenHabits, onCreateHabit, onInspectHabit,
}: Props) {
  const today = dayKey();
  return (
    <section aria-label="Hábitos fijados" className="@container border-t border-[var(--line)] pt-3">
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-base font-semibold tracking-tight">Hábitos</h2>
        <Button type="button" onClick={() => onOpenHabits()}
          className="inline-flex min-h-11 items-center gap-1 rounded-lg text-sm text-[var(--ink-soft)] hover:text-[var(--ink)]">
          Ver todos <ArrowUpRight size={15} />
        </Button>
      </div>
      {!pinnedHabits.length && (onCreateHabit ? (
        <Button type="button" onClick={onCreateHabit}
          className="inline-flex min-h-11 items-center gap-2 rounded-lg text-sm text-[var(--accent)]">
          <Plus size={16} /> Crear primer hábito
        </Button>
      ) : <p className="text-sm text-[var(--ink-soft)]">Puedes fijar hasta tres hábitos aquí.</p>)}
      <ul className="divide-y divide-[var(--line)]">
        {pinnedHabits.map(habit => {
          const marks = habit.log[today] ?? [];
          const leaf = leafFor(marks);
          const count = leaves(habit).length;
          const slips = marks.filter(mark => mark === 'neg').length;
          const label = leaf === 'full' ? 'hoja completa' : 'hoja mínima';
          const status = habit.pendingReviews?.[today] ? 'Por verificar' : leaf ? `Hoy, ${label}` : count ? `${count} ${count === 1 ? 'hoja' : 'hojas'}` : 'Sin hojas aún';
          return (
            <li key={habit.id} className="flex flex-col gap-2 py-3 @min-[30rem]:flex-row @min-[30rem]:items-center">
              <Button type="button" onClick={() => onInspectHabit(habit)}
                aria-label={`Ver árbol de ${habit.label}, ${status}`}
                className="group flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-xl text-left">
                <GardenTree habit={habit} paused preview />
                <span className="min-w-0">
                  <span className="block text-sm font-medium wrap-anywhere group-hover:underline underline-offset-4">{habit.label}</span>
                  <span className="block text-xs text-[var(--ink-soft)]">{status}</span>
                </span>
              </Button>
              <div className="flex flex-wrap items-center gap-1">
                {leaf ? (
                  <Button type="button" onClick={() => onLogPositive(habit.id, 'undo')}
                    aria-label={`Deshacer ${label} de ${habit.label}`}
                    className="inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-sm text-[var(--ink-soft)] hover:bg-[var(--bg-inset)]">
                    <Undo2 size={15} /> Deshacer
                  </Button>
                ) : <LeafChoices habit={habit} choose={kind => onInspectHabit(habit, kind)} />}
                {habit.kind !== 'positive' && (
                  <IconButton type="button" onClick={() => onLogNegative(habit.id)}
                    aria-label={`Anotar tropiezo de ${habit.label}`} title={habit.negativeLabel || 'Tropiezo'}
                    className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full text-sm text-[var(--ink-soft)] hover:bg-[var(--bg-inset)]">
                    <Minus size={16} />{slips || null}
                  </IconButton>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
