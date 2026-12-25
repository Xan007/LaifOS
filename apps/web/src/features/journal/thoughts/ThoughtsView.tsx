import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  inferRecentEmotionalContext,
  matchWritingsForMoment,
  type EmotionGuideEntry,
  type RecentEntryLike,
  type Thought,
} from '@laifos/core';
import { useBackHandler } from '../../../lib/navigation-history';
import { useImmersiveMode } from '../../../lib/immersive-mode';
import { timing } from '../../../lib/motion';
import type { JournalEmotion } from '../types';
import { ThoughtReadView } from './ThoughtReadView';
import { ThoughtWriteView, type ThoughtDraft } from './ThoughtWriteView';
import { CurrentMomentPicker } from './CurrentMomentPicker';
import { ThoughtsListSection } from './ThoughtsListSection';
import { ThoughtsMomentHero } from './ThoughtsMomentHero';
import { thoughtBodyToPlainText } from './thoughtContent';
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
  useImmersiveMode(isDetailOpen, 'thoughts-detail');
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
    <AnimatePresence mode="popLayout" initial={false}>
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
          <ThoughtsMomentHero
            thoughtsCount={thoughts.length}
            recommended={recommended}
            contextLabel={contextLabel}
            manualMoments={manualMoments}
            recentSource={recentContext.source}
            reduced={reduced}
            onStartPreset={(presetReadWhen) => setMode({ kind: 'write', presetReadWhen })}
            onResetManual={() => {
              setManualMoments([]);
              setManualQuery('');
              setExcludedIds([]);
            }}
            onRead={(id) => setMode({ kind: 'read', id })}
            onOpenPicker={() => {
              setPickerAiOpen(false);
              setPickerOpen(true);
            }}
            onNextOption={handleNextOption}
            onOpenAiPicker={() => {
              setPickerAiOpen(true);
              setPickerOpen(true);
            }}
          />

          {thoughts.length > 0 && (
            <ThoughtsListSection
              filtered={filtered}
              hasHelpful={hasHelpful}
              listSort={listSort}
              setListSort={setListSort}
              searchOpen={searchOpen}
              setSearchOpen={setSearchOpen}
              query={query}
              setQuery={setQuery}
              reduced={reduced}
              onSelectThought={(id) => setMode({ kind: 'read', id })}
            />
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
