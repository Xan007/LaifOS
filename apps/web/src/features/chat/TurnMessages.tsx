import { useState } from 'react';
import { Pencil, Copy } from 'lucide-react';
import { Button, IconButton } from '../../components/ui/Controls';
import { ChatMarkdown } from './ChatMarkdown';
import type { useVaultChat } from '../vault/hooks/useVaultChat';
type Chat = ReturnType<typeof useVaultChat>;

function shortModelName(model: string): string {
  const parts = model.split('/');
  return parts[parts.length - 1] || model;
}

export function TurnMessages({
  chat,
  activeMessages,
  edit,
  copyText,
  onOpenJournalEntry,
}: {
  chat: Chat;
  activeMessages: Chat['messages'];
  edit: (value: string) => void;
  copyText: (value: string) => Promise<void>;
  onOpenJournalEntry: (id: string) => void;
}) {
  const { logs, undo } = chat.agent;
  const [expandedModelId, setExpandedModelId] = useState<string | null>(null);
  return activeMessages.map((msg, index) => (
    <article key={msg.id} className="mb-5">
      {msg.actions?.length && !logs[activeMessages[index - 1]?.id] ? (
        <details className="mb-2 text-xs text-[var(--ink-soft)]">
          <summary className="cursor-pointer">
            {msg.actions.length === 1 ? '1 acción' : `${msg.actions.length} acciones`}
          </summary>
          {msg.actions.map((action, i) => (
            <p key={i}>{action}</p>
          ))}
        </details>
      ) : null}

      {msg.role === 'user' ? (
        <>
          <p className="ml-auto w-fit max-w-[88%] rounded-[20px] rounded-br-md bg-[var(--bg-inset)] px-4 py-2.5">
            {msg.content}
          </p>
          <div className="flex justify-end">
            <IconButton
              title="Editar como mensaje nuevo"
              aria-label="Editar como mensaje nuevo"
              onClick={() => edit(msg.content)}
            >
              <Pencil />
            </IconButton>
          </div>
        </>
      ) : (
        <>
          <ChatMarkdown content={msg.content} />
          {msg.citedRefs && msg.citedRefs.length > 0 && (
            <details>
              <summary>Referencias consultadas</summary>
              <ul className="mt-1 space-y-1 pl-2">
                {msg.citedRefs.map((ref) => (
                  <li key={ref.id}>
                    <button
                      type="button"
                      onClick={() => onOpenJournalEntry(ref.id)}
                      className="cursor-pointer text-[var(--accent)] hover:underline"
                    >
                      {ref.label}
                    </button>
                  </li>
                ))}
              </ul>
            </details>
          )}
          <div className="flex items-center gap-2">
            {msg.content && (
              <IconButton
                title="Copiar respuesta"
                aria-label="Copiar respuesta"
                onClick={() => void copyText(msg.content)}
              >
                <Copy />
              </IconButton>
            )}
            {msg.model && (() => {
              const full = [msg.provider, msg.model].filter(Boolean).join(' / ') + (msg.fallbackUsed ? ' (respaldo)' : '');
              const expanded = expandedModelId === msg.id;
              return (
                <button
                  type="button"
                  title={full}
                  onClick={() => setExpandedModelId(expanded ? null : msg.id)}
                  className="max-w-full cursor-pointer truncate text-[11px] text-[var(--ink-faint)] opacity-70 transition-opacity hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)]"
                >
                  {expanded ? full : shortModelName(msg.model)}
                </button>
              );
            })()}
          </div>
        </>
      )}

      {logs[msg.id] && (
        <div className="mt-2 border-t border-[var(--line)] pt-2 text-xs text-[var(--ink-soft)]">
          <details>
            <summary className="cursor-pointer">
              {logs[msg.id].actions.length} {logs[msg.id].actions.length === 1 ? 'acción' : 'acciones'}
            </summary>
            <ol className="space-y-1 py-2">
              {logs[msg.id].actions.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ol>
          </details>
          {logs[msg.id].stack.available && (
            <Button type="button" disabled={chat.generating} variant="quiet" onClick={() => void undo(msg.id)}>
              Deshacer cambios de este turno
            </Button>
          )}
        </div>
      )}
    </article>
  ));
}
