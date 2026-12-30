import { useState } from 'react';
import { CalendarDays } from 'lucide-react';
import type { Timing } from '@laifos/core';
import { Button, IconButton } from '../../components/ui/Controls';
import { describe } from '../schedule/calendar';
import { SchedulePicker } from '../schedule/SchedulePicker';
import { TodaySheet } from '../today/TodaySheet';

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
      <IconButton
        aria-label={'Cuándo, ' + label}
        title={describe(value) || 'Cuándo'}
        className={value ? 'text-[var(--accent)]' : 'text-[var(--ink-soft)]'}
        onClick={() => { set(value); show(true); }}
      >
        <CalendarDays size={16} />
      </IconButton>
      {open && (
        <TodaySheet
          title="Cuándo y repetir"
          close={() => show(false)}
          footer={(
            <div className="app-sheet-actions">
              <Button variant="quiet" onClick={() => { change(undefined); show(false); }}>
                Quitar fechas
              </Button>
              <Button variant="primary" onClick={() => { change(draft); show(false); }}>
                Aplicar
              </Button>
            </div>
          )}
        >
          <SchedulePicker expanded value={draft} change={set} history={history} />
        </TodaySheet>
      )}
    </>
  );
}
