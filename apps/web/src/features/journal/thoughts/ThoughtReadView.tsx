import { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowLeft, Heart, MoreHorizontal, Plus, Trash2 } from 'lucide-react';
import type { Thought } from '@laifos/core';
import { Button, IconButton, Input } from '../../../components/ui/Controls';
import { Popover } from '../../../components/ui/Popover';
import { EASE_EDITORIAL, SPRING_GENTLE, SPRING_TACTILE, timing } from '../../../lib/motion';
import { formatThoughtDate, isThoughtBodyEmpty } from './thoughtContent';
import { ThoughtBodyReader } from './ThoughtBodyReader';
import { ThoughtStepCheck } from './ThoughtStepCheck';

export function ThoughtReadView({
  thought,
  onBack,
  onEdit,
  onDelete,
  onMarkHelpful,
  onAppendPostscript,
  compact = false,
}: {
  thought: Thought;
  onBack?: () => void;
  onEdit?: () => void;
  onDelete?: (id: string) => void | Promise<void>;
  onMarkHelpful: (id: string) => void | Promise<void>;
  onAppendPostscript: (id: string, text: string) => void | Promise<void>;
  compact?: boolean;
}) {
  const reduced = useReducedMotion();
  const [helpfulDone, setHelpfulDone] = useState(false);
  const [psOpen, setPsOpen] = useState(false);
  const [psDraft, setPsDraft] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const handleHelpful = () => {
    void onMarkHelpful(thought.id);
    setHelpfulDone(true);
  };

  const handleSavePostscript = (event: React.FormEvent) => {
    event.preventDefault();
    const clean = psDraft.trim();
    if (!clean) return;
    void onAppendPostscript(thought.id, clean);
    setPsDraft('');
    setPsOpen(false);
  };

  const readWhenText = thought.readWhen?.trim();
  const dateLabel = formatThoughtDate(thought.createdAt);
  const emptyBody = isThoughtBodyEmpty(thought.body);

  return (
    <motion.article
      initial={reduced ? { opacity: 0 } : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={reduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
      transition={{ duration: reduced ? 0 : 0.24, ease: EASE_EDITORIAL }}
      className={compact ? 'mx-auto w-full max-w-[640px] py-1' : 'mx-auto w-full max-w-[640px] pb-12'}
    >
      {!compact && (
        <header className="mb-6 flex items-center justify-between gap-3">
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

          <div className="relative flex items-center gap-1.5">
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
            {onDelete && (
              <>
                <IconButton
                  type="button"
                  onClick={() => {
                    setConfirmDelete(false);
                    setMenuOpen((prev) => !prev);
                  }}
                  aria-label="Más opciones"
                  aria-expanded={menuOpen}
                  className="inline-flex size-9 items-center justify-center rounded-full text-[var(--ink-soft)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--ink)]"
                >
                  <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                </IconButton>
                <Popover open={menuOpen} onClose={() => setMenuOpen(false)} label="Opciones del escrito">
                  <button
                    type="button"
                    onClick={() => {
                      if (!confirmDelete) {
                        setConfirmDelete(true);
                        return;
                      }
                      setMenuOpen(false);
                      void onDelete(thought.id);
                    }}
                    className={`flex w-full cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium transition-colors ${
                      confirmDelete
                        ? 'bg-[var(--danger-soft)] text-[var(--danger)]'
                        : 'text-[var(--ink)] hover:bg-[var(--bg-inset)]'
                    }`}
                  >
                    <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="whitespace-nowrap">{confirmDelete ? 'Confirmar eliminar' : 'Eliminar'}</span>
                  </button>
                </Popover>
              </>
            )}
          </div>
        </header>
      )}

      <div className="space-y-2 pb-6">
        <p className="text-xs text-[var(--ink-faint)]">
          De mí para mí{dateLabel ? ` — ${dateLabel}` : ''}
        </p>
        {thought.title && (
          <h2 className="text-2xl font-semibold tracking-[-0.025em] text-[var(--ink)] sm:text-[26px]">
            {thought.title}
          </h2>
        )}
        {readWhenText && (
          <p className="text-sm text-[var(--accent)]">
            Para leer {readWhenText.charAt(0).toLowerCase() + readWhenText.slice(1)}
          </p>
        )}
      </div>

      <div className="pb-7">
        {emptyBody ? (
          <p className="text-[15px] text-[var(--ink-faint)]">Sin texto todavía.</p>
        ) : (
          <ThoughtBodyReader body={thought.body} />
        )}
      </div>

      {thought.tinyStep && <ThoughtStepCheck step={thought.tinyStep} />}

      {(thought.postscripts?.length ?? 0) > 0 && (
        <section className="space-y-4 border-t border-[var(--line)] py-5">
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
          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              type="button"
              onClick={handleHelpful}
              whileTap={reduced ? undefined : { scale: 0.97 }}
              className={`inline-flex min-h-11 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-4 py-2 text-xs font-medium transition-colors sm:min-h-9 ${
                helpfulDone
                  ? 'bg-[var(--bg-inset)] text-[var(--accent)]'
                  : 'bg-[var(--bg-elevated)] text-[var(--ink)] hover:bg-[var(--bg-inset)]'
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
                  value={psDraft}
                  onChange={(event) => setPsDraft(event.target.value)}
                  placeholder="¿Qué te dirías hoy al releer esto?"
                  autoFocus
                  className="min-w-0 flex-1 rounded-xl border border-[var(--line)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-base text-[var(--ink)] placeholder:text-[var(--ink-faint)] sm:py-2 sm:text-sm"
                />
                <Button
                  type="submit"
                  variant="primary"
                  disabled={!psDraft.trim()}
                  className="inline-flex shrink-0 items-center whitespace-nowrap disabled:opacity-45"
                >
                  Guardar
                </Button>
              </div>
            </motion.form>
          )}
        </AnimatePresence>
      </footer>
    </motion.article>
  );
}
