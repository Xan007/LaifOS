import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { Plus } from 'lucide-react';
import {
  buildWarmupSequence,
  buildWarmupTimerConfig,
  formatWarmupMinutes,
  resolveWarmupForRoutine,
  type CalisthenicsExercise,
  type TrainingSettings,
  type WarmupStep,
  type WorkoutTemplate,
} from '@laifos/core';
import { Button } from '../../components/ui/Controls';
import { SPRING_TACTILE } from '../../lib/motion';
import { triggerHaptic } from '../../lib/sound-haptics';
import { TrainingConfirmDeleteSheet, type ConfirmDeleteSpec } from './TrainingConfirmDeleteSheet';
import { TrainingSheet } from './TrainingSheet';
import {
  WarmupStepRow,
  cloneWarmupSteps,
  resolveWarmupSubtitle,
  warmupMatchesSuggested,
} from './WarmupStepRow';

type WarmupScopeTab = 'routine' | 'global';

export function WarmupEditorSheet({
  template,
  settings,
  exercises,
  onSaveRoutineWarmup,
  onSaveGlobalWarmup,
  onClose,
}: {
  template: WorkoutTemplate | null;
  settings: TrainingSettings;
  exercises: readonly CalisthenicsExercise[];
  onSaveRoutineWarmup: (tpl: WorkoutTemplate) => void;
  onSaveGlobalWarmup: (steps: WarmupStep[] | undefined) => void;
  onClose: () => void;
}) {
  const canEditRoutine = Boolean(template && template.kind !== 'mobility');
  const [scope, setScope] = useState<WarmupScopeTab>(canEditRoutine ? 'routine' : 'global');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [confirmSpec, setConfirmSpec] = useState<ConfirmDeleteSpec | null>(null);

  const resolved = useMemo(
    () => resolveWarmupForRoutine(template, settings, exercises),
    [template, settings, exercises],
  );

  const [routineDraft, setRoutineDraft] = useState<WarmupStep[]>(() =>
    template?.customWarmup?.length ? cloneWarmupSteps(template.customWarmup) : cloneWarmupSteps(resolved.steps),
  );
  const [globalDraft, setGlobalDraft] = useState<WarmupStep[]>(() =>
    settings.globalWarmup?.length
      ? cloneWarmupSteps(settings.globalWarmup)
      : cloneWarmupSteps(buildWarmupSequence(null, exercises).steps),
  );

  const activeSteps = scope === 'routine' ? routineDraft : globalDraft;
  const setActiveSteps = scope === 'routine' ? setRoutineDraft : setGlobalDraft;

  const suggestedSteps = useMemo(
    () => buildWarmupSequence(scope === 'routine' ? template : null, exercises).steps,
    [scope, template, exercises],
  );

  const hasSavedForScope =
    scope === 'routine'
      ? Boolean(template?.customWarmup && template.customWarmup.length > 0)
      : Boolean(settings.globalWarmup && settings.globalWarmup.length > 0);

  const showUseSuggested =
    activeSteps.length === 0 || !warmupMatchesSuggested(activeSteps, suggestedSteps);

  const previewDuration = useMemo(() => {
    const valid = activeSteps.filter((s) => s.name.trim().length > 0);
    if (valid.length === 0) return 0;
    return buildWarmupTimerConfig(valid).totalSeconds;
  }, [activeSteps]);

  const subtitle = resolveWarmupSubtitle(scope, resolved.source, Boolean(settings.globalWarmup?.length));

  const updateStep = (idx: number, patch: Partial<WarmupStep>) => {
    setActiveSteps((prev) => prev.map((step, i) => (i === idx ? { ...step, ...patch } : step)));
  };

  const moveStep = (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= activeSteps.length) return;
    triggerHaptic('selection');
    setActiveSteps((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, moved!);
      return copy;
    });
  };

  const addStep = () => {
    triggerHaptic('selection');
    const id = crypto.randomUUID();
    setActiveSteps((prev) => [
      ...prev,
      { id, name: '', durationSeconds: 35, cue: '', transitionSeconds: 5 },
    ]);
    setExpandedId(id);
  };

  const loadSuggested = () => {
    triggerHaptic('selection');
    setActiveSteps(suggestedSteps.map((s) => ({ ...s, id: crypto.randomUUID() })));
    setExpandedId(null);
  };

  const handleSave = () => {
    const cleaned: WarmupStep[] = activeSteps
      .map((s) => ({
        id: s.id || crypto.randomUUID(),
        name: s.name.trim(),
        durationSeconds: Math.max(5, Math.min(600, Math.round(s.durationSeconds))),
        cue: s.cue?.trim() || undefined,
        transitionSeconds: s.transitionSeconds ?? 5,
      }))
      .filter((s) => s.name.length > 0);

    if (scope === 'routine' && template) {
      onSaveRoutineWarmup({
        ...template,
        customWarmup: cleaned.length > 0 ? cleaned : undefined,
        warmupMode: cleaned.length > 0 ? 'custom' : undefined,
      });
    } else {
      onSaveGlobalWarmup(cleaned.length > 0 ? cleaned : undefined);
    }
    onClose();
  };

  const requestClearWarmup = () => {
    if (scope === 'routine' && template) {
      const fallback = settings.globalWarmup?.length ? 'el calentamiento global' : 'el calentamiento automático';
      setConfirmSpec({
        title: '¿Borrar calentamiento propio?',
        description: `Esta rutina volverá a usar ${fallback}.`,
        confirmLabel: 'Borrar',
        onConfirm: () => {
          onSaveRoutineWarmup({ ...template, customWarmup: undefined, warmupMode: undefined });
          onClose();
        },
      });
      return;
    }
    setConfirmSpec({
      title: '¿Borrar calentamiento global?',
      description: 'Las rutinas sin calentamiento propio volverán al calentamiento automático.',
      confirmLabel: 'Borrar',
      onConfirm: () => {
        onSaveGlobalWarmup(undefined);
        onClose();
      },
    });
  };

  const hasValidStep = activeSteps.some((s) => s.name.trim().length > 0);

  return (
    <>
      <TrainingSheet
        title="Calentamiento"
        close={onClose}
        size="lg"
        footer={
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-sm">
              {previewDuration > 0 && (
                <span className="font-medium tabular-nums text-[var(--ink-soft)]">
                  {formatWarmupMinutes(previewDuration)} min
                </span>
              )}
              {showUseSuggested && (
                <button
                  type="button"
                  onClick={loadSuggested}
                  className="cursor-pointer text-[var(--ink-faint)] transition-colors hover:text-[var(--ink)] hover:underline"
                >
                  Usar sugerido
                </button>
              )}
              {hasSavedForScope && (
                <button
                  type="button"
                  onClick={requestClearWarmup}
                  className="cursor-pointer font-medium text-[var(--tr-muscle-pain)] hover:underline"
                >
                  Borrar
                </button>
              )}
            </div>
            <div className="flex gap-2">
              <Button type="button" variant="quiet" onClick={onClose}>Cancelar</Button>
              <Button type="button" variant="primary" disabled={!hasValidStep} onClick={handleSave}>Guardar</Button>
            </div>
          </div>
        }
      >
        <div className="training-scope space-y-4">
          {canEditRoutine && (
            <div className="space-y-1.5">
              <div className="relative flex w-fit rounded-full bg-[var(--bg-inset)] p-0.5 text-sm">
                {([
                  ['routine', 'Esta rutina'],
                  ['global', 'Global (todas)'],
                ] as const).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={scope === id}
                    onClick={() => {
                      triggerHaptic('selection');
                      setScope(id);
                      setExpandedId(null);
                    }}
                    className={`relative z-10 cursor-pointer rounded-full px-3.5 py-1.5 font-medium transition-colors ${
                      scope === id ? 'text-[var(--ink)]' : 'text-[var(--ink-faint)]'
                    }`}
                  >
                    {scope === id && (
                      <motion.span
                        layoutId="warmup-scope-pill"
                        transition={SPRING_TACTILE}
                        className="absolute inset-0 -z-10 rounded-full bg-[var(--bg-elevated)]"
                      />
                    )}
                    {label}
                  </button>
                ))}
              </div>
              <p className="text-sm text-[var(--ink-faint)]">{subtitle}</p>
            </div>
          )}

          {!canEditRoutine && <p className="text-sm text-[var(--ink-faint)]">{subtitle}</p>}

          {activeSteps.length === 0 ? (
            <p className="border-y border-[var(--line)] py-6 text-center text-sm text-[var(--ink-faint)]">
              Sin pasos todavía. Añade uno o carga el sugerido.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--line)] border-y border-[var(--line)]">
              {activeSteps.map((step, idx) => (
                <WarmupStepRow
                  key={step.id}
                  step={step}
                  index={idx}
                  total={activeSteps.length}
                  expanded={expandedId === step.id}
                  onToggleExpand={() =>
                    setExpandedId((prev) => (prev === step.id ? null : step.id))
                  }
                  onUpdate={(patch) => updateStep(idx, patch)}
                  onMove={(dir) => moveStep(idx, dir)}
                  onRemove={() => {
                    setActiveSteps((prev) => prev.filter((_, i) => i !== idx));
                    if (expandedId === step.id) setExpandedId(null);
                  }}
                />
              ))}
            </ul>
          )}

          <div className="pt-0.5">
            <button
              type="button"
              onClick={addStep}
              className="tr-press inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full bg-[var(--bg-inset)] px-3.5 text-sm font-medium text-[var(--ink)] hover:bg-[var(--bg-elevated)]"
            >
              <Plus size={13} /> Añadir paso
            </button>
          </div>
        </div>
      </TrainingSheet>

      <TrainingConfirmDeleteSheet spec={confirmSpec} onClose={() => setConfirmSpec(null)} />
    </>
  );
}
