import { useState } from 'react';
import { History, Plus } from 'lucide-react';
import type { AiChatRequest, AiChatResponse, Thought } from '@laifos/core';
import { Button, IconButton } from '../../components/ui/Controls';
import {
  useWorkspaceHeader,
  useWorkspaceShell,
} from '../../components/layout/WorkspaceHeaderContext';
import type { EntryCanvasProps, JournalEntry } from './types';
import type { JournalChatContext } from './journal';
import { JournalHistory } from './JournalHistory';
import { JournalHistoryDrawer } from './JournalHistoryDrawer';
import { JournalDateNavigator, JournalDayBar } from './JournalDayBar';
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
  const { isDesktop } = useWorkspaceShell();
  const [historyDrawerOpen, setHistoryDrawerOpen] = useState(false);

  const {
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

  useWorkspaceHeader({
    breadcrumbs: [
      { id: 'journal', label: 'Diario' },
      { id: 'entries', label: 'Entradas' },
      ...(selectedEntry?.title.trim()
        ? [{ id: selectedEntry.id, label: selectedEntry.title.trim() }]
        : []),
    ],
    actions: (
      <>
        {notice && (
          <span role="status" className="text-xs text-[var(--ink-soft)]">
            {notice}
          </span>
        )}
        <IconButton
          type="button"
          onClick={() => setHistoryDrawerOpen((v) => !v)}
          aria-expanded={historyDrawerOpen}
          aria-label="Historial de entradas"
          title="Historial de entradas"
          className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium ${
            historyDrawerOpen
              ? 'bg-[var(--bg-inset)] text-[var(--ink)]'
              : 'text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]'
          }`}
        >
          <History size={14} />
          <span>Historial</span>
        </IconButton>
        {selectedEntry && (
          <JournalDateNavigator
            compact
            entries={entries}
            current={selectedEntry}
            select={handleSelectEntry}
            onSaveDate={(date, createdAt) => {
              updateEntry(selectedEntry.id, { date, createdAt });
              showNotice('Fecha actualizada');
            }}
          />
        )}
        <Button
          type="button"
          variant="primary"
          onClick={() => {
            setHistoryDrawerOpen(false);
            handleNewEntry();
          }}
          className="inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-xs font-medium"
        >
          <Plus size={14} /> Nueva
        </Button>
      </>
    ),
  });

  const historyNode = (closeAfter?: () => void) => (
    <JournalHistory
      entries={entries}
      emotions={emotions}
      templates={templates}
      selectedId={selectedEntry?.id ?? null}
      dark={dark}
      viewMode={historyViewMode}
      onChangeViewMode={setHistoryViewMode}
      expanded={expanded}
      onToggleExpanded={undefined}
      onSelectEntry={(id) => {
        handleSelectEntry(id);
        closeAfter?.();
      }}
      onNewEntry={() => {
        handleNewEntry();
        closeAfter?.();
      }}
      onPickRandom={(list) => {
        handlePickRandom(list);
        closeAfter?.();
      }}
    />
  );

  // Clean desktop layout: centered Notion-style editor + on-demand History drawer (zero double sidebar).
  if (isDesktop) {
    return (
      <div className="journal mx-auto w-full max-w-2xl">
        {selectedEntry ? (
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
        ) : (
          empty
        )}
        <JournalHistoryDrawer open={historyDrawerOpen} onClose={() => setHistoryDrawerOpen(false)}>
          {historyNode(() => {
            setHistoryDrawerOpen(false);
            setHistoryExpanded(false);
          })}
        </JournalHistoryDrawer>
      </div>
    );
  }

  // Mobile stack layout: Historial <-> Editor
  return (
    <div className="journal w-full">
      {mobileScreen === 'editor' ? (
        selectedEntry ? (
          <>
            <JournalDayBar
              entries={entries}
              current={selectedEntry}
              select={handleSelectEntry}
              onSaveDate={(date, createdAt) => {
                updateEntry(selectedEntry.id, { date, createdAt });
                showNotice('Fecha actualizada');
              }}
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
        )
      ) : (
        <div className="min-w-0 pb-6">{historyNode(() => setMobileScreen('editor'))}</div>
      )}
    </div>
  );
}
