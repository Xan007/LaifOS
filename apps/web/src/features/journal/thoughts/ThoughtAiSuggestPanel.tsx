import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronRight, X } from 'lucide-react';
import { Button } from '../../../components/ui/Controls';
import { timing } from '../../../lib/motion';
import {
  buildThoughtSuggestPreview,
  requestThoughtSuggestions,
  type ThoughtRunChat,
  type ThoughtSuggestionResult,
} from './thoughtAi';

export function ThoughtAiSuggestPanel({
  title,
  body,
  availableEmotions,
  runChat,
  hasConfiguredModel = false,
  demo = false,
  onApply,
  onClose,
  onOpenSettings,
}: {
  title: string;
  body: string;
  availableEmotions: readonly string[];
  runChat?: ThoughtRunChat;
  hasConfiguredModel?: boolean;
  demo?: boolean;
  onApply: (suggestion: ThoughtSuggestionResult) => void;
  onClose: () => void;
  onOpenSettings?: () => void;
}) {
  const [previewOpen, setPreviewOpen] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ThoughtSuggestionResult | null>(null);

  const preview = useMemo(
    () => buildThoughtSuggestPreview({ title, body, availableEmotions }),
    [title, body, availableEmotions],
  );

  const handleRun = async () => {
    if (!runChat) return;
    setLoading(true);
    setError(null);
    try {
      const suggestion = await requestThoughtSuggestions({
        title,
        body,
        availableEmotions,
        runChat,
      });
      if (!suggestion) {
        setError('La respuesta llegó incompleta. Puedes intentarlo de nuevo.');
      } else {
        setResult(suggestion);
      }
    } catch {
      setError('No se pudo conectar con la IA ahora mismo.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -4 }}
      transition={timing.quick}
      className="space-y-3 border-b border-[var(--line)] py-4"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold text-[var(--ink)]">Cuándo releer</p>
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar análisis de IA"
          className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      {!hasConfiguredModel || !runChat ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs leading-relaxed text-[var(--ink-soft)]">
            Activa la IA en Ajustes.
          </p>
          {onOpenSettings && (
            <Button type="button" variant="quiet" onClick={onOpenSettings} className="whitespace-nowrap bg-[var(--bg-inset)] text-[var(--ink)]">
              Ir a Ajustes
            </Button>
          )}
        </div>
      ) : result ? (
        <div className="space-y-3">
          {result.readWhen && (
            <p className="text-xs leading-relaxed text-[var(--ink)]">
              <span className="text-[var(--ink-faint)]">Para cuándo: </span>
              {result.readWhen}
            </p>
          )}
          <dl className="space-y-2 text-sm leading-relaxed text-[var(--ink-soft)]">
            {Object.entries({ Emociones: result.linkedEmotions, Situaciones: result.linkedTriggers, Temas: result.topics })
              .map(([label, values]) => values.length > 0 && (
                <div key={label} className="grid grid-cols-[6rem_1fr] gap-2">
                  <dt>{label}</dt><dd className="break-words text-[var(--ink)]">{values.join(', ')}</dd>
                </div>
              ))}
          </dl>
          {result.tinyStep && (
            <p className="text-xs leading-relaxed text-[var(--ink)]">
              <span className="text-[var(--ink-faint)]">Paso pequeño: </span>
              {result.tinyStep}
            </p>
          )}
          {result.recommendedMode === 'untilReady' && (
            <p className="text-xs leading-relaxed text-[var(--accent)]">
              Sugerencia — dejarlo a mano.
            </p>
          )}
          <div className="flex items-center justify-end gap-2 pt-1">
            <Button type="button" variant="quiet" onClick={() => setResult(null)}>
              Descartar
            </Button>
            <Button
              type="button"
              variant="primary"
              onClick={() => {
                onApply(result);
                onClose();
              }}
            >
              Aplicar
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div>
            <button
              type="button"
              aria-expanded={previewOpen}
              onClick={() => setPreviewOpen((prev) => !prev)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg py-1 text-xs font-medium text-[var(--ink-soft)] transition-colors hover:text-[var(--ink)]"
            >
              <ChevronRight
                className={`h-3.5 w-3.5 shrink-0 transition-transform duration-150 ${previewOpen ? 'rotate-90' : ''}`}
                aria-hidden="true"
              />
              <span>Ver exactamente qué se enviará</span>
            </button>
            <AnimatePresence initial={false}>
              {previewOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -5 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -5 }}
                  transition={timing.quick}
                  className="overflow-hidden"
                >
                  <div className="mt-2 space-y-1.5 rounded-xl bg-[var(--bg-canvas)] px-3 py-2.5">
                    <p className="max-h-36 overflow-y-auto whitespace-pre-wrap break-words text-xs leading-relaxed text-[var(--ink-soft)]">
                      {preview}
                    </p>
                    <p className="text-[11px] text-[var(--ink-faint)]">
                      {demo ? 'Simulación local. No se envía nada.' : 'Se enviará exactamente este texto a tu proveedor configurado.'}
                    </p>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {error && <p role="alert" className="text-xs text-[var(--danger)]">{error}</p>}

          <div className="flex items-center justify-end gap-2">
            <Button type="button" variant="primary" disabled={loading || !previewOpen} onClick={() => void handleRun()}>
              {loading ? 'Analizando…' : 'Enviar y analizar'}
            </Button>
          </div>
        </div>
      )}
    </motion.div>
  );
}
