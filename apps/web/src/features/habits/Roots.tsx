import { Fragment, useRef, useState, type FormEvent } from 'react';
import type { HabitRoot } from '@laifos/core';
import { ArrowUp, Check, ChevronDown, X } from 'lucide-react';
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
  const workingRoots = roots.filter((root) => root.status === 'working' && root.text.trim().length > 0);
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
    <section aria-label="Raíces" className="mt-6">
      <header className="mb-2 flex min-h-11 items-center justify-between gap-4">
        <div className="flex items-baseline gap-2.5">
          <h3 className="text-base font-semibold">Raíces</h3>
          {roots.length > 0 && (
            <span className="text-xs text-[var(--ink-faint)]">
              {roots.length}
            </span>
          )}
        </div>
      </header>

      {workingRoots.length > 0 && (
        <div className="mb-4 border-y border-[var(--line)] py-3">
          <div className="mb-1.5 flex items-baseline justify-between gap-2">
            <p className="text-xs font-medium text-[var(--accent)]">Lo que ya te funciona</p>
            <span className="text-[11px] text-[var(--ink-faint)]">
              +1 día extra antes de secarse
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {workingRoots.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={selectedRootId === item.id}
                onClick={() => {
                  onSelectRoot?.(selectedRootId === item.id ? undefined : item.id);
                  document.getElementById(`root-${item.id}`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
                }}
                className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-left text-xs font-medium transition-colors ${
                  selectedRootId === item.id
                    ? 'border-[var(--accent)] bg-[var(--bg-inset)] text-[var(--ink)]'
                    : 'border-[var(--line)] text-[var(--ink)] hover:bg-[var(--bg-inset)]'
                }`}
              >
                <Check size={12} className="shrink-0 text-[var(--accent)]" aria-hidden="true" />
                <span className="wrap-anywhere">{item.text}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <form onSubmit={submitFriction} className="mb-4 flex items-center gap-2">
        <Input
          ref={input}
          value={draft}
          maxLength={1000}
          enterKeyHint="send"
          aria-label="Hoy me costó"
          placeholder="Hoy me costó…"
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && draft) {
              event.preventDefault();
              clearDraft();
            }
          }}
          className="h-11 min-w-0 flex-1 rounded-xl bg-[var(--bg-inset)] px-3 text-base placeholder:text-[var(--ink-soft)] sm:text-sm"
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

      {visibleThreads.length > 0 && (
        <div className="space-y-2">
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
