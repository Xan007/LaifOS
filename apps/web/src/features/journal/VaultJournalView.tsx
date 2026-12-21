import { useMemo } from 'react';
import type { JournalEntry } from '@laifos/core';
import { Button } from '../../components/ui/Controls';
import { useVault } from '../vault/VaultContext';
import { useVaultAi } from '../vault/useVaultAi';
import type { useVaultJournal } from '../vault/hooks/useVaultJournal';
import { JournalWorkspace } from './JournalEditor';
import { useVaultJournalWorkspace } from './hooks/useVaultJournalWorkspace';
import { VaultJournalAiModal } from './VaultJournalAiModal';

type JournalState = ReturnType<typeof useVaultJournal>;

export function VaultJournalView({
  journal,
  selectedEntryId,
  onSelectEntryId,
  subView,
  onSubViewChange,
  onContinueInChat,
  onOpenSettings,
}: {
  journal: JournalState;
  selectedEntryId: string | null;
  onSelectEntryId: (id: string | null) => void;
  subView?: 'entries' | 'map';
  onSubViewChange?: (next: 'entries' | 'map') => void;
  onContinueInChat: (entry: JournalEntry, initialDraft?: string) => void;
  onOpenSettings: () => void;
}) {
  const { settings, saveSettings } = useVault();
  const { hasConfiguredModel, runChat } = useVaultAi();
  const state = useVaultJournalWorkspace(journal, selectedEntryId, onSelectEntryId);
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
    <JournalWorkspace
      state={state}
      subView={subView}
      onSubViewChange={onSubViewChange}
      dark={settings.theme === 'dark'}
      customTriggerTags={customTriggerTags}
      onCreateTriggerTag={handleCreateTriggerTag}
      assistantName={settings.assistantName}
      assistantTone={settings.assistantTone}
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
  );
}
