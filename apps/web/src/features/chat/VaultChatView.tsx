import { ProviderInfo } from '../../components/ui/ProviderInfo';
import { ChatEmotionHelp } from './ChatEmotionHelp';
import { ThreadSheet, type ThreadAction } from './ThreadSheet';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import {
  ArrowUp,
  Check,
  History,
  Plus,
  ArrowLeft,
  Search,
  Trash2, Pencil,
  ArrowUpRight,
} from 'lucide-react';
import { isLegacySeed } from '../vault/hooks/vaultChatHelpers';
import { hover } from '../../lib/motion';
import { Button, IconButton } from '../../components/ui/Controls';
import { useWorkspaceHeader } from '../../components/layout/WorkspaceHeaderContext';
import { motion } from 'motion/react';
import { useBackHandler } from '../../lib/navigation-history';
import { useViewportState } from '../shell/hooks/useKeyboardVisible';
import type { useVaultChat } from '../vault/hooks/useVaultChat';
import { ChatComposer } from './ChatComposer';
import { TurnReview } from './TurnReview';
import { TurnMessages } from './TurnMessages';
import { prompts } from './mocks/conversations';
import './chat.css';

type ChatState = ReturnType<typeof useVaultChat>;
const suggestions: Record<string,string> = {
  journal: 'Ayúdame a poner en palabras lo de hoy', pending: '¿Qué pendiente puedo resolver primero?',
  training: 'Organiza mi próximo entreno', shopping: 'Ordena mi lista de compras',
  plans: 'Divide mi plan en pasos pequeños', trees: 'Quiero ajustar un hábito',
};

