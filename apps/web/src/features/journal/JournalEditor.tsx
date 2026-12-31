import { useArrivalFocus } from '../today/arrival/ArrivalFocus';
import { ContextHistory } from './hooks/useContextTags';
import { lazy, useCallback, useEffect, useRef, useState } from 'react';
import { LoadSurface } from '../../components/ui/LoadSurface';
import { SwipeableSubTabs } from '../../components/ui/SwipeableSubTabs';
import { useWorkspaceHeader } from '../../components/layout/WorkspaceHeaderContext';
import { useBackHandler } from '../../lib/navigation-history';
import type { AiChatRequest, AiChatResponse, Thought } from '@laifos/core';
import { MotionConfig } from 'motion/react';
import type { EntryCanvasProps, JournalEntry, JournalSession, ThoughtsWorkspaceState } from './types';
export type { ThoughtsWorkspaceState };
import { type JournalChatContext } from './journal';
import { JournalWorkspaceHeader } from './JournalWorkspaceHeader';
import { JournalEntriesPane } from './JournalEntriesPane';
import { useDemoThoughts } from './thoughts/mocks/thoughts';
import { thoughtBodyToPlainText } from './thoughts/thoughtContent';
import './journal.css';
import { demoAnalysis } from './mocks/demoAnalysis';
import { useJournal } from './hooks/useJournal';

const EmotionMapView = lazy(() =>
  import('./map/EmotionMapView').then((m) => ({ default: m.EmotionMapView })),
);
const ThoughtsView = lazy(() =>
  import('./thoughts/ThoughtsView').then((m) => ({ default: m.ThoughtsView })),
);

interface JournalEditorProps {
  session?: React.RefObject<JournalSession | null>;
  dark?: boolean;
  subView?: 'entries' | 'thoughts' | 'map';
  onSubViewChange?: (next: 'entries' | 'thoughts' | 'map') => void;
  selectedThoughtId?: string | null;
  onSelectThoughtId?: (id: string | null) => void;
  thoughtsState?: ThoughtsWorkspaceState;
  createEntryRequestKey?: number;
  onContinueInChat?: (context: JournalChatContext) => void;
}
export function JournalEditor({
  dark = true, subView, onSubViewChange, selectedThoughtId, onSelectThoughtId,
  thoughtsState, createEntryRequestKey, onContinueInChat, session,
}: JournalEditorProps) {
  const state = useJournal(session);
  return (
    <JournalWorkspace
      demo hasConfiguredModel runChat={demoAnalysis}
      state={state} dark={dark} subView={subView} onSubViewChange={onSubViewChange}
      selectedThoughtId={selectedThoughtId} onSelectThoughtId={onSelectThoughtId}
      thoughtsState={thoughtsState} createEntryRequestKey={createEntryRequestKey}
      onContinueInChat={onContinueInChat}
    />
  );
}

type WorkspaceState = Omit<ReturnType<typeof useJournal>, 'selectedEntry'> & {
  selectedEntry: JournalEntry | null;
};

