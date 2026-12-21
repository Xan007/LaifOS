import { useId, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, ChevronDown, Plus, type LucideIcon } from 'lucide-react';
import { Button, Chip, Input } from '../../../components/ui/Controls';
import { timing } from '../../../lib/motion';
import { toggleTag } from './emotionCheckIn';

interface Props {
  icon: LucideIcon;
  title: string;
  open: boolean;
  onToggle: () => void;
  value: string[];
  options: readonly string[];
  onChange: (next: string[]) => void;
  note: string;
  noteLabel: string;
  onNote: (next: string) => void;
  quote?: string;
}

export function EmotionDetailRow({
  icon: Icon, title, open, onToggle, value, options, onChange, note, noteLabel, onNote, quote,
}: Props) {
  const id = useId();
  const [more, setMore] = useState(false);
  const choices = [...new Map([...options, ...value].map((item) => [item.toLowerCase(), item])).values()];
  const visible = choices.filter((item, i) => more || i < 3 || value.includes(item));
  const summary = [...value, note.trim()].filter(Boolean).join(', ');
  return (
    <div className="py-1">
      <Button
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={onToggle}
        className="group flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-xl px-2 py-2 text-left transition-colors hover:bg-[var(--bg-inset)]"
      >
        <Icon className="size-[18px] shrink-0 text-[var(--accent)]" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] font-medium text-[var(--ink)]">{title}</span>
          {summary && (
            <motion.span key={value.join('|')} initial={{ opacity: 0.6 }} animate={{ opacity: 1 }} transition={timing.quick}
              className="mt-0.5 block text-xs text-[var(--ink-soft)] [overflow-wrap:anywhere]">
              {summary}
            </motion.span>
          )}
          {quote && (open || quote.toLowerCase() !== summary.toLowerCase()) && <span className="mt-1 block text-xs text-[var(--accent)] [overflow-wrap:anywhere]">«{quote}»</span>}
        </span>
        <span className="flex shrink-0 items-center gap-1 text-xs font-medium text-[var(--accent)]">
          {open ? 'Cerrar' : summary ? 'Editar' : 'Añadir'}
          {summary || open ? (
            <ChevronDown className={`size-4 motion-safe:transition-transform ${open ? 'rotate-180' : ''}`} />
          ) : <Plus className="size-4" />}
        </span>
      </Button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div id={id} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }} transition={timing.quick} className="overflow-hidden">
            <div className="space-y-2 px-2 pb-3 pt-1">
              <div className="flex flex-wrap items-center gap-1.5">
                {visible.map((tag) => {
                  const active = value.includes(tag);
                  return (
                    <Chip key={tag} aria-pressed={active} disabled={!active && value.length >= 8}
                      onClick={() => onChange(toggleTag(value, tag))}
                      className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-full border border-[var(--line)] px-3 text-xs text-[var(--ink)] hover:border-[var(--accent)] aria-pressed:border-[var(--accent)] aria-pressed:bg-[var(--accent)] aria-pressed:text-[var(--accent-ink)]">
                      {active && <Check className="size-3.5" />}
                      <span className="[overflow-wrap:anywhere]">{tag}</span>
                    </Chip>
                  );
                })}
                {visible.length < choices.length && (
                  <Button variant="quiet" onClick={() => setMore(true)}>Más</Button>
                )}
              </div>
              <Input aria-label={noteLabel} placeholder="En mis palabras…" value={note} maxLength={280}
                onChange={(event) => onNote(event.target.value)}
                className="min-h-10 w-full rounded-xl bg-[var(--bg-inset)] px-3 text-[13px] text-[var(--ink)] placeholder:text-[var(--ink-soft)]" />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
