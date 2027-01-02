import { QuickLeafNote } from '../habits/QuickLeafNote';
import { useState } from 'react';
import { ArrowUpRight, Undo2 } from 'lucide-react';
import { Button } from '../../components/ui/Controls';
import { Sheet } from '../../components/ui/Sheet';
import { Canopy, type CanopyProps } from '../habits/Canopy';
import { dayKey, type Habit, type RecordAction } from '../habits/habits';
import { leafFor } from '../habits/leaves';
import { LeafChoices, type LeafKind } from './LeafChoices';

interface Props {
  habit: Habit;
  initialKind?: LeafKind;
  onClose: () => void;
  onLog: (action: RecordAction) => void;
  onGoToTree: (habitId: string) => void;
}

export function HabitTreeQuickModal({ habit, initialKind, onClose, onLog, onGoToTree }: Props) {
  const today = dayKey();
  const leaf = leafFor(habit.log[today] ?? []);
  const [request, setRequest] = useState<CanopyProps['plantingRequest']>(() =>
    initialKind && !leaf ? { date: today, kind: initialKind, token: 1 } : null,
  );
  const definition = request?.kind === 'minimal'
    ? habit.minimalDefinition
    : habit.successDefinition || habit.positiveLabel;
  const workingTip = (habit.roots ?? [])
    .filter((r) => r.status === 'working' && r.text.trim().length > 0)
    .at(-1)?.text.trim();

  return (
    <Sheet heading={habit.label} closeLabel="Cerrar árbol" open onClose={onClose} size="sm" label={`Árbol de ${habit.label}`}>
          <p role="status" className="mt-1 text-sm text-[var(--ink-soft)] wrap-anywhere">
            {leaf ? `Hoja ${leaf === 'full' ? 'completa' : 'mínima'} de hoy`
              : request ? definition || (request.kind === 'full' ? 'Hoja completa' : 'Hoja mínima')
              : 'Elige una hoja y luego su lugar en el árbol.'}
          </p>
          {!leaf && !request && workingTip && (
            <p className="mt-1 text-xs text-[var(--accent)] wrap-anywhere">
              Te funciona: {workingTip}
            </p>
          )}
      <QuickLeafNote habit={habit} kind={request?.kind} record={onLog} done={onClose} />
      <Canopy
        habit={habit}
        showRoots={false}
        showCaption={false}
        plantingRequest={request}
        onPlantCancel={() => setRequest(null)}
        onPlantCommit={(_, kind, slotId) => {
          setRequest(null);
          onLog({ leaf: kind, slotId });
        }}
      />
      {!request && (
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
          {leaf ? (
            <Button type="button" onClick={() => onLog('undo')}
              className="inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-sm hover:bg-[var(--bg-inset)]">
              <Undo2 size={15} /> Deshacer hoja de hoy
            </Button>
          ) : (
            <LeafChoices habit={habit} choose={kind => setRequest({ date: today, kind, token: Date.now() })} />
          )}
        </div>
      )}
      <Button type="button" onClick={() => { onClose(); onGoToTree(habit.id); }}
        className="mt-1 inline-flex min-h-11 w-full items-center justify-center gap-1 rounded-xl text-sm text-[var(--ink-soft)] hover:text-[var(--ink)]">
        Ir al árbol <ArrowUpRight size={15} />
      </Button>
    </Sheet>
  );
}
