import { EmotionBatch } from './EmotionBatch';
import { journalEpisodes, filterMoments, focusEntries, momentStats } from './episodes';
import { EmotionMoments, Rankings } from './EmotionMoments';
import { demoAnalysis } from '../mocks/demoAnalysis';
import { reviewEntries, type Candidate, type BatchActions } from './batchAnalysis';
import { useContext, useMemo, useState } from 'react';
import {
  buildEmotionAnalytics,
  type AiChatRequest,
  type AiChatResponse,
  type EmotionRange,
} from '@laifos/core';
import { motion } from 'motion/react';
import { Ellipsis, RefreshCw, ClipboardList } from 'lucide-react';
import { SPRING_TACTILE } from '../../../lib/motion';
import { AskAssistant } from '../../chat/CommandPalette';
import type { JournalEntry } from '../types';
import { PatternsAiModal, SessionSummaryModal } from './EmotionMapModals';
import { EmotionTapestrySection } from './EmotionTapestrySection';

const RANGES: readonly { id: EmotionRange; label: string; long: string }[] = [
  { id: '14d', label: '14 días', long: 'últimos 14 días' },
  { id: '30d', label: '30 días', long: 'últimos 30 días' },
  { id: '90d', label: '3 meses', long: 'últimos 3 meses' },
  { id: 'all', label: 'Todo', long: 'todo el historial' },
];

export interface EmotionMapViewProps extends BatchActions {
  entries: readonly JournalEntry[];
  emotions: readonly { id: string; label: string }[];
  onOpenEntry: (entryId: string) => void;
  onAddHelpedBy?: (entryId: string, emotionLabel: string, item: string) => void;
  assistantName?: string;
  assistantTone?: string;
  runChat?: (request: AiChatRequest) => Promise<AiChatResponse>;
  hasConfiguredModel?: boolean;
}

