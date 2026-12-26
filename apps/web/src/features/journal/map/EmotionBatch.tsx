import { useState } from 'react';
import { Check, ChevronRight, Layers, X } from 'lucide-react';
import { motion } from 'motion/react';
import { Button, IconButton } from '../../../components/ui/Controls';
import { Modal } from '../../../components/ui/Modal';
import { EmotionVisual } from '../emotions/EmotionVisual';
import { formatEntryDateShort } from '../format';
import { useJournalAnalysis } from '../hooks/useJournalAnalysis';
import { analyzeBatch, applyBatch, type BatchResult, type Candidate } from './batchAnalysis';
import type { EmotionMapViewProps } from './EmotionMapView';
import { inferenceText } from '@laifos/core';
import { EvidenceLines } from './EmotionEvidence';

type Props = Pick<EmotionMapViewProps, 'emotions' | 'updateEntry' | 'createEmotion'> & {
  candidates: Candidate[];
  snapshot: Candidate[] | null;
  setSnapshot: (value: Candidate[] | null) => void;
  chat?: EmotionMapViewProps['runChat'];
  demo: boolean;
};

function count(n: number) {
  return n === 1 ? '1 entrada' : n + ' entradas';
}

export function EmotionBatch(props: Props) {
  const { candidates, snapshot, setSnapshot } = props;
  const pending = candidates.filter((entry) => !entry.labels.length).length;
  const [notice, setNotice] = useState('');
  return <>
    {!!candidates.length && (
      <Button onClick={() => { setSnapshot(candidates); setNotice(''); }} aria-haspopup="dialog"
        className="flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-2xl bg-[var(--bg-inset)] px-4 py-3 text-left text-[var(--accent)] hover:text-[var(--ink)]">
        <Layers className="size-5" />
        <span className="flex-1 text-sm font-medium">{pending === candidates.length ? 'Completar emociones con IA' : 'Volver a revisar emociones con IA'}
          <span className="block text-xs font-normal text-[var(--ink-soft)]">{count(candidates.length)} con texto{pending ? ' — ' + pending + ' sin emociones' : ' — buscar detalles en el diario'}</span>
        </span>
        <ChevronRight className="size-4" />
      </Button>
    )}
    {notice && <p role="status" className="text-sm text-[var(--ink-soft)]">{notice}</p>}
    {snapshot && <BatchDialog items={snapshot} chat={props.chat} demo={props.demo}
      close={() => setSnapshot(null)} save={(results) => {
        const saved = applyBatch(results, candidates, props.emotions, props);
        const skipped = results.filter((r) => r.predictions.length).length - saved;
        setNotice((saved ? 'Mapa actualizado con ' + count(saved) + '.' : '') +
          (skipped ? ' Se omitieron los registros que cambiaron durante el análisis.' : ''));
        setSnapshot(null);
      }} />}
  </>;
}

