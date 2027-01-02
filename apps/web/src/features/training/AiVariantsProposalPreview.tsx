import { Flame } from 'lucide-react';
import type { CalisthenicsExercise, RoutineWithVariantsProposal } from '@laifos/core';
import { Button } from '../../components/ui/Controls';

export function AiVariantsProposalPreview({
  proposal,
  exercisesById,
  saveLabel,
  onReset,
  onSave,
}: {
  proposal: RoutineWithVariantsProposal;
  exercisesById: ReadonlyMap<string, CalisthenicsExercise>;
  saveLabel: string;
  onReset: () => void;
  onSave: () => void;
}) {
  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <h3 className="text-base font-semibold text-[var(--ink)]">{proposal.baseName}</h3>
        <p className="text-sm text-[var(--ink-soft)]">{proposal.summary}</p>
      </div>

      {proposal.warmupSteps && proposal.warmupSteps.length > 0 && (
        <div className="space-y-1 border-t border-[var(--line)] pt-3 text-xs">
          <p className="flex items-center gap-1.5 font-medium text-[var(--ink)]">
            <Flame size={13} className="text-[var(--accent)]" aria-hidden="true" />
            Calentamiento sugerido
          </p>
          <p className="text-[var(--ink-soft)]">
            {proposal.warmupSteps.map((s) => `${s.title} (${s.durationSeconds} s)`).join(', ')}
          </p>
        </div>
      )}

      <div className="divide-y divide-[var(--line)] border-y border-[var(--line)]">
        {proposal.variants.map((variant, vIdx) => (
          <div key={`${variant.label}-${vIdx}`} className="space-y-1.5 py-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-medium text-[var(--ink)]">{variant.label}</p>
              {variant.executionStyle === 'circuit' && (
                <span className="rounded-full bg-[var(--bg-inset)] px-2 py-0.5 text-[11px] text-[var(--ink-soft)]">
                  Circuito
                </span>
              )}
            </div>
            {variant.notes && <p className="text-xs text-[var(--ink-soft)]">{variant.notes}</p>}
            <ul className="space-y-1 pt-0.5 text-xs">
              {variant.exercises.map((item, eIdx) => {
                const ex = exercisesById.get(item.exerciseId);
                const unit = ex?.mode === 'hold' ? ' s' : '';
                return (
                  <li key={`${item.exerciseId}-${eIdx}`} className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 truncate text-[var(--ink)]">{ex?.name ?? item.exerciseId}</span>
                    <span className="shrink-0 tabular-nums text-[var(--ink-soft)]">
                      {item.targetSets} × {item.targetRepsOrSec}{unit}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>

      <div className="app-sheet-actions">
        <Button type="button" variant="quiet" onClick={onReset}>Ajustar pedido</Button>
        <Button type="button" variant="primary" onClick={onSave}>{saveLabel}</Button>
      </div>
    </div>
  );
}
