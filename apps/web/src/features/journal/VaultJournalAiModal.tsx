import { RecipientNotice } from './JournalRecipients';
import { useMemo, useState } from 'react';
import { useJournalAnalysis } from './hooks/useJournalAnalysis';
import {
  analyzeJournalEntry,
  formatRelevantThoughtsForAi,
  isShortOrBlockedEntry,
  matchWritingsForMoment,
  serializeJournalForAi,
  type JournalAiMode,
  type JournalAnalysisResult,
  type JournalEntry,
  type Thought,
} from '@laifos/core';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronRight, X } from 'lucide-react';
import { Button, IconButton } from '../../components/ui/Controls';
import { Modal } from '../../components/ui/Modal';
import { Skeleton } from '../../components/ui/Skeleton';
import { timing } from '../../lib/motion';
import type { AiChatRequest, AiChatResponse } from '@laifos/core';
import {
  getJournalAssistantHeading,
  JOURNAL_AI_MODES,
} from './journalAi';
import {
  VaultJournalAiReview,
  type JournalAiApplyPayload,
} from './VaultJournalAiReview';

interface VaultJournalAiModalProps {
  open: boolean;
  settings: { assistantName?: string; assistantTone?: string };
  runChat: (request: AiChatRequest) => Promise<AiChatResponse>;
  hasConfiguredModel: boolean;
  demo?: boolean;
  entry: JournalEntry;
  allEntries?: readonly Pick<JournalEntry, 'id' | 'createdAt' | 'emotionCheckIns'>[];
  thoughts?: readonly Thought[];
  existingEmotions: readonly string[];
  customTriggerTags?: readonly string[];
  onCreateTriggerTag?: (tag: string) => void;
  onClose: () => void;
  onApply: (payload: JournalAiApplyPayload) => void;
  onOpenSettings: () => void;
}

