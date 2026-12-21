import { Chip, SegmentedControl } from '../../components/ui/Controls';
import { NEVER_AUTO_LOCK_MINUTES } from '../vault/useAutoLock';

const AUTO_LOCK_OPTIONS = [
  { label: '5 min', value: 5 },
  { label: '15 min', value: 15 },
  { label: '30 min', value: 30 },
  { label: '60 min', value: 60 },
  { label: 'Nunca', value: NEVER_AUTO_LOCK_MINUTES },
] as const;

export function AutoLockOptions({ minutes, change }: { minutes: number; change: (n: number) => void }) {
  return (
    <div className="space-y-2">
      <span className="block text-xs font-medium text-[var(--ink-soft)]">Bloqueo automático</span>
      <SegmentedControl
        aria-label="Tiempo de auto-bloqueo"
        className="flex flex-wrap gap-1.5"
      >
        {AUTO_LOCK_OPTIONS.map((opt) => (
          <Chip
            key={opt.value}
            type="button"
            aria-pressed={minutes === opt.value}
            onClick={() => change(opt.value)}
            className="cursor-pointer rounded-full bg-[var(--bg-elevated)] px-3.5 py-2 text-xs font-medium text-[var(--ink-soft)] transition-colors hover:text-[var(--ink)] aria-pressed:bg-[var(--bg-inset)] aria-pressed:text-[var(--accent)]"
          >
            {opt.label}
          </Chip>
        ))}
      </SegmentedControl>
    </div>
  );
}
