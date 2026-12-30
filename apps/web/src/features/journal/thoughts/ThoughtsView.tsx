import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type { RecentEntryLike, Thought, ThoughtRereadMode } from '@laifos/core';
import { useWorkspaceShell } from '../../../components/layout/WorkspaceHeaderContext';
import { Button } from '../../../components/ui/Controls';
import { useBackHandler } from '../../../lib/navigation-history';
import { useImmersiveMode } from '../../../lib/immersive-mode';
import { timing } from '../../../lib/motion';
import type { JournalEmotion } from '../types';
import { ThoughtReadView } from './ThoughtReadView';
import { ThoughtWriteView, type ThoughtDraft } from './ThoughtWriteView';
import { CurrentMomentPicker } from './CurrentMomentPicker';
import { ThoughtsListSection } from './ThoughtsListSection';
import { ThoughtsMomentHero } from './ThoughtsMomentHero';
import { getThoughtHeadline } from './thoughtContent';
import type { ThoughtRunChat } from './thoughtAi';
import { useThoughtWorkspaceHeader } from './useThoughtWorkspaceHeader';
import { useThoughtsListState } from './useThoughtsListState';

type ThoughtsMode =
  | { kind: 'list' }
  | { kind: 'read'; id: string }
  | { kind: 'write'; id?: string; draft?: Partial<Thought> };