export function VaultChatView({
  chat, journalEntries,
  onOpenSettings,
  onOpenJournalEntry,
  compact = false,
  headerActions, wide = false, section = 'today',
}: {
  chat: ChatState;
  journalEntries?: readonly import('@laifos/core').JournalEntry[];
  onOpenSettings: () => void;
  onOpenJournalEntry: (entryId: string) => void;
  compact?: boolean;
  wide?: boolean; section?: string;
  headerActions?: ReactNode;
}) {
  const { draft, setDraft } = chat;
  const [panel, setPanel] = useState<'history' | null>(null);
  const [action, setAction] = useState<ThreadAction>();
  const [query, setQuery] = useState('');
  const [feedback, setFeedback] = useState('');
  const input = useRef<HTMLTextAreaElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);
  const feedbackTimer = useRef<number>(undefined);
  const activeThread = chat.threads.find((t) => t.id === chat.activeThreadId);
  const activeMessages = chat.messages.filter((m) => m.threadId === chat.activeThreadId && !isLegacySeed(m));
  if (activeThread?.reading) activeMessages.unshift({
    role:'assistant', id:'reading', threadId:activeThread.id, content:activeThread.reading, createdAt:activeThread.createdAt,
  });
  const { logs, prompt, notice } = chat.agent;
  const statusText = feedback || notice;
  const viewport = useViewportState();

  useWorkspaceHeader(!compact && !wide ? { breadcrumbs: [{ id: 'chat', label: activeThread?.title || 'Chat' }] } : null);

  useEffect(() => {
    const el = log.current;
    if (el && pinned.current) el.scrollTop = el.scrollHeight;
  }, [activeMessages.at(-1)?.content, activeMessages.length, prompt, logs, chat.generating, viewport.height]);

  useEffect(() => () => window.clearTimeout(feedbackTimer.current), []);

  const flash = (text: string) => {
    setFeedback(text);
    window.clearTimeout(feedbackTimer.current);
    feedbackTimer.current = window.setTimeout(() => setFeedback(''), 1800);
  };
  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      flash('Copiado');
    } catch {
      flash('No se pudo copiar');
    }
  };
  const handleSubmit = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!draft.trim() || chat.generating) return;
    pinned.current = true;
    const text = draft;
    setDraft('');
    await chat.sendMessage(text);
  };
  const closePanel = () => {
    setPanel(null);
    setQuery('');
  };
  const filteredThreads = chat.threads.filter((item) =>
    item.title.toLowerCase().includes(query.trim().toLowerCase()),
  );

  useBackHandler(!!panel && !wide, closePanel, 'conversation-history');
  useEffect(() => {
    if (!panel || wide) return;
    const back = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.querySelector('[role="dialog"]')) { e.preventDefault(); closePanel(); }
    };
    document.addEventListener('keydown', back);
    return () => document.removeEventListener('keydown', back);
  }, [panel, wide]);
  useEffect(() => {
    pinned.current = true;
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
    if (matchMedia('(pointer:fine)').matches) input.current?.focus();
  }, [chat.activeThreadId, panel, wide]);
  const history = <motion.section data-history initial={{x:-16,opacity:0}} animate={{x:0,opacity:1}}
    className={'flex min-h-0 flex-col text-sm ' + (wide ? 'w-64 shrink-0 border-r border-[var(--line)] pr-4' : 'w-full')}>
    <div className="flex h-[52px] shrink-0 items-center gap-3 font-semibold">
      {!wide && <IconButton aria-label="Volver" onClick={closePanel}><ArrowLeft/></IconButton>}Conversaciones
    </div>
    <label className="mb-3 flex items-center gap-2 rounded-xl bg-[var(--bg-inset)] px-3 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-[var(--focus-ring)]">
      <Search size={16}/><input autoFocus={!wide} className="h-11 min-w-0 flex-1 rounded-lg text-base focus-visible:outline-none focus-visible:ring-0" placeholder="Buscar conversaciones"
        value={query} onChange={e=>setQuery(e.target.value)}/>
    </label>
    <div className="flex-1 overflow-y-auto">
      {filteredThreads.map(item => <div key={item.id} className="flex items-center gap-1">
        <button disabled={chat.generating} className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-xl px-2 text-left hover:bg-[var(--bg-inset)]"
          onClick={() => {chat.setActiveThreadId(item.id); closePanel();}}>
          <span className="flex-1 truncate">{item.title}</span>{item.id === chat.activeThreadId && <Check size={15}/>}
        </button>
        <IconButton aria-label="Renombrar conversación" disabled={chat.generating} onClick={()=>setAction({item,remove:false})}><Pencil size={16}/></IconButton>
        <IconButton aria-label="Eliminar conversación" disabled={chat.generating} onClick={() => setAction({item,remove:true})}><Trash2 size={16}/></IconButton>
      </div>)}
      {!filteredThreads.length && <p className="py-3 text-[var(--ink-soft)]">Sin conversaciones</p>}
    </div>
    {chat.error && <p role="alert" className="text-xs">{chat.error}</p>}
    <Button variant="quiet" onClick={onOpenSettings}>Configurar modelos de IA</Button>
    {action && <ThreadSheet action={action} chat={chat} close={()=>setAction(undefined)}/>}
  </motion.section>;
  if (panel && !wide) return history;
  const context = activeThread?.mapContext;
  const linked = activeThread?.sourceEntryId ?? context?.entryId;
  return (
    <div className="flex min-h-0 min-w-0 flex-1">
    {wide && history}
    <div
      className={'chat mx-auto w-full min-w-0 max-w-3xl' + (wide ? ' px-6' : '')}
      data-keyboard={viewport.keyboardOpen ? 'open' : undefined}
      style={
        !compact && viewport.height > 0
          ? ({ '--chat-vv-h': `${Math.round(viewport.height)}px` } as React.CSSProperties)
          : undefined
      }
    >
      <header className="chat-header">
        {!wide && <IconButton aria-label="Conversaciones" title="Conversaciones" onClick={() => setPanel('history')}>
          <History />
        </IconButton>}
        <div className="min-w-0 flex-1 px-1">
          <h1 className={`${compact ? 'text-[15px] font-semibold tracking-[-0.02em]' : 'workspace-title'} truncate`}>
            {activeThread?.title || (compact ? 'Asistente' : 'Chat')}
          </h1>
        </div>
        <IconButton
          aria-label="Nueva conversación"
          title="Nuevo chat"
          disabled={chat.generating}
          onClick={() => {
            void chat.createThread('Nueva conversación');
            input.current?.focus();
          }}
        >
          <Plus /><span className="hidden sm:inline">Nueva</span>
        </IconButton>

        {headerActions}
      </header>
      <div
        ref={log}
        className="chat-log"
        role="region"
        aria-label="Mensajes"
        onScroll={(e) => {
          const el = e.currentTarget;
          pinned.current = el.scrollHeight - el.clientHeight - el.scrollTop < 70;
        }}
      >
        {journalEntries && <ChatEmotionHelp entries={journalEntries} linked={linked}/>}
        {linked && <button className="mb-4 max-w-full self-start bg-[var(--bg-inset)] text-xs" onClick={() => onOpenJournalEntry(linked)}>
          <span className="truncate">{context ? 'Entrada: ' + context.label : 'Entrada vinculada: ' + activeThread?.title}</span><ArrowUpRight/>
        </button>}
        {context && !linked && <p className="mb-3 self-start rounded-full bg-[var(--bg-inset)] px-3 py-2 text-xs [overflow-wrap:anywhere]">Contexto: {context.label}</p>}
        {!chat.hasConfiguredModel && (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] pb-3 text-xs text-[var(--ink-soft)]">
            <span>Aún no tienes un proveedor de IA configurado.</span>
            <Button type="button" variant="quiet" onClick={onOpenSettings}>
              Configurar en Ajustes
            </Button>
          </div>
        )}
        {activeMessages.length === 0 ? (
          <section className="my-auto py-4">
            <h2 className={`${compact ? 'text-[22px]' : 'text-[26px] sm:text-3xl'} font-semibold tracking-tight`}>
              {context ? '¿Por dónde empezamos?' : '¿Qué tienes en mente?'}
            </h2>
            <div className="mt-4 flex flex-col items-start">
              {(activeThread?.questions?.length ? activeThread.questions : [suggestions[section] || prompts[0], ...prompts.slice(1)]).map((item) => (
                <Button
                  key={item}
                  whileHover={hover.list}
                  className="text-left text-[var(--ink-soft)]"
                  onClick={() => {
                    setDraft((prev) => prev + (prev ? '\n' : '') + item + ' ');
                    input.current?.focus();
                  }}
                >
                  {item}
                  <ArrowUp className="hover-send rotate-45" />
                </Button>
              ))}
            </div>
          </section>
        ) : (
          <TurnMessages
            {...{ chat, activeMessages, copyText, onOpenJournalEntry }}
            edit={(value) => {
              setDraft((prev) => value + (prev ? '\n' + prev : ''));
              input.current?.focus();
            }}
          />
        )}
        {activeMessages.length === 1 && activeMessages[0].role === 'assistant' && activeThread?.questions?.map(q =>
          <button key={q} className="mb-2 self-start border border-[var(--line)] text-left" onClick={() => {setDraft(q); input.current?.focus();}}>{q}</button>)}
        <TurnReview chat={chat} />
        {chat.error && (
          <p
            role="alert"
            className="mt-2 text-xs text-[var(--ink)] underline decoration-[var(--accent)] underline-offset-4"
          >
            {chat.error}
            {activeMessages.at(-1)?.role === 'user' && <button onClick={() => void chat.retry()}>Reintentar</button>}
          </p>
        )}
      </div>
      <div role="status" className="chat-status">
        {statusText}
      </div>
      {draft.trim() && chat.destinations && <ProviderInfo route={chat.destinations} />}
      <ChatComposer
        inputRef={input}
        value={draft}
        onChange={setDraft}
        onSubmit={(e) => void handleSubmit(e)}
        generating={chat.generating}
        onStop={chat.stopGenerating}
      />
    </div>
    </div>
  );
}
