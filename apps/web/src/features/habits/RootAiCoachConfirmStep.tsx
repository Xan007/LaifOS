import { motion } from 'motion/react';
import { ChevronRight } from 'lucide-react';
import { Button } from '../../components/ui/Controls';
import { timing } from '../../lib/motion';

const pill =
  'inline-flex min-h-9 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-xs font-medium transition-colors';

export function RootAiCoachConfirmStep({
  reduced,
  previewOpen,
  setPreviewOpen,
  previewText,
  onWriteOwn,
  onClose,
  onStart,
}: {
  reduced: boolean | null;
  previewOpen: boolean;
  setPreviewOpen: (updater: (prev: boolean) => boolean) => void;
  previewText: string;
  onWriteOwn?: () => void;
  onClose: () => void;
  onStart: () => void;
}) {
  return (
    <motion.div
      key="coach-confirm"
      initial={reduced ? { opacity: 0 } : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={reduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
      transition={timing.quick}
      className="space-y-3"
    >
      <p className="text-xs leading-relaxed text-[var(--ink-soft)]">
        Antes de proponer ideas, la IA te hará 1 pregunta breve para entender tu contexto real.
      </p>
      <div>
        <button
          type="button"
          aria-expanded={previewOpen}
          onClick={() => setPreviewOpen((prev) => !prev)}
          className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-[var(--ink-faint)] hover:text-[var(--ink-soft)]"
        >
          <ChevronRight
            size={13}
            className={`shrink-0 transition-transform duration-150 ${previewOpen ? 'rotate-90' : ''}`}
            aria-hidden="true"
          />
          <span>Ver qué se enviará</span>
        </button>
        {previewOpen && (
          <pre className="mt-2 whitespace-pre-wrap break-words border-l border-[var(--line)] pl-3 font-sans text-xs leading-relaxed text-[var(--ink-soft)]">
            {previewText}
          </pre>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        {onWriteOwn ? (
          <button
            type="button"
            onClick={onWriteOwn}
            className="cursor-pointer text-xs text-[var(--ink-faint)] transition-colors hover:text-[var(--ink-soft)]"
          >
            Escribir la mía
          </button>
        ) : (
          <span />
        )}
        <div className="flex items-center gap-2">
          <Button type="button" onClick={onClose} className={`${pill} text-[var(--ink-soft)] hover:text-[var(--ink)]`}>
            Cancelar
          </Button>
          <Button type="button" onClick={onStart} className={`${pill} bg-[var(--accent)] text-[var(--accent-ink)]`}>
            Hacerme una pregunta
          </Button>
        </div>
      </div>
    </motion.div>
  );
}
