import { AlbumLink } from '../album/Album';
import { useState, type FormEvent } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import type { Boundary, BoundaryCategory, Phrase } from '@laifos/core';
import { Button, IconButton } from '../../components/ui/Controls';

function BoundaryGroup({
  category,
  title,
  items,
  onAdd,
  onToggle,
  onDelete,
  onMove,
}: {
  category: BoundaryCategory;
  title: string;
  items: Boundary[];
  onAdd: (category: BoundaryCategory, text: string) => Promise<void>;
  onToggle: (id: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onMove: (id: string, direction: -1 | 1) => Promise<void>;
}) {
  const [draft, setDraft] = useState('');

  const handleAdd = async (event: FormEvent) => {
    event.preventDefault();
    if (!draft.trim()) return;
    await onAdd(category, draft);
    setDraft('');
  };

  return (
    <div className="space-y-3">
      <h3 className="text-xs font-medium text-[var(--ink-soft)]">{title}</h3>

      <ul className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
        {items.length === 0 && (
          <li className="py-3 text-xs text-[var(--ink-faint)]">Aún no hay límites aquí.</li>
        )}
        {items.map((item, idx) => (
          <li key={item.id} className="flex items-center justify-between gap-3 py-2.5">
            <button
              type="button"
              onClick={() => void onToggle(item.id)}
              aria-pressed={item.active}
              className={`min-w-0 flex-1 cursor-pointer rounded-md text-left text-sm transition-colors focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)] ${
                item.active ? 'text-[var(--ink)]' : 'text-[var(--ink-faint)] line-through'
              }`}
            >
              {item.text}
            </button>
            <div className="flex shrink-0 items-center gap-1">
              <IconButton
                type="button"
                aria-label="Subir límite"
                disabled={idx === 0}
                onClick={() => void onMove(item.id, -1)}
                className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[var(--ink-faint)] transition-colors hover:bg-[var(--bg-inset)] hover:text-[var(--ink)] disabled:opacity-30"
              >
                <ArrowUp className="h-3.5 w-3.5" />
              </IconButton>
              <IconButton
                type="button"
                aria-label="Bajar límite"
                disabled={idx === items.length - 1}
                onClick={() => void onMove(item.id, 1)}
                className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[var(--ink-faint)] transition-colors hover:bg-[var(--bg-inset)] hover:text-[var(--ink)] disabled:opacity-30"
              >
                <ArrowDown className="h-3.5 w-3.5" />
              </IconButton>
              <IconButton
                type="button"
                aria-label="Eliminar límite"
                onClick={() => void onDelete(item.id)}
                className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[var(--ink-faint)] transition-colors hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </IconButton>
            </div>
          </li>
        ))}
      </ul>

      <form onSubmit={handleAdd} className="flex items-center gap-2">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Añadir un límite…"
          aria-label={`Nuevo límite ${title}`}
          className="h-10 min-w-0 flex-1 rounded-[var(--radius-inner)] border border-[var(--line)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)] focus-visible:border-[var(--accent)] focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)]"
        />
        <Button type="submit" variant="quiet" disabled={!draft.trim()} className="inline-flex h-10 items-center gap-1.5 bg-[var(--bg-inset)] text-[var(--ink)] disabled:opacity-45">
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Añadir
        </Button>
      </form>
    </div>
  );
}

export function MyBaseSection({
  phrases,
  boundaries,
  onAddPhrase,
  onTogglePhrase,
  onDeletePhrase,
  onAddBoundary,
  onToggleBoundary,
  onDeleteBoundary,
  onMoveBoundary,
}: {
  phrases: Phrase[];
  boundaries: Boundary[];
  onAddPhrase: (text: string) => Promise<void>;
  onTogglePhrase: (id: string) => Promise<void>;
  onDeletePhrase: (id: string) => Promise<void>;
  onAddBoundary: (category: BoundaryCategory, text: string) => Promise<void>;
  onToggleBoundary: (id: string) => Promise<void>;
  onDeleteBoundary: (id: string) => Promise<void>;
  onMoveBoundary: (id: string, direction: -1 | 1) => Promise<void>;
}) {
  const [phraseDraft, setPhraseDraft] = useState('');

  const handleAddPhrase = async (event: FormEvent) => {
    event.preventDefault();
    if (!phraseDraft.trim()) return;
    await onAddPhrase(phraseDraft);
    setPhraseDraft('');
  };

  const selfBoundaries = boundaries.filter((b) => b.category === 'self');
  const othersBoundaries = boundaries.filter((b) => b.category === 'others');

  return (
    <section className="space-y-8">
      <AlbumLink page="room" />
      <div className="space-y-3">
        <div className="space-y-1">
          <h2 className="text-base font-semibold tracking-[-0.015em] text-[var(--ink)]">
            Mis frases
          </h2>
          <p className="text-xs text-[var(--ink-soft)]">
            Frases propias que rotan suavemente en Hoy. Toca una frase para pausarla o activarla.
          </p>
        </div>

        <ul className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
          {phrases.length === 0 && (
            <li className="py-3 text-xs text-[var(--ink-faint)]">Aún no has guardado frases.</li>
          )}
          {phrases.map((item) => (
            <li key={item.id} className="flex items-center justify-between gap-3 py-2.5">
              <button
                type="button"
                onClick={() => void onTogglePhrase(item.id)}
                aria-pressed={item.active}
                className={`min-w-0 flex-1 cursor-pointer rounded-md text-left text-sm transition-colors focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)] ${
                  item.active ? 'text-[var(--ink)]' : 'text-[var(--ink-faint)] line-through'
                }`}
              >
                {item.text}
              </button>
              <IconButton
                type="button"
                aria-label="Eliminar frase"
                onClick={() => void onDeletePhrase(item.id)}
                className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--ink-faint)] transition-colors hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </IconButton>
            </li>
          ))}
        </ul>

        <form onSubmit={handleAddPhrase} className="flex items-center gap-2">
          <input
            type="text"
            value={phraseDraft}
            onChange={(e) => setPhraseDraft(e.target.value)}
            placeholder="Añadir una frase propia…"
            aria-label="Nueva frase"
            className="h-10 min-w-0 flex-1 rounded-[var(--radius-inner)] border border-[var(--line)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)] focus-visible:border-[var(--accent)] focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)]"
          />
          <Button type="submit" variant="quiet" disabled={!phraseDraft.trim()} className="inline-flex h-10 items-center gap-1.5 bg-[var(--bg-inset)] text-[var(--ink)] disabled:opacity-45">
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Añadir
          </Button>
        </form>
      </div>

      <div className="space-y-6 border-t border-[var(--line)] pt-8">
        <div className="space-y-1">
          <h2 className="text-base font-semibold tracking-[-0.015em] text-[var(--ink)]">
            Mis límites
          </h2>
          <p className="text-xs text-[var(--ink-soft)]">
            Sin límite rígido. Se guardan cifrados dentro de tu bóveda.
          </p>
        </div>

        <BoundaryGroup
          category="self"
          title="Conmigo"
          items={selfBoundaries}
          onAdd={onAddBoundary}
          onToggle={onToggleBoundary}
          onDelete={onDeleteBoundary}
          onMove={onMoveBoundary}
        />

        <BoundaryGroup
          category="others"
          title="Con los demás"
          items={othersBoundaries}
          onAdd={onAddBoundary}
          onToggle={onToggleBoundary}
          onDelete={onDeleteBoundary}
          onMove={onMoveBoundary}
        />
      </div>
    </section>
  );
}
