import type { AiChatRequest, AiChatResponse, Thought } from '@laifos/core';
import { motion } from 'motion/react';
import { beats, defaults } from '../../lib/motion';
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

  return (
    <div
      className={
        showHistory && showEditor ? 'journal relative workspace-split' : 'journal relative w-full'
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
                thoughts={thoughts}
                onOpenThought={onOpenThought}
              />
            </>
          ) : (
            empty
          )}
        </motion.div>
      )}
    </div>
  );
}
