import { useEffect, useRef } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowDown, ArrowUp, ChevronDown, Minus, Plus, Trash2 } from 'lucide-react';
import type { WarmupStep } from '@laifos/core';
import { Input } from '../../components/ui/Controls';
import { EASE_EDITORIAL } from '../../lib/motion';

export function cloneWarmupSteps(steps: readonly WarmupStep[]): WarmupStep[] {
  return steps.map((s) => ({
    id: s.id || crypto.randomUUID(),
    name: s.name,
    durationSeconds: s.durationSeconds,
    cue: s.cue ?? '',
    transitionSeconds: s.transitionSeconds ?? 5,
  }));
}

export function resolveWarmupSubtitle(
  scope: 'routine' | 'global',
  source: 'routine' | 'global' | 'auto',
  hasGlobalWarmup: boolean,
): string {
  if (scope === 'global') {
    return hasGlobalWarmup
      ? 'Se aplica a rutinas sin calentamiento propio'
      : 'Sin calentamiento global guardado';
  }
  if (source === 'routine') return 'Personalizado para esta rutina';
  if (source === 'global') return 'Usando tu calentamiento global';
  return 'Se adapta automáticamente a esta rutina';
}

export function warmupMatchesSuggested(
  current: readonly WarmupStep[],
  suggested: readonly WarmupStep[],
): boolean {
  if (current.length !== suggested.length) return false;
  return current.every((step, idx) => {
    const ref = suggested[idx];
    return Boolean(
      ref &&
        step.name.trim() === ref.name.trim() &&
        step.durationSeconds === ref.durationSeconds &&
        (step.cue ?? '').trim() === (ref.cue ?? '').trim(),
    );
  });
}

export function WarmupStepRow({
  step,
  index,
  total,
  expanded,
  onToggleExpand,
  onUpdate,
  onMove,
  onRemove,
}: {
  step: WarmupStep;
  index: number;
  total: number;
  expanded: boolean;
  onToggleExpand: () => void;
  onUpdate: (patch: Partial<WarmupStep>) => void;
  onMove: (dir: -1 | 1) => void;
  onRemove: () => void;
}) {
  const reduced = useReducedMotion();
  const cueRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!expanded) return;
    const el = cueRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(el.scrollHeight, 56)}px`;
  }, [expanded, step.cue]);

  const title = step.name.trim() || `Paso ${index + 1}`;
  const cueText = step.cue?.trim() ?? '';

  return (
    <li className="py-1">
      <button
        type="button"
        aria-expanded={expanded}
        onClick={onToggleExpand}
        className="flex w-full cursor-pointer items-start justify-between gap-3 rounded-xl py-2.5 text-left transition-colors hover:text-[var(--ink)]"
      >
        <div className="min-w-0 flex-1">
          <p
            className={`text-sm font-medium leading-snug ${
              step.name.trim() ? 'text-[var(--ink)]' : 'text-[var(--ink-faint)]'
            }`}
          >
            {title}
          </p>
          {cueText && !expanded && (
            <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-[var(--ink-soft)]">
              {cueText}
            </p>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2 pt-0.5">
          <span className="rounded-full bg-[var(--bg-inset)] px-2.5 py-0.5 text-[11px] font-medium tabular-nums text-[var(--ink-soft)]">
            {step.durationSeconds} s
          </span>
          <ChevronDown
            size={14}
            aria-hidden="true"
            className={`text-[var(--ink-faint)] transition-transform duration-150 ${
              expanded ? 'rotate-180 text-[var(--ink)]' : ''
            }`}
          />
        </div>
      </button>

      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            key="editor"
            initial={reduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
            animate={reduced ? { opacity: 1 } : { opacity: 1, height: 'auto' }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
            transition={{ duration: reduced ? 0.1 : 0.2, ease: EASE_EDITORIAL }}
            className="overflow-hidden"
          >
            <div className="space-y-3 pb-3 pt-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <Input
                  type="text"
                  value={step.name}
                  onChange={(e) => onUpdate({ name: e.target.value })}
                  placeholder="Nombre del paso"
                  aria-label={`Nombre del paso ${index + 1}`}
                  className="min-w-[10rem] flex-1 rounded-xl bg-[var(--bg-inset)] px-3 py-2 text-sm font-medium text-[var(--ink)] placeholder:text-[var(--ink-faint)]"
                />

                <div
                  className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--bg-inset)] p-0.5"
                  role="group"
                  aria-label="Duración del paso"
                >
                  <button
                    type="button"
                    aria-label="Restar 5 segundos"
                    onClick={() => onUpdate({ durationSeconds: Math.max(5, step.durationSeconds - 5) })}
                    className="grid size-8 cursor-pointer place-items-center rounded-full text-[var(--ink-soft)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--ink)]"
                  >
                    <Minus size={13} />
                  </button>
                  <span className="min-w-12 text-center text-xs font-medium tabular-nums text-[var(--ink)]">
                    {step.durationSeconds} s
                  </span>
                  <button
                    type="button"
                    aria-label="Sumar 5 segundos"
                    onClick={() => onUpdate({ durationSeconds: Math.min(600, step.durationSeconds + 5) })}
                    className="grid size-8 cursor-pointer place-items-center rounded-full text-[var(--ink-soft)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--ink)]"
                  >
                    <Plus size={13} />
                  </button>
                </div>
              </div>

              <textarea
                ref={cueRef}
                rows={2}
                value={step.cue ?? ''}
                onChange={(e) => onUpdate({ cue: e.target.value })}
                maxLength={240}
                placeholder="Indicación breve (opcional)"
                aria-label={`Indicación del paso ${index + 1}`}
                className="w-full resize-none rounded-xl bg-[var(--bg-inset)] px-3 py-2 text-xs leading-relaxed text-[var(--ink)] placeholder:text-[var(--ink-faint)]"
              />

              <div className="flex items-center justify-between gap-2 pt-0.5">
                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    aria-label="Subir paso"
                    disabled={index === 0}
                    onClick={() => onMove(-1)}
                    className="grid size-8 cursor-pointer place-items-center rounded-full bg-[var(--bg-inset)] text-[var(--ink-soft)] transition-colors hover:text-[var(--ink)] disabled:cursor-default disabled:opacity-35"
                  >
                    <ArrowUp size={13} />
                  </button>
                  <button
                    type="button"
                    aria-label="Bajar paso"
                    disabled={index === total - 1}
                    onClick={() => onMove(1)}
                    className="grid size-8 cursor-pointer place-items-center rounded-full bg-[var(--bg-inset)] text-[var(--ink-soft)] transition-colors hover:text-[var(--ink)] disabled:cursor-default disabled:opacity-35"
                  >
                    <ArrowDown size={13} />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={onRemove}
                  className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-full px-2.5 text-xs font-medium text-[var(--tr-muscle-pain)] transition-colors hover:bg-[var(--bg-inset)]"
                >
                  <Trash2 size={13} />
                  <span>Eliminar paso</span>
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </li>
  );
}