export function ThoughtsView({
  thoughts, emotions, recentEntries = [], selectedThoughtId, onSelectThoughtId,
  initialWriteDraft, onClearInitialWriteDraft, onNavigateToEntries,
  onCreateEmotion, onCreate, onUpdate, onDelete, onMarkHelpful, onAppendPostscript,
  createRequestKey = 0, onDetailOpenChange, runChat, hasConfiguredModel = false, demo = false, onOpenSettings,
}: {
  thoughts: readonly Thought[];
  emotions: JournalEmotion[];
  recentEntries?: readonly RecentEntryLike[];
  selectedThoughtId?: string | null;
  onSelectThoughtId?: (id: string | null) => void;
  initialWriteDraft?: Partial<Thought> | null;
  onClearInitialWriteDraft?: () => void;
  onNavigateToEntries?: () => void;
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
  const { isDesktop, setTempAutoCollapsed } = useWorkspaceShell();
  const [mode, setMode] = useState<ThoughtsMode>(() =>
    initialWriteDraft
      ? { kind: 'write', draft: initialWriteDraft }
      : selectedThoughtId
        ? { kind: 'read', id: selectedThoughtId }
        : { kind: 'list' },
  );
  const [focusMode, setFocusMode] = useState(false);
  const [showFormat, setShowFormat] = useState(false);
  const [writeTitle, setWriteTitle] = useState('');
  const [writeSaveState, setWriteSaveState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const finishWriteRef = useRef<((target?: 'read' | 'list') => Promise<void>) | null>(null);
  const list = useThoughtsListState({ thoughts, recentEntries, catalog: emotions, demo });

  const goList = useCallback(() => {
    setMode({ kind: 'list' });
    setFocusMode(false);
    setShowFormat(false);
    onSelectThoughtId?.(null);
  }, [onSelectThoughtId]);

  const openRead = useCallback(
    (id: string) => {
      setMode({ kind: 'read', id });
      setShowFormat(false);
      onSelectThoughtId?.(id);
    },
    [onSelectThoughtId],
  );

  const openWrite = useCallback(
    (opts?: { id?: string; draft?: Partial<Thought> }) => {
      const target = opts?.id ? thoughts.find((t) => t.id === opts.id) : null;
      setWriteTitle(target?.title ?? opts?.draft?.title ?? '');
      setShowFormat(false);
      setMode({ kind: 'write', id: opts?.id, draft: opts?.draft });
    },
    [thoughts],
  );

  const prevSelectedIdRef = useRef<string | null | undefined>(selectedThoughtId);
  useEffect(() => {
    if (selectedThoughtId === prevSelectedIdRef.current) return;
    prevSelectedIdRef.current = selectedThoughtId;
    if (selectedThoughtId) {
      setMode({ kind: 'read', id: selectedThoughtId });
    }
  }, [selectedThoughtId]);

  useEffect(() => {
    const onGoListEvent = () => {
      if (finishWriteRef.current) void finishWriteRef.current('list');
      else goList();
    };
    window.addEventListener('laifos:thoughts-go-list', onGoListEvent);
    return () => window.removeEventListener('laifos:thoughts-go-list', onGoListEvent);
  }, [goList]);

  useEffect(() => {
    if (!initialWriteDraft) return;
    setMode({ kind: 'write', draft: initialWriteDraft });
    onClearInitialWriteDraft?.();
  }, [initialWriteDraft, onClearInitialWriteDraft]);

  const lastCreateKey = useRef(createRequestKey);
  useEffect(() => {
    if (createRequestKey > 0 && createRequestKey !== lastCreateKey.current) {
      lastCreateKey.current = createRequestKey;
      openWrite();
    }
  }, [createRequestKey, openWrite]);

  const isDetailOpen = mode.kind !== 'list';
  useImmersiveMode(!isDesktop && isDetailOpen, 'thoughts-detail');
  useEffect(() => {
    setTempAutoCollapsed(isDesktop && isDetailOpen && focusMode);
    return () => setTempAutoCollapsed(false);
  }, [isDesktop, isDetailOpen, focusMode, setTempAutoCollapsed]);

  useEffect(() => {
    onDetailOpenChange?.(isDetailOpen);
    return () => onDetailOpenChange?.(false);
  }, [isDetailOpen, onDetailOpenChange]);

  useBackHandler(isDetailOpen, () => {
    if (mode.kind === 'write' && finishWriteRef.current) {
      void finishWriteRef.current();
    } else {
      goList();
    }
  }, 'thoughts-submode');

  const activeThought = useMemo(
    () => (mode.kind === 'read' || (mode.kind === 'write' && mode.id) ? thoughts.find((t) => t.id === mode.id) ?? null : null),
    [mode, thoughts],
  );

  const handleTogglePin = useCallback(
    async (thought: Thought) => {
      await onUpdate(thought.id, { pinned: !thought.pinned });
    },
    [onUpdate],
  );

  const handleChangeMode = useCallback(
    async (thought: Thought, nextMode: ThoughtRereadMode) => {
      await onUpdate(thought.id, { rereadMode: nextMode });
    },
    [onUpdate],
  );

  const handleDuplicate = useCallback(
    async (thought: Thought) => {
      const baseTitle = thought.title.trim() || getThoughtHeadline(thought);
      const copy = await onCreate({
        title: `${baseTitle.slice(0, 232)} (copia)`,
        rereadMode: thought.rereadMode,
        body: thought.body,
        readWhen: thought.readWhen ?? '',
        linkedEmotions: thought.linkedEmotions ?? [],
        linkedTriggers: thought.linkedTriggers ?? [],
        topics: thought.topics ?? [],
        tinyStep: thought.tinyStep ?? '',
      });
      openRead(copy.id);
    },
    [onCreate, openRead],
  );

  const handleDeleteThought = useCallback(
    async (id: string) => {
      await onDelete(id);
      goList();
    },
    [onDelete, goList],
  );

  useThoughtWorkspaceHeader({
    modeKind: mode.kind,
    activeThought,
    writeTitle,
    writeSaveState,
    focusMode,
    onToggleFocus: () => setFocusMode((v) => !v),
    onNavigateToEntries,
    onGoList: () => {
      if (mode.kind === 'write' && finishWriteRef.current) void finishWriteRef.current('list');
      else goList();
    },
    onOpenWrite: (id) => openWrite(id ? { id } : undefined),
    onFinishWrite: () => {
      if (finishWriteRef.current) void finishWriteRef.current('read');
      else goList();
    },
    onTogglePin: handleTogglePin,
    onChangeMode: handleChangeMode,
    onDuplicate: handleDuplicate,
    onDelete: handleDeleteThought,
  });

  const showPicker = (ai: boolean) => { list.setPickerAiOpen(ai); list.setPickerOpen(true); };
  const resetManual = () => list.applyMoment([]);

  return (
    <AnimatePresence mode="wait" initial={false}>
      {mode.kind === 'read' && activeThought ? (
        <motion.div key={`read-${activeThought.id}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={timing.quick} className="w-full">
          <ThoughtReadView
            thought={activeThought} hideDesktopHeader onBack={goList}
            onEdit={() => openWrite({ id: activeThought.id })}
            onTogglePin={handleTogglePin} onChangeMode={handleChangeMode}
            onDuplicate={handleDuplicate} onDelete={handleDeleteThought}
            onMarkHelpful={onMarkHelpful} onAppendPostscript={onAppendPostscript}
          />
        </motion.div>
      ) : mode.kind === 'write' ? (
        <motion.div key={`write-${mode.id ?? 'new'}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={timing.quick} className="w-full">
          <ThoughtWriteView
            initial={activeThought ?? mode.draft} emotions={emotions}
            onCreateEmotion={onCreateEmotion} onCreate={onCreate} onUpdate={onUpdate}
            runChat={runChat} hasConfiguredModel={hasConfiguredModel} demo={demo} onOpenSettings={onOpenSettings}
            hideDesktopHeader showFormat={showFormat} onToggleFormat={() => setShowFormat((v) => !v)}
            onTitleChange={setWriteTitle} onSaveStateChange={setWriteSaveState} finishRef={finishWriteRef}
            onDone={(savedId, target) => (target === 'list' || !savedId ? goList() : openRead(savedId))}
          />
        </motion.div>
      ) : (
        <motion.div
          key="thoughts-list"
          initial={reduced ? { opacity: 0 } : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
          transition={timing.quick}
          className="mx-auto w-full max-w-2xl space-y-4 pb-12"
        >
          {thoughts.length > 0 && !list.recommended && (
            <div className="flex items-center gap-5 text-sm text-[var(--ink-soft)]">
              <Button className="min-h-11 cursor-pointer" onClick={() => showPicker(false)}>Mi momento</Button>
              <Button className="min-h-11 cursor-pointer text-[var(--accent)]" onClick={() => showPicker(true)}>Buscar con IA</Button>
              {list.manual && <Button onClick={resetManual}>Volver a hoy</Button>}
            </div>
          )}

          <ThoughtsMomentHero
            manual={list.manual}
            hasNext={list.hasNext}
            thoughtsCount={thoughts.length}
            recommended={list.recommended}
            contextLabel={list.contextLabel}
            manualMoments={list.manualMoments}
            recentSource={list.recentContext.source}
            reduced={reduced}
            onStartPreset={(presetReadWhen, presetMode) =>
              openWrite({ draft: { readWhen: presetReadWhen, rereadMode: presetMode } })
            }
            onResetManual={resetManual}
            onRead={openRead}
            onOpenPicker={() => showPicker(false)}
            onNextOption={() => {
              if (!list.recommended) return;
              const recId = list.recommended.thought.id;
              list.setExcludedIds((prev) => [...prev, recId]);
            }}
            onOpenAiPicker={() => showPicker(true)}
          />

          {thoughts.length > 0 && (
            <ThoughtsListSection
              filtered={list.filtered} hasHelpful={list.hasHelpful} hasUntilReady={list.hasUntilReady}
              listSort={list.listSort} setListSort={list.setListSort}
              searchOpen={list.searchOpen} setSearchOpen={list.setSearchOpen}
              query={list.query} setQuery={list.setQuery}
              reduced={reduced}
              onSelectThought={openRead}
            />
          )}

          <CurrentMomentPicker
            open={list.pickerOpen} initialEmotions={list.manualMoments} initialQuery={list.manualQuery}
            initialAiOpen={list.pickerAiOpen} thoughts={thoughts} runChat={runChat}
            hasConfiguredModel={hasConfiguredModel} demo={demo} onOpenSettings={onOpenSettings}
            onApplyMoment={list.applyMoment}
            onReadThought={(thought, guides, queryText) => {
              if (guides.length || queryText) list.applyMoment(guides, queryText);
              openRead(thought.id);
            }}
            onClose={() => list.setPickerOpen(false)}
          />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
