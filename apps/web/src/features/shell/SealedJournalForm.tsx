import type { EmotionCatalogItem, JournalTemplate } from '@laifos/core';
import { Button, Chip } from '../../components/ui/Controls';
import { VaultTiptapBody, type TiptapChangePayload } from '../journal/VaultTiptapBody';

export function SealedJournalForm({
  entryKey,
  title,
  setTitle,
  templateId,
  templates,
  applyTemplate,
  initialHtml,
  content,
  setContent,
  emotions,
  selectedEmotions,
  setSelectedEmotions,
  savingJournal,
  journalNotice,
  onSealEntry,
}: {
  entryKey: string;
  title: string;
  setTitle: (v: string) => void;
  templateId?: string;
  templates: JournalTemplate[];
  applyTemplate: (id: string) => void;
  initialHtml: string;
  content: TiptapChangePayload;
  setContent: (next: TiptapChangePayload) => void;
  emotions: EmotionCatalogItem[];
  selectedEmotions: string[];
  setSelectedEmotions: (updater: (prev: string[]) => string[]) => void;
  savingJournal: boolean;
  journalNotice: string | null;
  onSealEntry: () => void;
}) {
  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] pb-3">
        <div>
          <h1 className="text-lg font-semibold text-[var(--ink)]">Diario (modo sellado)</h1>
          <p className="text-xs text-[var(--ink-soft)]">
            Se cifra con tu llave pública RSA-OAEP sin abrir tu historial.
          </p>
        </div>
        <Button
          type="button"
          variant="primary"
          disabled={savingJournal || (!title.trim() && !content.plainText.trim())}
          onClick={onSealEntry}
          className="h-9 px-4 text-xs disabled:opacity-45"
        >
          {savingJournal ? 'Sellando…' : 'Guardar y sellar'}
        </Button>
      </header>

      {journalNotice && (
        <p role="status" className="text-xs text-[var(--accent)]">
          {journalNotice}
        </p>
      )}

      <div className="flex flex-wrap gap-1.5">
        {templates.map((tpl) => (
          <Chip
            key={tpl.id}
            type="button"
            aria-pressed={templateId === tpl.id}
            onClick={() => applyTemplate(tpl.id)}
            className="cursor-pointer rounded-full bg-[var(--bg-elevated)] px-3 py-1 text-xs text-[var(--ink-soft)] aria-pressed:bg-[var(--bg-inset)] aria-pressed:text-[var(--ink)]"
          >
            {tpl.name}
          </Chip>
        ))}
      </div>

      <input
        type="text"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Título de la entrada"
        aria-label="Título de la entrada sellada"
        className="w-full bg-transparent text-2xl font-semibold tracking-[-0.02em] text-[var(--ink)] placeholder:text-[var(--ink-faint)]"
      />

      <VaultTiptapBody
        entryKey={entryKey}
        initialHtml={initialHtml}
        showFormat
        onChange={setContent}
      />

      <div className="flex flex-wrap gap-1.5 border-t border-[var(--line)] pt-4">
        {emotions.map((em) => {
          const active = selectedEmotions.includes(em.label);
          return (
            <Chip
              key={em.id}
              type="button"
              aria-pressed={active}
              onClick={() =>
                setSelectedEmotions((prev) =>
                  active ? prev.filter((x) => x !== em.label) : [...prev, em.label],
                )
              }
              className="cursor-pointer rounded-full bg-[var(--bg-elevated)] px-3 py-1 text-xs text-[var(--ink-soft)] aria-pressed:bg-[var(--bg-inset)] aria-pressed:text-[var(--ink)]"
            >
              {em.label}
            </Chip>
          );
        })}
      </div>
    </div>
  );
}
