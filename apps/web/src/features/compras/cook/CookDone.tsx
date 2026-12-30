import { useState } from 'react';
import { ChevronDown, Minus, Plus } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { formatDurationLabel, type CalibrationProposal } from '@laifos/core';
import { TactileCheck } from '../../../components/ui/TactileCheck';
import { Button, Input } from '../Controls';

export interface CookFinishPayload {
  note: string;
  actualServings?: number;
  acceptStepIds: string[];
}

export function CookDone({
  recipeName,
  defaultServings,
  proposals = [],
  onFinish,
  onSaveAndExit,
}: {
  recipeName: string;
  defaultServings?: number;
  proposals?: readonly CalibrationProposal[];
  onFinish?: (payload: CookFinishPayload) => void;
  onSaveAndExit?: (note: string) => void;
}) {
  const [note, setNote] = useState('');
  const [servings, setServings] = useState<number | undefined>(defaultServings);
  const [accepted, setAccepted] = useState<Set<string>>(() => new Set());
  const reduced = useReducedMotion();

  const toggleProposal = (stepId: string) => {
    setAccepted((prev) => {
      const next = new Set(prev);
      if (next.has(stepId)) next.delete(stepId);
      else next.add(stepId);
      return next;
    });
  };

  const hasChanges = Boolean(
    note.trim() || accepted.size > 0 || (defaultServings != null && servings !== defaultServings),
  );

  const visibleProposals = proposals.filter((p) => p.recommended);

  return (
    <div className="cook-done">
      <svg
        width="64"
        height="64"
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden
        className="cook-done-icon"
      >
        <motion.circle
          cx="32"
          cy="32"
          r="28"
          stroke="currentColor"
          strokeWidth="3"
          initial={reduced ? { pathLength: 1 } : { pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.45, ease: 'easeOut' }}
        />
        <motion.path
          d="M20 33 L28 41 L44 24"
          stroke="currentColor"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={reduced ? { pathLength: 1 } : { pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.35, delay: 0.25, ease: 'easeOut' }}
        />
      </svg>
      <h2 className="cook-step-title">{recipeName}</h2>

      {visibleProposals.length > 0 && (
        <div className="cook-calibration-list" aria-label="Ajustes sugeridos de tiempo">
          {visibleProposals.map((p) => {
            const on = accepted.has(p.stepId);
            return (
              <button
                key={p.stepId}
                type="button"
                className={`cook-calibration-row ${on ? 'is-active' : ''}`}
                aria-pressed={on}
                onClick={() => toggleProposal(p.stepId)}
              >
                <span className={`cook-mise-check ${on ? 'is-checked' : ''}`}>
                  <TactileCheck checked={on} size={13} />
                </span>
                <span className="cook-calibration-copy">
                  <span>{p.stepLabel}</span>
                  <small>
                    Sueles tardar {formatDurationLabel(p.suggestedSeconds)} (ahora {formatDurationLabel(p.currentSeconds)})
                  </small>
                </span>
              </button>
            );
          })}
        </div>
      )}

      <details className="cook-done-note">
        <summary>
          Nota y porciones
          <ChevronDown size={15} aria-hidden />
        </summary>
        <div className="cook-done-fields">
          <Input
            aria-label="Nota para la próxima vez"
            placeholder="Para la próxima…"
            maxLength={240}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          {defaultServings != null && (
            <div className="cook-done-servings">
              <span>Porciones reales</span>
              <div className="cook-done-stepper">
                <Button
                  aria-label="Restar porción"
                  disabled={(servings ?? defaultServings) <= 1}
                  onClick={() => setServings((s) => Math.max(1, (s ?? defaultServings) - 1))}
                >
                  <Minus size={14} />
                </Button>
                <span>{servings ?? defaultServings}</span>
                <Button
                  aria-label="Sumar porción"
                  onClick={() => setServings((s) => Math.min(100, (s ?? defaultServings) + 1))}
                >
                  <Plus size={14} />
                </Button>
              </div>
            </div>
          )}
        </div>
      </details>

      <Button
        variant="primary"
        className="cook-btn-lg"
        onClick={() => {
          if (onFinish) {
            onFinish({
              note: note.trim(),
              actualServings: servings,
              acceptStepIds: [...accepted],
            });
          } else {
            onSaveAndExit?.(note.trim());
          }
        }}
      >
        {hasChanges ? 'Guardar y salir' : 'Salir'}
      </Button>
    </div>
  );
}
