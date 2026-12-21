import type { JournalEntry } from '@laifos/core';
import { VaultJournalAiModal } from './VaultJournalAiModal';
import { demoAnalysis } from './mocks/demoAnalysis';
import { type useEntryCanvas } from './hooks/useEntryCanvas';

export function AiOpinionModal({ state }: { state: ReturnType<typeof useEntryCanvas> }) {
  const { selectedEntry: item, selectedEmotionLabels, allEntries, handleCreateEmotion } = state;
  if (!item) return null;
  const entry: JournalEntry = {
    id: item.id, title: item.title, createdAt: item.createdAt ?? new Date(item.date + 'T12:00:00').toISOString(),
    updatedAt: item.updatedAt, emotions: selectedEmotionLabels, emotionCheckIns: item.emotionCheckIns,
    toReread: item.forReread, content: { doc: { ...item.contentDoc, html: item.contentHtml }, plainText: '' },
  };
  const close = () => state.setAiModalOpen(false);
  return (
    <VaultJournalAiModal
      open demo settings={{ assistantName: 'LaifOS (demo)' }} hasConfiguredModel
      entry={entry} allEntries={(allEntries ?? []).map((other) => ({
        id: other.id, createdAt: other.createdAt ?? new Date(other.date + 'T12:00:00').toISOString(), emotionCheckIns: other.emotionCheckIns,
      }))}
      existingEmotions={state.emotions.map((emotion) => emotion.label)}
      runChat={demoAnalysis}
      onClose={close} onOpenSettings={close}
      onApply={({ openChat, initialDraft, emotions, ...rest }) => {
        const patch = {
          ...rest,
          ...(emotions && { emotions: emotions.map((label) => handleCreateEmotion(label).id) }),
        };
        state.updateEntry(item.id, patch);
        if (openChat) state.handleContinueInChat(initialDraft, { ...item, ...patch }, emotions);
      }}
    />
  );
}
