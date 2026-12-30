import { useState } from 'react';
import { ChevronRight, X } from 'lucide-react';
import type { ThoughtRereadMode } from '@laifos/core';
import { Button, Input } from '../../../components/ui/Controls';

const MODE_OPTIONS: ReadonlyArray<{
  value: ThoughtRereadMode;
  label: string;
  hint: string;
}> = [
  {
    value: 'context',
    label: 'Según el momento',
    hint: 'Sugerir si coincide el tema o la emoción.',
  },
  {
    value: 'untilReady',
    label: 'A mano',
    hint: 'Dejar arriba hasta que decida borrarlo.',
  },
  {
    value: 'manual',
    label: 'Sin sugerencias',
    hint: 'Abrirlo solo desde la lista.',
  },
];

export function ThoughtContextChips({
  rereadMode,
  onChangeRereadMode,
  readWhen,
  setReadWhen,
  tinyStep,
  setTinyStep,
  linkedEmotions,
  onOpenEmotions,
  linkedTriggers,
  topics,
  onAddTrigger,
  onRemoveTrigger,
  onRemoveTopic,
  onUpdateDraft,
}: {
  rereadMode: ThoughtRereadMode;
  onChangeRereadMode: (next: ThoughtRereadMode) => void;
  readWhen: string;
  setReadWhen: (v: string) => void;
  tinyStep: string;
  setTinyStep: (v: string) => void;
  linkedEmotions: string[];
  onOpenEmotions: () => void;
  linkedTriggers: string[];
  topics: string[];
  onAddTrigger: (value: string) => void;
  onRemoveTrigger: (value: string) => void;
  onRemoveTopic: (value: string) => void;
  onUpdateDraft: (patch: { readWhen?: string; tinyStep?: string }) => void;
}) {
  const [tagDraft, setTagDraft] = useState('');
  const mode = MODE_OPTIONS.find(option => option.value === rereadMode);
  const field = 'w-full border-b border-[var(--line)] bg-transparent py-2 text-sm text-[var(--ink)]';
  return (
    <details className="group/context border-t border-[var(--line)] text-sm text-[var(--ink-soft)]">
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2">
        <ChevronRight size={15} className="group-open/context:rotate-90" aria-hidden />
        <span>Relectura</span>
        <span className="ml-auto text-xs">{mode?.label}</span>
      </summary>
      <div className="space-y-5 pb-5">
        <fieldset className="space-y-2">
          <legend className="sr-only">Modo de relectura</legend>
          {MODE_OPTIONS.map(option => (
            <label key={option.value} className="flex min-h-10 cursor-pointer items-start gap-3">
              <input type="radio" name="rereadMode" className="mt-1 accent-[var(--accent)]"
                checked={rereadMode === option.value} onChange={() => onChangeRereadMode(option.value)} />
              <span>
                <span className="text-[var(--ink)]">{option.label}</span>
                <span className="block text-xs leading-relaxed">{option.hint}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <label className="block">Para cuándo
          <Input className={field} aria-label="Para cuándo" maxLength={240} value={readWhen}
            placeholder="Cuando dude de una decisión"
            onChange={event => { setReadWhen(event.target.value); onUpdateDraft({ readWhen: event.target.value }); }} />
        </label>
        <Button onClick={onOpenEmotions} className="min-h-10 cursor-pointer text-left text-[var(--accent)]">
          {linkedEmotions.length ? `Editar emociones — ${linkedEmotions.join(', ')}` : 'Elegir emociones'}
        </Button>
        <div>
          <p>Situaciones y temas</p>
          {[...linkedTriggers, ...topics].map((value, index) => {
            const trigger = index < linkedTriggers.length;
            return (
              <Button key={index} aria-label={`Quitar ${trigger ? 'situación' : 'tema'} ${value}`}
                onClick={() => (trigger ? onRemoveTrigger : onRemoveTopic)(value)}
                className="flex min-h-10 w-full cursor-pointer items-center justify-between gap-2 border-b border-[var(--line)] text-left">
                <span className="break-words">{value}</span><X size={14} aria-hidden />
              </Button>
            );
          })}
          <form className="flex items-center gap-3" onSubmit={event => {
            event.preventDefault();
            if (!tagDraft.trim()) return;
            onAddTrigger(tagDraft.trim());
            setTagDraft('');
          }}>
            <Input className={field} maxLength={140} value={tagDraft} aria-label="Nueva situación"
              placeholder="Una discusión en casa" onChange={event => setTagDraft(event.target.value)} />
            <Button type="submit" disabled={!tagDraft.trim() || linkedTriggers.length >= 24}
              className="min-h-10 cursor-pointer text-[var(--accent)] disabled:opacity-50">Añadir</Button>
          </form>
        </div>
        <label className="block">Paso pequeño
          <Input className={field} aria-label="Paso pequeño" maxLength={280} value={tinyStep}
            placeholder="Algo que quiera hacer después de leer"
            onChange={event => { setTinyStep(event.target.value); onUpdateDraft({ tinyStep: event.target.value }); }} />
        </label>
      </div>
    </details>
  );
}
