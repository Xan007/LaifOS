import { useArrivalFocus } from '../today/arrival/ArrivalFocus';
import { HiddenTags } from './hooks/useContextTags';
import { JournalRecipients, routeNames } from './JournalRecipients';
import { ReadingRepo } from './map/PeriodReading';
import { useEffect, useMemo, useState } from 'react';
import { detectDuplicateJournalGroups, type DuplicateJournalGroup, type JournalEntry } from '@laifos/core';
import { Button } from '../../components/ui/Controls';
import { useVault } from '../vault/VaultContext';
import { useVaultAi } from '../vault/useVaultAi';
import type { useVaultJournal } from '../vault/hooks/useVaultJournal';
import { DuplicateReviewModal } from './DuplicateReviewModal';
import { JournalWorkspace, type ThoughtsWorkspaceState } from './JournalEditor';
import { useVaultJournalWorkspace } from './hooks/useVaultJournalWorkspace';
import { VaultJournalAiModal } from './VaultJournalAiModal';

type JournalState = ReturnType<typeof useVaultJournal>;

export function VaultJournalView({
  journal,
  thoughtsState,
  selectedEntryId,
  onSelectEntryId,
  selectedThoughtId,
  onSelectThoughtId,
  subView,
  onSubViewChange,
  createEntryRequestKey,
  onContinueInChat,
  onOpenSettings,
}: {
  journal: JournalState;
  thoughtsState?: ThoughtsWorkspaceState;
  selectedEntryId: string | null;
  onSelectEntryId: (id: string | null) => void;
  selectedThoughtId?: string | null;
  onSelectThoughtId?: (id: string | null) => void;
  subView?: 'entries' | 'thoughts' | 'map';
  onSubViewChange?: (next: 'entries' | 'thoughts' | 'map') => void;
  createEntryRequestKey?: number;
  onContinueInChat: (entry: JournalEntry, initialDraft?: string) => void;
  onOpenSettings: () => void;
}) {
  const focused = useArrivalFocus();
  const { settings, saveSettings, getRepo } = useVault();
  const { hasConfiguredModel, runChat } = useVaultAi();
  const state = useVaultJournalWorkspace(journal, selectedEntryId, onSelectEntryId);
  const [duplicateReviewOpen, setDuplicateReviewOpen] = useState(false);
  const [duplicateGroups, setDuplicateGroups] = useState<DuplicateJournalGroup[]>([]);
  useEffect(() => {
    const compute = () => setDuplicateGroups(detectDuplicateJournalGroups(journal.entries));
    if (typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(compute);
      return () => window.cancelIdleCallback(id);
    }
    const timer = window.setTimeout(compute, 120);
    return () => window.clearTimeout(timer);
  }, [journal.entries]);
  const current = journal.entries.find((entry) => entry.id === state.selectedEntry?.id);
  const existingEmotions = useMemo(
    () => journal.emotions.map((item) => item.label),
    [journal.emotions],
  );
  const customTriggerTags = settings.customTriggerTags ?? [];

  const handleCreateTriggerTag = (raw: string) => {
    const clean = raw.trim();
    if (!clean) return;
    const exists = customTriggerTags.some((t) => t.toLowerCase() === clean.toLowerCase());
    if (exists) return;
    void saveSettings({ customTriggerTags: [...customTriggerTags, clean].slice(0, 40) });
  };

  return (
    <>
      {!focused && duplicateGroups.length > 0 && (
        <div className="mb-2 flex items-center justify-end">
          <Button
            type="button"
            variant="quiet"
            onClick={() => setDuplicateReviewOpen(true)}
            className="text-xs text-[var(--ink-soft)]"
          >
            Revisar posibles duplicados ({duplicateGroups.length})
          </Button>
        </div>
      )}
      <JournalRecipients.Provider value={routeNames(settings)}>
      <ReadingRepo.Provider value={getRepo()}>
      <HiddenTags.Provider value={{hidden:settings.hiddenContextTags ?? [], save:hiddenContextTags=>saveSettings({hiddenContextTags})}}>
      <JournalWorkspace
      state={state}
      thoughtsState={thoughtsState}
      selectedThoughtId={selectedThoughtId}
      onSelectThoughtId={onSelectThoughtId}
      onOpenSettings={onOpenSettings}
      subView={subView}
      onSubViewChange={onSubViewChange}
      createEntryRequestKey={createEntryRequestKey}
      dark={settings.theme === 'dark'}
      customTriggerTags={customTriggerTags}
      onCreateTriggerTag={handleCreateTriggerTag}
      runChat={runChat}
      hasConfiguredModel={hasConfiguredModel}
      empty={
        <div className="flex min-h-48 items-center justify-center">
          <Button type="button" variant="quiet" onClick={state.handleNewEntry}>
            Escribir mi primera entrada
          </Button>
        </div>
      }
      onContinueInChat={(ctx) => current && onContinueInChat(current, ctx.initialDraft)}
      renderOpinion={(close) =>
        current && (
          <VaultJournalAiModal
            open settings={settings} runChat={runChat} hasConfiguredModel={hasConfiguredModel}
            entry={current}
            allEntries={journal.entries}
            thoughts={thoughtsState?.thoughts}
            existingEmotions={existingEmotions}
            customTriggerTags={customTriggerTags}
            onCreateTriggerTag={handleCreateTriggerTag}
            onClose={close}
            onOpenSettings={onOpenSettings}
            onApply={({
              title,
              emotions,
              emotionCheckIns,
              aiSummary,
              aiReflection,
              openChat,
              initialDraft,
            }) => {
              if (emotions) {
                const existing = new Set(
                  journal.emotions.map((item) => item.label.trim().toLowerCase()),
                );
                for (const label of emotions) {
                  const key = label.trim().toLowerCase();
                  if (key && !existing.has(key)) {
                    journal.addEmotion(label.trim());
                    existing.add(key);
                  }
                }
              }
              const patch: Partial<JournalEntry> = {
                ...(title !== undefined ? { title } : {}),
                ...(emotions !== undefined ? { emotions } : {}),
                ...(emotionCheckIns !== undefined ? { emotionCheckIns } : {}),
                ...(aiSummary !== undefined ? { aiSummary } : {}),
                ...(aiReflection !== undefined ? { aiReflection } : {}),
              };
              journal.updateEntry(current.id, patch);
              state.showNotice(openChat ? 'Contexto listo' : 'Guardado en esta entrada');
              if (openChat) {
                onContinueInChat({ ...current, ...patch }, initialDraft);
              }
            }}
          />
        )
      }
    />
      </HiddenTags.Provider>
      </ReadingRepo.Provider>
      </JournalRecipients.Provider>
      <DuplicateReviewModal
        open={duplicateReviewOpen}
        groups={duplicateGroups}
        onClose={() => setDuplicateReviewOpen(false)}
        onConfirmDelete={(ids) => {
          for (const id of ids) journal.deleteEntry(id);
          state.showNotice(ids.length === 1 ? 'Duplicado eliminado' : `${ids.length} duplicados eliminados`);
        }}
      />
    </>
  );
}
