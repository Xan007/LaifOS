import { createContext, useContext, useEffect, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { cachedReading, parsePeriodReading, periodPrompt, type MapAnalysis } from '@laifos/core';
import { demoAnalysis } from '../mocks/demoAnalysis';
import { AskAssistant } from '../../chat/CommandPalette';
import type { useVault } from '../../vault/VaultContext';
import { Modal } from '../../../components/ui/Modal';
import { Button } from '../../../components/ui/Controls';
import { useJournalAnalysis } from '../hooks/useJournalAnalysis';
import type { EmotionMapViewProps } from './EmotionMapView';
import { analyzeWithRetry } from './batchAnalysis';

type Repo = ReturnType<ReturnType<typeof useVault>['getRepo']>;
export const ReadingRepo = createContext<Repo | null>(null);
type Cache = Record<string, { hash: string; reading: MapAnalysis }>;

async function load(repo: Repo, id: string): Promise<Cache> {
  try {
    const bytes = await repo.getBlob(id);
    try { return JSON.parse(new TextDecoder().decode(bytes)); }
    finally { bytes.fill(0); }
  } catch { return {}; }
}

const fields = ['trigger','reaction','whatHelped'] as const;
const headings = ['Qué suele dispararte','Cómo sueles actuar','Qué te ha ayudado'];
const focused = ['Qué la dispara','Cómo sueles reaccionar','Qué te ayuda'];
const empty = ['Aún no hay un detonante claro.', 'Faltan pistas sobre tu reacción.', 'Aún no has anotado qué te alivió.'];

export function PeriodReading({range, period, filter, hash, facts, chat, busy}: {
  range: string; period: string; filter: string; hash: string; facts: MapAnalysis[];
  chat?: EmotionMapViewProps['runChat']; busy: boolean;
}) {
  const repo = useContext(ReadingRepo);
  const ask = useContext(AskAssistant);
  const [open, show] = useState(false);
  const [ready, setReady] = useState(!repo);
  const [warning, warn] = useState('');
  const {run, stop, loading, result, setResult, error} = useJournalAnalysis<MapAnalysis>();
  const id = 'map-reading-' + range;
  const slot = 'filter-' + filter;
  useEffect(() => {
    if (!repo) return;
    let active = true;
    void load(repo,id).then(cache => {
      if (!active) return;
      const hit = cache?.[slot];
      setResult(cachedReading(hit,hash));
      setReady(true);
    });
    return () => { active = false; };
  }, [repo,id,slot,hash,setResult]);

  const label = 'Mapa' + (filter ? ' — ' + filter : '') + ' (' + period + ')';
  const payload = open ? JSON.stringify({period, filter, entries:facts}, null, 2) : '';
  const reading: MapAnalysis = {};
  for (const field of fields) {
    const counts = new Map<string, number>();
    for (const item of facts) {
      const value = item[field];
      if (value) counts.set(value, (counts.get(value) ?? 0) + 1);
    }
    const top = [...counts].sort((a,b)=>b[1]-a[1])[0];
    if (top) reading[field] = result?.[field] ?? top[0] + (top[1]>1 ? ' (' + top[1] + ' entradas)' : '');
  }
  const close = () => {stop(); show(false);};
  const generate = () => run(async signal => {
    if (!chat) throw new Error();
    const next = await analyzeWithRetry(signal, async timed => {
      const response = await chat({systemPrompt:periodPrompt, messages:[{role:'user',content:payload}], temperature:0, signal:timed});
      const parsed = parsePeriodReading(response.content);
      for (const field of fields) if (!reading[field]) delete parsed[field];
      if (!Object.keys(parsed).length) throw new Error();
      return parsed;
    });
    signal.throwIfAborted();
    if (repo) {
      const cache = await load(repo,id);
      signal.throwIfAborted();
      const bytes = new TextEncoder().encode(JSON.stringify({...cache,[slot]:{hash,reading:next}}));
      try { await repo.putBlob(id,bytes); }
      catch { warn('No se pudo guardar la lectura en este dispositivo.'); }
      finally { bytes.fill(0); }
    }
    show(false);
    return next;
  });
  return <section className="space-y-3 [overflow-wrap:anywhere]">
    <h2 className="text-xl font-semibold tracking-tight">{filter || 'Tu lectura de ' + (range === 'all' ? '' : 'los ') + period}</h2>
    <dl className="grid gap-3 text-sm leading-relaxed @2xl:grid-cols-3 @2xl:gap-6">
      {fields.map((field,i)=><div key={field}>
        <dt className="font-semibold">{(filter && filter !== 'Días difíciles' ? focused : headings)[i]}</dt>
        <dd className="text-[var(--ink-soft)]">{reading[field] ?? empty[i]}</dd>
      </div>)}
    </dl>
    <div className="flex flex-wrap gap-x-5 text-sm text-[var(--accent)]">
      {chat && !result && Object.keys(reading).length > 0 && <button disabled={!ready || busy}
        className="min-h-11 cursor-pointer" onClick={()=>show(true)}>Crear lectura con IA</button>}
      {ask && !!facts.length && <button className="flex min-h-11 cursor-pointer items-center gap-1"
        onClick={()=>ask({label, ...reading})}>Hablar de esto en el chat <ArrowUpRight size={15}/></button>}
    </div>
    {warning && <p role="status">{warning}</p>}
    {open && <Modal open label="Revisar lectura" onClose={close} size="md">
      <h3 className="font-semibold">{label}</h3>
      <p className="my-3 text-sm">{chat === demoAnalysis ? 'Simulación local. No se envía nada.' : 'Tu modelo y sus proveedores de respaldo recibirán estos datos para redactar la lectura.'}</p>
      <pre className="max-h-[40dvh] overflow-auto whitespace-pre-wrap text-xs [overflow-wrap:anywhere]">{payload}</pre>
      {error && <p role="alert">{error}</p>}
      <div className="mt-3 flex flex-wrap justify-end gap-2">
        <Button variant="quiet" onClick={close}>Cancelar</Button>
        <Button variant="primary" disabled={loading} onClick={generate}>{loading ? 'Leyendo…' : 'Enviar y redactar'}</Button>
      </div>
    </Modal>}
  </section>;
}
