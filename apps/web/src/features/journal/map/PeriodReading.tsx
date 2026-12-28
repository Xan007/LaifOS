import { useContext, useState } from 'react';
import { ArrowUpRight, ChevronDown } from 'lucide-react';
import { periodSummary, PERIOD_TOOLS, SCIENCE_REFERENCES, type PeriodAnalysis, type PeriodEvidence } from '@laifos/core';
import { AskAssistant } from '../../chat/CommandPalette';
import { Modal } from '../../../components/ui/Modal';
import { Button } from '../../../components/ui/Controls';
import { formatEntryDateShort } from '../format';
export { ReadingRepo } from '../hooks/usePeriodAnalysis';

const link='inline-flex min-h-10 cursor-pointer items-center gap-1 rounded-lg text-left text-sm text-[var(--accent)] hover:underline';
const heading='mt-7 mb-2 text-lg font-semibold tracking-tight';
type OpenEntry=(id:string)=>void;

function Sources({items,open}:{items:PeriodEvidence[];open:OpenEntry}) {
  return <details className="group text-sm">
    <summary className="inline-flex min-h-10 cursor-pointer list-none items-center gap-1 rounded-lg text-[var(--ink-soft)] hover:text-[var(--ink)]">
      Ver {items.length} {items.length===1?'entrada':'entradas'} <ChevronDown size={14} className="group-open:rotate-180"/>
    </summary>
    <div className="border-l border-[var(--line)] pl-4">
      {items.map(e=><div className="pb-3" key={e.entryId}>
        <button className={link} onClick={()=>open(e.entryId)}>
          {formatEntryDateShort(e.date)} — {e.title || 'Sin título'} <ArrowUpRight className="shrink-0" size={14}/>
        </button>
        <p className="text-[var(--ink-soft)]">«{e.shortQuote}»</p>
      </div>)}
    </div>
  </details>;
}

export function PeriodReading({analysis,open,period}:{analysis:PeriodAnalysis;open:OpenEntry;period:string}) {
  const ask=useContext(AskAssistant);
  const [ref,setRef]=useState<keyof typeof SCIENCE_REFERENCES>();
  const source=ref && SCIENCE_REFERENCES[ref];
  const chat=(question?:string)=>ask?.({label:question || 'Mapa ('+period+')',question,narrativeSummary:periodSummary(analysis)});
  return <div className="max-w-[70ch] text-[15px] leading-relaxed">
    <p className="text-[18px] leading-relaxed tracking-[-0.015em] @xl:text-xl">{analysis.overview}</p>
    {analysis.overviewEvidence && <Sources items={analysis.overviewEvidence} open={open}/>}
    {!!analysis.recurringPatterns.length && <h2 className={heading}>Lo que se repite</h2>}
    <div className="divide-y divide-[var(--line)]">
      {analysis.recurringPatterns.map(p=><article className="space-y-1 py-3" key={p.title}>
        <h3 className="font-semibold">{p.title}</h3>
        <p>{p.whatHappens}</p>
        <p className="text-[var(--ink-soft)]"><strong className="font-medium text-[var(--ink)]">Cómo reaccionas: </strong>{p.howYouReact}</p>
        <Sources items={p.evidence} open={open}/>
      </article>)}
    </div>
    <h2 className={heading}>Qué te ha ayudado</h2>
    {analysis.whatActuallyHelps.length ? <ul className="list-disc pl-5 marker:text-[var(--accent)]">
      {analysis.whatActuallyHelps.map((item,i)=><li key={i}>{item.text}<Sources items={item.evidence} open={open}/></li>)}
    </ul> : <p>En estas entradas no queda claro qué te dio alivio.</p>}
    {!!analysis.practicalNextSteps.length && <h2 className={heading}>Qué probar</h2>}
    {analysis.practicalNextSteps.map(({patternIndex,toolId})=>{
      const tool=PERIOD_TOOLS[toolId];
      return <div key={toolId} className="mt-3">
        <p className="text-sm text-[var(--ink-soft)]">{analysis.recurringPatterns[patternIndex].title}</p>
        <p><strong>{tool.title}. </strong>{tool.howToDoIt}</p>
        <button className={link} onClick={()=>setRef(tool.refId)}>Base científica</button>
      </div>;
    })}
    <div className="mt-4 flex flex-col items-start gap-1">
      {analysis.blindSpotsOrQuestions.map(q=>ask?<button className={link} key={q} onClick={()=>chat(q)}>{q}<ArrowUpRight className="shrink-0" size={15}/></button>:<p key={q}>{q}</p>)}
      {ask && <button className={link+' font-semibold'} onClick={()=>chat()}>Hablar de esto en el chat <ArrowUpRight size={16}/></button>}
    </div>
    {source && <Modal open onClose={()=>setRef(undefined)} label="Base científica" size="md">
      <h3 className="text-lg font-semibold">Base científica</h3>
      <p className="my-4">{source.finding}</p>
      <p className="mb-4 text-sm text-[var(--ink-soft)] [overflow-wrap:anywhere]">{source.journal}, {source.year}<br/>{source.id}</p>
      <Button variant="quiet" onClick={()=>setRef(undefined)}>Cerrar</Button>
    </Modal>}
  </div>;
}
