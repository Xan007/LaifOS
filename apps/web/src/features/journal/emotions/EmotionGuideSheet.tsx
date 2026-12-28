import { useState } from 'react';
import { BookOpen, X } from 'lucide-react';
import { SCIENCE_REFERENCES, EMOTION_GUIDE, guidancePreview, emotionScience, findEmotionGuide, guidancePayload,
  guidancePrompt, guidanceResult, type EmotionCheckIn } from '@laifos/core';
import { Button, IconButton } from '../../../components/ui/Controls';
import { Modal } from '../../../components/ui/Modal';
import { useJournalAnalysis } from '../hooks/useJournalAnalysis';
import { EmotionVisual } from './EmotionVisual';
import type { EntryCanvasProps } from '../types';

type Mode = 'learn'|'help';
type Assistant = EntryCanvasProps['detailAssistant'];
const link = 'inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg text-[13px] font-medium text-[var(--accent)] hover:text-[var(--ink)]';
const heading = 'font-semibold text-[var(--ink)]';

export function GuideLinks({open}:{open:(mode:Mode)=>void}) {
  return <>
    <button type="button" className={link} onClick={()=>open('learn')}><BookOpen size={15}/>Entender esta emoción</button>
    <button type="button" className={link} onClick={()=>open('help')}>¿Qué me puede servir?</button>
  </>;
}

export function EmotionGuideSheet({mode,emotion,checks,assistant,situations,close}:{
  mode:Mode; emotion?:string; checks:EmotionCheckIn[]; assistant?:Assistant; situations:string[]; close:()=>void;
}) {
  const [choice,choose]=useState(emotion ?? '');
  const [note,setNote]=useState('');
  const {run,stop,loading,error,result,setResult}=useJournalAnalysis<ReturnType<typeof guidanceResult>>();
  const learn=mode==='learn';
  const title=learn?'Entender esta emoción':'¿Qué me puede servir?';
  const guide=findEmotionGuide(choice) ?? emotionScience(choice);
  const data=guidancePayload(choice,note.trim()?[note]:situations,checks);
  const preview=guidancePreview(data);
  const answer=result ?? guidanceResult(data);
  const tools=learn?guide.evidenceTools:answer.tools;
  function send() {
    if (!assistant) return;
    void run(async signal=>{
      const response=await assistant.runChat({systemPrompt:guidancePrompt,temperature:0,signal,
        messages:[{role:'user',content:preview}]});
      return guidanceResult(data,response.content);
    });
  }
  return <Modal elevated open label={title} size="lg" onClose={close}>
    <div className="space-y-4 text-sm leading-relaxed text-[var(--ink-soft)]">
      <header data-sheet-grip className="flex items-center gap-3">
        {choice && <EmotionVisual emotion={choice} size={72}/>}
        <div className="min-w-0 flex-1">
          <p className="text-xs">{title}</p>
          <h2 className="text-xl font-semibold tracking-tight text-[var(--ink)]">{choice || 'Elige una emoción'}</h2>
        </div>
        <IconButton variant="close" aria-label="Cerrar guía" onClick={close}><X size={17}/></IconButton>
      </header>
      {!choice ? <div className="grid grid-cols-2 gap-1">
        {EMOTION_GUIDE.map(item=><button key={item.id} className={link} onClick={()=>choose(item.label)}>
          <EmotionVisual emotion={item.label} size={28}/>{item.label}
        </button>)}
      </div> : <>
        {learn ? <div className="space-y-3">
          <div className="text-[var(--ink)]">{guide.whatItSignals}</div>
          <div><h3 className={heading}>Cómo se puede sentir</h3><p>{guide.bodySignals.join(', ').replace(/^./,ch=>ch.toUpperCase())}{guide.bodySignals.at(-1)?.endsWith('?')?'':'.'}</p></div>
          <details>
            <summary className="cursor-pointer rounded-lg py-1 text-[var(--accent)]">Cómo distinguirla</summary>
            <p>{guide.howToDistinguish}</p>
            <p className="mt-2">{guide.typicalUrge.startsWith('¿') ? guide.typicalUrge : 'Puede darte por '+guide.typicalUrge.toLocaleLowerCase('es')}</p>
          </details>
        </div> : <>
          {!result && <label className="block">¿Qué pasó? (opcional)
            <textarea className="mt-1 block min-h-16 w-full rounded-xl bg-[var(--bg-inset)] p-2 text-base text-[var(--ink)]"
              value={note} disabled={loading} maxLength={600} placeholder="En tus palabras…" onChange={e=>setNote(e.target.value)}/>
          </label>}
          {answer.situation && (result || !note.trim()) && <p>«{answer.situation}»</p>}
          {answer.past && <div><h3 className={heading}>Ya te sirvió</h3><p>{answer.past}</p></div>}
        </>}
        <section className="space-y-3 border-t border-[var(--line)] pt-3">
          <h3 className={heading}>Qué puedes probar</h3>
          {tools.map(t=><div key={t.title}>
            <p><strong className={heading}>{t.title}.</strong> {t.howToDoIt}</p>
          </div>)}
          {learn && <details>
            <summary className={link}>Base científica</summary>
            {tools.map(tool=>{
              const source=SCIENCE_REFERENCES[tool.refId];
              return <p key={tool.title} className="mb-3 text-xs leading-relaxed [overflow-wrap:anywhere]">
                <strong>{tool.title}</strong><br/>{source.journal}, {source.year}<br/>{source.id}
              </p>;
            })}
          </details>}
        </section>
        {!learn && assistant && !result && <div className="space-y-2 border-t border-[var(--line)] pt-3">
          <details>
            <summary className={link}>Elegir con IA</summary>
            <p>{assistant.demo?'Es una prueba. No se envía nada.':'Si aceptas, tu IA y las de respaldo recibirán esto.'}</p>
            <pre className="my-2 max-h-44 overflow-auto whitespace-pre-wrap font-sans text-sm [overflow-wrap:anywhere]">{preview}</pre>
            {error && <p role="alert">{error}</p>}
            <Button variant="primary" onClick={loading?stop:send}>{loading?'Detener':assistant.demo?'Probar':'Enviar y elegir'}</Button>
          </details>
        </div>}
        {result && <Button variant="quiet" onClick={()=>setResult(null)}>Volver</Button>}
        <p className="text-xs">Si estás en crisis, busca ayuda profesional.</p>
      </>}
    </div>
  </Modal>;
}
