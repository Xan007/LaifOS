import { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { X } from 'lucide-react';
import {
  MUSCLE_LABELS_ES,
  type MuscleFeelStatus,
  type MuscleGroup,
  type MuscleReadiness,
} from '@laifos/core';
import { TrainingSheet } from './TrainingSheet';
import { Button, IconButton, Input } from '../../components/ui/Controls';
import { SPRING_TACTILE, timing } from '../../lib/motion';
import { playCheckSoft, triggerHaptic } from '../../lib/sound-haptics';

const FEEL_OPTIONS: Array<{ status: MuscleFeelStatus; label: string; dot: string }> = [
  { status: 'fresh', label: 'Listo', dot: 'var(--tr-muscle-fresh)' },
  { status: 'sore', label: 'Recuperando', dot: 'var(--tr-muscle-recovering)' },
  { status: 'tired', label: 'Cansado', dot: 'var(--tr-muscle-fatigued)' },
  { status: 'pain', label: 'Molestia', dot: 'var(--tr-muscle-pain)' },
];

function formatDetailLine(readiness: MuscleReadiness): string | null {
  if (readiness.source === 'workout' && readiness.lastWorkedAt) {
    const cleaned = readiness.detailEs.replace(/^[^—]+—\s*/, '');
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
    playCheckSoft();
    triggerHaptic('selection');
    onSave(muscle, status, painNote?.trim() || undefined);
    onClose();
  };

  return (
    <TrainingSheet title={MUSCLE_LABELS_ES[muscle]} close={onClose} size="sm">
      <div className="training-scope space-y-4">
        {detail && <p className="text-xs text-[var(--ink-soft)]">{detail}</p>}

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
          <div className="space-y-3 border-t border-[var(--line)] pt-3">
            <Input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={240}
              placeholder="Nota breve (ej. lado izquierdo, al estirar)"
              className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg-inset)] px-3 py-2 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)]"
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="quiet" onClick={onClose}>
                Cancelar
              </Button>
              <Button type="button" variant="primary" onClick={() => commit('pain', note)}>
                Guardar molestia
              </Button>
            </div>
          </div>
        )}
      </div>
    </TrainingSheet>
  );
}

export function MuscleFeelDesktopBar({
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
  const reduced = useReducedMotion();
  const [painSelected, setPainSelected] = useState(false);
  const [note, setNote] = useState('');
  const detail = formatDetailLine(readiness);

  const commit = (status: MuscleFeelStatus, painNote?: string) => {
    playCheckSoft();
    triggerHaptic('selection');
    onSave(muscle, status, painNote?.trim() || undefined);
    setPainSelected(false);
    setNote('');
    onClose();
  };

  return (
    <motion.div
      key={muscle}
      initial={reduced ? { opacity: 0 } : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={reduced ? { opacity: 0 } : { opacity: 0, y: 4 }}
      transition={reduced ? timing.quick : SPRING_TACTILE}
      className="mx-auto mt-4 w-full max-w-xl border-t border-[var(--line)] pt-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-[var(--ink)]">{MUSCLE_LABELS_ES[muscle]}</p>
          {detail && <p className="text-xs text-[var(--ink-soft)]">{detail}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {FEEL_OPTIONS.map((opt) => {
            const active = painSelected && opt.status === 'pain';
            return (
              <Button
                key={opt.status}
                type="button"
                onClick={() => {
                  if (opt.status === 'pain') setPainSelected((v) => !v);
                  else commit(opt.status);
                }}
                className={`inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-[var(--tr-muscle-pain)] text-[var(--bg-canvas)]'
                    : 'bg-[var(--bg-inset)] text-[var(--ink)] hover:bg-[var(--bg-elevated)]'
                }`}
              >
                <span
                  className="size-2 shrink-0 rounded-full"
                  style={{ backgroundColor: active ? 'currentColor' : opt.dot }}
                  aria-hidden="true"
                />
                {opt.label}
              </Button>
            );
          })}
          <IconButton type="button" variant="close" aria-label="Cerrar" onClick={onClose}>
            <X size={15} />
          </IconButton>
        </div>
      </div>

      {painSelected && (
        <div className="mt-3 flex items-center gap-2">
          <Input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={240}
            placeholder="Nota breve opcional (ej. al estirar)"
            className="min-w-0 flex-1 rounded-xl border border-[var(--line)] bg-[var(--bg-inset)] px-3 py-1.5 text-xs text-[var(--ink)] placeholder:text-[var(--ink-faint)]"
          />
          <Button type="button" variant="primary" onClick={() => commit('pain', note)}>
            Guardar
          </Button>
        </div>
      )}
    </motion.div>
  );
}
