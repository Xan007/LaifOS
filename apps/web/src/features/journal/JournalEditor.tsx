import { useState } from 'react';
import { useBackHandler } from '../../lib/navigation-history';
import type { AiChatRequest, AiChatResponse } from '@laifos/core';
import { motion, MotionConfig } from 'motion/react';
import { Plus } from 'lucide-react';
import { defaults, beats, springs } from '../../lib/motion';
import { Button } from '../../components/ui/Controls';
import type { EntryCanvasProps, JournalEntry, JournalSession } from './types';
import { type JournalChatContext } from './journal';
import { JournalHistory } from './JournalHistory';
import { JournalDayBar } from './JournalDayBar';
import { EntryCanvas } from './EntryCanvas';
import { EmotionMapView } from './map/EmotionMapView';
import { findEmotionCheckIn, upsertEmotionCheckIn } from './emotions/emotionCheckIn';
import './journal.css';
import { demoAnalysis } from './mocks/demoAnalysis';
import { useJournal } from './hooks/useJournal';

interface JournalEditorProps {
  session?: React.RefObject<JournalSession | null>;
  dark?: boolean;
  onContinueInChat?: (context: JournalChatContext) => void;
}
export function JournalEditor({ dark = true, onContinueInChat, session }: JournalEditorProps) {
  const state = useJournal(session);
  return <JournalWorkspace assistantName="Demo" hasConfiguredModel runChat={demoAnalysis} state={state} dark={dark} onContinueInChat={onContinueInChat} />;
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
}: {
  state: WorkspaceState;
  subView?: 'entries' | 'map';
  onSubViewChange?: (next: 'entries' | 'map') => void;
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
}) {
  const [localSubView, setLocalSubView] = useState<'entries' | 'map'>('entries');
  const subView = controlledSubView ?? localSubView;
  const setSubView = (next: 'entries' | 'map') => {
    setLocalSubView(next);
    onSubViewChange?.(next);
  };
  useBackHandler(
    !onSubViewChange && subView === 'map',
    () => setLocalSubView('entries'),
    'journal-map',
  );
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

          <Button
            type="button"
            variant="primary"
            onClick={() => {
              handleNewEntry();
              setSubView('entries');
            }}
            className="workspace-action"
          >
            <Plus size={15} />
            <span>Nueva</span>
          </Button>
        </header>

        {subView === 'map' ? (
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
                    <JournalDayBar entries={entries} current={selectedEntry} select={handleSelectEntry}
                      sidebar={sidebarOpen} toggleSidebar={() => setSidebarOpen((value) => !value)}
                      back={() => setMobileScreen('history')} notice={notice} />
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
                    />
                  </>
                ) : (
                  empty
                )}
              </motion.div>
            )}
          </div>
        )}
      </div>
    </MotionConfig>
  );
}
