import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { validatePeriodAnalysis, type EmotionRange, type PeriodEntry } from '@laifos/core';
import type { useVault } from '../../vault/VaultContext';
import { analyzePeriod, compareReading, fingerprint, periodPlan, type PeriodChat, type Plan,
  type SavedReading, type Snapshot } from '../../../lib/ai/period';

type Repo=ReturnType<ReturnType<typeof useVault>['getRepo']>;
export const ReadingRepo=createContext<Repo|null>(null);

async function load(repo:Repo,id:string):Promise<SavedReading|undefined> {
  try {
    const bytes=await repo.getBlob(id);
    try {
      const saved=JSON.parse(new TextDecoder().decode(bytes));
      if (saved?.items && typeof saved.items==='object' && saved.hash) return saved;
    } finally { bytes.fill(0); }
  } catch { return undefined; }
}

export function usePeriodAnalysis(range:EmotionRange,rows:PeriodEntry[],chat?:PeriodChat) {
  const repo=useContext(ReadingRepo);
  const id='period-reading-v1-'+range;
  const [current,setCurrent]=useState<Snapshot>();
  const [saved,setSaved]=useState<SavedReading>();
  const [plan,review]=useState<Plan>();
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState('');
  const [warning,warn]=useState('');
  const controller=useRef<AbortController|null>(null);

  function cancel() {
    controller.current?.abort();
    controller.current=null;
    review(undefined);
    setError('');
    setLoading(false);
  }

  useEffect(()=>{
    let active=true;
    setCurrent(undefined);
    cancel();
    warn('');
    void Promise.all([fingerprint(range,rows),repo?load(repo,id):undefined]).then(([snapshot,hit])=>{
      if (!active) return;
      setCurrent(snapshot);
      if (!hit) {setSaved(undefined);return;}
      try {
        const valid=compareReading(snapshot,hit);
        if (valid.analysis) validatePeriodAnalysis(valid.analysis,rows);
        setSaved(hit);
      } catch {setSaved(undefined);}
    }).catch(()=>{if(active) warn('No se pudo abrir el análisis guardado.');});
    return ()=>{active=false;controller.current?.abort();};
  },[id,range,repo,rows]);

  const generate=async()=>{
    if (!current || !plan || !chat || loading) return;
    const task=new AbortController();
    controller.current=task;
    setLoading(true);
    setError('');
    warn('');
    try {
      const result=await analyzePeriod(plan,chat,task.signal);
      task.signal.throwIfAborted();
      if (result.review) {review(result.review);return;}
      const hit={...current,analysis:validatePeriodAnalysis(result.analysis,rows)};
      setSaved(hit);
      review(undefined);
      if (repo) {
        const bytes=new TextEncoder().encode(JSON.stringify(hit));
        try {await repo.putBlob(id,bytes);}
        catch {if(!task.signal.aborted) warn('No se pudo guardar el análisis en este dispositivo.');}
        finally {bytes.fill(0);}
      }
    } catch (e) {
      if (!task.signal.aborted) setError(e instanceof Error && e.name==='TimeoutError'
        ? 'La IA tardó más de 35 segundos.' : 'No se pudo obtener un análisis que coincida con tus entradas.');
    } finally {
      if (controller.current===task) {setLoading(false);controller.current=null;}
    }
  };
  return {...(current?compareReading(current,saved):{changed:0,analysis:undefined}),ready:!!current,
    plan,loading,error,warning,cancel,generate,start:()=>review(periodPlan(range,rows))};
}