function BatchDialog({ items, chat, demo, close, save }: {
  items: Candidate[]; chat: Props['chat']; demo: boolean; close: () => void;
  save: (results: BatchResult[]) => void;
}) {
  const [excluded, setExcluded] = useState(new Set<string>());
  const [requested, setRequested] = useState(0);
  const [partial, setPartial] = useState<BatchResult[]>([]);
  const { run, loading, stop, result, setResult, error } = useJournalAnalysis<BatchResult[]>();
  const selected = items.filter((entry) => !excluded.has(entry.id));
  const ready = result?.filter((row) => row.predictions.length && !excluded.has(row.entry.id)) ?? [];
  const proposed = result?.filter((row) => row.predictions.length) ?? [];
  const failures = result?.filter((row) => row.failed).length ?? 0;
  function toggle(id: string) {
    const next = new Set(excluded);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setExcluded(next);
  }
  const rowClass = 'flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-lg py-2 text-left text-sm';
  const checkbox = (id: string) => (
    <span className={'grid size-5 shrink-0 place-items-center rounded-md border ' +
      (excluded.has(id) ? 'border-[var(--line)]' : 'border-transparent bg-[var(--accent)] text-[var(--accent-ink)]')}>
      {!excluded.has(id) && <Check className="size-3.5" />}
    </span>
  );
  const title = (entry: Candidate) => (
    <span className="flex min-w-0 flex-1 items-baseline gap-2">
      <span className="shrink-0 text-xs text-[var(--ink-soft)]">{formatEntryDateShort(entry.date)}</span>
      <span className="truncate">{entry.title || entry.body.slice(0, 70)}</span>
    </span>
  );
  return (
    <Modal open label="Completar emociones" onClose={close} size="md">
      <div className="space-y-4 text-[var(--ink)]">
        <div data-sheet-grip className="flex items-center justify-between">
          <h3 className="font-semibold">{result ? 'Lo que aparece en tu diario' : 'Revisar emociones'}</h3>
          <IconButton variant="close" aria-label="Cerrar sin guardar" onClick={close}><X className="size-4" /></IconButton>
        </div>
        {!chat ? <p className="text-sm">Configura un modelo de IA en Ajustes para analizar las entradas.</p>
        : loading ? (
          <div role="status" className="space-y-3">
            <EmotionVisual emotion="Calma" size={68} />
            <p className="text-sm">Analizando {partial.length + 1} de {selected.length}…</p>
            <div className="h-1 overflow-hidden rounded-full bg-[var(--bg-inset)]">
              <motion.div className="h-full origin-left bg-[var(--accent)]" animate={{ scaleX: partial.length / Math.max(1, selected.length) }} />
            </div>
            <Button variant="quiet" onClick={() => { stop(); setResult(partial); }}>Detener</Button>
          </div>
        ) : result ? (
          <>
            <p role="status" className="text-sm text-[var(--ink-soft)]">
              {proposed.length ? 'La IA agrupó frases de tu diario. Desmarca las entradas que no encajen. Tus etiquetas y notas se conservan.'
                : 'No hay sugerencias para guardar.'}
              {failures > 0 && ' No se pudo analizar el texto de ' + count(failures) + '.'}
              {result.length < requested && ' Queda por analizar el texto de ' + count(requested - result.length) + '.'}
            </p>
            <div className="max-h-[46svh] divide-y divide-[var(--line)] overflow-y-auto">
              {result.map(({ entry, predictions, failed }) => predictions.length ? (
                <button key={entry.id} type="button" aria-pressed={!excluded.has(entry.id)} onClick={() => toggle(entry.id)} className={rowClass}>
                  {checkbox(entry.id)}
                  <span className="min-w-0 flex-1">
                    {title(entry)}
                    {predictions.map(({ label, evidence, details }) => (
                      <span key={label} className="mt-2 flex items-start gap-2">
                        <EmotionVisual emotion={label} size={44} />
                        <span className="min-w-0 [overflow-wrap:anywhere]">{label}
                          <EvidenceLines evidence={evidence} details={details} />
                        </span>
                      </span>
                    ))}
                  </span>
                </button>
              ) : <div key={entry.id} className="py-2 text-sm">{title(entry)}
                <span className="text-xs text-[var(--ink-soft)]">{failed ? 'No se pudo analizar' : 'Sin detalles nuevos con respaldo en el texto'}</span>
              </div>)}
            </div>
            <div className="flex items-center justify-between gap-2">
              <Button variant="quiet" onClick={close}>{proposed.length ? 'Descartar' : 'Cerrar'}</Button>
              {!!proposed.length && <Button variant="primary" disabled={!ready.length} onClick={() => save(ready)}>Guardar {count(ready.length)}</Button>}
            </div>
          </>
        ) : (
          <>
            <p className="text-sm leading-relaxed text-[var(--ink-soft)]">
              {demo ? 'Simulación local. No se envía nada.' : 'Tu IA y los proveedores de respaldo que uses recibirán las emociones y el texto de cada entrada por separado, sin bloques privados.'}
              {' '}Se conservará lo que ya registraste.
            </p>
            {items.some((item) => item.labels.length) && items.some((item) => !item.labels.length) && (
              <Button variant="quiet" onClick={() => setExcluded(new Set(items.filter((item) => item.labels.length).map((item) => item.id)))}>
                Solo sin emociones
              </Button>
            )}
            <Button variant="quiet" onClick={() => setExcluded(selected.length ? new Set(items.map((item) => item.id)) : new Set())}>
              {selected.length ? 'Desmarcar todas' : 'Seleccionar todas'}
            </Button>
            <div className="max-h-[40svh] divide-y divide-[var(--line)] overflow-y-auto">
              {items.map((entry) => (
                <div key={entry.id} className="pb-2">
                  <button type="button" aria-pressed={!excluded.has(entry.id)} onClick={() => toggle(entry.id)} className={rowClass}>
                    {checkbox(entry.id)}{title(entry)}
                  </button>
                  <p className="truncate pl-8 text-xs text-[var(--ink-soft)]">{entry.labels.join(', ') || 'Sin emociones'}</p>
                  <details className="pl-8 text-xs">
                    <summary className="cursor-pointer py-1 text-[var(--accent)]">Ver texto que se enviará</summary>
                    <pre className="whitespace-pre-wrap py-2 font-sans leading-relaxed [overflow-wrap:anywhere]">{inferenceText(entry.body, entry.labels)}</pre>
                  </details>
                </div>
              ))}
            </div>
            {error && <p role="alert">{error}</p>}
            <Button variant="primary" disabled={!selected.length} className="w-full"
              onClick={() => {
                setRequested(selected.length);
                void run((signal) => analyzeBatch(selected, chat, signal, setPartial));
              }}>
              {demo ? 'Probar con ' : 'Enviar y analizar '}{count(selected.length)}
            </Button>
          </>
        )}
      </div>
    </Modal>
  );
}
