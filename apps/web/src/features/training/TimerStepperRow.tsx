import NumberFlow from '@number-flow/react';
import { Minus, Plus } from 'lucide-react';
import { triggerHaptic } from '../../lib/sound-haptics';

export function TimerStepperRow({
  label,
  value,
  unit = 's',
  step = 5,
  min = 0,
  max = 600,
  onChange,
}: {
  label: string;
  value: number;
  unit?: string;
  step?: number;
  min?: number;
  max?: number;
  onChange: (next: number) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 py-2.5">
      <span className="text-sm text-[var(--ink-soft)]">{label}</span>
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          aria-label={`Restar ${label}`}
          onClick={() => {
            triggerHaptic('selection');
            onChange(Math.max(min, value - step));
          }}
          className="tr-press grid size-10 cursor-pointer place-items-center rounded-full bg-[var(--bg-inset)] text-[var(--ink)] hover:bg-[var(--bg-canvas)]"
        >
          <Minus size={15} />
        </button>
        <span className="min-w-14 text-center text-base font-semibold tabular-nums text-[var(--ink)]">
          <NumberFlow value={value} suffix={unit} />
        </span>
        <button
          type="button"
          aria-label={`Sumar ${label}`}
          onClick={() => {
            triggerHaptic('selection');
            onChange(Math.min(max, value + step));
          }}
          className="tr-press grid size-10 cursor-pointer place-items-center rounded-full bg-[var(--bg-inset)] text-[var(--ink)] hover:bg-[var(--bg-canvas)]"
        >
          <Plus size={15} />
        </button>
      </div>
    </div>
  );
}
