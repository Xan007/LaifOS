import { useState } from 'react';
import { useBackHandler } from '../../lib/navigation-history';
import type { AiChatRequest, AiChatResponse } from '@laifos/core';
import { motion, MotionConfig } from 'motion/react';
import { Plus } from 'lucide-react';
import type { Thought } from '@laifos/core';
import { defaults, beats, springs } from '../../lib/motion';
import { Button } from '../../components/ui/Controls';
import type { EntryCanvasProps, JournalEntry, JournalSession } from './types';
import { type JournalChatContext } from './journal';
import { JournalHistory } from './JournalHistory';
import { JournalDayBar } from './JournalDayBar';
import { EntryCanvas } from './EntryCanvas';
import { EmotionMapView } from './map/EmotionMapView';
import { ThoughtsView } from './thoughts/ThoughtsView';
import { ThoughtReadModal } from './thoughts/ThoughtReadModal';
import { useDemoThoughts } from './thoughts/mocks/thoughts';
import { findEmotionCheckIn, upsertEmotionCheckIn } from './emotions/emotionCheckIn';
import './journal.css';
import { demoAnalysis } from './mocks/demoAnalysis';
import { useJournal } from './hooks/useJournal';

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
  onContinueInChat?: (context: JournalChatContext) => void;
}
export function JournalEditor({ dark = true, onContinueInChat, session }: JournalEditorProps) {
  const state = useJournal(session);
  return <JournalWorkspace assistantName="Demo" demo hasConfiguredModel runChat={demoAnalysis} state={state} dark={dark} onContinueInChat={onContinueInChat} />;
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
    sidebarOpen,
    setSidebarOpen,
    setHistoryExpanded,
    historyViewMode,
    setHistoryViewMode,
    templates,
    emotions,
    notice,
    selectedEntry,
    showNotice,
    updateEntry,
    handleSelectEntry,
    handleNewEntry,
    handlePickRandom,
    handleDeleteCurrentEntry,
    handleSaveCustomTemplate,
    handleCreateEmotion,
    expanded,
    showHistory,
    showEditor,
  } = state;

  useBackHandler(
    subView === 'entries' && isDesktop && !sidebarOpen && !expanded,
    () => setSidebarOpen(true),
    'journal-focus',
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
        {/* Stable fixed-height header: 0px layout shift switching Entradas | Mapa */}
        <header className="workspace-header">
          <div className="workspace-tabs">
            {(
              [
                { id: 'entries', label: 'Entradas' },
                { id: 'thoughts', label: 'Escritos' },
                { id: 'map', label: 'Mapa' },
              ] as const
            ).map((tab) => {
              const active = subView === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSubView(tab.id)}
                  className="transition-colors"
                >
                  <span>{tab.label}</span>
                  {active && (
                    <motion.span
                      layoutId="journal-subview-underline"
                      transition={springs.snappy}
                      className="workspace-underline"
                    />
                  )}
                </button>
              );
            })}
          </div>

          {!(subView === 'thoughts' && thoughtDetailOpen) && (
            <Button
              type="button"
              variant="primary"
              onClick={() => {
                if (subView === 'thoughts') {
                  setCreateThoughtKey((prev) => prev + 1);
                } else {
                  handleNewEntry();
                  setSubView('entries');
                }
              }}
              className="workspace-action shrink-0"
            >
              <Plus size={15} />
              <span>{subView === 'thoughts' ? 'Nuevo escrito' : 'Nueva'}</span>
            </Button>
          )}
        </header>

        {subView === 'thoughts' ? (
          <motion.div
            key="journal-thoughts"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={defaults}
          >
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
          </motion.div>
        ) : subView === 'map' ? (
          <motion.div
            key="journal-map"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={defaults}
          >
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
          </motion.div>
        ) : (
          <div
            className={
              showHistory && showEditor
                ? 'journal relative workspace-split'
                : 'journal relative w-full'
            }
          >
            <motion.aside
              inert={!showHistory}
              transition={isDesktop ? defaults : beats.slide}
              className={
                showHistory
                  ? 'min-w-0'
                  : 'pointer-events-none absolute inset-y-0 left-0 w-full overflow-hidden lg:w-[272px]'
              }
              initial={false}
              animate={{ opacity: showHistory ? 1 : 0, x: showHistory ? 0 : isDesktop ? -12 : -28 }}
              aria-label="Historial del diario"
            >
              <JournalHistory
                entries={entries}
                emotions={emotions}
                templates={templates}
                selectedId={selectedEntry?.id ?? null}
                dark={dark}
                viewMode={historyViewMode}
                onChangeViewMode={setHistoryViewMode}
                expanded={expanded}
                onToggleExpanded={isDesktop ? () => setHistoryExpanded((v) => !v) : undefined}
                onSelectEntry={handleSelectEntry}
                onNewEntry={handleNewEntry}
                onPickRandom={handlePickRandom}
              />
            </motion.aside>
            {showEditor && (
              <motion.div
                layout="position"
                layoutDependency={sidebarOpen && !expanded}
                transition={isDesktop ? defaults : beats.slide}
                className="min-w-0"
                initial={{ opacity: 0, x: isDesktop ? 0 : 36 }}
                animate={{ opacity: 1, x: 0 }}
              >
                {selectedEntry ? (
                  <>
                    <JournalDayBar
                      entries={entries}
                      current={selectedEntry}
                      select={handleSelectEntry}
                      onSaveDate={(date, createdAt) => {
                        updateEntry(selectedEntry.id, { date, createdAt });
                        showNotice('Fecha actualizada');
                      }}
                      sidebar={sidebarOpen}
                      toggleSidebar={() => setSidebarOpen((value) => !value)}
                      back={() => setMobileScreen('history')}
                      notice={notice}
                    />
                    <EntryCanvas
                      renderOpinion={renderOpinion}
                      detailAssistant={runChat && hasConfiguredModel ? { runChat, demo: runChat === demoAnalysis } : undefined}
                      key={selectedEntry.id}
                      selectedEntry={selectedEntry}
                      allEntries={entries}
                      customTriggerTags={customTriggerTags}
                      onCreateTriggerTag={onCreateTriggerTag}
                      updateEntry={updateEntry}
                      emotions={emotions}
                      templates={templates}
                      handleCreateEmotion={handleCreateEmotion}
                      saveTemplate={handleSaveCustomTemplate}
                      handleDeleteCurrentEntry={handleDeleteCurrentEntry}
                      sidebarOpen={sidebarOpen}
                      setSidebarOpen={setSidebarOpen}
                      showNotice={showNotice}
                      onContinueInChat={onContinueInChat}
                      thoughts={activeThoughts.thoughts}
                      onOpenThought={(thought) => setModalThoughtId(thought.id)}
                    />
                  </>
                ) : (
                  empty
                )}
              </motion.div>
            )}
          </div>
        )}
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
