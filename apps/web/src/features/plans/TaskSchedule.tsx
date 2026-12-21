import { useState } from 'react';
import { CalendarDays } from 'lucide-react';
import type { Timing } from '@laifos/core';
import { Button, IconButton } from '../../components/ui/Controls';
import { BottomSheet } from '../../components/ui/BottomSheet';
import { describe } from '../schedule/calendar';
import { SchedulePicker } from '../schedule/SchedulePicker';

export function TaskSchedule({ value, history, change, label }: {
  value?: Timing;
  history?: string[];
  change: (value?: Timing) => void;
  label: string;
}) {
  const [open, show] = useState(false);
  const [draft, set] = useState(value);
  return (
    <>
      <IconButton aria-label={'Cuándo, ' + label} title={describe(value) || 'Cuándo'}
        className={value ? 'text-[var(--accent)]' : 'text-[var(--ink-soft)]'}
        onClick={() => { set(value); show(true); }}>
        <CalendarDays size={16} />
      </IconButton>
      {open && (
        <BottomSheet title="Cuándo" close={() => show(false)}>
          <SchedulePicker expanded value={draft} change={set} history={history} />
          <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-2 bg-[var(--bg-elevated)] pt-2">
            <Button onClick={() => { change(undefined); show(false); }}>Quitar fechas y repetición</Button>
            <Button className="pl-primary" onClick={() => { change(draft); show(false); }}>Aplicar</Button>
          </div>
        </BottomSheet>
      )}
    </>
  );
}
