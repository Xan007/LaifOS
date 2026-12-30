import '@fontsource/newsreader/latin-500.css';
import { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowLeft, Check, Heart, Plus } from 'lucide-react';
import type { Thought, ThoughtRereadMode } from '@laifos/core';
import { Button, Input } from '../../../components/ui/Controls';
import { EASE_EDITORIAL, SPRING_GENTLE, SPRING_TACTILE, timing } from '../../../lib/motion';
import { formatThoughtDate, getThoughtHeadline, isThoughtBodyEmpty } from './thoughtContent';
import { DeleteWritingSheet, ThoughtActionsMenu } from './ThoughtActionsMenu';
import { ThoughtBodyReader } from './ThoughtBodyReader';
import { ThoughtStepCheck } from './ThoughtStepCheck';

export function ThoughtReadView({
  thought,
  onBack,
  onEdit,
  onTogglePin,
  onChangeMode,
  onDuplicate,
  onDelete,
  onMarkHelpful,
  onAppendPostscript,
  compact = false,
  hideDesktopHeader = false,
}: {
  thought: Thought;
  onBack?: () => void;
  onEdit?: () => void;
  onTogglePin?: (thought: Thought) => void | Promise<void>;
  onChangeMode?: (thought: Thought, mode: ThoughtRereadMode) => void | Promise<void>;
  onDuplicate?: (thought: Thought) => void | Promise<void>;
  onDelete?: (id: string) => void | Promise<void>;
  onMarkHelpful: (id: string) => void | Promise<void>;
  onAppendPostscript: (id: string, text: string) => void | Promise<void>;
  compact?: boolean;
  hideDesktopHeader?: boolean;
}) {
  const reduced = useReducedMotion();
  const [helpfulDone, setHelpfulDone] = useState(false);
  const [psOpen, setPsOpen] = useState(false);
  const [psDraft, setPsDraft] = useState('');
  const [releaseOpen, setReleaseOpen] = useState(false);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const handleHelpful = async () => {
    setSaving(true);
    setError('');
    try {
      await onMarkHelpful(thought.id);
      setHelpfulDone(true);
    } catch {
      setError('No se guardó la relectura. Inténtalo otra vez.');
    } finally {
      setSaving(false);
    }
  };

  const handleSavePostscript = async (event: React.FormEvent) => {
    event.preventDefault();
    const clean = psDraft.trim();
    if (!clean || saving) return;
    setSaving(true);
    setError('');
    try {
      await onAppendPostscript(thought.id, clean);
      setPsDraft('');
      setPsOpen(false);
    } catch {
      setError('No se guardó la posdata. El texto sigue aquí.');
    } finally {
      setSaving(false);
    }
  };

  const headline = getThoughtHeadline(thought);
  const readWhenText = thought.readWhen?.trim();
  const dateLabel = formatThoughtDate(thought.createdAt);
  const emptyBody = isThoughtBodyEmpty(thought.body);
  const isUntilReady = thought.rereadMode === 'untilReady';
  const isManual = thought.rereadMode === 'manual';
  return (
    <motion.article
      initial={reduced ? { opacity: 0 } : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={reduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
      transition={{ duration: reduced ? 0 : 0.24, ease: EASE_EDITORIAL }}
      className={compact ? 'mx-auto w-full max-w-2xl py-1' : 'mx-auto w-full max-w-2xl pb-12'}
    >
      {!compact && (
        <header
          className={`mb-6 flex items-center justify-between gap-3 ${
            hideDesktopHeader ? 'md:hidden' : ''
          }`}
        >
          {onBack ? (
            <Button
              type="button"
              variant="quiet"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 whitespace-nowrap px-2.5 py-2 text-[13px]"
            >
              <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Escritos</span>
            </Button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-1.5">
            {onEdit && (
              <Button
                type="button"
                variant="quiet"
                onClick={onEdit}
                className="inline-flex items-center gap-1.5 whitespace-nowrap px-3 py-2 text-[13px]"
              >
                <span>Editar</span>
              </Button>
            )}
            <ThoughtActionsMenu
              thought={thought}
              onTogglePin={onTogglePin}
              onChangeMode={onChangeMode}
              onDuplicate={onDuplicate}
              onDelete={onDelete}
            />
          </div>
        </header>
      )}

      <div className="space-y-3 border-b border-[var(--line)] pb-6">
        {thought.title.trim() && (
          <h1 className="break-words font-serif text-2xl font-medium leading-tight tracking-[-0.02em] sm:text-[30px]">
            {headline}
          </h1>
        )}
        <div className="flex items-center gap-3 text-xs text-[var(--ink-soft)]">
          <span className="sr-only">De mí para mí</span>
          <span>{dateLabel}</span>
          {isUntilReady && <span title="A mano hasta superarlo">A mano</span>}
          {isManual && <span>Solo manual</span>}
        </div>
        {readWhenText && readWhenText !== headline && (
          <details className="text-sm text-[var(--ink-soft)]">
            <summary className="cursor-pointer">Cuándo releer</summary>
            <p className="pt-2 leading-relaxed">{readWhenText}</p>
          </details>
        )}
      </div>

      <div className="py-7">
        {emptyBody ? (
          <p className="text-[15px] text-[var(--ink-faint)]">Sin texto todavía.</p>
        ) : (
          <ThoughtBodyReader body={thought.body} />
        )}
      </div>

      {thought.tinyStep && <ThoughtStepCheck step={thought.tinyStep} />}

      {(thought.postscripts?.length ?? 0) > 0 && (
        <section aria-label="Posdatas" className="space-y-4 border-t border-[var(--line)] py-5">
          {thought.postscripts?.map((ps) => (
            <div key={ps.id} className="space-y-1">
              <p className="text-xs text-[var(--ink-faint)]">Posdata — {formatThoughtDate(ps.createdAt)}</p>
              <p className="whitespace-pre-wrap text-[15px] leading-relaxed text-[var(--ink-soft)]">{ps.text}</p>
            </div>
          ))}
        </section>
      )}

      <footer className="space-y-3 border-t border-[var(--line)] pt-5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              disabled={saving || helpfulDone} onClick={handleHelpful}
              whileTap={reduced ? undefined : { scale: 0.97 }}
              className={`inline-flex min-h-11 cursor-pointer items-center gap-1.5 whitespace-nowrap py-2 text-xs font-medium transition-colors sm:min-h-9 ${
                helpfulDone
                  ? 'text-[var(--accent)]'
                  : 'text-[var(--ink)] hover:text-[var(--accent)]'
              }`}
            >
              <motion.span
                initial={false}
                animate={helpfulDone && !reduced ? { scale: [1, 1.24, 0.96, 1] } : { scale: 1 }}
                transition={SPRING_TACTILE}
                className="inline-flex shrink-0"
              >
                <Heart
                  className="h-3.5 w-3.5 shrink-0"
                  fill={helpfulDone ? 'currentColor' : 'none'}
                  aria-hidden="true"
                />
              </motion.span>
              <span>Me sirvió hoy</span>
            </Button>

            <Button
              type="button"
              variant="quiet"
              onClick={() => setPsOpen((prev) => !prev)}
              className="inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap px-3.5 py-2 text-xs sm:min-h-9"
            >
              <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Añadir posdata</span>
            </Button>

            {isUntilReady && onDelete && (
              <Button
                type="button"
                variant="quiet"
                onClick={() => setReleaseOpen(true)}
                className="inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap px-3.5 py-2 text-xs font-medium text-[var(--accent)] sm:min-h-9"
              >
                <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Ya lo superé</span>
              </Button>
            )}
          </div>

          <AnimatePresence>
            {helpfulDone && (
              <motion.span
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={timing.quick}
                className="text-xs text-[var(--ink-faint)]"
              >
                Guardado para recordarlo después
              </motion.span>
            )}
          </AnimatePresence>
        </div>

        <AnimatePresence initial={false}>
          {psOpen && (
            <motion.form
              initial={reduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
              transition={SPRING_GENTLE}
              onSubmit={handleSavePostscript}
            >
              <div className="flex items-center gap-2 pt-2">
                <Input
                  value={psDraft} maxLength={2000} disabled={saving}
                  onChange={(event) => setPsDraft(event.target.value)}
                  placeholder="¿Qué te dirías hoy al releer esto?"
                  autoFocus
                  className="min-w-0 flex-1 rounded-xl border border-[var(--line)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-base text-[var(--ink)] placeholder:text-[var(--ink-faint)] sm:py-2 sm:text-sm"
                />
                <Button
                  type="submit"
                  variant="primary"
                  disabled={saving || !psDraft.trim()}
                  className="inline-flex shrink-0 items-center whitespace-nowrap disabled:opacity-45"
                >
                  Guardar
                </Button>
              </div>
            </motion.form>
          )}
        </AnimatePresence>
        {error && <p role="alert" className="text-sm text-[var(--danger)]">{error}</p>}
      </footer>

      {releaseOpen && isUntilReady && onDelete && (
        <DeleteWritingSheet thought={thought} onDelete={onDelete} onClose={() => setReleaseOpen(false)} />
      )}
    </motion.article>
  );
}
