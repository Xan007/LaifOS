import { useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import type { PeriodEntry } from '@laifos/core';
import { EmotionVisual } from '../emotions/EmotionVisual';
import { formatEntryDateShort } from '../format';

export type ArchiveProps={rows:PeriodEntry[];open:(id:string)=>void;learn:(name:string)=>void};

function group<T>(items:T[],key:(value:T)=>string) {
  const result=new Map<string,T[]>();
  for (const item of items) {
    const name=key(item);
    const existing=result.get(name);
    if (existing) existing.push(item);
    else result.set(name,[item]);
  }
  return result;
}

export function EmotionTapestrySection({rows,open,learn}:ArchiveProps) {
  const [selected,select]=useState('');
  const days=group(rows,e=>e.date);
  const current=days.get(selected);
  return <section className="border-t border-[var(--line)] pt-6">
    <h2 className="mb-3 text-lg font-semibold">Tus días</h2>
    <div data-no-swipe="true" className="flex gap-2 overflow-x-auto py-1 [scrollbar-width:none]">
      {[...days].reverse().map(([date,entries])=>{
        const names=entries.flatMap(e=>e.emotions);
        const counts=group(names,name=>name);
        const main=[...counts].sort((a,b)=>b[1].length-a[1].length)[0]?.[0];
        return <button key={date} aria-pressed={selected===date} title={main || 'Sin emoción'}
          className="flex w-14 shrink-0 cursor-pointer flex-col items-center gap-1 rounded-2xl py-2 text-xs text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] aria-pressed:bg-[var(--bg-inset)] aria-pressed:text-[var(--ink)]"
          onClick={()=>select(selected===date?'':date)}>
          <EmotionVisual emotion={main || 'Aún no lo sé'} size={32}/>{formatEntryDateShort(date)}
        </button>;
      })}
      {!days.size && <p className="text-sm text-[var(--ink-soft)]">No hay entradas en estas fechas.</p>}
    </div>
    {current?.map(e=><div key={e.entryId} className="mt-2 flex flex-wrap items-center gap-x-4 text-sm">
      <strong>{e.title || 'Sin título'}</strong>
      {e.emotions.map(name=><button key={name} className="min-h-10 cursor-pointer text-[var(--ink-soft)] hover:underline" onClick={()=>learn(name)}>{name}</button>)}
      <button className="inline-flex min-h-10 cursor-pointer items-center gap-1 text-[var(--accent)] @lg:ml-auto" onClick={()=>open(e.entryId)}>Abrir entrada <ArrowUpRight size={15}/></button>
    </div>)}
  </section>;
}
