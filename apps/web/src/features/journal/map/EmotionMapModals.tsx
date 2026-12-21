import { useEffect, useMemo, useRef, useState } from 'react';
import {
  compareEpisodes, comparisonPreview,
  formatPeriodSummaryForNotes,
  type AiChatRequest,
  type AiChatResponse,
  type EmotionAnalyticsReport,
} from '@laifos/core';
import { episodePayload } from './episodes';
import type { Candidate } from './batchAnalysis';
import { formatEntryDateShort } from '../format';
import { ArrowUpRight } from 'lucide-react';
import { demoAnalysis } from '../mocks/demoAnalysis';
import { Check, Copy, X } from 'lucide-react';
import { Button, IconButton } from '../../../components/ui/Controls';
import { Modal } from '../../../components/ui/Modal';
import { useJournalAnalysis } from '../hooks/useJournalAnalysis';

export function SessionSummaryModal({
  open,
  report,
  rangeLabel,
  onClose,
}: {
  open: boolean;
  report: EmotionAnalyticsReport;
  rangeLabel: string;
  onClose: () => void;
}) {
  const summary = useRef<HTMLPreElement>(null);
  const [manual, setManual] = useState(false);
  const [copied, setCopied] = useState(false);
  const text = useMemo(() => formatPeriodSummaryForNotes(report, rangeLabel), [report, rangeLabel]);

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
            <span>{copied ? 'Copiado' : 'Copiar resumen'}</span>
          </Button>
        </div>
      </div>
    </Modal>
  );
}

const topics = {
  reading: 'Qué parece estar pasando', before: 'Qué ocurrió antes', response: 'Cómo reaccionaste',
  impact: 'Cómo te afectó', repeat: 'Qué se repite', contrast: 'Qué cambió entre momentos',
  worse: 'Qué intensificó el malestar', help: 'Qué te ayudó y cuándo',
};

export function PatternsAiModal({ entries, review, openEntry, runChat, hasConfiguredModel, onClose }: {
  entries: Candidate[];
  review?: (items: Candidate[]) => void;
  openEntry: (id: string) => void;
  runChat?: (request: AiChatRequest) => Promise<AiChatResponse>;
  hasConfiguredModel?: boolean;
  onClose: () => void;
}) {
  const { loading, error, result, stop, run } = useJournalAnalysis<Awaited<ReturnType<typeof compareEpisodes>>>();
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const selected = useMemo(() => entries.filter((entry) => !excluded.has(entry.id)), [entries, excluded]);
  const rows = useMemo(() => episodePayload(selected), [selected]);
  const days = new Set(rows.map((row) => row.day)).size;
  const close = () => { stop(); onClose(); };
  const labels = [...new Set(rows.flatMap((item) => item.emotions))];
  const summary = selected.length + (selected.length === 1 ? ' entrada' : ' entradas') +
    ' de ' + days + (days === 1 ? ' día' : ' días');
  return (
    <Modal open onClose={close} label="Ver patrones con IA" size="lg">
      <div className="space-y-4 text-sm leading-relaxed text-[var(--ink)]">
        <div className="flex items-center justify-between gap-2" data-sheet-grip>
          <h3 className="text-lg font-semibold">{result ? 'Lectura de tu diario' : 'Entender cómo me sentí'}</h3>
          <IconButton variant="close" aria-label="Cerrar" onClick={close}><X className="size-4" /></IconButton>
        </div>
        {!!labels.length && <p className="text-xs text-[var(--accent)] [overflow-wrap:anywhere]">{labels.join(', ')}</p>}
        {!entries.length ? <p>No hay texto disponible en esta selección. Prueba con otro periodo o grupo de emociones.</p>
        : result ? <>
          <p className="text-xs text-[var(--ink-soft)]">{summary}. La interpretación es de la IA. Las frases entre comillas vienen de tu diario.</p>
          {!result.length && <p>No encontré una lectura respaldada por citas de estas entradas.</p>}
          <div className="max-h-[54svh] divide-y divide-[var(--line)] overflow-y-auto [overflow-wrap:anywhere]">
            {result.map(({ topic, text, sources }) => <section key={topic} className="space-y-2 py-4">
              <h4 className="text-[15px] font-semibold">{topics[topic]}</h4>
              <p className="whitespace-pre-wrap">{text}</p>
              {sources.map(({ ref, quote }, index) => {
                const entry = selected[ref - 1];
                return <button type="button" key={index} onClick={() => { close(); openEntry(entry.id); }}
                  className="block w-full cursor-pointer rounded-lg py-1 text-left text-[13px] hover:bg-[var(--bg-inset)]">
                  <span className="flex items-center gap-1 text-xs text-[var(--accent)]">
                    {formatEntryDateShort(entry.date)} {entry.date.slice(0, 4)} — {entry.title || 'Abrir entrada'}
                    <ArrowUpRight className="size-4 shrink-0" />
                  </span>
                  <span className="text-[var(--ink-soft)]">«{quote}»</span>
                </button>;
              })}
            </section>)}
          </div>
        </> : !runChat || !hasConfiguredModel ? <p>Configura un modelo en Ajustes para analizar el diario.</p> : <>
          <p>La IA leerá {summary} para relacionar lo que pasó con tus pensamientos, reacciones y lo que te ayudó.</p>
          <p className="text-xs text-[var(--ink-soft)]">{runChat === demoAnalysis ? 'Simulación local.' :
            'Tu IA y los proveedores de respaldo que uses recibirán las emociones y el texto de las entradas seleccionadas, sin bloques privados. Se numeran los días. Los títulos se quedan aquí.'}</p>
          <details>
            <summary className="cursor-pointer py-2 text-[var(--accent)]">Elegir entradas y ver el texto que se enviará</summary>
            <div className="max-h-60 overflow-y-auto">
              {entries.map((entry) => <label key={entry.id} className="flex cursor-pointer items-center gap-2 py-2">
                <input type="checkbox" disabled={loading} checked={!excluded.has(entry.id)} onChange={() => {
                  const next = new Set(excluded);
                  if (next.has(entry.id)) next.delete(entry.id); else next.add(entry.id);
                  setExcluded(next);
                }} />
                {formatEntryDateShort(entry.date)} — {entry.title || entry.body.slice(0, 40)}
              </label>)}
              <pre className="whitespace-pre-wrap border-t border-[var(--line)] pt-2 font-sans text-xs [overflow-wrap:anywhere]">{comparisonPreview(rows)}</pre>
            </div>
          </details>
        </>}
        {error && <p role="alert">{error} Puedes probar con menos entradas.</p>}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] pt-3">
          {loading ? <><span role="status">Leyendo tus momentos…</span><Button variant="quiet" onClick={stop}>Detener</Button></> : <>
            {review && <Button variant="quiet" disabled={!selected.length} onClick={() => review(selected)}>Completar detalles</Button>}
            {!result && entries.length > 0 && runChat && hasConfiguredModel
              ? <Button variant="primary" disabled={!rows.length} onClick={() => void run((signal) => compareEpisodes(rows, runChat, signal))}>Enviar y analizar</Button>
              : <Button variant="quiet" onClick={close}>Listo</Button>}
          </>}
        </div>
      </div>
    </Modal>
  );
}
