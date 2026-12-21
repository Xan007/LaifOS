import { useEffect, useRef, useState } from 'react';
import { GENERIC_LIMITS } from '../../journal/journal';
import { type ChatSession } from './useChat';

type Panel = 'attach' | 'history' | 'options' | 'review' | 'delete' | 'rename' | 'studio';
export function useChatPanel(chat: ChatSession) {
  const { active: t, pending, patch } = chat;
  const [panel, setPanel] = useState<Panel | null>(null);
  const [query, setQuery] = useState('');
  const [name, setName] = useState('');
  const [feedback, setFeedback] = useState('');
  const [retry, setRetry] = useState(false);
  const [include, setInclude] = useState(true);
  const input = useRef<HTMLTextAreaElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);
  const last = t.turns.at(-1);
  const ctx = t.context;
  const busy = pending?.thread === t.id;
  const references = ctx
    ? [
        ctx.title + '\n' + ctx.date + '\n' + ctx.excerpt,
        ...(ctx.emotions.length ? ['Emociones: ' + ctx.emotions.join(', ')] : []),
        ...(ctx.aiSummary ? [ctx.aiSummary] : []),
        ...ctx.questions,
        ...(ctx.includedLimits ? [...GENERIC_LIMITS] : []),
      ]
    : [];
  const reviewRefs = retry && last ? last.references : references;
  const titles = {
    attach: 'Añadir una entrada',
    history: 'Conversaciones',
    options: 'Opciones del chat',
    review: 'Revisar contexto',
    delete: '¿Eliminar esta conversación?',
    rename: 'Cambiar nombre',
    studio: 'Estudio de entidades',
  };
  function close() {
    setRetry(false);
    setPanel(null);
    setQuery('');
  }
  function send() {
    if (pending || !t.draft.trim()) return;
    if (ctx) {
      setInclude(true);
      setPanel('review');
      return;
    }
    pinned.current = true;
    chat.respond(t.draft, []);
  }
  useEffect(() => {
    pinned.current = true;
    setFeedback('');
  }, [t.id]);
  useEffect(() => {
    if (log.current && pinned.current) log.current.scrollTop = last ? log.current.scrollHeight : 0;
  }, [t.id, last?.id, last?.reply]);
  useEffect(() => {
    if (!feedback) return;
    const timer = setTimeout(() => setFeedback(''), 2000);
    return () => clearTimeout(timer);
  }, [feedback]);
  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setFeedback('Copiado');
    } catch {
      setFeedback('Selecciona el texto para copiarlo');
    }
  }
  return {
    copy,
    panel,
    setPanel,
    query,
    setQuery,
    name,
    setName,
    feedback,
    retry,
    setRetry,
    include,
    setInclude,
    input,
    log,
    pinned,
    last,
    ctx,
    busy,
    references,
    reviewRefs,
    titles,
    close,
    send,
    t,
    pending,
    patch,
  };
}
