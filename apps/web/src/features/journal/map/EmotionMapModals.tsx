import { useEffect, useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { Button } from '../../../components/ui/Controls';
import { Sheet } from '../../../components/ui/Sheet';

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
    <Sheet open={open} onClose={onClose} label="Resumen para sesión" size="lg"
      footer={(
        <div className="app-sheet-actions">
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
      )}
    >
      <div className="space-y-4">
        <pre ref={summary} className="max-h-72 overflow-y-auto whitespace-pre-wrap break-words border-y border-[var(--line)] py-4 font-sans text-[13px] leading-relaxed text-[var(--ink)]">
          {text}
        </pre>
        {manual && <p role="status">Selecciona el resumen y usa Copiar en tu dispositivo.</p>}
      </div>
    </Sheet>
  );
}
