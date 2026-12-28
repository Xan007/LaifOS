import { useEffect, useRef, useState } from 'react';
import { Check, Copy, X } from 'lucide-react';
import { Button, IconButton } from '../../../components/ui/Controls';
import { Modal } from '../../../components/ui/Modal';

export function SessionSummaryModal({
  open,
  text,
  onClose,
}: {
  open: boolean;
  text: string;
  onClose: () => void;
}) {
  const summary = useRef<HTMLPreElement>(null);
  const [manual, setManual] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) { setCopied(false); setManual(false); }
  }, [open]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setManual(false);
      setCopied(true);
    } catch {
      const selection = window.getSelection();
      if (summary.current && selection) selection.selectAllChildren(summary.current);
      let success = false;
      try { success = Boolean(selection?.toString() === text && document.execCommand('copy')); }
      catch { /* Keep the summary selected for manual copying. */ }
      setCopied(success);
      setManual(!success);
    }
  };

  return (
    <Modal open={open} onClose={onClose} label="Resumen para sesión" size="lg">
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[17px] font-semibold tracking-[-0.02em] text-[var(--ink)]">
            Resumen para sesión
          </h3>
          <IconButton type="button" variant="close" aria-label="Cerrar" onClick={onClose}>
            <X className="h-4 w-4" />
          </IconButton>
        </div>

        <pre ref={summary} className="max-h-72 overflow-y-auto whitespace-pre-wrap break-words border-y border-[var(--line)] py-4 font-sans text-[13px] leading-relaxed text-[var(--ink)]">
          {text}
        </pre>
        {manual && <p role="status">Selecciona el resumen y usa Copiar en tu dispositivo.</p>}

        <div className="flex justify-end gap-2">
          <Button type="button" variant="quiet" onClick={onClose}>
            Cerrar
          </Button>
          <Button
            type="button"
            variant="primary"
            onClick={() => void handleCopy()}
            className="inline-flex items-center gap-1.5"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? 'Copiado' : 'Copiar texto'}</span>
          </Button>
        </div>
      </div>
    </Modal>
  );
}