export function VaultJournalAiModal({
  open, settings, runChat, hasConfiguredModel, demo,
  entry,
  allEntries = [],
  thoughts = [],
  existingEmotions,
  customTriggerTags = [],
  onCreateTriggerTag,
  onClose,
  onApply,
  onOpenSettings,
}: VaultJournalAiModalProps) {
  const [mode, setMode] = useState<JournalAiMode>('opinion');
  const [previewOpen, setPreviewOpen] = useState(false);
  const [includeThoughts, setIncludeThoughts] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const { loading, error, result, stop, run, setError, setResult } = useJournalAnalysis<JournalAnalysisResult>();

  const entryPayload = useMemo(
    () => serializeJournalForAi(entry, { excludePrivateBlocks: true }),
    [entry],
  );
  const matchedThoughts = useMemo(() => {
    if (thoughts.length === 0) return [];
    return matchWritingsForMoment(
      { emotions: entryPayload.emotions, queryText: entryPayload.title || undefined, limit: 2 },
      thoughts,
    ).map(({ thought }) => ({
      title: thought.title,
      anchorQuote: thought.anchorQuote,
      readWhen: thought.readWhen,
      tinyStep: thought.tinyStep,
    }));
  }, [thoughts, entryPayload.emotions, entryPayload.title]);
  const outboundPreview = useMemo(() => {
    const block = includeThoughts ? formatRelevantThoughtsForAi(matchedThoughts) : '';
    return block ? `${entryPayload.formattedText}\n\n${block}` : entryPayload.formattedText;
  }, [entryPayload.formattedText, includeThoughts, matchedThoughts]);
  const isBrief = isShortOrBlockedEntry(entryPayload.body);
  const isEmpty = !entryPayload.body.trim();
  const heading = getJournalAssistantHeading(settings.assistantName);
  const activeMode = JOURNAL_AI_MODES.find((item) => item.id === mode) ?? JOURNAL_AI_MODES[0];

  const handleClose = () => { stop(); onClose(); };
  const handleStop = () => { stop(); setNotice('Lectura detenida.'); };
  const handleSend = () => {
    setNotice(null);
    return run((abortSignal) => analyzeJournalEntry({
      entryPayload, mode, existingEmotions, abortSignal, runChat,
      relevantThoughts: includeThoughts ? matchedThoughts : undefined,
      assistantConfig: { name: settings.assistantName, tone: settings.assistantTone },
    }));
  };

  return (
    <Modal open={open} onClose={handleClose} label={heading} size="lg">
      <div className="space-y-5">
        <div
          data-sheet-grip
          className="mx-auto -mt-1 mb-2 h-1 w-10 rounded-full bg-[var(--line)] sm:hidden"
        />

        <div data-sheet-grip className="flex items-center justify-between gap-3">
          <h3 className="text-[17px] font-semibold tracking-[-0.02em] text-[var(--ink)]">
            {heading}
          </h3>
          <IconButton
            type="button"
            variant="close"
            onClick={handleClose}
            aria-label="Cerrar"
            className="shrink-0"
          >
            <X className="h-4 w-4" />
          </IconButton>
        </div>

        {!hasConfiguredModel ? (
          <div className="space-y-5 border-t border-[var(--line)] pt-4">
            <p className="text-sm leading-relaxed text-[var(--ink-soft)]">
              Todavía no tienes un proveedor de IA configurado. Puedes añadir uno en Ajustes cuando te apetezca.
            </p>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="quiet" onClick={handleClose}>
                Cerrar
              </Button>
              <Button
                type="button"
                variant="primary"
                onClick={() => {
                  handleClose();
                  onOpenSettings();
                }}
              >
                Ir a Ajustes
              </Button>
            </div>
          </div>
        ) : result ? (
          <VaultJournalAiReview
            entryId={entry.id}
            currentEmotions={entry.emotions}
            currentCheckIns={entry.emotionCheckIns}
            allEntries={allEntries}
            customTriggerTags={customTriggerTags}
            onCreateTriggerTag={onCreateTriggerTag}
            result={result}
            onDiscard={handleClose}
            onRetry={() => {
              setResult(null);
              setError(null);
            }}
            onApply={(payload) => {
              onApply(payload);
              handleClose();
            }}
          />
        ) : (
          <div className="space-y-4">
            {/* 3-mode segmented control */}
            <div className="space-y-2.5">
              <div
                role="radiogroup"
                aria-label="Qué quieres pedir"
                className="grid grid-cols-3 gap-1 rounded-2xl bg-[var(--bg-inset)] p-1"
              >
                {JOURNAL_AI_MODES.map((option) => {
                  const active = mode === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      disabled={loading}
                      onClick={() => setMode(option.id)}
                      className={`min-h-10 cursor-pointer rounded-xl px-2 py-2 text-center text-[11.5px] font-medium leading-tight transition-colors disabled:cursor-default sm:px-3 sm:text-xs ${
                        active
                          ? 'bg-[var(--bg-canvas)] text-[var(--ink)]'
                          : 'text-[var(--ink-soft)] hover:text-[var(--ink)]'
                      }`}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>

              <p className="px-0.5 text-xs leading-relaxed text-[var(--ink-soft)]">
                {activeMode.hint}
              </p>
            </div>

            {isBrief && (
              <p className="text-xs leading-relaxed text-[var(--ink-faint)]">
                {isEmpty
                  ? 'Esta entrada todavía está vacía, pero puedes enviarla igual si quieres.'
                  : 'Esta entrada es muy breve, pero puedes enviarla igual si te apetece.'}
              </p>
            )}

            {matchedThoughts.length > 0 && (
              <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--ink-soft)]">
                <input
                  type="checkbox"
                  checked={includeThoughts}
                  onChange={(e) => setIncludeThoughts(e.target.checked)}
                  className="size-3.5 accent-[var(--accent)]"
                />
                <span>
                  Incluir {matchedThoughts.length === 1 ? '1 escrito relevante tuyo' : `${matchedThoughts.length} escritos relevantes tuyos`}
                </span>
              </label>
            )}

            {!demo && <RecipientNotice />}
            <div className="border-t border-[var(--line)] pt-3">
              <button
                type="button"
                aria-expanded={previewOpen}
                onClick={() => setPreviewOpen((prev) => !prev)}
                className="flex w-full cursor-pointer items-center gap-1.5 rounded-lg py-1 text-left text-xs font-medium text-[var(--ink-soft)] transition-colors hover:text-[var(--ink)]"
              >
                <ChevronRight
                  className={`h-3.5 w-3.5 shrink-0 transition-transform duration-150 ${
                    previewOpen ? 'rotate-90' : ''
                  }`}
                />
                <span>Ver texto que se enviará</span>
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
                    <div className="mt-2.5 space-y-2.5 border-l border-[var(--line)] pl-3.5">
                      <p className="max-h-48 overflow-y-auto overscroll-contain whitespace-pre-wrap break-words text-[12.5px] leading-relaxed text-[var(--ink-soft)]">
                        {outboundPreview}
                      </p>
                      <p className="text-[11px] text-[var(--ink-faint)]">
                        {demo ? 'Simulación local. No se envía nada.' : 'Se enviará a tu proveedor configurado.'}
                      </p>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {loading && <Skeleton kind="ai-thinking" immediate label="Leyendo con calma…" />}

            {notice && !loading && (
              <p role="status" className="text-xs text-[var(--ink-soft)]">
                {notice}
              </p>
            )}

            {error && !loading && (
              <p
                role="alert"
                className="text-xs leading-relaxed text-[var(--ink)] underline decoration-[var(--accent)] underline-offset-4"
              >
                {error}
              </p>
            )}

            <div className="flex items-center justify-end gap-2 border-t border-[var(--line)] pt-4">
              {loading ? (
                <Button type="button" variant="quiet" onClick={handleStop}>
                  Detener
                </Button>
              ) : (
                <>
                  <Button type="button" variant="quiet" onClick={handleClose}>
                    Cancelar
                  </Button>
                  <Button type="button" variant="primary" onClick={() => void handleSend()}>
                    Enviar
                  </Button>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
