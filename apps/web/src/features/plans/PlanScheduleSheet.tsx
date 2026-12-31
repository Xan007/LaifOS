import { useState } from 'react';
import type { Timing } from '@laifos/core';
import { Button } from '../../components/ui/Controls';
import { SchedulePicker } from '../schedule/SchedulePicker';
import { TodaySheet } from '../today/TodaySheet';

export function PlanScheduleSheet({
  value,
  history,
  onClose,
  onSave,
}: {
  value?: Timing;
  history?: string[];
  onClose: () => void;
  onSave: (next?: Timing) => void;
}) {
  const [draft, setDraft] = useState<Timing | undefined>(value);

  return (
    <TodaySheet title="Cuándo y repetir" close={onClose}
      footer={(
        <div className="app-sheet-actions">
          {value && <Button variant="quiet" onClick={() => { onSave(undefined); onClose(); }}>
            Quitar fechas
          </Button>}
          <Button variant="primary" onClick={() => { onSave(draft); onClose(); }}>
            Aplicar
          </Button>
        </div>
      )}
    >
      <SchedulePicker expanded value={draft} change={setDraft} history={history} />
    </TodaySheet>
  );
}
