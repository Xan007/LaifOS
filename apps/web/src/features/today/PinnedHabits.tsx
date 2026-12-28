import { Leaf, Minus, Plus, Undo2 } from 'lucide-react';
import { Button, IconButton } from '../../components/ui/Controls';
import { playCheckSoft, triggerHaptic } from '../../lib/sound-haptics';
import { dayKey, type Habit, type RecordAction } from '../habits/habits';
import { color, leafFor } from '../habits/leaves';

type Props = {
  pinnedHabits: Habit[];
  onLogPositive: (id: string, action?: RecordAction) => void;
  onLogNegative: (id: string) => void;
  onCreateHabit?: () => void;
  onOpenHabits: (habitId?: string) => void;
  onInspectHabit: (habit: Habit, addedKind?: 'full' | 'minimal') => void;
};

export function PinnedHabits({
  pinnedHabits,
  onLogPositive,
  onLogNegative,
  onOpenHabits, onCreateHabit,
  onInspectHabit,
}: Props) {
  const today = dayKey();

  return (
    <section
      aria-label="Hábitos fijados"
      className="border-t border-[var(--line)] pt-6"
    >
      <div className="mb-2 flex items-center justify-between gap-4">
        <h2 className="text-lg font-semibold tracking-tight">Hábitos</h2>
        <Button
          type="button"
          onClick={() => onOpenHabits()}
          className="min-h-11 cursor-pointer text-sm text-[var(--ink-soft)] underline decoration-[var(--line)] underline-offset-4 transition-colors hover:text-[var(--ink)] hover:decoration-current"
        >
          Ver todos
        </Button>
      </div>

      {pinnedHabits.length === 0 ? (
        onCreateHabit ? (
          <button type="button" className="min-h-11 cursor-pointer rounded-lg text-sm text-[var(--accent)]" onClick={onCreateHabit}>
            Crear primer hábito
          </button>
        ) : <p className="text-sm text-[var(--ink-faint)]">Puedes fijar hasta tres hábitos aquí.</p>
      ) : (
        <div className="flex flex-wrap gap-2.5">
          {pinnedHabits.map((habit) => {
            const marks = habit.log[today] ?? [];
            const leaf = leafFor(marks);
            const hasLeaf = Boolean(leaf);
            const leafColor = leaf ? color(habit, leaf) : undefined;
            const leafLabel = leaf === 'full' ? 'hoja completa' : 'hoja mínima';

            return (
              <div
                key={habit.id}
                className="inline-flex min-h-11 max-w-full items-center gap-1 rounded-full bg-[var(--bg-elevated)] p-1"
              >
                <Button
                  type="button"
                  onClick={() => onInspectHabit(habit)}
                  aria-label={`Ver árbol de ${habit.label}`}
                  className="inline-flex min-h-11 min-w-0 cursor-pointer items-center gap-2 rounded-full pr-2 pl-3 text-left text-sm text-[var(--ink)] transition-colors hover:bg-[var(--bg-inset)]"
                >
                  {hasLeaf && leafColor && (
                    <Leaf
                      className="size-4 shrink-0"
                      color={leafColor}
                      fill={leafColor}
                      aria-hidden="true"
                    />
                  )}
                  <span className="min-w-0 wrap-anywhere">{habit.label}</span>
                </Button>

                {hasLeaf ? (
                  <IconButton
                    type="button"
                    onClick={() => onLogPositive(habit.id, 'undo')}
                    aria-label={`Deshacer ${leafLabel} de ${habit.label}`}
                    title={`Deshacer ${leafLabel}`}
                    className="inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--ink-soft)] transition-colors hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
                  >
                    <Undo2 className="size-4" />
                  </IconButton>
                ) : (
                  <div className="inline-flex shrink-0 items-center gap-0.5">
                    <IconButton
                      type="button"
                      onClick={() => {
                        playCheckSoft();
                        triggerHaptic('light');
                        onLogPositive(habit.id, 'pos');
                        onInspectHabit(habit, 'full');
                      }}
                      title={habit.successDefinition || habit.positiveLabel || 'Hoja completa'}
                      aria-label={`Hoja completa de ${habit.label}`}
                      className="inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[var(--bg-inset)] text-[var(--accent)] transition-opacity hover:opacity-85"
                    >
                      <Plus className="size-4" />
                    </IconButton>
                    <IconButton
                      type="button"
                      onClick={() => {
                        playCheckSoft();
                        triggerHaptic('light');
                        onLogPositive(habit.id, 'minimal');
                        onInspectHabit(habit, 'minimal');
                      }}
                      title={habit.minimalDefinition || 'Hoja mínima'}
                      aria-label={`Hoja mínima de ${habit.label}`}
                      className="inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors hover:bg-[var(--bg-inset)]"
                    >
                      <Leaf
                        className="size-4"
                        color={color(habit, 'minimal')}
                        fill={color(habit, 'minimal')}
                      />
                    </IconButton>
                  </div>
                )}

                {habit.kind !== 'positive' && (
                  <IconButton
                    type="button"
                    onClick={() => onLogNegative(habit.id)}
                    aria-label={`Anotar tropiezo de ${habit.label}`}
                    title={habit.negativeLabel || 'Tropiezo'}
                    className="inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--ink-soft)] transition-colors hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
                  >
                    <Minus className="size-4" />
                  </IconButton>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
