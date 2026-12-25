import type { AiChatRequest, AiChatResponse, Thought } from '@laifos/core';
import { FocusWorkspaceLayout } from '../../components/layout/FocusWorkspaceLayout';
import type { EntryCanvasProps, JournalEntry } from './types';
import type { JournalChatContext } from './journal';
import { JournalHistory } from './JournalHistory';
import { JournalDayBar } from './JournalDayBar';
import { EntryCanvas } from './EntryCanvas';
import { demoAnalysis } from './mocks/demoAnalysis';
import type { useJournal } from './hooks/useJournal';

type WorkspaceState = Omit<ReturnType<typeof useJournal>, 'selectedEntry'> & {
  selectedEntry: JournalEntry | null;
};

export function JournalEntriesPane({
  state,
  dark,
  renderOpinion,
  empty,
  customTriggerTags,
  onCreateTriggerTag,
  runChat,
  hasConfiguredModel,
  onContinueInChat,
  thoughts,
  onOpenThought,
}: {
  state: WorkspaceState;
  dark: boolean;
  renderOpinion?: EntryCanvasProps['renderOpinion'];
  empty?: React.ReactNode;
  customTriggerTags?: readonly string[];
  onCreateTriggerTag?: (tag: string) => void;
  runChat?: (request: AiChatRequest) => Promise<AiChatResponse>;
  hasConfiguredModel?: boolean;
  onContinueInChat?: (context: JournalChatContext) => void;
  thoughts: readonly Thought[];
  onOpenThought: (thought: Thought) => void;
}) {
  const {
    isDesktop,
    entries,
    mobileScreen,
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
  } = state;

  const historyNode = (closeMobile?: () => void) => (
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
      onSelectEntry={(id) => {
        handleSelectEntry(id);
        closeMobile?.();
      }}
      onNewEntry={() => {
        handleNewEntry();
        closeMobile?.();
      }}
      onPickRandom={(list) => {
        handlePickRandom(list);
        closeMobile?.();
      }}
    />
  );

  // Expanded desktop history mode uses full width without editor.
  if (isDesktop && expanded) {
    return (
      <div className="journal relative w-full" aria-label="Historial del diario">
        {historyNode()}
      </div>
    );
  }

  return (
    <FocusWorkspaceLayout
      storageKey="journal"
      panelLabel="Historial"
      panelAriaLabel="Historial del diario"
      mobilePattern="stack"
      mobileShowDetail={mobileScreen === 'editor'}
      onMobileShowDetailChange={(detail) => setMobileScreen(detail ? 'editor' : 'history')}
      open={sidebarOpen}
      onOpenChange={setSidebarOpen}
      hideBar
      centerWhenFocused={false}
      className="journal"
      panel={({ closeMobile }) => historyNode(closeMobile)}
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
            thoughts={thoughts}
            onOpenThought={onOpenThought}
          />
        </>
      ) : (
        empty
      )}
    </FocusWorkspaceLayout>
  );
}