export function EmotionMapView({
  entries,
  emotions,
  updateEntry,
  createEmotion,
  onOpenEntry,
  onAddHelpedBy,
  runChat,
  hasConfiguredModel,
}: EmotionMapViewProps) {
  const [range, setRange] = useState<EmotionRange>('30d');
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [analysis, setAnalysis] = useState(false);

  const [snapshot, setSnapshot] = useState<Candidate[] | null>(null);
  const candidates = useMemo(() => reviewEntries(entries, range, emotions), [entries, range, emotions]);
  const [filter, choose] = useState('');
  const [more, showMore] = useState(false);
  const [notice, notify] = useState('');
  const ask = useContext(AskAssistant);
  const labelById = useMemo(() => new Map(emotions.map((item) => [item.id, item.label])), [emotions]);

  const analyticsEntries = useMemo(
    () =>
      entries.map((entry) => ({
        id: entry.id,
        title: entry.title,
        emotions: entry.emotions.map((id) => labelById.get(id) ?? id.replace(/^custom:/, '')),
        emotionCheckIns: entry.emotionCheckIns,
        createdAt: entry.createdAt ?? new Date(`${entry.date}T12:00:00`).toISOString(),
        deletedAt: null,
      })),
    [entries, labelById],
  );

  const report = useMemo(() => buildEmotionAnalytics(analyticsEntries, range), [analyticsEntries, range]);
  const profiles = report.emotionProfiles;
  const selected = useMemo(() => filter === 'difficult'
    ? profiles.filter(item => item.valence === 'draining').map(item=>item.label)
    : filter ? [filter] : [], [filter,profiles]);
  const all = useMemo(()=>filterMoments(report,[],false),[report]);
  const moments = useMemo(() => filter && !selected.length ? [] : filterMoments(report,selected,false), [report,selected,filter]);
  const focused = useMemo(()=> filter && !moments.length ? [] : focusEntries(candidates,moments,selected),[filter,candidates,moments,selected]);
  const episodes = useMemo(()=>journalEpisodes(focused),[focused]);
  const pending = candidates.filter(c => c.pending);
  const stats = useMemo(()=>momentStats(moments,selected),[moments,selected]);
  const overall = useMemo(()=>momentStats(all,[]),[all]);
  const list = (name: string) => stats.find(s=>s.title===name)?.items ?? [];
  const top = (name: string) => overall.find(s=>s.title===name)?.items[0]?.label;
  const trigger = top('Qué pasó antes');
  const help = top('Qué me ayudó');
  const lead = profiles[0];
  const finding = lead ? [
    'Lo que más aparece es ' + lead.label.toLocaleLowerCase('es') + '.',
    trigger && 'El detonante más frecuente fue «' + trigger + '».',
    help && 'Lo que más veces te ayudó fue «' + help + '».',
  ].filter(Boolean).join(' ') : 'Cuando registres emociones en tus entradas, aquí podrás ver qué se repite.';
  const period = RANGES.find(item=>item.id===range)?.long;
  const summary = [
    'Resumen para sesión (' + period + ')',
    '1. Emociones frecuentes — ' + (profiles.slice(0,3).map(p=>p.label).join(', ') || 'Sin registros'),
    '2. Detonantes — ' + (trigger || 'Sin registros'),
    '3. En mi cuerpo — ' + (top('Qué noté') || 'Sin registros'),
    '4. Me ayudó — ' + (help || 'Sin registros'),
  ].join('\n');
  const action = pending.length ? 'Actualizar (' + pending.length + ')' : 'Resumen para sesión';
  const chip = 'shrink-0 whitespace-nowrap min-h-10 cursor-pointer rounded-full px-1.5 text-xs sm:px-3 sm:text-sm text-[var(--ink-soft)] aria-pressed:bg-[var(--bg-inset)] aria-pressed:text-[var(--ink)]';
  const menuItem = 'block min-h-11 w-full cursor-pointer rounded-xl px-3 text-left hover:bg-[var(--bg-inset)]';
  return <div className="mx-auto w-full min-w-0 max-w-5xl space-y-5 pb-12 text-[var(--ink)]">
    <div className="flex items-center justify-between gap-1">
      <div className="inline-flex rounded-full bg-[var(--bg-inset)] p-1" role="group" aria-label="Periodo">
        {RANGES.map(item => <button key={item.id} aria-pressed={range === item.id}
          className="relative min-h-9 cursor-pointer rounded-full px-1.5 text-xs whitespace-nowrap sm:px-3"
          onClick={()=>{setRange(item.id); choose(''); showMore(false); notify('');}}>
          {range === item.id && <motion.span layoutId="map-period" transition={SPRING_TACTILE}
            className="absolute inset-0 rounded-full bg-[var(--bg-canvas)]"/>}
          <span className="relative">{item.label}</span>
        </button>)}
      </div>
      <div className="flex items-center">
        <button aria-label={action} title={action} disabled={!!snapshot}
          onClick={()=>pending.length ? setSnapshot(pending) : setSummaryOpen(true)}
          className="flex min-h-11 cursor-pointer items-center gap-1 rounded-xl px-1 text-sm font-medium text-[var(--accent)] sm:px-3">
          <span className="hidden sm:inline">{action}</span>
          <span className="flex items-center gap-1 sm:hidden">{pending.length ? <><RefreshCw size={16}/>{pending.length}</> : <ClipboardList size={18}/>}</span>
        </button>
        <details className="relative" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open=false;}}>
          <summary aria-label="Más opciones" className="grid size-10 cursor-pointer list-none place-items-center rounded-full"><Ellipsis size={19}/></summary>
          <div className="absolute top-full right-0 z-20 w-52 rounded-2xl border border-[var(--line)] bg-[var(--bg-elevated)] p-1 text-sm"
            onClick={e=>e.currentTarget.closest('details')?.removeAttribute('open')}>
            {!!pending.length && <button className={menuItem} onClick={()=>setSummaryOpen(true)}>Resumen para sesión</button>}
            <button className={menuItem} disabled={!!snapshot} onClick={()=>setAnalysis(true)}>Ver patrones con IA</button>
            <button className={menuItem} disabled={!!snapshot || !candidates.length} onClick={()=>setSnapshot(candidates)}>Reanalizar todo</button>
            <button className={menuItem} onClick={async()=>{try {await navigator.clipboard.writeText(summary);notify('Resumen copiado');}
              catch {setSummaryOpen(true);}}}>Copiar resumen</button>
          </div>
        </details>
      </div>
    </div>
    {notice && <p role="status" className="text-sm">{notice}</p>}
    <EmotionBatch candidates={candidates} snapshot={snapshot} setSnapshot={setSnapshot} emotions={emotions}
      chat={hasConfiguredModel ? runChat : undefined} demo={runChat === demoAnalysis} updateEntry={updateEntry} createEmotion={createEmotion}/>
    <section className="rounded-2xl bg-[var(--bg-inset)] px-5 py-4">
      <p className="max-w-2xl text-[17px] leading-relaxed tracking-tight">{finding}</p>
      {lead && ask && <button className="mt-1 min-h-10 cursor-pointer rounded-xl text-sm text-[var(--accent)]"
        onClick={()=>ask(finding + ' ¿Qué podría explorar de este patrón?')}>Preguntar al asistente</button>}
    </section>
    <EmotionTapestrySection days={report.dayTapestry} onOpenEntry={onOpenEntry}/>
    <div className="flex overflow-x-auto [scrollbar-width:none] gap-1 border-y border-[var(--line)] py-2" role="group" aria-label="Filtrar emociones">
      <button className={chip} aria-pressed={!filter} onClick={()=>choose('')}>Todas</button>
      <button className={chip} aria-pressed={filter==='difficult'} onClick={()=>choose('difficult')}>Días difíciles</button>
      {profiles.slice(0,more ? undefined : 6).map(p=><button className={chip} key={p.id} aria-pressed={filter===p.label}
        onClick={()=>choose(p.label)}>{p.label} <span className="text-xs">{p.count}</span></button>)}
      {profiles.length>6 && <button className={chip} onClick={()=>showMore(!more)}>{more ? 'Menos' : 'Más'}</button>}
    </div>
    {!!filter && <p className="text-sm">En tu cuerpo — {list('Qué noté').slice(0,3).map(i=>i.label).join(', ') || 'Sin registros'}</p>}
    <div className="grid gap-5 md:grid-cols-2 md:gap-12">
      <Rankings title="Qué te detona" items={list('Qué pasó antes')}/>
      <Rankings title="Qué te ayuda" items={list('Qué me ayudó')}/>
    </div>
    <EmotionMoments moments={moments} episodes={episodes} onOpenEntry={onOpenEntry} onAddHelpedBy={onAddHelpedBy}/>
    <SessionSummaryModal open={summaryOpen} text={summary} onClose={()=>setSummaryOpen(false)}/>
    {analysis && <PatternsAiModal entries={focused} openEntry={onOpenEntry} runChat={runChat}
      hasConfiguredModel={hasConfiguredModel} onClose={()=>setAnalysis(false)}/>}
  </div>;
}
