import { ProviderInfo } from '../../components/ui/ProviderInfo';
import { useEffect, useRef, useState } from 'react';
import { Bot } from 'lucide-react';
import { draftExerciseWithAi, type ExerciseDraftProposal } from '@laifos/core';
import { Skeleton } from '../../components/ui/Skeleton';
import { triggerHaptic } from '../../lib/sound-haptics';
import type { TrainingAiContext } from './types';

export function ExerciseAiAutofillRow({
  name,
  ai,
  onApply,
}: {
  name: string;
  ai: TrainingAiContext;
  onApply: (draft: ExerciseDraftProposal) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<'idle' | 'done' | 'error'>('idle');
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);
  useEffect(() => {
    setStatus('idle');
  }, [name]);

  const handleAutofill = async () => {
    const cleanName = name.trim();
    if (!cleanName || busy) return;
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setBusy(true);
    setStatus('idle');
    triggerHaptic('selection');
    try {
      const draft = await draftExerciseWithAi({
        name: cleanName,
        runChat: ai.runChat,
        abortSignal: ctrl.signal,
      });
      if (ctrl.signal.aborted) return;
      onApply(draft);
      setStatus('done');
    } catch {
      if (!ctrl.signal.aborted) setStatus('error');
    } finally {
      if (abortRef.current === ctrl) setBusy(false);
    }
  };

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <button
          type="button"
          disabled={!name.trim() || busy}
          onClick={() => void handleAutofill()}
          className="tr-press inline-flex !min-h-8 !min-w-0 cursor-pointer items-center gap-1.5 rounded-full bg-[var(--bg-inset)] px-3 text-xs font-medium text-[var(--ink-soft)] transition-colors hover:text-[var(--ink)] disabled:cursor-default disabled:opacity-45"
        >
          <Bot size={13} aria-hidden="true" />
          <span>{busy ? 'Buscando...' : 'Autocompletar con IA'}</span>
        </button>

        {status === 'done' && (
          <span className="text-xs text-[var(--ink-soft)]">Listo, revisa antes de guardar.</span>
        )}
        {status === 'error' && (
          <span className="text-xs text-[var(--tr-muscle-pain)]">
            No se pudo autocompletar ahora. Puedes rellenarlo a mano.
          </span>
        )}
      </div>

      {busy && <Skeleton kind="ai-thinking" label="Buscando datos del ejercicio…" />}

      <details className="tr-disclosure">
        <summary className="cursor-pointer text-[11px] text-[var(--ink-faint)] hover:text-[var(--ink-soft)]">
          Ver qué se envía
        </summary>
        <p className="mt-1 text-[11px] text-[var(--ink-soft)]">
          Solo el nombre: &ldquo;{name.trim() || '...'}&rdquo;
        </p>
      </details>
      <ProviderInfo route={ai.modelSummary} />
    </div>
  );
}
