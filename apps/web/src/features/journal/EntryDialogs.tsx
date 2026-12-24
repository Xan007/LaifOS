import { AiOpinionModal } from './AiOpinionModal';
import { EntryDateModal } from './EntryDateModal';
import { EmotionExplorerPopover } from './emotions/EmotionExplorerPopover';
import { MediaPickerModal } from '../../components/ui/MediaPickerModal';
import { TemplateModal } from './TemplateModal';
import { type useEntryCanvas } from './hooks/useEntryCanvas';

export function EntryDialogs({ state }: { state: ReturnType<typeof useEntryCanvas> }) {
  const {
    emotionsModalOpen,
    setEmotionsModalOpen,
    dateModalOpen,
    setDateModalOpen,
    handleSaveEntryDate,
    mediaModal,
    setMediaModal,
    templateModalOpen,
    setTemplateModalOpen,
    aiModalOpen,
    setAiModalOpen,
    isBodyEmpty,
    handleApplyTemplate,
    handleSaveEntryEmotions,
    handleMediaSelect,
    selectedEntry,
    allEntries,
    customTriggerTags,
    onCreateTriggerTag,
    emotions,
    handleCreateEmotion,
    saveTemplate,
  } = state;
  return (
    <>
      {/* Cover / Sticker / Inline media picker modal */}
      <MediaPickerModal
        open={mediaModal.open}
        mode={mediaModal.mode}
        defaultTab={mediaModal.defaultTab}
        onSelect={handleMediaSelect}
        onClose={() => setMediaModal((prev) => ({ ...prev, open: false }))}
      />
      {/* Custom template modal */}
      <TemplateModal
        open={templateModalOpen}
        onSave={(template) => {
          saveTemplate(template);
          if (isBodyEmpty) handleApplyTemplate(template);
        }}
        onClose={() => setTemplateModalOpen(false)}
      />
      {/* Visual emotion explorer & check-in modal */}
      {selectedEntry && emotionsModalOpen && (
        <EmotionExplorerPopover key={selectedEntry.id}
          open={emotionsModalOpen}
          entry={selectedEntry}
          entries={allEntries}
          emotions={emotions}
          customTriggerTags={customTriggerTags}
          onCreateEmotion={handleCreateEmotion}
          onCreateTriggerTag={onCreateTriggerTag}
          onSave={handleSaveEntryEmotions}
          onClose={() => setEmotionsModalOpen(false)}
        />
      )}
      {/* Change entry date modal */}
      {selectedEntry && (
        <EntryDateModal
          open={dateModalOpen}
          date={selectedEntry.date}
          createdAt={selectedEntry.createdAt}
          onSave={handleSaveEntryDate}
          onClose={() => setDateModalOpen(false)}
        />
      )}
      {/* Explicit AI context confirmation modal */}
      {aiModalOpen && (state.renderOpinion
        ? state.renderOpinion(() => setAiModalOpen(false))
        : <AiOpinionModal state={state} />)}
    </>
  );
}
