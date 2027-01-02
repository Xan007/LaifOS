import { ProviderInfo } from '../../components/ui/ProviderInfo';
import { useEffect, useRef, useState } from 'react';
import {
  adaptWorkoutWithAi,
  askRotationQuestionWithAi,
  buildTrainingAiContextPreview,
  draftWikiNoteWithAi,
  proposeRotationWithAi,
  type AdaptedWorkoutProposal,
  type CalisthenicsExercise,
  type MuscleReadinessMap,
  type RotationProposal,
  type RotationQuestion,
  type TodayEquipmentSelection,
  type TrainingSettings,
  type TrainingWikiNote,
  type WikiDraftProposal,
  type WorkoutTemplate,
} from '@laifos/core';
import { TrainingSheet } from './TrainingSheet';
import { Button } from '../../components/ui/Controls';
import { Skeleton } from '../../components/ui/Skeleton';
import { AdaptedResult, RotationResult, WikiDraftResult } from './TrainingAiResults';
import { TrainingAiVariantsPanel } from './TrainingAiVariantsPanel';
import type { TrainingAiContext } from './types';

export type TrainingAiMode = 'adapt' | 'rotation' | 'wiki' | 'variants';

export function TrainingAiSheet({
  mode,
  ai,
  template,
  exercises,
  muscleMap,
  settings,
  todayEquipment,
  linkedHabitSummary,
  orderIndexStart = 0,
  onStartAdapted,
  onApplyRotation,
  onApplyTemplates,
  onSaveWikiDraft,
  onClose,
}: {
  mode: TrainingAiMode;
  ai: TrainingAiContext;
  template?: WorkoutTemplate | null;
  exercises: readonly CalisthenicsExercise[];
  muscleMap: MuscleReadinessMap;
  settings: TrainingSettings;
  todayEquipment?: TodayEquipmentSelection;
  linkedHabitSummary?: string | null;
  orderIndexStart?: number;
  onStartAdapted: (tpl: WorkoutTemplate) => void;
  onApplyRotation: (templates: WorkoutTemplate[]) => void;
  onApplyTemplates?: (templates: WorkoutTemplate[]) => void;
  onSaveWikiDraft: (note: TrainingWikiNote) => void;
  onClose: () => void;
}) {
  const [input, setInput] = useState('');
  const [showPreview, setShowPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [adapted, setAdapted] = useState<AdaptedWorkoutProposal | null>(null);
  const [rotQuestion, setRotQuestion] = useState<RotationQuestion | null>(null);
  const [rotProposal, setRotProposal] = useState<RotationProposal | null>(null);
  const [wikiDraft, setWikiDraft] = useState<WikiDraftProposal | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  if (mode === 'variants') {
    return (
      <TrainingSheet
        title={template ? 'Variante con IA' : 'Crear rutina con IA'}
        close={onClose}
        size="md"
      >
        <TrainingAiVariantsPanel
          ai={ai}
          targetTemplate={template}
          exercises={exercises}
          muscleMap={muscleMap}
          settings={settings}
          linkedHabitSummary={linkedHabitSummary}
          orderIndexStart={orderIndexStart}
          onApplyTemplates={onApplyTemplates ?? onApplyRotation}
          onClose={onClose}
        />
      </TrainingSheet>
    );
  }

  const previewText = buildTrainingAiContextPreview({
    muscleMap,
    exercises,
    settings,
    template,
    todayEquipment,
  });

  const runWithAbort = async (fn: (signal: AbortSignal) => Promise<void>) => {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setBusy(true);
    setError(null);
    try {
      await fn(ctrl.signal);
    } catch {
      if (!ctrl.signal.aborted) setError('No pude obtener una respuesta ahora. Intenta de nuevo en un momento.');
    } finally {
      if (abortRef.current === ctrl) setBusy(false);
    }
  };

  const handleAction = () => {
    if (mode === 'adapt' && template) {
      void runWithAbort(async (signal) => {
        setAdapted(
          await adaptWorkoutWithAi({
            template,
            exercises,
            muscleMap,
            settings,
            todayEquipment,
            userNote: input || 'Hoy quiero una versión tranquila y segura.',
            runChat: ai.runChat,
            abortSignal: signal,
          }),
        );
      });
    } else if (mode === 'rotation') {
      if (!rotQuestion) {
        void runWithAbort(async (signal) => {
          setRotQuestion(await askRotationQuestionWithAi({ exercises, settings, runChat: ai.runChat, abortSignal: signal }));
        });
      } else {
        void runWithAbort(async (signal) => {
          setRotProposal(
            await proposeRotationWithAi({
              exercises,
              muscleMap,
              settings,
              questionAsked: rotQuestion.question,
              userAnswer: input,
              runChat: ai.runChat,
              abortSignal: signal,
            }),
          );
        });
      }
    } else if (mode === 'wiki') {
      void runWithAbort(async (signal) => {
        setWikiDraft(await draftWikiNoteWithAi({ topic: input, runChat: ai.runChat, abortSignal: signal }));
      });
    }
  };

  const title =
    mode === 'adapt'
      ? 'Adaptar hoy con IA'
      : mode === 'rotation'
        ? 'Armar mi rotación con IA'
        : 'Aprender y guardar en Wiki';

  return (
    <TrainingSheet
      title={title}
      close={onClose}
      footer={!adapted && !rotProposal && !wikiDraft && ai.hasConfiguredModel ? (
        <div className="app-sheet-actions">
          <Button type="button" variant="quiet" onClick={onClose}>Cerrar</Button>
          <Button
            type="button"
            variant="primary"
            disabled={busy || (mode === 'wiki' && !input.trim()) || (mode === 'rotation' && Boolean(rotQuestion) && !input.trim())}
            onClick={handleAction}
          >
            {busy ? 'Pensando...' : mode === 'rotation' && !rotQuestion ? 'Hacer pregunta' : 'Proponer'}
          </Button>
        </div>
      ) : undefined}
    >
      <div className="space-y-4">
        {!ai.hasConfiguredModel && (
          <p className="text-sm text-[var(--ink-soft)]">
            Configura un proveedor de IA en Ajustes para usar este asistente, o edita tus rutinas libremente desde aquí.
          </p>
        )}

        {mode === 'adapt' && !adapted && (
          <label className="block space-y-1.5">
            <span className="text-xs text-[var(--ink-soft)]">¿Cómo sientes el cuerpo hoy o cuánto tiempo tienes?</span>
            <textarea
              rows={3}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ej. Tengo solo 15 min o siento el hombro algo cargado"
              className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg-inset)] px-3 py-2.5 text-sm text-[var(--ink)]"
            />
          </label>
        )}

        {mode === 'rotation' && !rotProposal && (
          <div className="space-y-3">
            {rotQuestion ? (
              <>
                <p className="text-sm text-[var(--ink)]">{rotQuestion.question}</p>
                {rotQuestion.quickHints && (
                  <div className="flex flex-wrap gap-1.5">
                    {rotQuestion.quickHints.map((hint) => (
                      <button
                        key={hint}
                        type="button"
                        onClick={() => setInput(hint)}
                        className="cursor-pointer rounded-full bg-[var(--bg-inset)] px-3 py-1.5 text-xs text-[var(--ink-soft)] hover:text-[var(--ink)]"
                      >
                        {hint}
                      </button>
                    ))}
                  </div>
                )}
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Tu respuesta"
                  className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg-inset)] px-3 py-2.5 text-sm text-[var(--ink)]"
                />
              </>
            ) : (
              <p className="text-sm text-[var(--ink-soft)]">
                Primero te haré 1 pregunta corta sobre tu equipo y tiempo para proponerte rutinas simples usando tus ejercicios guardados.
              </p>
            )}
          </div>
        )}

        {mode === 'wiki' && !wikiDraft && (
          <label className="block space-y-1.5">
            <span className="text-xs text-[var(--ink-soft)]">¿Qué quieres entender y guardar en tu Wiki?</span>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ej. Cómo repartir series por semana sin pasarme"
              className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg-inset)] px-3 py-2.5 text-sm text-[var(--ink)]"
            />
          </label>
        )}

        <details
          open={showPreview}
          onToggle={(e) => setShowPreview((e.currentTarget as HTMLDetailsElement).open)}
          className="border-t border-[var(--line)] pt-2"
        >
          <summary className="cursor-pointer text-xs text-[var(--ink-faint)]">Ver qué se enviará</summary>
          <pre className="mt-2 max-h-36 overflow-y-auto whitespace-pre-wrap rounded-xl bg-[var(--bg-inset)] p-3 text-[11px] text-[var(--ink-soft)]">
            {mode === 'wiki' ? input || '(solo tu pregunta)' : previewText}
          </pre>
        </details>

        <ProviderInfo route={ai.modelSummary} />
        {busy && <Skeleton kind="ai-thinking" label="Preparando propuesta…" />}
        {error && <p className="text-xs text-[var(--tr-muscle-pain)]">{error}</p>}

        {adapted && template && (
          <AdaptedResult adapted={adapted} template={template} exercises={exercises} onStart={(tpl) => { onStartAdapted(tpl); onClose(); }} />
        )}
        {rotProposal && (
          <RotationResult proposal={rotProposal} onApply={(tpls) => { onApplyRotation(tpls); onClose(); }} />
        )}
        {wikiDraft && (
          <WikiDraftResult draft={wikiDraft} onSave={(note) => { onSaveWikiDraft(note); onClose(); }} />
        )}
      </div>
    </TrainingSheet>
  );
}
