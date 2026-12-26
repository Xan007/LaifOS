import { ArrowUpRight, ChevronDown } from 'lucide-react';
import { formatEntryDateShort } from '../format';
import { type Episode, type Moment, momentStats } from './episodes';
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

function detailRows(row: Moment, episodes: Episode[]) {
  const used = new Set<string>();
  function distinct(values: (string | undefined)[], limit=3) {
    const parts: string[] = [];
    for (const raw of values) {
      const value = raw?.trim();
      if (!value || used.has(value.toLowerCase())) continue;
      parts.push(value);
      used.add(value.toLowerCase());
      if (parts.length === limit) break;
    }
    return parts.join(', ');
  }
  const evidence = episodes.filter(e => e.id === row.id && row.matches.some(c=>c.label.toLowerCase()===e.label.toLowerCase()))
    .map(e => e.evidence);
  return [
    ['Detonante', distinct(row.matches.flatMap(c => [...c.triggerTags,c.triggerNote])) || distinct(evidence.map(e=>e.triggerTags),1)],
    ['En tu cuerpo', distinct(row.matches.flatMap(c => [...c.signals,c.note])) || distinct(evidence.map(e=>e.signals),1)],
    ['Qué te ayudó', distinct(row.matches.flatMap(c => [...c.helpedBy,c.helpedNote])) || distinct(evidence.map(e=>e.helpedBy),1)],
    ['Idea clave', distinct(evidence.flatMap(e=>[e.thought,e.impact,e.action,e.worse,e.emotion,e.triggerTags,e.signals,e.helpedBy]),1)],
  ].filter(([,value])=>value);
}

export function EmotionMoments({moments,episodes,onOpenEntry,onAddHelpedBy}: {
  moments: Moment[]; episodes: Episode[];
} & Pick<EmotionMapViewProps,'onOpenEntry'|'onAddHelpedBy'>) {
  return <section className="border-t border-[var(--line)] pt-5">
    <h2 className="mb-3 text-lg font-semibold tracking-tight">Entrada por entrada</h2>
    {!moments.length && <p className="text-sm text-[var(--ink-soft)]">No hay momentos con este filtro.</p>}
    {moments.map(row => <details key={row.id} className="group border-b border-[var(--line)]">
      <summary className="grid min-h-14 cursor-pointer list-none grid-cols-[4rem_minmax(0,1fr)_1rem] items-center gap-x-3 rounded-lg py-2 text-sm sm:grid-cols-[6rem_minmax(0,1fr)_auto_1rem]">
        <span className="text-xs text-[var(--ink-soft)]">{formatEntryDateShort(row.date)}</span>
        <span className="truncate font-medium">{row.title}</span>
        <span className="col-start-2 truncate text-xs text-[var(--accent)] sm:col-auto">{row.labels.join(', ')}</span>
        <ChevronDown size={15} className="col-start-3 row-start-1 group-open:rotate-180 sm:col-auto sm:row-auto"/>
      </summary>
      <dl className="space-y-3 py-3 text-sm [overflow-wrap:anywhere]">
        {detailRows(row,episodes).map(([title,value]) => <div key={title} className="grid gap-1 sm:grid-cols-[9rem_1fr]">
          <dt className="text-[var(--ink-soft)]">{title}</dt><dd>{value}</dd>
        </div>)}
      </dl>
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
    </details>)}
  </section>;
}
