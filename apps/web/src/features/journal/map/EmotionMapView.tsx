import { RecipientNotice } from '../JournalRecipients';
import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { Ellipsis, RefreshCw } from 'lucide-react';
import { periodSummary, type EmotionRange } from '@laifos/core';
import { SPRING_TACTILE } from '../../../lib/motion';
import { periodEntries, type PeriodChat } from '../../../lib/ai/period';
import { Modal } from '../../../components/ui/Modal';
import { Button } from '../../../components/ui/Controls';
import { useOnlineStatus } from '../../vault/useOnlineStatus';
import { EmotionGuideSheet } from '../emotions/EmotionGuideSheet';
import { usePeriodAnalysis } from '../hooks/usePeriodAnalysis';
import { demoAnalysis } from '../mocks/demoAnalysis';
import type { JournalEntry, JournalEmotion } from '../types';
import { SessionSummaryModal } from './EmotionMapModals';
import { EmotionTapestrySection } from './EmotionTapestrySection';
import { EmotionMoments } from './EmotionMoments';
import { PeriodReading } from './PeriodReading';

const ranges={ '14d':'14 días','30d':'30 días','90d':'3 meses',all:'Todo' };
const menuItem='block min-h-11 w-full cursor-pointer rounded-xl px-3 text-left hover:bg-[var(--bg-inset)] disabled:opacity-50';

interface EmotionMapViewProps {
  entries: readonly JournalEntry[];
  emotions: readonly JournalEmotion[];
  onOpenEntry:(id:string)=>void;
  onOpenSettings?:()=>void;
  runChat?:PeriodChat;
  hasConfiguredModel?:boolean;
}