export function JournalWorkspace({
  state, subView: controlledSubView, onSubViewChange, selectedThoughtId, onSelectThoughtId,
  dark, onContinueInChat, renderOpinion, empty, customTriggerTags, onCreateTriggerTag,
  runChat, hasConfiguredModel, demo = false,
  thoughtsState, onOpenSettings, createEntryRequestKey = 0,
}: {
  state: WorkspaceState;
  subView?: 'entries' | 'thoughts' | 'map';
  onSubViewChange?: (next: 'entries' | 'thoughts' | 'map') => void;
  selectedThoughtId?: string | null;
  onSelectThoughtId?: (id: string | null) => void;
  dark: boolean;
  onContinueInChat?: JournalEditorProps['onContinueInChat'];
  renderOpinion?: EntryCanvasProps['renderOpinion'];
  empty?: React.ReactNode;
  customTriggerTags?: readonly string[];
  onCreateTriggerTag?: (tag: string) => void;
  runChat?: (request: AiChatRequest) => Promise<AiChatResponse>;
  hasConfiguredModel?: boolean;
  demo?: boolean;
  thoughtsState?: ThoughtsWorkspaceState;
  onOpenSettings?: () => void;
  createEntryRequestKey?: number;
}) {
  const [localSubView, setLocalSubView] = useState<'entries' | 'thoughts' | 'map'>('entries');
  const focused = useArrivalFocus();
  const subView = controlledSubView ?? localSubView;
  const setSubView = useCallback(
    (next: 'entries' | 'thoughts' | 'map') => {
      setLocalSubView(next);
      onSubViewChange?.(next);
    },
    [onSubViewChange],
  );
  useBackHandler(
    !onSubViewChange && subView !== 'entries',
    () => setLocalSubView('entries'),
    'journal-subview',
  );
  const demoThoughts = useDemoThoughts();
  const activeThoughts = thoughtsState ?? demoThoughts;
  const [thoughtDetailOpen, setThoughtDetailOpen] = useState(false);
  const [createThoughtKey, setCreateThoughtKey] = useState(0);
  const [localSelectedThoughtId, setLocalSelectedThoughtId] = useState<string | null>(null);
  const [initialThoughtDraft, setInitialThoughtDraft] = useState<Partial<Thought> | null>(null);
  const activeSelectedThoughtId = selectedThoughtId !== undefined ? selectedThoughtId : localSelectedThoughtId;
  const handleSelectThought = useCallback(
    (id: string | null) => {
      setLocalSelectedThoughtId(id);
      onSelectThoughtId?.(id);
    },
    [onSelectThoughtId],
  );
  const {
    isDesktop,
    entries,
    setMobileScreen,
    emotions,
    selectedEntry,
    handleSelectEntry,
    handleNewEntry,
    handleCreateEmotion,
  } = state;

  const lastCreateEntryKey = useRef(focused && demo ? 0 : createEntryRequestKey);
  useEffect(() => {
    if (createEntryRequestKey > lastCreateEntryKey.current) {
      lastCreateEntryKey.current = createEntryRequestKey;
      handleNewEntry();
      setSubView('entries');
    }
  }, [createEntryRequestKey]); // eslint-disable-line react-hooks/exhaustive-deps

  useWorkspaceHeader(
    subView === 'map'
      ? {
          breadcrumbs: [
            { id: 'journal', label: 'Diario', onClick: () => setSubView('entries') },
            { id: 'map', label: 'Mapa' },
          ],
        }
      : null,
  );

  useBackHandler(
    subView === 'entries' && !isDesktop && state.mobileScreen === 'editor' && !!selectedEntry,
    () => setMobileScreen('history'),
    'journal-mobile-editor',
    'page',
  );

  const handleOpenFromMap = (entryId: string) => {
    handleSelectEntry(entryId);
    setSubView('entries');
  };

  const handleSaveEntryAsThought = useCallback(
    (entry: JournalEntry) => {
      const sanitizedHtml = entry.contentHtml.replace(
        /<div[^>]*data-private-block[^>]*>[\s\S]*?<\/div>/gi,
        '',
      );
      const emotionLabels = entry.emotions
        .map((id) => emotions.find((item) => item.id === id)?.label ?? id)
        .filter(Boolean);
      const plain = thoughtBodyToPlainText(sanitizedHtml).trim();
      setInitialThoughtDraft({
        title: entry.title.trim(),
        body: plain ? sanitizedHtml : '',
        linkedEmotions: emotionLabels,
      });
      handleSelectThought(null);
      setSubView('thoughts');
    },
    [emotions, handleSelectThought, setSubView],
  );

  const handleOpenThoughtInShell = useCallback(
    (thought: Thought) => {
      handleSelectThought(thought.id);
      setSubView('thoughts');
    },
    [handleSelectThought, setSubView],
  );

  return (
    <MotionConfig reducedMotion="user">
      <ContextHistory.Provider value={entries}>
      <div className="workspace-page">
        {!focused && <JournalWorkspaceHeader
          subView={subView}
          setSubView={setSubView}
          thoughtDetailOpen={thoughtDetailOpen}
          onNewThought={() => setCreateThoughtKey((prev) => prev + 1)}
          onNewEntry={handleNewEntry}
        />}

        <SwipeableSubTabs
          tabs={['entries', 'thoughts', 'map'] as const}
          active={subView}
          onChange={setSubView}
          disabled={!!focused || thoughtDetailOpen}
        >
          {subView === 'thoughts' ? (
            <LoadSurface key="journal-thoughts" kind="thoughts" defer>
              <ThoughtsView
                thoughts={activeThoughts.thoughts}
                emotions={emotions}
                recentEntries={entries}
                selectedThoughtId={activeSelectedThoughtId}
                onSelectThoughtId={handleSelectThought}
                initialWriteDraft={initialThoughtDraft}
                onClearInitialWriteDraft={() => setInitialThoughtDraft(null)}
                onNavigateToEntries={() => setSubView('entries')}
                onCreateEmotion={handleCreateEmotion}
                onCreate={activeThoughts.createThought}
                onUpdate={activeThoughts.updateThought}
                onDelete={activeThoughts.deleteThought}
                onMarkHelpful={activeThoughts.markHelpful}
                onAppendPostscript={activeThoughts.appendPostscript}
                createRequestKey={createThoughtKey}
                onDetailOpenChange={setThoughtDetailOpen}
                runChat={runChat}
                hasConfiguredModel={hasConfiguredModel}
                demo={demo}
                onOpenSettings={onOpenSettings}
              />
            </LoadSurface>
          ) : subView === 'map' ? (
            <LoadSurface key="journal-map" kind="map" defer>
              <EmotionMapView
                onOpenSettings={onOpenSettings}
                entries={entries}
                emotions={emotions}
                onOpenEntry={handleOpenFromMap}
                runChat={runChat}
                hasConfiguredModel={hasConfiguredModel}
              />
            </LoadSurface>
          ) : (
            <JournalEntriesPane
              state={state}
              dark={dark}
              renderOpinion={renderOpinion}
              empty={empty}
              customTriggerTags={customTriggerTags}
              onCreateTriggerTag={onCreateTriggerTag}
              runChat={runChat}
              hasConfiguredModel={hasConfiguredModel}
              onContinueInChat={onContinueInChat}
              thoughts={activeThoughts.thoughts}
              onOpenThought={handleOpenThoughtInShell}
              onSaveAsThought={handleSaveEntryAsThought}
            />
          )}
        </SwipeableSubTabs>
      </div>
      </ContextHistory.Provider>
    </MotionConfig>
  );
}
