import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import {
  ArrowUp,
  Check,
  History,
  MessageCirclePlus,
  MoreHorizontal,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { hover } from '../../lib/motion';
import { Button, IconButton, SearchInput } from '../../components/ui/Controls';
import { useWorkspaceHeader } from '../../components/layout/WorkspaceHeaderContext';
import { ModalClose, ModalTitle, PanelModal } from '../../components/ui/Modal';
import { useViewportState } from '../shell/hooks/useKeyboardVisible';
import type { useVaultChat } from '../vault/hooks/useVaultChat';
import { ChatComposer } from './ChatComposer';
import { TurnReview } from './TurnReview';
import { TurnMessages } from './TurnMessages';
import { prompts } from './mocks/conversations';
import './chat.css';

type ChatState = ReturnType<typeof useVaultChat>;
type PanelKind = 'history' | 'options' | null;

export function VaultChatView({
  chat,
  onOpenSettings,
  onOpenJournalEntry,
  compact = false,
  headerActions,
}: {
  chat: ChatState;
  onOpenSettings: () => void;
  onOpenJournalEntry: (entryId: string) => void;
  compact?: boolean;
  headerActions?: ReactNode;
}) {
  const { draft, setDraft } = chat;
  const [panel, setPanel] = useState<PanelKind>(null);
  const [query, setQuery] = useState('');
  const [feedback, setFeedback] = useState('');
  const input = useRef<HTMLTextAreaElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);
  const feedbackTimer = useRef<number>(undefined);
  const activeThread = chat.threads.find((t) => t.id === chat.activeThreadId);
  const activeMessages = chat.messages.filter((m) => m.threadId === chat.activeThreadId);
  const { logs, prompt, notice } = chat.agent;
  const statusText = feedback || notice || '';
  const viewport = useViewportState();

  useWorkspaceHeader(!compact ? { breadcrumbs: [{ id: 'chat', label: activeThread?.title || 'Chat' }] } : null);

  useEffect(() => {
    const el = log.current;
    if (el && (prompt || pinned.current)) el.scrollTop = el.scrollHeight;
  }, [activeMessages.length, prompt, logs, chat.generating, viewport.height]);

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

  return (
    <div
      className="chat"
      data-keyboard={viewport.keyboardOpen ? 'open' : undefined}
      style={
        !compact && viewport.height > 0
          ? ({ '--chat-vv-h': `${Math.round(viewport.height)}px` } as React.CSSProperties)
          : undefined
      }
    >
      <header className="chat-header">
        <IconButton aria-label="Conversaciones" title="Conversaciones" onClick={() => setPanel('history')}>
          <History />
        </IconButton>
        <div className="min-w-0 flex-1 px-1">
          <h1 className={`${compact ? 'text-[15px] font-semibold tracking-[-0.02em]' : 'workspace-title'} truncate`}>
            {activeThread?.title || (compact ? 'Asistente' : 'Chat')}
          </h1>
          <p className="truncate text-[11px] leading-tight text-[var(--ink-soft)]">
            {chat.lastModelInfo || 'Cifrado local'}
          </p>
        </div>
        <IconButton
          aria-label="Nuevo chat"
          title="Nuevo chat"
          disabled={chat.generating}
          onClick={() => {
            void chat.createThread('Nueva conversación');
            input.current?.focus();
          }}
        >
          <MessageCirclePlus />
        </IconButton>
        <IconButton
          aria-label="Opciones del chat"
          title="Opciones del chat"
          onClick={() => setPanel('options')}
        >
          <MoreHorizontal />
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
              ¿Qué tienes en mente?
            </h2>
            <div className="mt-4 flex flex-col items-start">
              {prompts.map((item) => (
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
        <TurnReview chat={chat} />
        {chat.error && (
          <p
            role="alert"
            className="mt-2 text-xs text-[var(--ink)] underline decoration-[var(--accent)] underline-offset-4"
          >
            {chat.error}
          </p>
        )}
      </div>
      <div role="status" className="chat-status">
        {statusText}
      </div>
      <ChatComposer
        inputRef={input}
        value={draft}
        onChange={setDraft}
        onSubmit={(e) => void handleSubmit(e)}
        generating={chat.generating}
        onStop={chat.stopGenerating}
      />
      <PanelModal
        open={panel !== null}
        onClose={closePanel}
        backdrop="fixed inset-0 z-[130] bg-black/45"
        className="chat-panel"
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[var(--line)] sm:hidden" />
        <div className="mb-3 flex items-center justify-between">
          <ModalTitle className="text-lg font-semibold">
            {panel === 'history' ? 'Conversaciones' : 'Opciones del chat'}
          </ModalTitle>
          <ModalClose aria-label="Cerrar">
            <X />
          </ModalClose>
        </div>
        {panel === 'history' && (
          <>
            <label className="mb-2 flex items-center gap-2 rounded-xl bg-[var(--bg-inset)] px-3">
              <Search />
              <SearchInput
                autoFocus
                value={query}
                onValueChange={setQuery}
                placeholder="Buscar conversaciones"
              />
            </label>
            {filteredThreads.map((item) => (
              <div key={item.id} className="flex items-center gap-1">
                <Button
                  className="row flex-1"
                  disabled={chat.generating}
                  onClick={() => {
                    chat.setActiveThreadId(item.id);
                    closePanel();
                  }}
                >
                  <span className="truncate">{item.title}</span>
                  {item.id === chat.activeThreadId && <Check />}
                </Button>
                <IconButton
                  aria-label="Eliminar conversación"
                  disabled={chat.generating}
                  onClick={() => void chat.deleteThread(item.id)}
                >
                  <Trash2 />
                </IconButton>
              </div>
            ))}
            {filteredThreads.length === 0 && (
              <p className="py-3 text-sm text-[var(--ink-soft)]">No hay coincidencias.</p>
            )}
          </>
        )}
        {panel === 'options' && (
          <>
            <Button
              className="row"
              onClick={() => {
                closePanel();
                onOpenSettings();
              }}
            >
              Configurar modelos de IA
            </Button>
            {activeThread && (
              <Button
                className="row"
                disabled={chat.generating}
                onClick={() => {
                  void chat.deleteThread(activeThread.id);
                  closePanel();
                }}
              >
                Eliminar conversación
                <Trash2 />
              </Button>
            )}
          </>
        )}
      </PanelModal>
    </div>
  );
}
