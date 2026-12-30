import { useArrivalFocus } from '../today/arrival/ArrivalFocus';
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
import { JournalHistoryDockedPanel, JournalHistoryDrawer } from './JournalHistoryDrawer';
import { JournalDateNavigator, JournalDayBar } from './JournalDayBar';
import { lazy, Suspense } from 'react';
import { Skeleton } from '../../components/ui/Skeleton';
import { demoAnalysis } from './mocks/demoAnalysis';
import type { useJournal } from './hooks/useJournal';
import { useJournalHistoryPanel } from './hooks/useJournalHistoryPanel';

type WorkspaceState = Omit<ReturnType<typeof useJournal>, 'selectedEntry'> & {
  selectedEntry: JournalEntry | null;
};

const LazyCanvas = lazy(() => import('./EntryCanvas').then(m => ({ default: m.EntryCanvas })));

function EntryCanvas(props: React.ComponentProps<typeof LazyCanvas>) {
  return (
    <Suspense fallback={<Skeleton kind="journal" immediate />}>
      <LazyCanvas {...props} />
    </Suspense>
  );
}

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
  onSaveAsThought,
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
  onSaveAsThought?: (entry: JournalEntry) => void;
}) {
  const focused = useArrivalFocus();
  const { isDesktop, assistantDocked } = useWorkspaceShell();
  const { isWideDesktop, historyOpen, setHistoryOpen, toggleHistory, closeHistory } =
    useJournalHistoryPanel(isDesktop, assistantDocked);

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

  useWorkspaceHeader({
    leadingActions: (
      <IconButton
        type="button"
        onClick={toggleHistory}
        aria-expanded={historyOpen}
        aria-label="Historial de entradas"
        title="Historial de entradas (Alt+H)"
        className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium ${
          historyOpen
            ? 'bg-[var(--bg-inset)] text-[var(--ink)]'
            : 'text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]'
        }`}
      >
        <History size={14} />
        <span>Historial</span>
      </IconButton>
    ),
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
            if (!isWideDesktop) closeHistory();
            handleNewEntry();
          }}
          className="inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-xs font-medium"
        >
          <Plus size={14} /> Nueva
        </Button>
      </>
    ),
    leftPanel: !focused && isWideDesktop ? (
      <JournalHistoryDockedPanel open={historyOpen} onClose={closeHistory}>
        {historyNode()}
      </JournalHistoryDockedPanel>
    ) : null,
  });

  if (isDesktop || focused) {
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
            sidebarOpen={historyOpen}
            setSidebarOpen={setHistoryOpen}
            showNotice={showNotice}
            onContinueInChat={onContinueInChat}
            thoughts={thoughts}
            onOpenThought={onOpenThought}
            onSaveAsThought={onSaveAsThought}
          />
        ) : (
          empty
        )}
        {!focused && !isWideDesktop && (
          <JournalHistoryDrawer open={historyOpen} onClose={closeHistory}>
            {historyNode(() => {
              closeHistory();
              setHistoryExpanded(false);
            })}
          </JournalHistoryDrawer>
        )}
      </div>
    );
  }

  // Mobile stack layout: Historial <-> Editor (preserved intact)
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
              onSaveAsThought={onSaveAsThought}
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
