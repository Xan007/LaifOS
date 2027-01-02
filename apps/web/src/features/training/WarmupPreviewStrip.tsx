import { Flame, Pencil } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { formatWarmupMinutes, type ResolvedWarmup } from '@laifos/core';
import { SPRING_TACTILE } from '../../lib/motion';
import { triggerHaptic } from '../../lib/sound-haptics';

export function WarmupPreviewStrip({
  warmup,
  checked,
  onToggle,
  onEdit,
}: {
  warmup: ResolvedWarmup;
  checked: boolean;
  onToggle: () => void;
  onEdit: () => void;
}) {
  const reduced = useReducedMotion();
  const minutes = formatWarmupMinutes(warmup.totalSeconds);
  const previewNames = warmup.steps.slice(0, 3).map((step) => step.name);
  const extraCount = Math.max(0, warmup.steps.length - previewNames.length);
  const previewText =
    previewNames.length > 0
      ? `${previewNames.join(', ')}${extraCount > 0 ? ` +${extraCount}` : ''}`
      : 'Movilidad articular breve';

  return (
    <div className="flex items-center justify-between gap-3 border-t border-[var(--line)] py-2.5">
      <div className={`min-w-0 flex-1 space-y-0.5 transition-opacity ${checked ? 'opacity-100' : 'opacity-55'}`}>
        <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--ink)]">
          <Flame size={13} className="shrink-0 text-[var(--accent)]" aria-hidden="true" />
          <span>Calentamiento</span>
          <span className="tabular-nums text-[var(--ink-soft)]">{minutes} min</span>
        </div>
        <p className="truncate text-xs text-[var(--ink-soft)]">{previewText}</p>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={onEdit}
          aria-label="Editar calentamiento"
          className="inline-flex !min-h-8 !min-w-0 cursor-pointer items-center gap-1 rounded-full px-2.5 text-xs font-medium text-[var(--ink-soft)] transition-colors hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
        >
          <Pencil size={12} aria-hidden="true" />
          <span>Editar</span>
        </button>

        <button
          type="button"
          role="switch"
          aria-checked={checked}
          aria-label={checked ? 'Desactivar calentamiento' : 'Activar calentamiento'}
          onPointerDown={() => void import('./WorkoutTimerView').catch(() => undefined)}
          onClick={() => {
            triggerHaptic('selection');
            onToggle();
          }}
          className={`relative inline-flex !min-h-0 !min-w-0 h-6 w-10 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors ${
            checked ? 'bg-[var(--accent)]' : 'bg-[var(--bg-inset)]'
          }`}
        >
          <motion.span
            initial={false}
            animate={{ x: checked ? 16 : 0 }}
            transition={reduced ? { duration: 0 } : SPRING_TACTILE}
            className={`block size-5 rounded-full ${
              checked ? 'bg-[var(--accent-ink)]' : 'bg-[var(--ink-faint)]'
            }`}
          />
        </button>
      </div>
    </div>
  );
}
