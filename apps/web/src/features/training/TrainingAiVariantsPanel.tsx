import { useEffect, useMemo, useRef, useState } from 'react';
import {
  buildRoutineVariantsAiContextPreview,
  generateRoutineWithVariantsWithAi,
  materializeRoutineVariantsProposal,
  type CalisthenicsExercise,
  type MuscleReadinessMap,
  type RoutineWithVariantsProposal,
  type TrainingSettings,
  type WorkoutTemplate,
} from '@laifos/core';
import { Button } from '../../components/ui/Controls';
import { ProviderInfo } from '../../components/ui/ProviderInfo';
import { Skeleton } from '../../components/ui/Skeleton';
import { triggerHaptic } from '../../lib/sound-haptics';
import { AiVariantsProposalPreview } from './AiVariantsProposalPreview';
import type { TrainingAiContext } from './types';

const NEW_ROUTINE_CHIPS = [
  'Tirón en casa con maleta, universidad con barra y express 15 min',
  'Empuje solo suelo y versión suave de 10 min',
  'Piernas y core para casa y versión corta',
] as const;

const EXISTING_VARIANT_CHIPS = [
  'Versión express de 15 min en circuito',
  'Solo suelo, sin barras ni equipo',
  'Días de poca energía, volumen suave',
] as const;

export function TrainingAiVariantsPanel({
  ai,
  targetTemplate,
  exercises,
  muscleMap,
  settings,
  linkedHabitSummary,
  orderIndexStart,
  onApplyTemplates,
  onClose,
}: {
  ai: TrainingAiContext;
  targetTemplate?: WorkoutTemplate | null;
  exercises: readonly CalisthenicsExercise[];
  muscleMap: MuscleReadinessMap;
  settings: TrainingSettings;
  linkedHabitSummary?: string | null;
  orderIndexStart: number;
  onApplyTemplates: (templates: WorkoutTemplate[]) => void;
  onClose: () => void;
}) {
  const [prompt, setPrompt] = useState('');
  const [showPreview, setShowPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [proposal, setProposal] = useState<RoutineWithVariantsProposal | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  const exById = useMemo(() => new Map(exercises.map((e) => [e.id, e])), [exercises]);
  const chips = targetTemplate ? EXISTING_VARIANT_CHIPS : NEW_ROUTINE_CHIPS;

  const contextPreview = useMemo(
    () =>
      buildRoutineVariantsAiContextPreview({
        muscleMap,
        exercises,
        settings,
        existingTemplate: targetTemplate ?? null,
        linkedHabitSummary,
      }),
    [muscleMap, exercises, settings, targetTemplate, linkedHabitSummary],
  );

  const handleGenerate = async () => {
    const clean = prompt.trim();
    if (!clean || !ai.hasConfiguredModel) return;
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setBusy(true);
    setError(null);
    try {
      const args = {
        prompt: clean,
        exercises,
        muscleMap,
        settings,
        existingTemplate: targetTemplate ?? null,
        linkedHabitSummary,
        abortSignal: ctrl.signal,
      };
      const result = ai.generateVariants
        ? await ai.generateVariants(args)
        : await generateRoutineWithVariantsWithAi({ ...args, runChat: ai.runChat });
      if (!ctrl.signal.aborted) setProposal(result);
    } catch {
      if (!ctrl.signal.aborted) {
        setError('No pude generar una propuesta válida ahora. Prueba redactando tu pedido de otra forma.');
      }
    } finally {
      if (abortRef.current === ctrl) setBusy(false);
    }
  };

  const handleSave = () => {
    if (!proposal) return;
    triggerHaptic('medium');
    onApplyTemplates(
      materializeRoutineVariantsProposal({
        proposal,
        existingTemplate: targetTemplate ?? null,
        orderIndexStart,
      }),
    );
    onClose();
  };

  const saveLabel = targetTemplate
    ? proposal && proposal.variants.length > 1
      ? 'Añadir variantes'
      : 'Añadir variante'
    : proposal && proposal.variants.length > 1
      ? 'Guardar rutina y variantes'
      : 'Guardar rutina';

  if (proposal) {
    return (
      <AiVariantsProposalPreview
        proposal={proposal}
        exercisesById={exById}
        saveLabel={saveLabel}
        onReset={() => setProposal(null)}
        onSave={handleSave}
      />
    );
  }

  return (
    <div className="space-y-4">
      {!ai.hasConfiguredModel && (
        <p className="text-sm text-[var(--ink-soft)]">
          Configura un proveedor de IA en Ajustes para usar este asistente, o crea tus rutinas y variantes manualmente desde aquí.
        </p>
      )}

      <div className="space-y-2">
        <label className="block space-y-1.5">
          <span className="text-xs text-[var(--ink-soft)]">
            {targetTemplate
              ? `¿Qué variante quieres añadir a "${targetTemplate.name}"?`
              : '¿Qué rutina y variantes quieres armar?'}
          </span>
          <input
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !busy && prompt.trim() && ai.hasConfiguredModel) {
                e.preventDefault();
                void handleGenerate();
              }
            }}
            placeholder={
              targetTemplate
                ? 'Ej. Crea una versión para días de poca energía o solo suelo'
                : 'Ej. Rutina de tirón para casa con maleta, variante universidad con barra y express de 15 min'
            }
            className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg-inset)] px-3 py-2.5 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)]"
          />
        </label>

        <div className="flex flex-wrap gap-1.5">
          {chips.map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => {
                triggerHaptic('selection');
                setPrompt(chip);
              }}
              className="tr-press !min-h-8 !min-w-0 cursor-pointer rounded-full bg-[var(--bg-inset)] px-3 py-1 text-left text-xs text-[var(--ink-soft)] transition-colors hover:text-[var(--ink)]"
            >
              {chip}
            </button>
          ))}
        </div>
      </div>

      <details
        open={showPreview}
        onToggle={(e) => setShowPreview((e.currentTarget as HTMLDetailsElement).open)}
        className="border-t border-[var(--line)] pt-2"
      >
        <summary className="cursor-pointer text-xs text-[var(--ink-faint)]">Ver qué se enviará</summary>
        <pre className="mt-2 max-h-36 overflow-y-auto whitespace-pre-wrap rounded-xl bg-[var(--bg-inset)] p-3 text-[11px] text-[var(--ink-soft)]">
          {contextPreview}
        </pre>
      </details>

      <ProviderInfo route={ai.modelSummary} />
      {busy && <Skeleton kind="ai-thinking" label="Diseñando rutina y variantes…" />}
      {error && <p className="text-xs text-[var(--tr-muscle-pain)]">{error}</p>}

      {ai.hasConfiguredModel && (
        <div className="app-sheet-actions pt-1">
          <Button type="button" variant="quiet" onClick={onClose}>Cerrar</Button>
          <Button type="button" variant="primary" disabled={busy || !prompt.trim()} onClick={() => void handleGenerate()}>
            {busy ? 'Diseñando…' : 'Proponer'}
          </Button>
        </div>
      )}
    </div>
  );
}