export function EmotionMapView({entries,emotions,onOpenEntry:open,onOpenSettings,runChat,hasConfiguredModel}:EmotionMapViewProps) {
  const [range,setRange]=useState<EmotionRange>('30d');
  const [summaryOpen,showSummary]=useState(false);
  const [emotion,learn]=useState('');
  const [notice,notify]=useState('');
  const online=useOnlineStatus();
  const rows=useMemo(()=>periodEntries(entries,emotions,range),[entries,emotions,range]);
  const count=rows.filter(e=>e.text).length;
  const demo=runChat===demoAnalysis;
  const configured=hasConfiguredModel && runChat;
  const available=configured && (online || demo);
  const {analysis,ready,changed,plan,start,generate,cancel,loading,error,warning}=usePeriodAnalysis(range,rows,runChat);
  const summary=analysis?periodSummary(analysis):rows.map(e=>[e.date,e.title,e.emotions.join(', ')].filter(Boolean).join(' — ')).join('\n');
  const amount=count===1?'1 entrada':count+' entradas';
  const update=changed>0 && available;
  return <div className="@container mx-auto w-full min-w-0 max-w-4xl space-y-7 pb-12 text-[var(--ink)] [overflow-wrap:anywhere]">
    <header className="flex items-center justify-between gap-1">
      <div className="inline-flex rounded-full bg-[var(--bg-inset)] p-1" role="group" aria-label="Periodo">
        {(Object.keys(ranges) as EmotionRange[]).map(id=><button key={id} aria-pressed={range===id}
          className="relative min-h-9 cursor-pointer rounded-full px-1.5 text-xs whitespace-nowrap @md:px-3"
          onClick={()=>{setRange(id);notify('');}}>
          {range===id && <motion.span layoutId="map-period" transition={SPRING_TACTILE} className="absolute inset-0 rounded-full bg-[var(--bg-canvas)]"/>}
          <span className="relative">{ranges[id]}</span>
        </button>)}
      </div>
      <div className="flex items-center">
        {update && <button aria-label={'Actualizar ('+changed+')'} className="flex min-h-11 cursor-pointer items-center gap-1 text-sm text-[var(--accent)]" onClick={start}>
          <span className="hidden @md:inline">Actualizar ({changed})</span><span className="flex items-center gap-1 @md:hidden"><RefreshCw size={15}/>{changed}</span>
        </button>}
        <details className="relative" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open=false;}}>
          <summary aria-label="Más opciones" className="grid size-10 cursor-pointer list-none place-items-center rounded-full"><Ellipsis size={19}/></summary>
          <div className="absolute top-full right-0 z-20 w-52 rounded-2xl border border-[var(--line)] bg-[var(--bg-elevated)] p-1 text-sm"
            onClick={e=>e.currentTarget.closest('details')?.removeAttribute('open')}>
            <button className={menuItem} disabled={!summary} onClick={()=>showSummary(true)}>Resumen para sesión</button>
            {analysis && <button className={menuItem} onClick={async()=>{
              try {await navigator.clipboard.writeText(summary);notify('Análisis copiado');} catch {showSummary(true);}
            }}>Copiar análisis</button>}
            {analysis && !changed && <button className={menuItem} disabled={!available || loading} onClick={start}>Reanalizar</button>}
          </div>
        </details>
      </div>
    </header>
    <section aria-label="Tu análisis del periodo" className="space-y-4">
      {(warning || notice) && <p role="status" className="text-sm">{warning || notice}</p>}
      {changed>0 && <p className="text-sm text-[var(--ink-soft)]">{changed===1?'Hay una entrada nueva o editada.':'Hay '+changed+' entradas nuevas o editadas.'}</p>}
      {analysis ? <PeriodReading analysis={analysis} open={open} period={ranges[range]}/> :
        !!count ? <p className="max-w-[58ch] text-lg leading-relaxed">Tienes <strong>{amount}</strong> en este periodo.
          {count===1?' Puedes revisar qué pasó y cómo reaccionaste.':' Descubre qué situaciones se repiten, cómo reaccionas y qué te ha servido.'}</p>
        : <p>Elige un periodo con entradas que tengan texto para poder analizarlas.</p>}
      {!!count && (!analysis || changed>0) && (!configured ?
        <button className="min-h-11 cursor-pointer text-sm text-[var(--accent)]" onClick={onOpenSettings}>Configurar en Ajustes → IA</button>
        : !available ? <p>Necesitas conexión para analizar tus entradas.</p>
        : !update && <Button variant="primary" className="min-h-11" disabled={!ready || loading} onClick={start}>Analizar {count===1?'mi':'mis'} {amount}</Button>)}
    </section>
    <EmotionTapestrySection key={'days'+range} {...{rows,open,learn}}/>
    <EmotionMoments key={'list'+range} {...{rows,open,learn}}/>
    {emotion && <EmotionGuideSheet mode="learn" emotion={emotion} checks={[]} situations={[]} close={()=>learn('')}/>}
    {summaryOpen && <SessionSummaryModal open text={summary} onClose={()=>showSummary(false)}/>}
    {plan && <Modal open label="Revisar antes de enviar" onClose={cancel} size="md">
      <h3 className="text-lg font-semibold">Revisar antes de enviar</h3>
      {!demo && <RecipientNotice />}
      <p className="my-3 text-sm">{demo?'Simulación local. No se envía nada.':'Si aceptas, tu IA y las de respaldo podrán leer lo siguiente.'}
        {plan.split?' Primero se elegirán fragmentos por grupos. Podrás revisarlos antes del análisis final.':''}</p>
      <div key={String(plan.split)} className="max-h-[40dvh] overflow-auto">
        {plan.messages.map((payload,i)=><pre key={i} className="whitespace-pre-wrap text-xs [overflow-wrap:anywhere]">{payload}</pre>)}
      </div>
      {error && <p role="alert" className="mt-3 text-sm">{error}</p>}
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <Button variant="quiet" onClick={cancel}>Cancelar</Button>
        <Button variant="primary" onClick={generate} disabled={loading}>{loading?'Leyendo…':error?'Reintentar':plan.split?'Elegir fragmentos':'Enviar y analizar'}</Button>
      </div>
    </Modal>}
  </div>;
}
