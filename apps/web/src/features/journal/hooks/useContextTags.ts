import { createContext, useContext, useMemo, useState } from 'react';
import { contextKey, specificContext, type EmotionField, type EmotionCheckIn } from '@laifos/core';
import type { JournalEntry } from '../types';

export const ContextHistory = createContext<readonly JournalEntry[]>([]);
export const HiddenTags = createContext<{hidden:string[]; save:(next:string[])=>Promise<void>} | null>(null);

const notes = {triggerTags:'triggerNote', signals:'note', helpedBy:'helpedNote'} as const;
export function frequentTags(checks: readonly EmotionCheckIn[], field:EmotionField, hidden:string[], custom:readonly string[]=[]) {
  const groups = new Map<string,{value:string; count:number}>();
  const add = (raw:string) => {
    const value = raw.trim();
    const key = contextKey(value);
    if (!specificContext(value) || hidden.includes(field+':'+key)) return;
    const item = groups.get(key) ?? {value,count:0};
    item.count++;
    groups.set(key,item);
  };
  for (const check of checks) {
    const note = check[notes[field]];
    if (note) add(note);
    for (const tag of check[field] ?? []) add(tag);
  }
  if (field==='triggerTags') custom.forEach(add);
  return [...groups.values()].sort((a,b)=>b.count-a.count).map(item=>item.value);
}

export function useContextTags(custom:readonly string[]) {
  const history = useContext(ContextHistory);
  const storage = useContext(HiddenTags);
  const [local,setLocal] = useState<string[]>([]);
  const hidden = storage?.hidden ?? local;
  const checks = useMemo(()=>history.flatMap(entry=>entry.emotionCheckIns ?? []),[history]);
  const [error,setError] = useState(false);
  function hide(field:EmotionField,tag:string) {
    const next = [...hidden,field+':'+contextKey(tag)];
    setError(false);
    if (storage) void storage.save(next).catch(()=>setError(true));
    else setLocal(next);
  }
  return {error,hide, frequent:(field:EmotionField)=>frequentTags(checks,field,hidden,custom)};
}
