import type { EmotionCheckIn } from '@laifos/core';
import type { MediaSelection } from '../../../components/ui/types';
import { useEffect,useMemo, useState } from 'react';
import {
  type JournalTemplate,
  buildTemplateHtml,
  formatEmotionLabels,
  isHtmlEffectivelyEmpty,
  stripHtml,
} from '../journal';
import { useJournalEditor, type MediaRequest } from './useJournalEditor';
import { type EntryCanvasProps } from '../types';

export function useEntryCanvas({
  selectedEntry,
  allEntries,
  customTriggerTags,
  onCreateTriggerTag,
  updateEntry,
  templates,
  emotions,
  handleCreateEmotion,
  saveTemplate,
  handleDeleteCurrentEntry,
  sidebarOpen,
  setSidebarOpen,
  showNotice,
  onContinueInChat,
  renderOpinion,
}: EntryCanvasProps) {
  const [showFormat, setShowFormat] = useState(false);
  const [showMore, setShowMore] = useState(false);
  const [emotionsModalOpen, setEmotionsModalOpen] = useState(false);
  const [dateModalOpen, setDateModalOpen] = useState(false);
  const [mediaModal, setMediaModal] = useState<MediaRequest>({
    open: false,
    mode: 'cover',
    defaultTab: 'unsplash',
  });
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [aiModalOpen, setAiModalOpen] = useState(false);

  const { editor, slashMenu, closeSlash } = useJournalEditor(
    selectedEntry.contentHtml,
    (contentHtml, contentDoc) => updateEntry(selectedEntry.id, { contentHtml, contentDoc }),
    setMediaModal,
  );
  useEffect(()=>{
 if(editor&&!editor.isDestroyed&&!editor.isFocused&&editor.getHTML()!==selectedEntry.contentHtml)
 editor.commands.setContent(selectedEntry.contentHtml,{emitUpdate:false})
 },[editor,selectedEntry.contentHtml])
  const isBodyEmpty = isHtmlEffectivelyEmpty(selectedEntry.contentHtml);
  const closeAllPopovers = () => {
    setShowMore(false);
    closeSlash();
  };
  const handleApplyTemplate = (template: JournalTemplate) => {
    if (!editor || !isHtmlEffectivelyEmpty(editor.getHTML())) return;
    const html = buildTemplateHtml(template.questions);
    editor.commands.setContent(html, { emitUpdate: false });
    editor.commands.focus((editor.state.doc.firstChild?.nodeSize ?? 0) + 1);

    updateEntry(selectedEntry.id, {
      templateId: template.id,
      contentHtml: html,
      contentDoc: editor.getJSON(),
    });
  };

  const handleSaveEntryDate = (date: string, createdAt: string) => {
    if (!selectedEntry) return;
    updateEntry(selectedEntry.id, { date, createdAt });
    setDateModalOpen(false);
    showNotice('Fecha actualizada');
  };

  const handleSaveEntryEmotions = (nextEmotionIds: string[], nextCheckIns?: EmotionCheckIn[]) => {
    if (!selectedEntry) return;
    updateEntry(selectedEntry.id, {
      emotions: nextEmotionIds,
      ...(nextCheckIns !== undefined ? { emotionCheckIns: nextCheckIns } : {}),
    });
    showNotice('Emociones actualizadas');
  };

  const handleMediaSelect = (payload: MediaSelection) => {
    if (!selectedEntry) return;

    if (mediaModal.mode === 'cover') {
      updateEntry(selectedEntry.id, {
        coverSource: payload.source,
        coverUrl: payload.url,
        coverLabel: payload.label,
      });
    } else if (mediaModal.mode === 'sticker') {
      updateEntry(selectedEntry.id, {
        stickerSource: payload.source,
        stickerUrl: payload.url,
        stickerLabel: payload.label,
      });
    } else if (editor) {
      editor.chain().focus().setImage({ src: payload.url, alt: payload.label }).run();
    }
  };

  const handleInsertPrivateParagraph = () => {
    if (!editor) return;
    setShowMore(false);
    editor
      .chain()
      .focus()
      .insertContent('<blockquote><p><strong>Párrafo privado:</strong> </p></blockquote>')
      .run();
    showNotice('Bloque privado insertado');
  };

  const emotionById = useMemo(() => new Map(emotions.map((e) => [e.id, e])), [emotions]);

  const handleContinueInChat = (initialDraft?: string, source = selectedEntry, labels?: string[]) => {
    const reading = source?.aiReflection?.text ?? source?.aiOpinion?.summary;
    const questions = source?.aiReflection?.questions ?? source?.aiOpinion?.questions ?? [];
    if (!source || (!reading && !source.aiSummary && !source.daySummary) || !onContinueInChat) {
      return;
    }
    const emotionLabels = labels ?? formatEmotionLabels(source.emotions, emotionById);
    const plain = stripHtml(source.contentHtml);
    onContinueInChat({
      entryId: source.id,
      title: source.title.trim() || 'Entrada del diario',
      date: source.date,
      excerpt: plain.length > 240 ? `${plain.slice(0, 240).trim()}...` : plain,
      emotions: emotionLabels,
      aiSummary: reading ?? source.aiSummary ?? source.daySummary ?? '',
      questions,
      includedLimits: Boolean(source.aiOpinion?.includedLimits),
      initialDraft,
    });
  };

  const selectedEmotionLabels = useMemo(() => {
    if (!selectedEntry) return [];
    return formatEmotionLabels(selectedEntry.emotions, emotionById);
  }, [selectedEntry, emotionById]);

  const inlineTemplateOptions = useMemo(() => templates.filter((t) => t.id !== 'libre'), [templates]);
  return {
    editor,
    slashMenu,
    showFormat,
    setShowFormat,
    showMore,
    setShowMore,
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
    closeAllPopovers,
    handleApplyTemplate,
    handleSaveEntryEmotions,
    handleMediaSelect,
    handleInsertPrivateParagraph,
    renderOpinion,
    handleContinueInChat,
    selectedEmotionLabels,
    inlineTemplateOptions,
    selectedEntry,
    allEntries,
    customTriggerTags,
    onCreateTriggerTag,
    updateEntry,
    emotions,
    handleCreateEmotion,
    saveTemplate,
    handleDeleteCurrentEntry,
    sidebarOpen,
    setSidebarOpen,
    showNotice,
  };
}
