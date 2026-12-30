import { Button } from '../../components/ui/Controls';
import { LeafGlyph } from '../habits/LeafGlyph';
import type { Habit } from '../habits/habits';
import { color } from '../habits/leaves';
import { speciesFor } from '../habits/species';

export type LeafKind = 'full' | 'minimal';

export function LeafChoices({ habit, choose }: { habit: Habit; choose: (kind: LeafKind) => void }) {
  return (['full', 'minimal'] as const).map(kind => {
    const full = kind === 'full';
    const label = full ? 'Completa' : 'Mínima';
    return (
      <Button
        key={kind}
        type="button"
        aria-label={`Hoja ${label.toLowerCase()} de ${habit.label}`}
        title={full ? habit.successDefinition || habit.positiveLabel : habit.minimalDefinition}
        onClick={() => choose(kind)}
        className={`inline-flex min-h-11 items-center justify-center gap-1 rounded-full px-3 text-sm font-medium transition-colors hover:bg-[var(--line)] ${full ? 'bg-[var(--bg-inset)]' : ''}`}
      >
        <LeafGlyph kind={speciesFor(habit)} color={color(habit, kind)} minimal={!full} size={full ? 22 : 18} />
        {label}
      </Button>
    );
  });
}
