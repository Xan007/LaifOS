import { CheckToggle } from '../../components/ui/CheckToggle';
import { SearchInput, Input, Button, Chip } from '../../components/ui/Controls';
import { PanelModal, ModalClose, ModalTitle } from '../../components/ui/Modal';
import { Check, Pencil, Search, Trash2, X } from 'lucide-react';
import { stripHtml, formatEntryDateShort, type JournalEntry } from '../journal/journal';
import { type ChatSession } from './hooks/useChat';
import { styles } from './types';
import { Studio } from './Studio';
import { type useChatPanel } from './hooks/useChatPanel';

export function ChatPanel({
  state,
  chat,
  entries,
}: {
  state: ReturnType<typeof useChatPanel>;
  chat: ChatSession;
  entries: JournalEntry[];
}) {
  const {
    panel,
    setPanel,
    query,
    setQuery,
    name,
    setName,
    retry,
    include,
    setInclude,
    pinned,
    last,
    reviewRefs,
    titles,
    close,
    t,
    patch,
  } = state;
  return (
    <PanelModal
      open={panel !== null}
      onClose={close}
      backdrop="fixed inset-0 z-[130] bg-black/45"
      className="chat-panel"
    >
      <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[var(--line)] sm:hidden" />
      <div className="flex items-center justify-between mb-3">
        <ModalTitle className="text-lg font-semibold">{panel && titles[panel]}</ModalTitle>
        <ModalClose aria-label="Cerrar" className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-full text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]">
          <X />
        </ModalClose>
      </div>
      {panel === 'attach' && (
        <>
          <p className="text-sm text-[var(--ink-soft)] mb-3">
            Elige una entrada. Podrás revisar el texto antes de enviarlo.
          </p>
          <SearchInput
            aria-label="Buscar entrada"
            placeholder="Buscar por título"
            value={query}
            onValueChange={setQuery}
          />
          {entries
            .filter((e) => (e.title || 'Sin título').toLowerCase().includes(query.toLowerCase()))
            .map((entry) => (
              <Button
                key={entry.id}
                className="row"
                onClick={() => {
                  patch({
                    context: {
                      entryId: entry.id,
                      title: entry.title || 'Sin título',
                      date: entry.date,
                      excerpt: stripHtml(entry.contentHtml),
                      emotions: [],
                      aiSummary: '',
                      questions: [],
                      includedLimits: false,
                    },
                  });
                  close();
                }}
              >
                <span className="truncate">{entry.title || 'Sin título'}</span>
                <span className="shrink-0 text-xs text-[var(--ink-soft)]">
                  {formatEntryDateShort(entry.date)}
                </span>
              </Button>
            ))}
          <p className="empty-search text-sm">No hay coincidencias.</p>
        </>
      )}
      {panel === 'history' && (
        <>
          <label className="flex items-center gap-2 rounded-xl bg-[var(--bg-inset)] px-3">
            <Search />
            <SearchInput
              autoFocus
              value={query}
              onValueChange={setQuery}
              placeholder="Buscar conversaciones"
            />
          </label>
          <p className="my-3 text-xs text-[var(--ink-soft)]">Solo en esta sesión. Se borra al recargar.</p>
          {chat.threads
            .filter((item) =>
              [item.title, item.draft, ...item.turns.flatMap((turn) => [turn.prompt, turn.reply])]
                .join(' ')
                .toLowerCase()
                .includes(query.trim().toLowerCase()),
            )
            .map((item) => (
              <Button
                key={item.id}
                className="row"
                onClick={() => {
                  chat.select(item.id);
                  close();
                }}
              >
                <span className="truncate">{item.title || item.draft || 'Nuevo chat'}</span>
                {item.id === t.id && <Check />}
              </Button>
            ))}
          <p className="empty-search text-sm">No hay coincidencias.</p>
        </>
      )}
      {panel === 'options' && (
        <>
          <p className="text-xs text-[var(--ink-soft)]">Cómo quieres que te responda</p>
          {styles.map((style) => (
            <Chip
              className="row"
              key={style}
              aria-pressed={style === t.style}
              onClick={() => {
                patch({ style });
                close();
              }}
            >
              {style}
              {t.style === style && <Check />}
            </Chip>
          ))}
          <hr className="my-3 border-[var(--line)]" />
          <Button
            className="row"
            onClick={() => {
              setName(t.title);
              setPanel('rename');
            }}
          >
            Cambiar nombre
            <Pencil />
          </Button>
          <Button className="row" onClick={() => setPanel('studio')}>
            Estudio de entidades
          </Button>
          <Button className="row" onClick={() => setPanel('delete')}>
            Eliminar conversación
            <Trash2 />
          </Button>
        </>
      )}
      {panel === 'rename' && (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim()) {
              patch({ title: name.trim() });
              close();
            }
          }}
        >
          <Input
            autoFocus
            aria-label="Nombre"
            value={name}
            maxLength={80}
            onChange={(e) => setName(e.target.value)}
          />
          <div className="flex items-center justify-end gap-2 border-t border-[var(--line)] pt-3">
            <ModalClose>Cancelar</ModalClose>
            <Button type="submit" className="primary" disabled={!name.trim()}>
              Guardar
            </Button>
          </div>
        </form>
      )}
      {panel === 'delete' && (
        <>
          <p className="mb-4 text-sm text-[var(--ink-soft)]">
            Se perderán los mensajes y el borrador de este chat.
          </p>
          <div className="mt-5 flex items-center justify-end gap-2 border-t border-[var(--line)] pt-3">
            <ModalClose>Cancelar</ModalClose>
            <Button
              className="primary"
              onClick={() => {
                chat.remove(t.id);
                close();
              }}
            >
              Eliminar
            </Button>
          </div>
        </>
      )}
      {panel === 'review' && (
        <>
          <p className="whitespace-pre-wrap">{retry ? last?.prompt : t.draft}</p>
          <CheckToggle checked={include} change={setInclude}>
            Incluir contexto
          </CheckToggle>
          {include && (
            <div className="space-y-2 border-l border-[var(--line)] pl-3 text-sm text-[var(--ink-soft)]">
              {reviewRefs.map((ref, i) => (
                <p key={i} className="whitespace-pre-wrap">
                  {ref}
                </p>
              ))}
            </div>
          )}
          <div className="mt-5 flex items-center justify-end gap-2">
            <ModalClose>Cancelar</ModalClose>
            <Button
              className="primary"
              onClick={() => {
                pinned.current = true;
                chat.respond(retry && last ? last.prompt : t.draft, include ? reviewRefs : [], retry);
                close();
              }}
            >
              Enviar
            </Button>
          </div>
        </>
      )}
      {panel === 'studio' && <Studio />}
    </PanelModal>
  );
}
