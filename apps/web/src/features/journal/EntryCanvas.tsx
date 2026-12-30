import { useArrivalFocus } from '../today/arrival/ArrivalFocus';
import { useEffect, useMemo } from 'react';
import { matchWritingsForMoment, stripHtmlForMatching } from '@laifos/core';
import { timing } from '../../lib/motion';
import type { EntryCanvasProps } from './types';
import { Button, IconButton, Chip } from '../../components/ui/Controls';
import { SlashMenu } from './SlashMenu';
import { Popover } from '../../components/ui/Popover';
import { AnimatePresence, motion } from 'motion/react';
import { EditorContent } from '@tiptap/react';
import {
  MessageSquareText,
  MoreHorizontal,
  Plus,
} from 'lucide-react';
import { EntryHeader } from './EntryHeader';
import { JournalToolbar } from './JournalToolbar';
import { MoreMenuItems } from './MoreMenuItems';
import { AiOpinionBlock } from './AiOpinionBlock';
import { EmotionChipList } from './emotions/EmotionChipList';
import { removeEmotionCheckIn, upsertEmotionCheckIn } from './emotions/emotionCheckIn';
import { useEntryCanvas } from './hooks/useEntryCanvas';
import { EntryDialogs } from './EntryDialogs';

export function EntryCanvas(props: EntryCanvasProps) {
  const focused = useArrivalFocus();
  const state = useEntryCanvas(props);
  useEffect(() => {
    const editor = state.editor;
    if (!focused || !editor) return;
    const frame = requestAnimationFrame(() => {
      if (!editor.isDestroyed) editor.commands.focus('end');
    });
    return () => cancelAnimationFrame(frame);
  }, [focused, state.editor]);
  const {
    editor,
    slashMenu,
    showFormat,
    setShowFormat,
    showMore,
    setShowMore,
    setEmotionsModalOpen,
    setDateModalOpen,
    setMediaModal,
    setTemplateModalOpen,
    setAiModalOpen,
    isBodyEmpty,
    closeAllPopovers,
    handleApplyTemplate,
    handleInsertPrivateParagraph,
    handleContinueInChat,
    selectedEmotionLabels,
    inlineTemplateOptions,
    selectedEntry,
    updateEntry,
    handleDeleteCurrentEntry,
    sidebarOpen,
    setSidebarOpen,
    showNotice,
  } = state;
  const matchingThought = useMemo(() => {
    if (!props.thoughts?.length) return null;
    const triggers = [
      ...(selectedEntry.concepts ?? []),
      ...(selectedEntry.emotionCheckIns ?? []).flatMap((item) => item.triggerTags ?? []),
    ];
    const bodyExcerpt = stripHtmlForMatching(selectedEntry.contentHtml ?? '').slice(0, 320);
    const queryText = [selectedEntry.title?.trim(), bodyExcerpt].filter(Boolean).join(' ').trim();
    if (selectedEmotionLabels.length === 0 && triggers.length === 0 && !queryText) return null;
    return (
      matchWritingsForMoment(
        {
          emotions: selectedEmotionLabels,
          triggers,
          queryText: queryText || undefined,
          limit: 1,
        },
        props.thoughts,
      )[0]?.thought ?? null
    );
  }, [
    props.thoughts,
    selectedEmotionLabels,
    selectedEntry.concepts,
    selectedEntry.emotionCheckIns,
    selectedEntry.title,
    selectedEntry.contentHtml,
  ]);
  const moreItems = (
    <MoreMenuItems
      forReread={selectedEntry.forReread}
      focused={!sidebarOpen}
      onEditDate={() => {
        setShowMore(false);
        setDateModalOpen(true);
      }}
      onToggleReread={() => {
        updateEntry(selectedEntry.id, {
          forReread: !selectedEntry.forReread,
        });
        setShowMore(false);
        showNotice(!selectedEntry.forReread ? 'Marcada para releer' : 'Ya no está en «Para releer»');
      }}
      onSaveAsThought={
        props.onSaveAsThought
          ? () => {
              setShowMore(false);
              props.onSaveAsThought?.(selectedEntry);
            }
          : undefined
      }
      onToggleFocus={() => {
        setSidebarOpen((v) => !v);
        setShowMore(false);
      }}
      onInsertPrivate={handleInsertPrivateParagraph}
      onDelete={handleDeleteCurrentEntry}
    />
  );
  return (
    <article className="mx-auto w-full max-w-2xl pb-12">
      {!focused && <>
      <EntryHeader
        selectedEntry={selectedEntry}
        updateEntry={updateEntry}
        setMediaModal={setMediaModal}
        focusBody={() => editor?.commands.focus('start')}
      />
      {/* Compact Notion-style properties: neutral Emotions + actions */}
      <div className="space-y-2.5 pb-4">
        {/* Sober emotion chips with OKLCH hue dots & check-in popover */}
        <div className="flex flex-wrap items-center gap-3">
          <span className="w-20 shrink-0 text-xs text-[var(--ink-faint)]">Emociones</span>

          <EmotionChipList
            entry={selectedEntry}
            assistant={props.detailAssistant}
            emotionIds={selectedEntry.emotions}
            emotionLabels={selectedEmotionLabels}
            checkIns={selectedEntry.emotionCheckIns}
            customTriggerTags={state.customTriggerTags}
            onOpenExplorer={() => {
              closeAllPopovers();
              setEmotionsModalOpen(true);
            }}
            onRemoveEmotion={(emotionId, emotionLabel) => {
              updateEntry(selectedEntry.id, {
                emotions: selectedEntry.emotions.filter((id) => id !== emotionId),
                emotionCheckIns: removeEmotionCheckIn(
                  selectedEntry.emotionCheckIns ?? [],
                  emotionLabel,
                ),
              });
            }}
            onUpdateCheckIn={(_label, nextCheckIn) => {
              updateEntry(selectedEntry.id, {
                emotionCheckIns: upsertEmotionCheckIn(
                  selectedEntry.emotionCheckIns ?? [],
                  nextCheckIn,
                ),
              });
            }}
          />
        </div>
        {matchingThought && props.onOpenThought && (
          <p className="text-xs text-[var(--ink-faint)]">
            Un escrito tuyo para este momento:{' '}
            <button
              type="button"
              onClick={() => props.onOpenThought?.(matchingThought)}
              className="cursor-pointer text-[var(--accent)] hover:underline"
            >
              {matchingThought.title || matchingThought.readWhen || 'Leer escrito'}
            </button>
          </p>
        )}

        {/* Subtle action bar (zero horizontal scrollbar) */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-y border-[var(--line)] py-2">
          <Button
            type="button"
            onClick={() => {
              closeAllPopovers();
              setAiModalOpen(true);
            }}
            className="inline-flex min-h-10 sm:min-h-7 cursor-pointer items-center gap-1.5 rounded-full bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--ink)] transition-colors hover:bg-[var(--bg-inset)]"
          >
            <MessageSquareText className="h-3.5 w-3.5 text-[var(--accent)]" />
            <span>Pedir opinión a la IA</span>
          </Button>

          <div className="relative flex items-center gap-2">
            <Chip
              type="button"
              onClick={() => {
                setShowMore(false);
                setShowFormat((v) => !v);
              }}
              aria-label="Formato de texto"
              aria-pressed={showFormat}
              className={`inline-flex min-w-11 sm:min-w-0 h-11 sm:h-8 cursor-pointer items-center justify-center rounded-full px-2.5 text-xs font-semibold transition-colors ${
                showFormat
                  ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                  : 'text-[var(--ink-soft)] hover:bg-[var(--bg-elevated)] hover:text-[var(--ink)]'
              }`}
            >
              Aa
            </Chip>

            <IconButton
              type="button"
              onClick={() => {
                const next = !showMore;
                closeAllPopovers();
                setShowMore(next);
              }}
              aria-label="Más opciones"
              aria-expanded={showMore}
              className={`inline-flex size-11 sm:size-8 cursor-pointer items-center justify-center rounded-full transition-colors ${
                showMore
                  ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                  : 'text-[var(--ink-soft)] hover:bg-[var(--bg-elevated)] hover:text-[var(--ink)]'
              }`}
            >
              <MoreHorizontal className="h-4 w-4" />
            </IconButton>

            {/* Desktop contextual options menu */}
            <Popover open={showMore} onClose={() => setShowMore(false)} label="Más opciones">
              {moreItems}
            </Popover>
          </div>
        </div>

        {editor && <JournalToolbar editor={editor} showFormat={showFormat} setMediaModal={setMediaModal} />}
      </div>

      </>}
      <div className="grid grid-cols-1">
        {/* Tiptap clean writing surface directly on canvas */}
        <div className="col-start-1 row-start-1 min-w-0 text-base leading-[1.7] text-[var(--ink)]">
          <EditorContent editor={editor} />
        </div>

        {/* 1-click question templates (only when body is empty) */}
        <AnimatePresence initial={false}>
          {!focused && isBodyEmpty && (
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={timing.quick}
              className="relative col-start-1 row-start-1 mt-14 self-start flex flex-wrap items-center gap-2 [&>button]:min-h-10 sm:[&>button]:min-h-8"
            >
              {inlineTemplateOptions.map((tpl) => (
                <Button
                  key={tpl.id}
                  type="button"
                  onClick={() => handleApplyTemplate(tpl)}
                  className="cursor-pointer rounded-full border border-[var(--line)] bg-[var(--bg-elevated)] px-3 py-1 text-xs text-[var(--ink-soft)] transition-colors hover:border-[var(--accent)]/50 hover:text-[var(--ink)]"
                >
                  {tpl.name}
                </Button>
              ))}
              <Button
                type="button"
                onClick={() => setTemplateModalOpen(true)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 text-xs text-[var(--accent)] transition-colors hover:bg-[var(--bg-elevated)]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Nueva plantilla</span>
              </Button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      {!focused && <AiOpinionBlock
        selectedEntry={selectedEntry}
        handleContinueInChat={handleContinueInChat}
        onRemove={() => updateEntry(selectedEntry.id, { aiReflection: undefined, aiOpinion: undefined })}
      />}
      <SlashMenu {...slashMenu} />
      <EntryDialogs state={state} />
    </article>
  );
}
