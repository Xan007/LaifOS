import { useState } from 'react';
import { Button } from '../../components/ui/Controls';
import { Image as ImageIcon, SmilePlus } from 'lucide-react';
import { type JournalEntry } from './journal';
import type { MediaRequest } from './hooks/useJournalEditor';

export function EntryHeader({
  selectedEntry,
  updateEntry,
  setMediaModal,
  focusBody,
}: {
  selectedEntry: JournalEntry;
  updateEntry: (id: string, patch: Partial<JournalEntry>) => void;
  setMediaModal: (request: MediaRequest) => void;
  focusBody: () => void;
}) {
  const [touchActionsOpen, setTouchActionsOpen] = useState(false);

  return (
    <>
      {/* Cover Banner (if set) */}
      {selectedEntry.coverUrl && (
        <div
          onClick={() => setTouchActionsOpen((v) => !v)}
          className="group relative mb-3 overflow-hidden rounded-[var(--radius-outer)] bg-[var(--bg-elevated)]"
        >
          <img
            src={selectedEntry.coverUrl}
            alt={selectedEntry.coverLabel ?? 'Portada de la entrada'}
            className="h-36 w-full object-cover sm:h-48"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-20"
            style={{
              background: 'linear-gradient(to bottom, transparent 0%, var(--bg-canvas) 100%)',
            }}
          />
          <div
            onClick={(e) => e.stopPropagation()}
            className={`absolute right-3 top-3 flex items-center gap-2 transition-opacity ${
              touchActionsOpen
                ? 'pointer-events-auto opacity-100'
                : 'pointer-events-none opacity-0 sm:group-hover:pointer-events-auto sm:group-hover:opacity-100 sm:group-focus-within:pointer-events-auto sm:group-focus-within:opacity-100'
            }`}
          >
            <Button
              type="button"
              onClick={() => {
                setTouchActionsOpen(false);
                setMediaModal({ open: true, mode: 'cover', defaultTab: 'unsplash' });
              }}
              className="cursor-pointer rounded-full bg-[var(--bg-canvas)]/90 px-3 py-1 text-xs font-medium text-[var(--ink)] transition-colors hover:bg-[var(--bg-canvas)]"
            >
              Cambiar portada
            </Button>
            <Button
              type="button"
              onClick={() => {
                setTouchActionsOpen(false);
                updateEntry(selectedEntry.id, {
                  coverUrl: undefined,
                  coverLabel: undefined,
                });
              }}
              className="cursor-pointer rounded-full bg-[var(--bg-canvas)]/90 px-2.5 py-1 text-xs text-[var(--ink-soft)] transition-colors hover:bg-[var(--bg-canvas)] hover:text-[var(--ink)]"
            >
              Quitar
            </Button>
          </div>
        </div>
      )}

      {/* Sticker + discreet add actions */}
      <div
        className={`mb-2 flex items-end justify-between gap-3 ${
          selectedEntry.coverUrl && selectedEntry.stickerUrl ? 'relative z-10 -mt-10 px-1 sm:-mt-12' : ''
        }`}
      >
        {selectedEntry.stickerUrl ? (
          <div className="group relative inline-flex items-end gap-2">
            <Button
              type="button"
              onClick={() => setMediaModal({ open: true, mode: 'sticker', defaultTab: 'klipy' })}
              title="Cambiar sticker"
              aria-label="Cambiar sticker"
              className="h-14 w-14 cursor-pointer overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--bg-elevated)] transition-transform hover:scale-[1.03] sm:h-16 sm:w-16"
            >
              <img
                src={selectedEntry.stickerUrl}
                alt={selectedEntry.stickerLabel ?? 'Sticker'}
                className="h-full w-full object-cover"
              />
            </Button>
            <Button
              type="button"
              onClick={() =>
                updateEntry(selectedEntry.id, {
                  stickerUrl: undefined,
                  stickerLabel: undefined,
                })
              }
              aria-label="Quitar sticker"
              className={`mb-1 cursor-pointer rounded-full bg-[var(--bg-elevated)] px-2 py-0.5 text-xs text-[var(--ink-soft)] transition-opacity hover:text-[var(--ink)] ${
                touchActionsOpen
                  ? 'opacity-100'
                  : 'pointer-events-none opacity-0 sm:group-hover:pointer-events-auto sm:group-hover:opacity-100 sm:focus-visible:pointer-events-auto sm:focus-visible:opacity-100'
              }`}
            >
              Quitar
            </Button>
          </div>
        ) : (
          <div />
        )}

        {(!selectedEntry.coverUrl || !selectedEntry.stickerUrl) && (
          <div className="flex flex-wrap items-center gap-2">
            {!selectedEntry.coverUrl && (
              <Button
                type="button"
                onClick={() => setMediaModal({ open: true, mode: 'cover', defaultTab: 'unsplash' })}
                className="inline-flex min-h-10 sm:min-h-8 cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1 text-xs text-[var(--ink-soft)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--ink)]"
              >
                <ImageIcon className="h-3.5 w-3.5" />
                <span>Agregar portada</span>
              </Button>
            )}
            {!selectedEntry.stickerUrl && (
              <Button
                type="button"
                onClick={() => setMediaModal({ open: true, mode: 'sticker', defaultTab: 'klipy' })}
                className="inline-flex min-h-10 sm:min-h-8 cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1 text-xs text-[var(--ink-soft)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--ink)]"
              >
                <SmilePlus className="h-3.5 w-3.5" />
                <span>Agregar sticker</span>
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Title & discreet date */}
      <div className="space-y-1 pb-4 pt-1">
        <textarea
          rows={1}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
              e.preventDefault();
              focusBody();
            }
          }}
          value={selectedEntry.title}
          onChange={(e) => updateEntry(selectedEntry.id, { title: e.target.value })}
          placeholder="Título de esta entrada..."
          aria-label="Título de la entrada"
          className="block w-full resize-none [field-sizing:content] rounded-lg bg-transparent text-xl font-semibold leading-tight tracking-[-0.025em] text-[var(--ink)] placeholder:text-[var(--ink-faint)] sm:text-2xl"
        />
      </div>
    </>
  );
}
