import { useState } from 'react';
import { classifyEmotionValence } from '@laifos/core';
import { formatEntryDateShort } from '../format';
import type { ArchiveProps } from './EmotionTapestrySection';

const primary=['Todas','Días difíciles','Días buenos'];
export function EmotionMoments({rows,open,learn}:ArchiveProps) {
  const [filter,choose]=useState('Todas');
  const [more,toggle]=useState(false);
  const counts=new Map<string,number>();
  for (const row of rows) for (const name of row.emotions) counts.set(name,(counts.get(name)??0)+1);
  const names=[...counts.keys()].sort((a,b)=>counts.get(b)!-counts.get(a)!);
  const specific=!primary.includes(filter);
  const visible=rows.filter(e=>filter==='Todas' || (specific ? e.emotions.includes(filter) :
    e.emotions.some(name=>classifyEmotionValence(name)===(filter==='Días buenos'?'grounding':'draining'))));
  const chip='min-h-10 shrink-0 cursor-pointer rounded-full px-2.5 text-[13px] text-[var(--ink-soft)] hover:text-[var(--ink)] aria-pressed:bg-[var(--bg-inset)] aria-pressed:text-[var(--ink)]';
  return <section className="border-t border-[var(--line)] pt-6">
    <h2 className="text-lg font-semibold">Entradas del periodo</h2>
    <div data-no-swipe="true" role="group" aria-label="Filtrar emociones" className="my-3 flex gap-1 overflow-x-auto py-1 [scrollbar-width:none]">
      {[...primary,...names.slice(0,more?names.length:5)].map(name=><button key={name} className={chip}
        aria-pressed={filter===name} onClick={()=>choose(name)}>{name} {counts.get(name)}</button>)}
      {names.length>5 && <button aria-expanded={more} className={chip} onClick={()=>{
        if(more && names.indexOf(filter)>=5) choose('Todas');
        toggle(!more);
      }}>{more?'Menos':'Más'}</button>}
    </div>
    {specific && <button className="min-h-10 cursor-pointer text-sm text-[var(--accent)] hover:underline" onClick={()=>learn(filter)}>Entender {filter}</button>}
    <div className="divide-y divide-[var(--line)] text-sm">
      {visible.reverse().map(e=><button key={e.entryId} onClick={()=>open(e.entryId)}
        className="grid min-h-14 w-full cursor-pointer grid-cols-[4rem_1fr] items-baseline gap-x-2 gap-y-1 py-3 text-left hover:text-[var(--accent)] @lg:grid-cols-[5rem_1fr_minmax(0,38%)]">
        <time dateTime={e.date} className="text-xs text-[var(--ink-soft)]">{formatEntryDateShort(e.date)}</time>
        <span className="font-medium">{e.title || 'Sin título'}</span>
        <span className="col-start-2 text-[13px] text-[var(--ink-soft)] @lg:col-start-3 @lg:text-right">{e.emotions.join(', ')}</span>
      </button>)}
      {!visible.length && <p className="py-3 text-sm text-[var(--ink-soft)]">No hay entradas con este filtro.</p>}
    </div>
  </section>;
}
