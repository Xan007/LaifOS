import { useState } from 'react';
import {
  MUSCLE_LABELS_ES,
  type MuscleFeelStatus,
  type MuscleGroup,
  type MuscleReadiness,
} from '@laifos/core';
import { TrainingSheet } from './TrainingSheet';
import { Button, Input } from '../../components/ui/Controls';
import { playWorkoutSound } from '../../lib/workout-audio';
import { triggerHaptic } from '../../lib/sound-haptics';

const FEEL_OPTIONS: Array<{ status: MuscleFeelStatus; label: string; dot: string }> = [
  { status: 'fresh', label: 'Listo', dot: 'var(--tr-muscle-fresh)' },
  { status: 'sore', label: 'Recuperando', dot: 'var(--tr-muscle-recovering)' },
  { status: 'tired', label: 'Cansado', dot: 'var(--tr-muscle-fatigued)' },
  { status: 'pain', label: 'Molestia', dot: 'var(--tr-muscle-pain)' },
];

function formatDetailLine(readiness: MuscleReadiness): string | null {
  if (readiness.source === 'workout' && readiness.lastWorkedAt) {
    const cleaned = readiness.detailEs.replace(/^[^:]+:\s*/, '');
    return cleaned || null;
  }
  if (readiness.source === 'feel') return readiness.detailEs;
  return null;
}

export function MuscleFeelSheet({
  muscle,
  readiness,
  onSave,
  onClose,
}: {
  muscle: MuscleGroup;
  readiness: MuscleReadiness;
  onSave: (muscle: MuscleGroup, status: MuscleFeelStatus, note?: string) => void;
  onClose: () => void;
}) {
  const [painSelected, setPainSelected] = useState(false);
  const [note, setNote] = useState('');
  const detail = formatDetailLine(readiness);

  const commit = (status: MuscleFeelStatus, painNote?: string) => {
    void playWorkoutSound('confirm');
    triggerHaptic('selection');
    onSave(muscle, status, painNote?.trim() || undefined);
    onClose();
  };

  return (
    <TrainingSheet
      title={MUSCLE_LABELS_ES[muscle]}
      close={onClose}
      size="sm"
      footer={painSelected ? (
        <div className="app-sheet-actions">
          <Button type="button" variant="quiet" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="button" variant="primary" onClick={() => commit('pain', note)}>
            Guardar molestia
          </Button>
        </div>
      ) : undefined}
    >
      <div className="training-scope space-y-4">
        {(readiness.nextTransitionEs || detail) && (
          <div className="space-y-0.5">
            {readiness.nextTransitionEs && (
              <p className="text-xs font-medium text-[var(--ink)]">{readiness.nextTransitionEs}</p>
            )}
            {detail && <p className="text-xs text-[var(--ink-soft)]">{detail}</p>}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2.5">
          {FEEL_OPTIONS.map((opt) => {
            const active = painSelected && opt.status === 'pain';
            return (
              <Button
                key={opt.status}
                type="button"
                onClick={() => {
                  if (opt.status === 'pain') setPainSelected(true);
                  else commit(opt.status);
                }}
                className={`inline-flex min-h-12 w-full items-center justify-center gap-2 whitespace-nowrap rounded-2xl px-3 text-sm font-medium transition-colors ${
                  active
                    ? 'bg-[var(--tr-muscle-pain)] text-[var(--bg-canvas)]'
                    : 'bg-[var(--bg-inset)] text-[var(--ink)] hover:bg-[var(--bg-canvas)]'
                }`}
              >
                <span
                  className="size-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: active ? 'currentColor' : opt.dot }}
                  aria-hidden="true"
                />
                {opt.label}
              </Button>
            );
          })}
        </div>

        {painSelected && (
          <div className="border-t border-[var(--line)] pt-3">
            <Input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={240}
              placeholder="Nota breve (ej. lado izquierdo, al estirar)"
              className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg-inset)] px-3 py-2 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)]"
            />
          </div>
        )}
      </div>
    </TrainingSheet>
  );
}
