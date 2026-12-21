import { useState } from 'react';
import type { EmotionProfileItem } from '@laifos/core';
import { ArrowUpRight, Plus } from 'lucide-react';
import { Button, Chip, Input } from '../../../components/ui/Controls';
import { EmotionPulseBadge } from '../emotions/EmotionPulseBadge';
import { EmotionVisual } from '../emotions/EmotionVisual';

interface EmotionDictionarySectionProps {
  profiles: readonly EmotionProfileItem[];
  onOpenEntry: (entryId: string) => void;
  onAddHelpedBy?: (entryId: string, emotionLabel: string, item: string) => void;
}

export function EmotionDictionarySection({
  profiles,
  onOpenEntry,
  onAddHelpedBy,
}: EmotionDictionarySectionProps) {
  const [selectedId, setSelectedId] = useState<string | null>(() => profiles[0]?.id ?? null);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState('');

  if (profiles.length === 0) return null;

  const active = profiles.find((item) => item.id === selectedId) ?? profiles[0];
  const latestEntryId = active.entryIds.at(-1);

  const commitHelped = () => {
    const clean = draft.trim();
    if (clean && latestEntryId && onAddHelpedBy) {
      onAddHelpedBy(latestEntryId, active.label, clean);
    }
    setDraft('');
    setAdding(false);
  };

  return (
    <section
      aria-label="Diccionario emocional"
      className="space-y-5 border-t border-[var(--line)] pt-6"
    >
      <h2 className="text-sm font-semibold tracking-[-0.015em] text-[var(--ink)]">
        Cómo se sienten en ti
      </h2>

      <div className="flex flex-wrap gap-2">
        {profiles.map((profile) => {
          const isSelected = profile.id === active.id;
          return (
            <Chip
              key={profile.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => {
                setSelectedId(profile.id);
                setAdding(false);
              }}
              className={`inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                isSelected
                  ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
                  : 'border-[var(--line)] text-[var(--ink)] hover:border-[var(--accent)]/60'
              }`}
            >
              {!isSelected && <EmotionPulseBadge emotion={profile.label} size="sm" />}
              <span>{profile.label}</span>
              <span className={isSelected ? 'opacity-80' : 'text-[var(--ink-faint)]'}>
                {profile.count}
              </span>
            </Chip>
          );
        })}
      </div>

      <div className="flex flex-col items-center gap-5 border-t border-[var(--line)] pt-5 sm:flex-row sm:items-start">
        <div className="flex shrink-0 flex-col items-center gap-1.5">
          <EmotionVisual emotion={active.label} size={96} />
          <span className="text-sm font-semibold text-[var(--ink)]">{active.label}</span>
        </div>

        <div className="min-w-0 w-full flex-1 divide-y divide-[var(--line)] text-xs">
          <div className="flex flex-wrap items-center gap-2 pb-3">
            <span className="w-32 shrink-0 text-[var(--ink-faint)]">En tu cuerpo</span>
            {active.topSignals.length > 0 ? (
              active.topSignals.slice(0, 4).map((sig) => (
                <span
                  key={sig.label}
                  className="rounded-full bg-[var(--bg-inset)] px-2.5 py-0.5 text-[11px] text-[var(--ink)]"
                >
                  {sig.label}
                </span>
              ))
            ) : (
              <span className="text-[var(--ink-faint)]">Sin señales aún</span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 py-3">
            <span className="w-32 shrink-0 text-[var(--ink-faint)]">Qué pasó antes</span>
            {active.topTriggers.length > 0 ? (
              active.topTriggers.slice(0, 4).map((trig) => (
                <span
                  key={trig.label}
                  className="rounded-full border border-[var(--line)] px-2.5 py-0.5 text-[11px] text-[var(--ink)]"
                >
                  {trig.label}
                </span>
              ))
            ) : (
              <span className="text-[var(--ink-faint)]">Sin detonante aún</span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 py-3">
            <span className="w-32 shrink-0 text-[var(--ink-faint)]">Te ha ayudado</span>
            {[...active.helpedBy.map((h) => h.label), ...active.helpedNotes]
              .slice(0, 4)
              .map((item) => (
                <span
                  key={item}
                  className="rounded-full bg-[var(--bg-inset)] px-2.5 py-0.5 text-[11px] text-[var(--ink)]"
                >
                  {item}
                </span>
              ))}
            {onAddHelpedBy && latestEntryId && !adding && (
              <button
                type="button"
                onClick={() => setAdding(true)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-full px-2 py-0.5 text-[11px] text-[var(--accent)] hover:bg-[var(--bg-inset)]"
              >
                <Plus className="h-3 w-3" />
                <span>Añadir algo</span>
              </button>
            )}
            {adding && (
              <Input
                type="text"
                autoFocus
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onBlur={commitHelped}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    commitHelped();
                  } else if (e.key === 'Escape') {
                    setDraft('');
                    setAdding(false);
                  }
                }}
                maxLength={60}
                placeholder="Qué te ayuda..."
                aria-label="Añadir algo que te ayuda"
                className="w-36 border-0 border-b border-[var(--accent)] bg-transparent px-1 py-0.5 text-[11px] text-[var(--ink)] focus-visible:outline-none"
              />
            )}
          </div>

          {latestEntryId && (
            <div className="flex justify-end pt-3">
              <Button
                type="button"
                variant="quiet"
                onClick={() => onOpenEntry(latestEntryId)}
                className="inline-flex min-h-8 items-center gap-1 px-2.5 py-1 text-xs text-[var(--accent)]"
              >
                <span>Ver entrada</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
