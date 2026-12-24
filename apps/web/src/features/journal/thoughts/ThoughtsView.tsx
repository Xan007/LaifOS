import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowUpRight, Search, X } from 'lucide-react';
import {
  inferRecentEmotionalContext,
  matchWritingsForMoment,
  type EmotionGuideEntry,
  type RecentEntryLike,
  type Thought,
} from '@laifos/core';
import { useBackHandler } from '../../../lib/navigation-history';
import { springs, timing } from '../../../lib/motion';
import { Button, IconButton } from '../../../components/ui/Controls';
import type { JournalEmotion } from '../types';
import { ThoughtReadView } from './ThoughtReadView';
import { ThoughtWriteView, type ThoughtDraft } from './ThoughtWriteView';
import { CurrentMomentPicker } from './CurrentMomentPicker';
import { getThoughtExcerpt, getThoughtHeadline, thoughtBodyToPlainText } from './thoughtContent';
import type { ThoughtRunChat } from './thoughtAi';
import { getDemoRecentEntries } from './mocks/thoughts';

type ThoughtsMode =
  | { kind: 'list' }
  | { kind: 'read'; id: string }
  | { kind: 'write'; id?: string; presetReadWhen?: string };

export function ThoughtsView({
  thoughts,
  emotions,
  recentEntries = [],
  onCreateEmotion,
  onCreate,
  onUpdate,
  onDelete,
  onMarkHelpful,
  onAppendPostscript,
  createRequestKey = 0,
  onDetailOpenChange,
  runChat,
  hasConfiguredModel = false,
  demo = false,
  onOpenSettings,
}: {
  thoughts: readonly Thought[];
  emotions: JournalEmotion[];
  recentEntries?: readonly RecentEntryLike[];
  onCreateEmotion: (label: string) => JournalEmotion;
  onCreate: (draft: ThoughtDraft) => Promise<Thought> | Thought;
  onUpdate: (id: string, patch: Partial<Omit<Thought, 'id' | 'createdAt'>>) => Promise<void> | void;
  onDelete: (id: string) => Promise<void> | void;
  onMarkHelpful: (id: string) => Promise<void> | void;
  onAppendPostscript: (id: string, text: string) => Promise<void> | void;
  createRequestKey?: number;
  onDetailOpenChange?: (open: boolean) => void;
  runChat?: ThoughtRunChat;
  hasConfiguredModel?: boolean;
  demo?: boolean;
  onOpenSettings?: () => void;
}) {
  const reduced = useReducedMotion();
  const [mode, setMode] = useState<ThoughtsMode>({ kind: 'list' });
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [listSort, setListSort] = useState<'all' | 'helpful'>('all');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerAiOpen, setPickerAiOpen] = useState(false);
  const [manualMoments, setManualMoments] = useState<EmotionGuideEntry[]>([]);
  const [manualQuery, setManualQuery] = useState('');
  const [excludedIds, setExcludedIds] = useState<string[]>([]);

  const lastCreateKey = useRef(createRequestKey);
  useEffect(() => {
    if (createRequestKey > 0 && createRequestKey !== lastCreateKey.current) {
      lastCreateKey.current = createRequestKey;
      setMode({ kind: 'write' });
    }
  }, [createRequestKey]);

  const isDetailOpen = mode.kind !== 'list';
  useEffect(() => {
    onDetailOpenChange?.(isDetailOpen);
    return () => {
      onDetailOpenChange?.(false);
    };
  }, [isDetailOpen, onDetailOpenChange]);

  useBackHandler(isDetailOpen, () => setMode({ kind: 'list' }), 'thoughts-submode');

  const activeThought = useMemo(
    () => (mode.kind === 'read' || (mode.kind === 'write' && mode.id) ? thoughts.find((t) => t.id === mode.id) ?? null : null),
    [mode, thoughts],
  );

  const recentContext = useMemo(() => {
    const inferred = inferRecentEmotionalContext(recentEntries);
    if (inferred.source !== 'none' || !demo) return inferred;
    return inferRecentEmotionalContext(getDemoRecentEntries());
  }, [recentEntries, demo]);

  const recommended = useMemo(() => {
    if (thoughts.length === 0) return null;
    const avgCoords = manualMoments.length > 0
      ? {
          valence: manualMoments.reduce((acc, g) => acc + g.coords.x, 0) / manualMoments.length,
          energy: manualMoments.reduce((acc, g) => acc + g.coords.y, 0) / manualMoments.length,
        }
      : undefined;
    const matchInput = manualMoments.length > 0
      ? {
          emotions: manualMoments.map((m) => m.label),
          coords: avgCoords,
          queryText: manualQuery || undefined,
          excludeIds: excludedIds,
          limit: 1,
        }
      : {
          emotions: recentContext.emotions,
          triggers: recentContext.triggers,
          excludeIds: excludedIds,
          limit: 1,
        };
    const next = matchWritingsForMoment(matchInput, thoughts)[0];
    if (next) return next;
    // Cycle back to the top match if all thoughts were rotated through
    return matchWritingsForMoment({ ...matchInput, excludeIds: [] }, thoughts)[0] ?? null;
  }, [thoughts, manualMoments, manualQuery, recentContext, excludedIds]);

  const hasHelpful = useMemo(
    () => thoughts.length > 1 && thoughts.some((item) => (item.helpfulCount ?? 0) > 0),
    [thoughts],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = thoughts.filter((item) => {
      if (listSort === 'helpful' && (item.helpfulCount ?? 0) === 0) return false;
      if (!q) return true;
      const hay = [
        item.title,
        item.readWhen ?? '',
        item.anchorQuote ?? '',
        thoughtBodyToPlainText(item.body),
        ...(item.topics ?? []),
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
    if (listSort === 'helpful') {
      return list.slice().sort((a, b) => (b.helpfulCount ?? 0) - (a.helpfulCount ?? 0));
    }
    return list;
  }, [thoughts, listSort, query]);

  const handleNextOption = () => {
    if (!recommended) return;
    if (excludedIds.length + 1 >= thoughts.length) {
      setExcludedIds([]);
    } else {
      setExcludedIds((prev) => [...prev, recommended.thought.id]);
    }
  };

  const formatMoments = (items: readonly EmotionGuideEntry[]) => {
    const names = items.map((m) => m.label.toLowerCase());
    if (names.length === 1) return names[0]!;
    if (names.length === 2) return `${names[0]} y ${names[1]}`;
    return `${names.slice(0, -1).join(', ')} y ${names.at(-1)}`;
  };

  const contextLabel = manualMoments.length > 0
    ? `Para cuando sientes ${formatMoments(manualMoments)}`
    : recentContext.label || 'Un escrito tuyo para tener a mano';

  return (
    <AnimatePresence mode="wait" initial={false}>
      {mode.kind === 'read' && activeThought ? (
        <ThoughtReadView
          key={`read-${activeThought.id}`}
          thought={activeThought}
          onBack={() => setMode({ kind: 'list' })}
          onEdit={() => setMode({ kind: 'write', id: activeThought.id })}
          onDelete={async (id) => {
            await onDelete(id);
            setMode({ kind: 'list' });
          }}
          onMarkHelpful={onMarkHelpful}
          onAppendPostscript={onAppendPostscript}
        />
      ) : mode.kind === 'write' ? (
        <ThoughtWriteView
          key={`write-${mode.id ?? mode.presetReadWhen ?? 'new'}`}
          initial={activeThought ?? (mode.presetReadWhen ? { readWhen: mode.presetReadWhen } : undefined)}
          emotions={emotions}
          onCreateEmotion={onCreateEmotion}
          onCreate={onCreate}
          onUpdate={onUpdate}
          runChat={runChat}
          hasConfiguredModel={hasConfiguredModel}
          demo={demo}
          onOpenSettings={onOpenSettings}
          onDone={(savedId) => {
            if (savedId && activeThought) {
              setMode({ kind: 'read', id: savedId });
            } else {
              setMode({ kind: 'list' });
            }
          }}
        />
      ) : (
        <motion.div
          key="thoughts-list"
          initial={reduced ? { opacity: 0 } : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
          transition={timing.quick}
          className="mx-auto w-full max-w-[720px] space-y-8 pb-12"
        >
          {/* Block 1: Protagonist "Para este momento" */}
          <section className="rounded-3xl bg-[var(--bg-elevated)] p-4 sm:p-6">
            {thoughts.length === 0 ? (
              <div className="space-y-4">
                <p className="text-xs font-medium text-[var(--ink-faint)]">Para este momento</p>
                <p className="text-sm text-[var(--ink-soft)]">
                  Aún no tienes escritos. Empieza con uno para dejarte algo claro cuando lo necesites:
                </p>
                <div className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
                  {[
                    'Una idea que no quiero olvidar',
                    'Algo que aprendí esta semana',
                    'Algo que me gustaría recordar',
                  ].map((prompt) => (
                    <motion.button
                      key={prompt}
                      type="button"
                      whileHover={reduced ? undefined : { x: 2 }}
                      whileTap={reduced ? undefined : { scale: 0.99 }}
                      transition={springs.snappy}
                      onClick={() => setMode({ kind: 'write', presetReadWhen: prompt })}
                      className="flex w-full cursor-pointer items-center justify-between gap-3 py-3 text-left text-sm text-[var(--ink)] transition-colors hover:text-[var(--accent)]"
                    >
                      <span>{prompt}</span>
                      <ArrowUpRight className="h-4 w-4 shrink-0 text-[var(--ink-faint)]" aria-hidden="true" />
                    </motion.button>
                  ))}
                </div>
              </div>
            ) : recommended ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs text-[var(--ink-faint)]">{contextLabel}</p>
                  {manualMoments.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setManualMoments([]);
                        setManualQuery('');
                        setExcludedIds([]);
                      }}
                      className="cursor-pointer text-xs text-[var(--ink-faint)] hover:text-[var(--ink-soft)]"
                    >
                      Automático
                    </button>
                  )}
                </div>

                <AnimatePresence mode="wait" initial={false}>
                  <motion.button
                    key={recommended.thought.id}
                    type="button"
                    initial={reduced ? { opacity: 0 } : { opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
                    transition={timing.quick}
                    onClick={() => setMode({ kind: 'read', id: recommended.thought.id })}
                    className="group block w-full cursor-pointer space-y-1.5 text-left"
                  >
                    <h2 className="text-xl font-semibold tracking-[-0.025em] text-[var(--ink)] transition-colors group-hover:text-[var(--accent)] sm:text-[22px]">
                      {getThoughtHeadline(recommended.thought)}
                    </h2>
                    <p className="line-clamp-2 text-sm leading-relaxed text-[var(--ink-soft)]">
                      {getThoughtExcerpt(recommended.thought) || recommended.thought.readWhen}
                    </p>
                  </motion.button>
                </AnimatePresence>

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <Button
                    type="button"
                    variant="primary"
                    onClick={() => {
                      setPickerAiOpen(false);
                      setPickerOpen(true);
                    }}
                    className="inline-flex min-h-11 items-center whitespace-nowrap sm:min-h-9"
                  >
                    {manualMoments.length > 0 || recentContext.source !== 'none' ? 'Me siento distinto ahora' : 'Cómo estoy ahora'}
                  </Button>
                  {thoughts.length >= 2 && (
                    <button
                      type="button"
                      onClick={handleNextOption}
                      className="inline-flex min-h-11 cursor-pointer items-center whitespace-nowrap px-2 text-xs font-medium text-[var(--ink-soft)] transition-colors hover:text-[var(--ink)] sm:min-h-9"
                    >
                      Otra opción
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setPickerAiOpen(true);
                      setPickerOpen(true);
                    }}
                    className="inline-flex min-h-11 cursor-pointer items-center whitespace-nowrap px-2 text-xs text-[var(--ink-faint)] transition-colors hover:text-[var(--ink-soft)] sm:min-h-9"
                  >
                    Pedirle a la IA
                  </button>
                </div>
              </div>
            ) : null}
          </section>

          {/* Block 2: Calm "Tus escritos" list (zero emotion pills) */}
          {thoughts.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-4">
                  <h2 className="text-sm font-medium text-[var(--ink)]">Tus escritos</h2>
                  {hasHelpful && (
                    <div className="flex items-center gap-2 text-xs">
                      <button
                        type="button"
                        aria-pressed={listSort === 'all'}
                        onClick={() => setListSort('all')}
                        className={`cursor-pointer transition-colors ${
                          listSort === 'all' ? 'font-medium text-[var(--ink)]' : 'text-[var(--ink-faint)] hover:text-[var(--ink-soft)]'
                        }`}
                      >
                        Todos
                      </button>
                      <button
                        type="button"
                        aria-pressed={listSort === 'helpful'}
                        onClick={() => setListSort('helpful')}
                        className={`cursor-pointer transition-colors ${
                          listSort === 'helpful' ? 'font-medium text-[var(--ink)]' : 'text-[var(--ink-faint)] hover:text-[var(--ink-soft)]'
                        }`}
                      >
                        Más útiles
                      </button>
                    </div>
                  )}
                </div>

                <IconButton
                  type="button"
                  aria-label={searchOpen ? 'Cerrar búsqueda' : 'Buscar en tus escritos'}
                  onClick={() => {
                    if (searchOpen) {
                      setQuery('');
                      setSearchOpen(false);
                    } else {
                      setSearchOpen(true);
                    }
                  }}
                  className="inline-flex size-11 items-center justify-center rounded-full text-[var(--ink-soft)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--ink)] sm:size-8"
                >
                  {searchOpen ? <X className="h-4 w-4" aria-hidden="true" /> : <Search className="h-4 w-4" aria-hidden="true" />}
                </IconButton>
              </div>

              <AnimatePresence initial={false}>
                {searchOpen && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={timing.quick}
                    className="overflow-hidden"
                  >
                    <input
                      type="text"
                      value={query}
                      onChange={(event) => setQuery(event.target.value)}
                      placeholder="Buscar por título, frase o contenido..."
                      aria-label="Buscar en tus escritos"
                      autoFocus
                      className="mb-2 w-full rounded-xl border border-[var(--line)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-base text-[var(--ink)] placeholder:text-[var(--ink-faint)] focus-visible:outline-none sm:py-2 sm:text-sm"
                    />
                  </motion.div>
                )}
              </AnimatePresence>

              {filtered.length === 0 ? (
                <p className="py-8 text-center text-sm text-[var(--ink-soft)]">
                  No hay escritos que coincidan con esa búsqueda.
                </p>
              ) : (
                <div className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
                  {filtered.map((item) => {
                    const headline = getThoughtHeadline(item);
                    const subline = getThoughtExcerpt(item) || item.readWhen?.trim() || '';
                    return (
                      <motion.button
                        key={item.id}
                        type="button"
                        whileHover={reduced ? undefined : { x: 2 }}
                        whileTap={reduced ? undefined : { scale: 0.99 }}
                        transition={springs.snappy}
                        onClick={() => setMode({ kind: 'read', id: item.id })}
                        className="group flex w-full cursor-pointer items-center justify-between gap-4 py-4 text-left"
                      >
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <p className="truncate text-[15px] font-medium text-[var(--ink)]">{headline}</p>
                          {subline && subline !== headline && (
                            <p className="truncate text-sm text-[var(--ink-soft)]">{subline}</p>
                          )}
                        </div>
                        <ArrowUpRight
                          className="h-4 w-4 shrink-0 text-[var(--ink-faint)] opacity-0 transition-opacity group-hover:opacity-100"
                          aria-hidden="true"
                        />
                      </motion.button>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          <CurrentMomentPicker
            open={pickerOpen}
            initialEmotions={manualMoments}
            initialQuery={manualQuery}
            initialAiOpen={pickerAiOpen}
            thoughts={thoughts}
            runChat={runChat}
            hasConfiguredModel={hasConfiguredModel}
            demo={demo}
            onOpenSettings={onOpenSettings}
            onApplyMoment={(guides, queryText) => {
              setManualMoments(guides);
              setManualQuery(queryText ?? '');
              setExcludedIds([]);
            }}
            onReadThought={(thought, guides, queryText) => {
              if (guides.length > 0) {
                setManualMoments(guides);
                setManualQuery(queryText ?? '');
                setExcludedIds([]);
              }
              setMode({ kind: 'read', id: thought.id });
            }}
            onClose={() => setPickerOpen(false)}
          />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
