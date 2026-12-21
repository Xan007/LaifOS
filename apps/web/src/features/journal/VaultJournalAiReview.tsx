import { isUnsureEmotion } from '@laifos/core';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowUpRight, Check } from 'lucide-react';
import { Button, Chip } from '../../components/ui/Controls';
import { timing } from '../../lib/motion';
import { EmotionPulseBadge } from './emotions/EmotionPulseBadge';
import { EmotionVerifyPanel } from './emotions/EmotionVerifyPanel';
import { canonicalEmotionKey, findEmotionCheckIn } from './emotions/emotionCheckIn';
import { useJournalReview, type VaultJournalAiReviewProps } from './hooks/useJournalReview';
export type { JournalAiApplyPayload } from './hooks/useJournalReview';

export function VaultJournalAiReview(props: VaultJournalAiReviewProps) {
  const { result, customTriggerTags, onCreateTriggerTag, onRetry, onDiscard } = props;
  const {
    selectedTitle, setSelectedTitle, checkIns, verifying,
    emotionOptions, isSelectedEmotion,
    showOpinion, showTitles, showEmotions, hasNothingUsable,
    handleEmotionChipClick, handleConfirmEmotion, handleDismissEmotion, commit,
  } = useJournalReview(props);
  if (hasNothingUsable) {
    return (
      <div className="space-y-5 border-t border-[var(--line)] pt-4">
        <p className="text-sm leading-relaxed text-[var(--ink-soft)]">
          La respuesta llegó incompleta esta vez. Puedes cerrar o intentarlo de nuevo.
        </p>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="quiet" onClick={onDiscard}>
            Cerrar
          </Button>
          <Button type="button" variant="primary" onClick={onRetry}>
            Reintentar
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="max-h-[60vh] space-y-5 overflow-y-auto overscroll-contain pr-0.5">
        {showOpinion && (
          <section className="space-y-4">
            {result.reflection && (
              <p className="max-w-[60ch] whitespace-pre-wrap text-[15px] leading-[1.68] text-[var(--ink)]">
                {result.reflection}
              </p>
            )}
            {result.questions.length > 0 && (
              <div className="space-y-2 border-l-2 border-[var(--accent)]/60 pl-3.5">
                {result.questions.slice(0, 2).map((question) => (
                  <button
                    key={question}
                    type="button"
                    onClick={() => commit(true, question)}
                    className="group flex w-full cursor-pointer items-start justify-between gap-2.5 rounded-lg py-1 text-left text-[13.5px] leading-relaxed text-[var(--ink-soft)] transition-colors hover:text-[var(--ink)]"
                  >
                    <span>{question}</span>
                    <ArrowUpRight className="mt-1 h-3.5 w-3.5 shrink-0 text-[var(--ink-faint)] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--accent)]" />
                  </button>
                ))}
              </div>
            )}
          </section>
        )}

        {showTitles && (
          <section className="space-y-2.5 border-t border-[var(--line)] pt-4">
            <h4 className="text-xs font-medium text-[var(--ink-soft)]">Título sugerido</h4>
            <div className="flex flex-wrap gap-2">
              {result.titles.map((title) => {
                const active = selectedTitle === title;
                return (
                  <Chip
                    key={title}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSelectedTitle(active ? null : title)}
                    className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-left text-xs font-medium transition-colors ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
                        : 'border-[var(--line)] bg-[var(--bg-inset)] text-[var(--ink)] hover:border-[var(--accent)]/60'
                    }`}
                  >
                    {active && <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={2.5} />}
                    <span>{title}</span>
                  </Chip>
                );
              })}
            </div>
          </section>
        )}

        {showEmotions && (
          <section className="space-y-3 border-t border-[var(--line)] pt-4">
            <h4 className="text-xs font-medium text-[var(--ink-soft)]">Emociones sugeridas</h4>
            <div className="flex flex-wrap gap-2">
              {emotionOptions.map((option) => {
                const active = isSelectedEmotion(option.label);
                const isVerifying =
                  verifying && canonicalEmotionKey(verifying.label) === canonicalEmotionKey(option.label);
                return (
                  <Chip
                    key={option.label}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleEmotionChipClick(option)}
                    className={`inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
                        : isVerifying
                          ? 'border-[var(--accent)] bg-[var(--bg-inset)] text-[var(--ink)]'
                          : 'border-[var(--line)] bg-[var(--bg-inset)] text-[var(--ink)] hover:border-[var(--accent)]/60'
                    }`}
                  >
                    {active ? (
                      <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={2.5} />
                    ) : !isUnsureEmotion(option.label) ? (
                      <EmotionPulseBadge emotion={option.label} size="sm" />
                    ) : null}
                    <span>{option.label}</span>
                  </Chip>
                );
              })}
            </div>

            <AnimatePresence initial={false}>
              {verifying && (
                <motion.div
                  key={verifying.label}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 4 }}
                  transition={timing.quick}
                >
                  <EmotionVerifyPanel
                    emotionLabel={verifying.label}
                    aiCheckQuestion={verifying.checkQuestion}
                    suggestedTriggerTags={verifying.suggestedTriggerTags}
                    customTriggerTags={customTriggerTags}
                    initialSignals={findEmotionCheckIn(checkIns, verifying.label)?.signals}
                    initialTriggers={findEmotionCheckIn(checkIns, verifying.label)?.triggerTags}
                    initialNote={findEmotionCheckIn(checkIns, verifying.label)?.note}
                    history={props.allEntries}
                    entryId={props.entryId}
                    onCreateTriggerTag={onCreateTriggerTag}
                    onConfirm={handleConfirmEmotion}
                    onDismiss={handleDismissEmotion}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </section>
        )}

        {result.fallbackUsed && (
          <p className="text-[11px] text-[var(--ink-faint)]">
            Respondido con tu modelo de respaldo.
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] pt-4">
        <Button type="button" variant="quiet" onClick={onDiscard}>
          Cerrar
        </Button>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button type="button" variant="quiet" onClick={() => commit(false)}>
            Guardar en esta entrada
          </Button>
          <Button
            type="button"
            variant="primary"
            onClick={() => commit(true)}
            className="inline-flex items-center gap-1.5"
          >
            <span>Seguir en el chat</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
    </div>
  );
}
