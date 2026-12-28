import { GuideLinks, EmotionGuideSheet } from './EmotionGuideSheet';
import { ContextHistory, useContextTags } from '../hooks/useContextTags';
import { useContext, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { Activity, ChevronRight, HeartHandshake, MessageSquareText, Undo2, Wind, X } from 'lucide-react';
import {
  evidenceFields, verifiedExcerpts, emotionContext, suggestEmotionDetails,
  type EmotionCheckIn, type EmotionField, type EmotionSuggestions,
} from '@laifos/core';
import { Button, IconButton } from '../../../components/ui/Controls';
import { Modal } from '../../../components/ui/Modal';
import { timing } from '../../../lib/motion';
import { useJournalAnalysis } from '../hooks/useJournalAnalysis';
import type { EntryCanvasProps, JournalEntry } from '../types';
import { EmotionVisual } from './EmotionVisual';
import { headings } from '../map/episodes';
import { EmotionDetailRow } from './EmotionDetailRow';

const fields = [
  { id: 'triggerTags', title: 'Qué disparó esto', icon: Wind, note: 'triggerNote', noteLabel: 'Nota del detonante' },
  { id: 'signals', title: 'Cómo reaccioné', icon: Activity, note: 'note', noteLabel: 'Nota de cómo me sentí' },
  { id: 'helpedBy', title: 'Qué me ayudó', icon: HeartHandshake, note: 'helpedNote', noteLabel: 'Nota de qué me ayudó' },
] as const;

interface Props {
  label: string;
  unsure: boolean;
  initial?: EmotionCheckIn;
  entry: JournalEntry;
  assistant?: EntryCanvasProps['detailAssistant'];
  customTriggerTags: readonly string[];
  onDismiss: () => void;
  onRemove: () => void;
  onSave: (check: EmotionCheckIn) => void;
}

export function EmotionDetails({
  label, unsure, initial, entry, assistant, customTriggerTags, onDismiss, onRemove, onSave,
}: Props) {
  const [draft, setDraft] = useState<EmotionCheckIn>(() => initial ?? {
    emotion: label, signals: [], confirmedAt: new Date().toISOString(),
  });
  const [guide,setGuide]=useState<'learn'|'help'>();
  const history=useContext(ContextHistory);
  const vocabulary = useContextTags(customTriggerTags);
  const [noteEdited, setNoteEdited] = useState(false);
  const [expanded, setExpanded] = useState<EmotionField | null>(initial ? null : "triggerTags");
  const [review, setReview] = useState(false);
  const [preview, setPreview] = useState(false);
  const [touched, setTouched] = useState<Partial<Record<EmotionField, boolean>>>({});
  const { run, result, setResult, loading, stop, error, setError } = useJournalAnalysis<EmotionSuggestions>();
  const context = useMemo(() => emotionContext(label, {
    ...entry.contentDoc, html: entry.contentHtml,
  }), [entry.contentDoc, entry.contentHtml, label]);

  const evidence = verifiedExcerpts(context.body, draft.evidence);
  const empty = fields.filter(({ id, note }) => !draft[id]?.length && !draft[note]?.trim() && !touched[id]);
  const pending = fields.filter(({ id }) => result?.[id] && !touched[id]);
  const canSuggest = Boolean(assistant && context.body && empty.length);
  const suggested = (field: EmotionField) => pending.some(({ id }) => id === field) ? result?.[field] : undefined;
  const tags = (field: EmotionField) => {
    const suggestion = suggested(field);
    const manual = draft[field] ?? [];
    return suggestion ? [suggestion.label, ...manual] : manual;
  };

  function dismiss() {
    stop();
    onDismiss();
  }

  function finish() {
    if (!unsure && (pending.length || noteEdited || Object.keys(touched).length)) {
      const next = { ...draft };
      for (const { id, note } of fields) {
        const values = tags(id);
        if (id === 'signals') next.signals = values;
        else next[id] = values.length ? values : undefined;
        next[note] = draft[note]?.trim() || undefined;
      }
      onSave(next);
    } else dismiss();
  }

  function analyze() {
    if (!assistant) return;
    const { runChat } = assistant;
    void run(async (signal) => {
      const suggestions = await suggestEmotionDetails(context, runChat, signal);
      const applicable: EmotionSuggestions = {};
      for (const { id } of empty) {
        if (suggestions[id]) applicable[id] = suggestions[id];
      }
      return applicable;
    });
  }

  if (guide) return <EmotionGuideSheet emotion={label} mode={guide} assistant={assistant} close={()=>setGuide(undefined)}
    checks={history.flatMap(e=>e.id===entry.id ? [] : e.emotionCheckIns ?? [])}
    situations={[draft.triggerNote, ...tags('triggerTags'), context.body.slice(0,400)].filter((s):s is string=>!!s)}/>;
  const reviewing = review && result === null;
  return (
    <Modal open onClose={dismiss} label={'Detalles de ' + label} size="md">
      <div className="space-y-3">
        <div data-sheet-grip className="flex items-center gap-3">
          <EmotionVisual emotion={label} size={68} />
          <h3 className="min-w-0 flex-1 text-lg font-semibold tracking-[-0.02em] text-[var(--ink)] [overflow-wrap:anywhere]">
            {label}
          </h3>
          <IconButton variant="close" aria-label="Cerrar sin guardar" onClick={dismiss}><X className="size-4" /></IconButton>
        </div>
        {!reviewing && !unsure && <div className="flex flex-wrap items-center gap-x-4"><GuideLinks open={setGuide}/></div>}
        {reviewing ? (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={timing.quick}
            className="space-y-4 border-t border-[var(--line)] pt-4">
            <p className="text-sm leading-relaxed text-[var(--ink)]">
              {assistant?.demo ? 'Simulación local. No se envía nada.' :
                'Tu IA verá esta emoción y lo que escribiste, sin las partes privadas.'}
            </p>
            <Button aria-expanded={preview} onClick={() => setPreview(!preview)}
              className="flex min-h-10 w-full cursor-pointer items-center gap-1 rounded-lg text-left text-[13px] font-medium text-[var(--accent)]">
              <ChevronRight className={`size-4 motion-safe:transition-transform ${preview ? 'rotate-90' : ''}`} />
              Ver texto que se enviará
            </Button>
            {preview && <pre className="max-h-[30svh] overflow-y-auto whitespace-pre-wrap font-sans text-xs leading-relaxed text-[var(--ink-soft)] [overflow-wrap:anywhere]">{context.preview}</pre>}
            {error && <p role="alert" className="text-xs text-[var(--ink-soft)]">{error}</p>}
            <div className="flex items-center justify-between">
              {loading ? <>
                <span role="status" className="text-sm text-[var(--ink-soft)]">Buscando pistas…</span>
                <Button variant="quiet" onClick={stop}>Detener</Button>
              </> : <>
                <Button variant="quiet" onClick={() => { setReview(false); setError(null); }}>Volver</Button>
                <Button variant="primary" onClick={analyze}>{assistant?.demo ? 'Probar' : 'Enviar y completar'}</Button>
              </>}
            </div>
          </motion.div>
        ) : (
          <>
            {!unsure && (
              <>
                {result ? (
                  <div className="flex items-center justify-between gap-2 text-xs text-[var(--ink-soft)]">
                    <span role="status">{pending.length ? 'Sugerencias de la IA' :
                      Object.keys(result).length ? 'Cambios listos para revisar.' : 'No encontré más pistas en el texto.'}</span>
                    <Button variant="quiet" className="inline-flex shrink-0 items-center gap-1" onClick={() => {
                      setReview(false); setResult(null); setPreview(false);
                    }}>
                      <Undo2 className="size-3.5" /> {pending.length ? 'Descartar' : 'Entendido'}
                    </Button>
                  </div>
                ) : canSuggest && (
                  <Button onClick={() => { setExpanded(null); setReview(true); }}
                    className="flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-xl bg-[var(--bg-inset)] px-3 text-[13px] font-medium text-[var(--accent)] hover:text-[var(--ink)]">
                    <MessageSquareText className="size-4" />
                    Completar con IA
                    <ChevronRight className="ml-auto size-4" />
                  </Button>
                )}
                {Object.keys(evidence).length > 0 && (
                  <details className="text-xs text-[var(--ink-soft)]">
                    <summary className="cursor-pointer py-3 text-[var(--accent)]">Frases que encontró la IA</summary>
                    <div className="max-h-[30svh] overflow-y-auto">
                    {evidenceFields.map((field) => evidence[field] && (
                      <div key={field} className="flex items-start gap-2 py-2">
                        <p className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                          <span className="block font-medium text-[var(--ink)]">{headings[field]}</span>
                          «{evidence[field]}»
                        </p>
                        <IconButton aria-label={'Quitar cita de ' + headings[field]} variant="close" onClick={() => {
                          const next = { ...evidence };
                          delete next[field];
                          setDraft({ ...draft, evidence: Object.keys(next).length ? next : undefined });
                          setNoteEdited(true);
                        }}><X className="size-4" /></IconButton>
                      </div>
                    ))}
                    </div>
                  </details>
                )}
                {vocabulary.error && <p role="alert">No se pudo ocultar la sugerencia.</p>}
                <div className="divide-y divide-[var(--line)] border-y border-[var(--line)]">
                  {fields.map(({ id, title, note, noteLabel, icon }) => (
                    <EmotionDetailRow key={id} title={title} icon={icon} open={expanded === id}
                      onToggle={() => setExpanded(expanded === id ? null : id)}
                      options={context.choices[id]} frequent={vocabulary.frequent(id)} onHide={tag=>vocabulary.hide(id,tag)}
                      limit={id==='signals' ? 120 : 60}
                      value={tags(id)} quote={suggested(id)?.quote}
                      note={draft[note] ?? ''} noteLabel={noteLabel}
                      onChange={(next) => {
                        if (id==='helpedBy' && next.includes('Todavía no pasa') && next.length>1) {
                          next = next.at(-1)==='Todavía no pasa' ? ['Todavía no pasa'] : next.filter(tag=>tag!=='Todavía no pasa');
                        }
                        const proposal = suggested(id)?.label;
                        const remaining = { ...evidence };
                        delete remaining[id];
                        setDraft({ ...draft, evidence: Object.keys(remaining).length ? remaining : undefined,
                          [id]: next.filter((tag) => tag !== proposal) });
                        if (!proposal || !next.includes(proposal)) setTouched({ ...touched, [id]: true });
                      }}
                      onNote={(value) => {
                        setDraft({ ...draft, [note]: value });
                        setNoteEdited(true);
                      }} />
                  ))}
                </div>
              </>
            )}
            <div className="flex items-center justify-between gap-2">
              <Button variant="quiet" onClick={onRemove}>Quitar emoción</Button>
              <Button variant="primary" onClick={finish}>{pending.length ? 'Guardar en el Mapa' : 'Listo'}</Button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
