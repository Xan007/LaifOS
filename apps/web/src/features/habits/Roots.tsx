import { useRef, useState, type FormEvent } from 'react';
import type { HabitRoot } from '@laifos/core';
import { ArrowUp, ChevronDown, CornerDownRight, X } from 'lucide-react';
import { useReducedMotion } from 'motion/react';
import { Button, Input } from '../../components/ui/Controls';
import { RootItem } from './RootItem';
import {
  buildRootThreads,
  createRoot,
  deleteRoot,
  flattenRootThread,
  setRootStatus,
  updateRoot,
} from './rootHelpers';

interface Props {
  roots: HabitRoot[];
  selectedRootId?: string;
  onSelectRoot?: (id: string | undefined) => void;
  save: (roots: HabitRoot[], friction?: string) => void;
}

const VISIBLE_THREADS = 6;
const action = 'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full text-xs font-medium';
const muted = 'text-[var(--ink-soft)] hover:text-[var(--ink)]';

export function Roots({ roots, selectedRootId, onSelectRoot, save }: Props) {
  const [showAll, setShowAll] = useState(false);
  const [parentId, setParentId] = useState<string>();
  const [draft, setDraft] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const reduce = useReducedMotion();

  const threads = buildRootThreads(roots);
  const visibleThreads = showAll ? threads : threads.slice(0, VISIBLE_THREADS);
  const hiddenCount = Math.max(0, threads.length - visibleThreads.length);
  const parent = roots.find((root) => root.id === parentId);

  function startReply(root: HabitRoot) {
    setParentId(root.id);
    onSelectRoot?.(root.id);
    input.current?.focus({ preventScroll: true });
    input.current?.scrollIntoView({ block: 'center', behavior: reduce ? 'instant' : 'smooth' });
  }

  function cancel() {
    setParentId(undefined);
    setDraft('');
    input.current?.blur();
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const cleaned = draft.trim();
    if (!cleaned) return;
    const isExperiment = Boolean(parent);
    const next = createRoot(isExperiment ? 'experiment' : 'friction', cleaned, parent?.id);
    // Cross out the previous attempt when replaced by a new experiment.
    const updated = parent && parent.status === 'active'
      ? setRootStatus(roots, parent.id, 'crossed')
      : roots;
    save([...updated, next], isExperiment ? undefined : next.text);
    setDraft('');
    setParentId(undefined);
    onSelectRoot?.(next.id);
  }

  function handleUpdate(
    id: string,
    patch: Partial<Pick<HabitRoot, 'text' | 'status' | 'kind'>>,
  ) {
    save(updateRoot(roots, id, patch));
  }

  function handleActivate(id: string) {
    save(setRootStatus(roots, id, 'active'));
    onSelectRoot?.(id);
  }

  function handleDelete(id: string) {
    if (parentId === id) setParentId(undefined);
    if (selectedRootId === id) onSelectRoot?.(undefined);
    save(deleteRoot(roots, id));
  }

  return (
    <section aria-label="Raíces" className="mt-6 border-t border-[var(--line)] pt-2">
      <header className="mb-2 flex min-h-11 items-center justify-between gap-4">
        <div className="flex items-baseline gap-2.5">
          <h3 className="text-base font-semibold">Raíces</h3>
          {roots.length > 0 && (
            <span className="text-xs text-[var(--ink-faint)]">
              {roots.length} {roots.length === 1 ? 'raíz' : 'raíces'}
            </span>
          )}
        </div>
        <span className="hidden text-xs text-[var(--ink-faint)] sm:inline">
          Días buenos dan hojas, días difíciles dan raíces
        </span>
      </header>

      {parent && (
        <p className="mb-2 flex items-center gap-1.5 text-xs text-[var(--ink-soft)]">
          <CornerDownRight size={13} className="shrink-0" />
          <span className="truncate">Nueva idea para «{parent.text}»</span>
        </p>
      )}

      <form onSubmit={submit} className="mb-4 flex items-center gap-2">
        {parent && <CornerDownRight className="shrink-0 text-[var(--ink-soft)]" size={16} />}
        <Input
          ref={input}
          value={draft}
          maxLength={1000}
          enterKeyHint="send"
          aria-label={parent ? 'Nuevo experimento' : 'Hoy me costó'}
          placeholder={parent ? '¿Qué idea quieres probar?' : 'Hoy me costó… (crece una raíz)'}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape') cancel();
          }}
          className="h-11 min-w-0 flex-1 rounded-xl border border-[var(--line)] bg-[var(--bg-inset)] px-3 text-base placeholder:text-[var(--ink-soft)] sm:text-sm"
        />
        {draft.trim() && (
          <Button
            type="submit"
            aria-label="Guardar"
            title="Guardar"
            className="grid size-11 shrink-0 place-items-center rounded-full bg-[var(--accent)] text-[var(--accent-ink)]"
          >
            <ArrowUp size={18} />
          </Button>
        )}
        {(parent || draft) && (
          <Button
            onClick={cancel}
            aria-label="Cancelar"
            title="Cancelar"
            className={`${action} w-11 shrink-0 ${muted}`}
          >
            <X size={16} />
          </Button>
        )}
      </form>

      {visibleThreads.length === 0 ? (
        <p className="py-2 text-xs text-[var(--ink-soft)]">
          Cada vez que algo te frena, anótalo aquí para ver crecer tus raíces y probar ideas distintas.
        </p>
      ) : (
        <div className="divide-y divide-[var(--line)]">
          {visibleThreads.map((thread) => {
            const nodes = flattenRootThread(thread);
            return (
              <div key={thread[0].id} className="space-y-1 py-3 first:pt-0">
                {nodes.map(({ root, depth }, index) => (
                  <div
                    key={root.id}
                    className={depth > 0 ? 'border-l border-[var(--line)] pl-3.5' : undefined}
                    style={depth > 0 ? { marginLeft: `${(depth - 1) * 14 + 6}px` } : undefined}
                  >
                    <RootItem
                      root={root}
                      selected={selectedRootId === root.id}
                      isLatestInThread={index === nodes.length - 1}
                      onSelect={(id) => onSelectRoot?.(selectedRootId === id ? undefined : id)}
                      onReply={startReply}
                      onUpdate={handleUpdate}
                      onActivate={handleActivate}
                      onDelete={handleDelete}
                    />
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      )}

      {(hiddenCount > 0 || (showAll && threads.length > VISIBLE_THREADS)) && (
        <div className="mt-2 flex justify-center">
          <Button
            aria-expanded={showAll}
            onClick={() => setShowAll((prev) => !prev)}
            className={`${action} ${muted} px-3`}
          >
            {showAll
              ? 'Mostrar menos'
              : `Ver ${hiddenCount} ${hiddenCount === 1 ? 'raíz anterior' : 'raíces anteriores'}`}
            <ChevronDown size={14} className={showAll ? 'rotate-180' : ''} />
          </Button>
        </div>
      )}
    </section>
  );
}
