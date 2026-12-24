import { Fragment, useRef, useState, type FormEvent } from 'react';
import type { HabitRoot } from '@laifos/core';
import { ArrowUp, ChevronDown, X } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import { Button, Input } from '../../components/ui/Controls';
import { useBackHandler } from '../../lib/navigation-history';
import { RootInlineComposer } from './RootInlineComposer';
import { RootItem } from './RootItem';
import type { HabitRootAiContext } from './rootIdeas';
import type { Habit } from './types';
import {
  buildRootThreads,
  createRoot,
  deleteRoot,
  flattenRootThread,
  setRootStatus,
  updateRoot,
} from './rootHelpers';

interface Props {
  habit: Pick<Habit, 'label' | 'successDefinition' | 'minimalDefinition' | 'contextNote' | 'positiveLabel'>;
  ai?: HabitRootAiContext;
  roots: HabitRoot[];
  selectedRootId?: string;
  onSelectRoot?: (id: string | undefined) => void;
  onSaveContextNote?: (note: string) => void;
  save: (roots: HabitRoot[], friction?: string) => void;
}

const VISIBLE_THREADS = 6;
const action = 'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full text-xs font-medium';
const muted = 'text-[var(--ink-soft)] hover:text-[var(--ink)]';

export function Roots({ habit, ai, roots, selectedRootId, onSelectRoot, onSaveContextNote, save }: Props) {
  const [showAll, setShowAll] = useState(false);
  const [draft, setDraft] = useState('');
  const [replyParentId, setReplyParentId] = useState<string>();
  const [replyDraft, setReplyDraft] = useState('');
  const [showIdeas, setShowIdeas] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const threads = buildRootThreads(roots);
  const visibleThreads = showAll ? threads : threads.slice(0, VISIBLE_THREADS);
  const hiddenCount = Math.max(0, threads.length - visibleThreads.length);
  const replyParent = roots.find((root) => root.id === replyParentId);

  function cancelReply() {
    setReplyParentId(undefined);
    setReplyDraft('');
    setShowIdeas(false);
  }

  useBackHandler(Boolean(replyParent), cancelReply, 'root-inline-composer');

  function startReply(root: HabitRoot) {
    if (replyParentId === root.id) return;
    setReplyParentId(root.id);
    setReplyDraft('');
    setShowIdeas(false);
    onSelectRoot?.(root.id);
  }

  function clearDraft() {
    setDraft('');
    input.current?.blur();
  }

  function commitExperiment(text: string) {
    const cleaned = text.trim();
    if (!cleaned || !replyParent) return;
    const next = createRoot('experiment', cleaned, replyParent.id);
    const updated = replyParent.status === 'active'
      ? setRootStatus(roots, replyParent.id, 'crossed')
      : roots;
    save([...updated, next]);
    cancelReply();
    onSelectRoot?.(next.id);
  }

  function submitFriction(event: FormEvent) {
    event.preventDefault();
    const cleaned = draft.trim();
    if (!cleaned) return;
    const next = createRoot('friction', cleaned);
    save([...roots, next], next.text);
    setDraft('');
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
    if (replyParentId === id) cancelReply();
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

      <form onSubmit={submitFriction} className="mb-4 flex items-center gap-2">
        <Input
          ref={input}
          value={draft}
          maxLength={1000}
          enterKeyHint="send"
          aria-label="Hoy me costó"
          placeholder="Hoy me costó… (crece una raíz)"
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && draft) {
              event.preventDefault();
              clearDraft();
            }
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
        {draft && (
          <Button
            onClick={clearDraft}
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
                {nodes.map(({ root, depth }, index) => {
                  const isReplying = replyParentId === root.id;
                  return (
                    <Fragment key={root.id}>
                      <div
                        className={depth > 0 ? 'border-l border-[var(--line)] pl-3.5' : undefined}
                        style={depth > 0 ? { marginLeft: `${(depth - 1) * 14 + 6}px` } : undefined}
                      >
                        <RootItem
                          root={root}
                          selected={selectedRootId === root.id}
                          replying={isReplying}
                          isLatestInThread={index === nodes.length - 1}
                          onSelect={(id) => onSelectRoot?.(selectedRootId === id ? undefined : id)}
                          onReply={startReply}
                          onUpdate={handleUpdate}
                          onActivate={handleActivate}
                          onDelete={handleDelete}
                        />
                      </div>
                      <AnimatePresence initial={false}>
                        {isReplying && (
                          <RootInlineComposer
                            key={`composer-${root.id}`}
                            habit={habit}
                            parent={root}
                            parentDepth={depth}
                            roots={roots}
                            ai={ai}
                            draft={replyDraft}
                            onDraftChange={setReplyDraft}
                            showIdeas={showIdeas}
                            onToggleIdeas={setShowIdeas}
                            onCommit={commitExperiment}
                            onSaveContextNote={onSaveContextNote}
                            onClose={cancelReply}
                          />
                        )}
                      </AnimatePresence>
                    </Fragment>
                  );
                })}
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
