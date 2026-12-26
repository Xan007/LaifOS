import { useContext } from 'react';
import { AskAssistant } from '../../chat/CommandPalette';
import { EntryReading, momentReading } from './EmotionEvidence';
import type { Candidate } from './batchAnalysis';
import { ArrowUpRight, ChevronDown } from 'lucide-react';
import { formatEntryDateShort } from '../format';
import { type Moment, momentStats } from './episodes';
import type { EmotionMapViewProps } from './EmotionMapView';

export function Rankings({title,items}: {title:string; items: ReturnType<typeof momentStats>[number]['items']}) {
  return <section className="min-w-0">
    <h3 className="mb-3 text-sm font-semibold">{title}</h3>
    {!items.length && <p className="text-sm text-[var(--ink-soft)]">Sin registros en estos días</p>}
    {items.slice(0,4).map(item => <div className="mb-3" key={item.label}>
      <div className="mb-1 flex justify-between gap-3 text-sm">
        <span className="truncate">{item.label}</span>
        <span className="shrink-0 text-xs text-[var(--ink-soft)]">{item.days} {item.days === 1 ? 'día' : 'días'}</span>
      </div>
      <div className="h-1 rounded-full bg-[var(--bg-inset)]">
        <div className="h-full rounded-full bg-[var(--accent)] opacity-65" style={{width:100*item.days/items[0].days+'%'}}/>
      </div>
    </div>)}
  </section>;
}


export function EmotionMoments({moments,entries,onOpenEntry,onAddHelpedBy}: {
  moments: Moment[]; entries: Map<string,Candidate>;
} & Pick<EmotionMapViewProps,'onOpenEntry'|'onAddHelpedBy'>) {
  const ask = useContext(AskAssistant);
  return <section className="border-t border-[var(--line)] pt-5">
    <h2 className="mb-3 text-lg font-semibold tracking-tight">Entrada por entrada</h2>
    {!moments.length && <p className="text-sm text-[var(--ink-soft)]">No hay momentos con este filtro.</p>}
    {moments.map(row => {
      const { keyQuote, ...context } = momentReading(row, entries.get(row.id));
      return <details key={row.id} className="group border-b border-[var(--line)]">
      <summary className="grid min-h-14 cursor-pointer list-none grid-cols-[4rem_minmax(0,1fr)_1rem] items-center gap-x-3 rounded-lg py-2 text-sm sm:grid-cols-[6rem_minmax(0,1fr)_auto_1rem]">
        <span className="text-xs text-[var(--ink-soft)]">{formatEntryDateShort(row.date)}</span>
        <span className="truncate font-medium">{row.title}</span>
        <span className="col-start-2 truncate text-xs text-[var(--accent)] sm:col-auto">{row.labels.join(', ')}</span>
        <ChevronDown size={15} className="col-start-3 row-start-1 group-open:rotate-180 sm:col-auto sm:row-auto"/>
      </summary>
      <EntryReading reading={{...context, keyQuote}}/>
      {ask && <button className="flex min-h-11 cursor-pointer items-center gap-1 text-sm text-[var(--accent)]"
        onClick={()=>ask({...context, label:row.title, entryId:row.id})}>Hablar de esto en el chat <ArrowUpRight size={15}/></button>}
      {onAddHelpedBy && row.matches.length === 1 && <form className="flex gap-2 text-sm" onSubmit={e=>{
        e.preventDefault();
        const value = String(new FormData(e.currentTarget).get('help')).trim();
        if (value) onAddHelpedBy(row.id,row.matches[0].label,value);
        e.currentTarget.reset();
      }}>
        <input className="min-w-0 flex-1 rounded-lg bg-[var(--bg-inset)] px-3 text-base" name="help" maxLength={60} placeholder="¿Qué te ayudó?"/>
        <button className="min-h-11 cursor-pointer px-2">Añadir</button>
      </form>}
      <button className="mb-2 inline-flex min-h-11 cursor-pointer items-center gap-1 text-sm text-[var(--accent)]" onClick={()=>onOpenEntry(row.id)}>
        Abrir entrada <ArrowUpRight size={15}/>
      </button>
    </details>; })}
  </section>;
}
