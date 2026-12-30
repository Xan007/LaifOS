import { motion } from 'motion/react';
import { ChevronRight, X } from 'lucide-react';
import type { EmotionGuideEntry, Thought } from '@laifos/core';
import { Button } from '../../../components/ui/Controls';
import { timing } from '../../../lib/motion';
import { getThoughtHeadline } from './thoughtContent';
import type { ThoughtRescueRecommendation, ThoughtRunChat } from './thoughtAi';

export function MomentAiPanel({
  reduced,
  hasConfiguredModel,
  runChat,
  quickText,
  setQuickText,
  previewOpen,
  setPreviewOpen,
  preview,
  demo,
  loading,
  error,
  aiSearched,
  thoughtsCount,
  aiResults,
  selectedGuides,
  onRemoveGuide,
  onAskAi,
  onReadThought,
  onOpenSettings,
  onSwitchToGrid,
  onClose,
}: {
  reduced: boolean | null;
  hasConfiguredModel: boolean;
  runChat?: ThoughtRunChat;
  quickText: string;
  setQuickText: (next: string) => void;
  previewOpen: boolean;
  setPreviewOpen: (updater: (prev: boolean) => boolean) => void;
  preview: string;
  demo: boolean;
  loading: boolean;
  error: string | null;
  aiSearched: boolean;
  thoughtsCount: number;
  aiResults: ThoughtRescueRecommendation[];
  selectedGuides: EmotionGuideEntry[];
  onRemoveGuide?: (label: string) => void;
  onAskAi: (e: React.FormEvent) => void;
  onReadThought: (thought: Thought, guides: EmotionGuideEntry[], queryText?: string) => void;
  onOpenSettings?: () => void;
  onSwitchToGrid: () => void;
  onClose: () => void;
}) {
  return (
    <motion.div
      key="moment-ai"
      initial={reduced ? { opacity: 0 } : { opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={reduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
      transition={timing.quick}
      className="space-y-4"
    >
      {hasConfiguredModel && runChat ? (
        <>
          <form onSubmit={onAskAi} className="space-y-3">
            <textarea
              disabled={loading}
              value={quickText}
              onChange={(event) => setQuickText(event.target.value)}
              placeholder="¿Qué tienes en mente?"
              rows={3}
              autoFocus
              className="w-full resize-none rounded-2xl border border-[var(--line)] bg-[var(--bg-elevated)] px-4 py-3 text-sm leading-relaxed text-[var(--ink)] placeholder:text-[var(--ink-faint)]"
            />
            {selectedGuides.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-[var(--ink-faint)]">Emociones:</span>
                {selectedGuides.map((guide) => (
                  <button
                    key={guide.id}
                    type="button"
                    onClick={() => onRemoveGuide?.(guide.label)}
                    className="inline-flex cursor-pointer items-center gap-1 min-h-10 text-xs font-medium text-[var(--ink)]"
                  >
                    <span>{guide.label}</span>
                    {onRemoveGuide && <X className="h-3 w-3 shrink-0 text-[var(--ink-soft)]" aria-hidden="true" />}
                  </button>
                ))}
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                aria-expanded={previewOpen}
                onClick={() => setPreviewOpen((prev) => !prev)}
                className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-[var(--ink-soft)] hover:text-[var(--ink)]"
              >
                <ChevronRight
                  className={`h-3.5 w-3.5 shrink-0 transition-transform duration-150 ${previewOpen ? 'rotate-90' : ''}`}
                  aria-hidden="true"
                />
                <span>Vista previa</span>
              </button>
              <Button
                type="submit"
                variant="primary"
                disabled={loading || !previewOpen || thoughtsCount === 0}
                className="inline-flex shrink-0 items-center whitespace-nowrap disabled:opacity-45"
              >
                {loading ? 'Buscando…' : 'Enviar y buscar'}
              </Button>
            </div>
          </form>

          {previewOpen && (
            <div className="space-y-1.5 border-l border-[var(--line)] pl-3.5">
              <p className="max-h-36 overflow-y-auto whitespace-pre-wrap break-words text-xs leading-relaxed text-[var(--ink-soft)]">
                {preview}
              </p>
              <p className="text-[11px] text-[var(--ink-faint)]">
                {demo ? 'Simulación local. No se envía nada.' : 'Se enviará exactamente este resumen a tu proveedor configurado.'}
              </p>
            </div>
          )}

          {error && <p role="alert" className="text-xs text-[var(--danger)]">{error}</p>}

          {aiSearched && !error && aiResults.length === 0 && (
            <p role="status" className="text-sm text-[var(--ink-soft)]">
              Sin coincidencias. Prueba con otro tema.
            </p>
          )}

          {aiResults.length > 0 && (
            <div className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
              {aiResults.map(({ thought, reason }) => (
                <button
                  key={thought.id}
                  type="button"
                  onClick={() => {
                    onReadThought(thought, selectedGuides, quickText.trim() || undefined);
                    onClose();
                  }}
                  className="calm-row-hover -mx-2 flex w-[calc(100%+1rem)] cursor-pointer flex-col gap-1 rounded-xl px-2 py-3 text-left"
                >
                  <span className="text-[15px] font-medium text-[var(--ink)]">{getThoughtHeadline(thought)}</span>
                  <span className="text-xs leading-relaxed text-[var(--ink-soft)]">{reason}</span>
                </button>
              ))}
            </div>
          )}
        </>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2 py-2">
          <p className="text-sm text-[var(--ink-soft)]">
            Activa la IA en Ajustes.
          </p>
          {onOpenSettings && (
            <Button type="button" variant="primary" onClick={() => { onClose(); onOpenSettings(); }}>
              Ir a Ajustes
            </Button>
          )}
        </div>
      )}

      <div className="border-t border-[var(--line)] pt-3">
        <button
          type="button"
          onClick={onSwitchToGrid}
          className="cursor-pointer text-xs text-[var(--ink-soft)] transition-colors hover:text-[var(--ink)]"
        >
          Elegir emoción
        </button>
      </div>
    </motion.div>
  );
}
