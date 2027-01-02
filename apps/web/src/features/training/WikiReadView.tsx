import { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowLeft, MoreHorizontal, Trash2 } from 'lucide-react';
import { TRAINING_WIKI_CATEGORY_LABELS_ES, type TrainingWikiNote } from '@laifos/core';
import { Button, IconButton } from '../../components/ui/Controls';
import { Popover } from '../../components/ui/Popover';
import { EASE_EDITORIAL } from '../../lib/motion';
import { ThoughtBodyReader } from '../journal/thoughts/ThoughtBodyReader';
import { VideoReferenceCard } from './VideoReferenceCard';

export function WikiReadView({
  note,
  onBack,
  onEdit,
  onDelete,
  onAskAi,
}: {
  note: TrainingWikiNote;
  onBack?: () => void;
  onEdit: () => void;
  onDelete: (id: string) => void;
  onAskAi?: () => void;
}) {
  const reduced = useReducedMotion();
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  return (
    <motion.article
      initial={reduced ? { opacity: 0 } : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reduced ? 0 : 0.22, ease: EASE_EDITORIAL }}
      className="tr-reader mx-auto w-full max-w-2xl space-y-6 pb-12"
    >
      {onBack && (
        <Button
          type="button"
          variant="quiet"
          onClick={onBack}
          className="inline-flex !min-h-9 !min-w-0 items-center gap-1.5 whitespace-nowrap px-2.5 py-1.5 text-[13px] text-[var(--ink-soft)] hover:text-[var(--ink)]"
        >
          <ArrowLeft size={15} aria-hidden="true" />
          <span>Apuntes</span>
        </Button>
      )}
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <p className="text-xs text-[var(--ink-faint)]">
            {TRAINING_WIKI_CATEGORY_LABELS_ES[note.category]}
          </p>
          <h2 className="break-words text-2xl font-semibold tracking-[-0.025em] text-[var(--ink)] sm:text-[26px]">
            {note.title}
          </h2>
        </div>

        <div className="relative flex shrink-0 items-center gap-1">
          <Button type="button" variant="quiet" onClick={onEdit} className="whitespace-nowrap px-3 py-2 text-[13px]">
            Editar
          </Button>
          <IconButton
            type="button"
            aria-label="Más opciones"
            aria-expanded={menuOpen}
            onClick={() => {
              setConfirmDelete(false);
              setMenuOpen((o) => !o);
            }}
            className="grid size-9 place-items-center rounded-full text-[var(--ink-soft)] hover:bg-[var(--bg-elevated)] hover:text-[var(--ink)]"
          >
            <MoreHorizontal size={16} />
          </IconButton>
          <Popover open={menuOpen} onClose={() => setMenuOpen(false)} label="Opciones del apunte">
            <div className="flex flex-col gap-0.5 text-xs">
              {onAskAi && (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onAskAi();
                  }}
                  className="cursor-pointer rounded-xl px-3 py-2 text-left text-[var(--accent)] hover:bg-[var(--bg-inset)]"
                >
                  Crear apunte con IA
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  if (!confirmDelete) {
                    setConfirmDelete(true);
                    return;
                  }
                  setMenuOpen(false);
                  onDelete(note.id);
                }}
                className={`flex w-full cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-left font-medium ${
                  confirmDelete
                    ? 'bg-[var(--danger-soft)] text-[var(--danger)]'
                    : 'text-[var(--ink)] hover:bg-[var(--bg-inset)]'
                }`}
              >
                <Trash2 size={13} />
                {confirmDelete ? 'Confirmar eliminar' : 'Eliminar'}
              </button>
            </div>
          </Popover>
        </div>
      </header>

      <div className="border-t border-[var(--line)] pt-5">
        {note.content.trim() ? (
          <ThoughtBodyReader body={note.content} />
        ) : (
          <p className="text-[15px] text-[var(--ink-faint)]">Sin texto todavía.</p>
        )}
      </div>

      {note.mediaLinks.length > 0 && (
        <div className="space-y-3 border-t border-[var(--line)] pt-5">
          {note.mediaLinks.map((link) => (
            <VideoReferenceCard key={link.id} link={link} />
          ))}
        </div>
      )}
    </motion.article>
  );
}
