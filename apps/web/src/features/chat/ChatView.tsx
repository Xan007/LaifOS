import { useState } from 'react';
import { EmotionGuideSheet } from '../journal/emotions/EmotionGuideSheet';
import { demoAnalysis } from '../journal/mocks/demoAnalysis';
import { hover } from '../../lib/motion';
import { IconButton, Button } from '../../components/ui/Controls';
import { useWorkspaceHeader } from '../../components/layout/WorkspaceHeaderContext';
import {
  ArrowUp,
  BookOpen,
  ChevronDown,
  Copy,
  History,
  MessageCirclePlus,
  MoreHorizontal,
  Pencil,
  RotateCcw,
  Square,
  X,
} from 'lucide-react';
import { GENERIC_LIMITS, INITIAL_ENTRIES, type JournalEntry } from '../journal/journal';
import { type ChatSession } from './hooks/useChat';
import './chat.css';
import { useChatPanel } from './hooks/useChatPanel';
import { prompts } from './mocks/conversations';
import { ChatPanel } from './ChatPanel';

export function ChatView({
  chat,
  onJournal,
  entries = INITIAL_ENTRIES,
}: {
  chat: ChatSession;
  entries?: JournalEntry[];
  onJournal: (id: string) => void;
}) {
  const [help,showHelp]=useState(false);
  const state = useChatPanel(chat);
  const {
    copy,
    setPanel,
    feedback,
    setRetry,
    setInclude,
    input,
    log,
    pinned,
    last,
    ctx,
    busy,
    references,
    send,
    t,
    pending,
    patch,
  } = state;

  useWorkspaceHeader({
    breadcrumbs: [{ id: 'chat', label: t.title || 'Chat' }],
  });

  return (
    <div className="chat">
      <header className="flex min-h-11 items-center gap-2 border-b border-[var(--line)] pb-4">
        <IconButton aria-label="Conversaciones" title="Conversaciones" onClick={() => setPanel('history')}>
          <History />
        </IconButton>
        <div className="flex-1 min-w-0 px-1">
          <h1 className="workspace-title truncate">{t.title || 'Chat'}</h1>
          <p className="text-xs text-[var(--ink-soft)]">Simulación local</p>
        </div>
        <IconButton
          aria-label="Nuevo chat"
          title="Nuevo chat"
          onClick={() => {
            chat.start();
            input.current?.focus();
          }}
        >
          <MessageCirclePlus />
        </IconButton>
        <IconButton aria-label="Opciones del chat" onClick={() => setPanel('options')}>
          <MoreHorizontal />
        </IconButton>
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
        <button className="min-h-10 cursor-pointer self-start rounded-lg text-sm text-[var(--accent)]" onClick={()=>showHelp(true)}>
          ¿Qué me puede servir?
        </button>
        {help && <EmotionGuideSheet mode="help" close={()=>showHelp(false)} assistant={{runChat:demoAnalysis,demo:true}}
          situations={[]} checks={entries.flatMap(e=>e.emotionCheckIns ?? [])}/>}
        {ctx && (
          <section className="mb-6 space-y-3">
            <Button className="text-[var(--accent)]" onClick={() => onJournal(ctx.entryId)}>
              <BookOpen />
              Volver al Diario
            </Button>
            <p>{ctx.aiSummary || ctx.title}</p>
            {ctx.questions.map((q) => (
              <Button
                className="text-left text-[var(--ink-soft)]"
                key={q}
                whileHover={hover.list}
                onClick={() => {
                  patch({ draft: t.draft + (t.draft ? '\n' : '') + q + ' ' });
                  input.current?.focus();
                }}
              >
                {q}
              </Button>
            ))}
            <details>
              <summary>Ver contexto del Diario</summary>
              <p>{references.slice(0, ctx.emotions.length ? 2 : 1).join('\n')}</p>
              {ctx.includedLimits && <p>{GENERIC_LIMITS.join('\n')}</p>}
            </details>
          </section>
        )}
        {!last && !ctx && (
          <section className="my-auto py-6">
            <h2 className="text-[26px] font-semibold tracking-tight sm:text-3xl">¿Qué tienes en mente?</h2>
            <div className="mt-5 flex flex-col items-start">
              {prompts.map((prompt) => (
                <Button
                  key={prompt}
                  whileHover={hover.list}
                  className="text-[var(--ink-soft)]"
                  onClick={() => {
                    patch({ draft: t.draft + (t.draft ? '\n' : '') + prompt + ' ' });
                    input.current?.focus();
                  }}
                >
                  {prompt}
                  <ArrowUp className="hover-send rotate-45" />
                </Button>
              ))}
            </div>
          </section>
        )}
        {t.turns.map((turn) => (
          <article key={turn.id} className="mb-5">
            <p className="ml-auto w-fit max-w-[88%] rounded-[20px] rounded-br-md bg-[var(--bg-inset)] px-4 py-2.5">
              {turn.prompt}
            </p>
            <div className="flex justify-end">
              <IconButton
                title="Editar como mensaje nuevo"
                aria-label="Editar como mensaje nuevo"
                onClick={() => {
                  patch({ draft: turn.prompt + (t.draft ? '\n' + t.draft : '') });
                  input.current?.focus();
                }}
              >
                <Pencil />
              </IconButton>
            </div>
            <p>{turn.reply || (!turn.stopped ? 'Escribiendo…' : '')}</p>
            {turn.stopped && <small>Respuesta detenida</small>}
            {!!turn.references.length && (
              <details>
                <summary>Referencias consultadas</summary>
                {turn.references.map((ref, i) => (
                  <p key={i}>{ref}</p>
                ))}
              </details>
            )}
            <div className="flex gap-2">
              {turn.reply && (
                <IconButton
                  title="Copiar respuesta"
                  aria-label="Copiar respuesta"
                  onClick={() => copy(turn.reply)}
                >
                  <Copy />
                </IconButton>
              )}
              {turn === last && !pending && (
                <IconButton
                  title="Regenerar respuesta"
                  aria-label="Regenerar respuesta"
                  onClick={() => {
                    pinned.current = true;
                    if (turn.references.length) {
                      setRetry(true);
                      setInclude(true);
                      setPanel('review');
                    } else chat.respond(turn.prompt, [], true);
                  }}
                >
                  <RotateCcw />
                </IconButton>
              )}
            </div>
          </article>
        ))}
      </div>
      <div role="status" className="chat-status">
        {feedback || (pending && !busy ? 'Hay una respuesta en curso en otro chat.' : '')}
      </div>
      <form
        className="chat-composer chat-composer--stacked"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        {ctx && (
          <div className="flex min-w-0 items-center justify-between text-sm text-[var(--accent)]">
            <span className="truncate pl-2">{ctx.title}</span>
            <IconButton
              type="button"
              aria-label="Desvincular entrada"
              onClick={() => patch({ context: undefined })}
            >
              <X />
            </IconButton>
          </div>
        )}
        <textarea
          ref={input}
          rows={1}
          enterKeyHint="send"
          aria-label="Mensaje"
          value={t.draft}
          placeholder="Escribe un mensaje…"
          onChange={(e) => patch({ draft: e.target.value })}
          onKeyDown={(e) => {
            if (
              e.key === 'Enter' &&
              !e.shiftKey &&
              !e.nativeEvent.isComposing &&
              matchMedia('(pointer:fine)').matches
            ) {
              e.preventDefault();
              send();
            }
          }}
        />
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <IconButton
              type="button"
              title="Añadir una entrada"
              aria-label="Añadir una entrada"
              onClick={() => setPanel('attach')}
            >
              <BookOpen />
            </IconButton>
            <Button type="button" onClick={() => setPanel('options')}>
              {t.style}
              <ChevronDown />
            </Button>
          </div>
          {busy ? (
            <button
              className="chat-send"
              type="button"
              aria-label="Detener respuesta"
              onClick={chat.stop}
            >
              <Square size={12} fill="currentColor" />
            </button>
          ) : (
            <button
              type="submit"
              className="chat-send"
              aria-label="Enviar"
              disabled={!!pending || !t.draft.trim()}
            >
              <ArrowUp size={18} strokeWidth={2.25} />
            </button>
          )}
        </div>
      </form>
      <ChatPanel {...{ state, chat, entries }} />
    </div>
  );
}
