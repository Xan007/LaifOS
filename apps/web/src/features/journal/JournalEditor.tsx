import { lazy, useEffect, useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import { Button } from '../../components/ui/Controls';
import { LoadSurface } from '../../components/ui/LoadSurface';
import { SwipeableSubTabs } from '../../components/ui/SwipeableSubTabs';
import { useWorkspaceHeader } from '../../components/layout/WorkspaceHeaderContext';
import { useBackHandler } from '../../lib/navigation-history';
import type { AiChatRequest, AiChatResponse, Thought } from '@laifos/core';
import { MotionConfig } from 'motion/react';
import type { EntryCanvasProps, JournalEntry, JournalSession } from './types';
import { type JournalChatContext } from './journal';
import { JournalWorkspaceHeader } from './JournalWorkspaceHeader';
import { JournalEntriesPane } from './JournalEntriesPane';
import { ThoughtReadModal } from './thoughts/ThoughtReadModal';
import { useDemoThoughts } from './thoughts/mocks/thoughts';
import { findEmotionCheckIn, upsertEmotionCheckIn } from './emotions/emotionCheckIn';
import './journal.css';
import { demoAnalysis } from './mocks/demoAnalysis';
import { useJournal } from './hooks/useJournal';

const EmotionMapView = lazy(() =>
  import('./map/EmotionMapView').then((m) => ({ default: m.EmotionMapView })),
);
const ThoughtsView = lazy(() =>
  import('./thoughts/ThoughtsView').then((m) => ({ default: m.ThoughtsView })),
);

export interface ThoughtsWorkspaceState {
  thoughts: readonly Thought[];
  createThought: (draft: {
    id?: string;
    title: string;
    body: string;
    readWhen: string;
    linkedEmotions: string[];
    linkedTriggers: string[];
    topics: string[];
    tinyStep: string;
  }) => Promise<Thought> | Thought;
  updateThought: (id: string, patch: Partial<Omit<Thought, 'id' | 'createdAt'>>) => Promise<void> | void;
  deleteThought: (id: string) => Promise<void> | void;
  markHelpful: (id: string) => Promise<void> | void;
  appendPostscript: (id: string, text: string) => Promise<void> | void;
}

interface JournalEditorProps {
  session?: React.RefObject<JournalSession | null>;
  dark?: boolean;
  subView?: 'entries' | 'thoughts' | 'map';
  onSubViewChange?: (next: 'entries' | 'thoughts' | 'map') => void;
  createEntryRequestKey?: number;
  onContinueInChat?: (context: JournalChatContext) => void;
}
export function JournalEditor({ dark = true, subView, onSubViewChange, createEntryRequestKey, onContinueInChat, session }: JournalEditorProps) {
  const state = useJournal(session);
  return <JournalWorkspace assistantName="Demo" demo hasConfiguredModel runChat={demoAnalysis} state={state} dark={dark} subView={subView} onSubViewChange={onSubViewChange} createEntryRequestKey={createEntryRequestKey} onContinueInChat={onContinueInChat} />;
}

type WorkspaceState = Omit<ReturnType<typeof useJournal>, 'selectedEntry'> & {
  selectedEntry: JournalEntry | null;
};

export function JournalWorkspace({
  state,
  subView: controlledSubView,
  onSubViewChange,
  dark,
  onContinueInChat,
  renderOpinion,
  empty,
  customTriggerTags,
  onCreateTriggerTag,
  assistantName,
  assistantTone,
  runChat,
  hasConfiguredModel,
  demo = false,
  thoughtsState,
  onOpenSettings,
  createEntryRequestKey = 0,
}: {
  state: WorkspaceState;
  subView?: 'entries' | 'thoughts' | 'map';
  onSubViewChange?: (next: 'entries' | 'thoughts' | 'map') => void;
  dark: boolean;
  onContinueInChat?: JournalEditorProps['onContinueInChat'];
  renderOpinion?: EntryCanvasProps['renderOpinion'];
  empty?: React.ReactNode;
  customTriggerTags?: readonly string[];
  onCreateTriggerTag?: (tag: string) => void;
  assistantName?: string;
  assistantTone?: string;
  runChat?: (request: AiChatRequest) => Promise<AiChatResponse>;
  hasConfiguredModel?: boolean;
  demo?: boolean;
  thoughtsState?: ThoughtsWorkspaceState;
  onOpenSettings?: () => void;
  createEntryRequestKey?: number;
}) {
  const [localSubView, setLocalSubView] = useState<'entries' | 'thoughts' | 'map'>('entries');
  const subView = controlledSubView ?? localSubView;
  const setSubView = (next: 'entries' | 'thoughts' | 'map') => {
    setLocalSubView(next);
    onSubViewChange?.(next);
  };
  useBackHandler(
    !onSubViewChange && subView !== 'entries',
    () => setLocalSubView('entries'),
    'journal-subview',
  );
  const demoThoughts = useDemoThoughts();
  const activeThoughts = thoughtsState ?? demoThoughts;
  const [thoughtDetailOpen, setThoughtDetailOpen] = useState(false);
  const [createThoughtKey, setCreateThoughtKey] = useState(0);
  const [modalThoughtId, setModalThoughtId] = useState<string | null>(null);
  const modalThought = modalThoughtId
    ? activeThoughts.thoughts.find((item) => item.id === modalThoughtId) ?? null
    : null;
  const {
    isDesktop,
    entries,
    setMobileScreen,
    emotions,
    selectedEntry,
    showNotice,
    updateEntry,
    handleSelectEntry,
    handleNewEntry,
    handleCreateEmotion,
  } = state;

  const lastCreateEntryKey = useRef(createEntryRequestKey);
  useEffect(() => {
    if (createEntryRequestKey > lastCreateEntryKey.current) {
      lastCreateEntryKey.current = createEntryRequestKey;
      handleNewEntry();
      setSubView('entries');
    }
  }, [createEntryRequestKey]); // eslint-disable-line react-hooks/exhaustive-deps

  useWorkspaceHeader(
    subView === 'thoughts'
      ? {
          breadcrumbs: [
            { id: 'journal', label: 'Diario', onClick: () => setSubView('entries') },
            { id: 'thoughts', label: 'Escritos' },
          ],
          actions: !thoughtDetailOpen ? (
            <Button
              type="button"
              variant="primary"
              onClick={() => setCreateThoughtKey((prev) => prev + 1)}
              className="inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-xs font-medium"
            >
              <Plus size={14} /> Nuevo escrito
            </Button>
          ) : null,
        }
      : subView === 'map'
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
  );

  const handleOpenFromMap = (entryId: string) => {
    handleSelectEntry(entryId);
    setSubView('entries');
  };

  const handleAddHelpedBy = (entryId: string, emotionLabel: string, item: string) => {
    const target = entries.find((e) => e.id === entryId);
    if (!target) return;
    const prev = findEmotionCheckIn(target.emotionCheckIns ?? [], emotionLabel);
    const nextHelped = [...new Set([...(prev?.helpedBy ?? []), item.trim()])];
    if (nextHelped.length > 8) {
      showNotice('Puedes editar las ayudas desde la entrada.');
      return;
    }
    updateEntry(entryId, {
      emotionCheckIns: upsertEmotionCheckIn(target.emotionCheckIns ?? [], {
        ...prev,
        emotion: prev?.emotion ?? emotionLabel,
        signals: prev?.signals ?? [],
        note: prev?.note,
        triggerTags: prev?.triggerTags,
        triggerNote: prev?.triggerNote,
        helpedBy: nextHelped,
        helpedNote: prev?.helpedNote,
        confirmedAt: prev?.confirmedAt ?? new Date().toISOString(),
      }),
    });
    showNotice('Añadido a tu botiquín');
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="workspace-page">
        <JournalWorkspaceHeader
          subView={subView}
          setSubView={setSubView}
          thoughtDetailOpen={thoughtDetailOpen}
          onNewThought={() => setCreateThoughtKey((prev) => prev + 1)}
          onNewEntry={handleNewEntry}
        />

        <SwipeableSubTabs
          tabs={['entries', 'thoughts', 'map'] as const}
          active={subView}
          onChange={setSubView}
          disabled={Boolean(thoughtDetailOpen || modalThought)}
        >
          {subView === 'thoughts' ? (
            <LoadSurface key="journal-thoughts" kind="thoughts">
              <ThoughtsView
                thoughts={activeThoughts.thoughts}
                emotions={emotions}
                recentEntries={entries}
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
            <LoadSurface key="journal-map" kind="map">
              <EmotionMapView
                updateEntry={updateEntry}
                createEmotion={handleCreateEmotion}
                entries={entries}
                emotions={emotions}
                onOpenEntry={handleOpenFromMap}
                onAddHelpedBy={handleAddHelpedBy}
                assistantName={assistantName}
                assistantTone={assistantTone}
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
              onOpenThought={(thought) => setModalThoughtId(thought.id)}
            />
          )}
        </SwipeableSubTabs>
        <ThoughtReadModal
          thought={modalThought}
          onClose={() => setModalThoughtId(null)}
          onMarkHelpful={activeThoughts.markHelpful}
          onAppendPostscript={activeThoughts.appendPostscript}
        />
      </div>
    </MotionConfig>
  );
}
