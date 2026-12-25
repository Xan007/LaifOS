import { ArrowDown, ArrowUp, Minus, Plus, Trash2 } from 'lucide-react';
import type { WarmupStep } from '@laifos/core';
import { Input } from '../../components/ui/Controls';

export function WarmupStepRow({
  step,
  index,
  total,
  onUpdate,
  onMove,
  onRemove,
}: {
  step: WarmupStep;
  index: number;
  total: number;
  onUpdate: (patch: Partial<WarmupStep>) => void;
  onMove: (dir: -1 | 1) => void;
  onRemove: () => void;
}) {
  return (
    <li className="space-y-2 py-3">
      <div className="flex items-center gap-2">
        <Input
          type="text"
          value={step.name}
          onChange={(e) => onUpdate({ name: e.target.value })}
          placeholder="Nombre del movimiento"
          aria-label={`Paso ${index + 1}`}
          className="min-w-0 flex-1 border-b border-[var(--line)] bg-transparent px-0 py-1 text-sm font-medium text-[var(--ink)] placeholder:text-[var(--ink-faint)] focus-visible:outline-none"
        />
        <div className="flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            aria-label="Subir paso"
            disabled={index === 0}
            onClick={() => onMove(-1)}
            className="grid size-7 cursor-pointer place-items-center rounded-full text-[var(--ink-faint)] hover:text-[var(--ink)] disabled:opacity-30"
          >
            <ArrowUp size={13} />
          </button>
          <button
            type="button"
            aria-label="Bajar paso"
            disabled={index === total - 1}
            onClick={() => onMove(1)}
            className="grid size-7 cursor-pointer place-items-center rounded-full text-[var(--ink-faint)] hover:text-[var(--ink)] disabled:opacity-30"
          >
            <ArrowDown size={13} />
          </button>
          <button
            type="button"
            aria-label="Borrar paso"
            onClick={onRemove}
            className="grid size-7 cursor-pointer place-items-center rounded-full text-[var(--ink-faint)] hover:text-[var(--tr-muscle-pain)]"
          >
            <Trash2 size={13} />
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <div className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-inset)] p-0.5">
          <button
            type="button"
            aria-label="Restar 5 segundos"
            onClick={() => onUpdate({ durationSeconds: Math.max(5, step.durationSeconds - 5) })}
            className="grid size-7 cursor-pointer place-items-center rounded-full text-[var(--ink-soft)] hover:text-[var(--ink)]"
          >
            <Minus size={12} />
          </button>
          <span className="min-w-11 text-center text-xs font-medium tabular-nums text-[var(--ink)]">
            {step.durationSeconds} s
          </span>
          <button
            type="button"
            aria-label="Sumar 5 segundos"
            onClick={() => onUpdate({ durationSeconds: Math.min(600, step.durationSeconds + 5) })}
            className="grid size-7 cursor-pointer place-items-center rounded-full text-[var(--ink-soft)] hover:text-[var(--ink)]"
          >
            <Plus size={12} />
          </button>
        </div>

        <input
          type="text"
          value={step.cue ?? ''}
          onChange={(e) => onUpdate({ cue: e.target.value })}
          maxLength={240}
          placeholder="Pista breve (opcional)"
          aria-label="Pista opcional"
          className="min-w-0 flex-1 rounded-xl bg-[var(--bg-inset)] px-3 py-1.5 text-xs text-[var(--ink)] placeholder:text-[var(--ink-faint)]"
        />
      </div>
    </li>
  );
}
