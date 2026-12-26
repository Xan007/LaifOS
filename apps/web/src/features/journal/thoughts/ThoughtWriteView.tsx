import { useMemo, useState } from 'react';
import { EditorContent } from '@tiptap/react';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowLeft } from 'lucide-react';
import type { Thought } from '@laifos/core';
import { Button, Chip } from '../../../components/ui/Controls';
import { MediaPickerModal } from '../../../components/ui/MediaPickerModal';
import { springs } from '../../../lib/motion';
import { useJournalEditor, type MediaRequest } from '../hooks/useJournalEditor';
import { JournalToolbar } from '../JournalToolbar';
import { SlashMenu } from '../SlashMenu';
import { EmotionExplorerPopover } from '../emotions/EmotionExplorerPopover';
import { canonicalEmotionKey } from '../emotions/emotionCheckIn';
import type { JournalEmotion, JournalEntry } from '../types';
import { thoughtBodyToHtml } from './thoughtContent';
import type { ThoughtRunChat, ThoughtSuggestionResult } from './thoughtAi';
import { ThoughtContextChips } from './ThoughtContextChips';
import { useThoughtDraftSaver, type ThoughtDraft } from './useThoughtDraftSaver';

export type { ThoughtDraft };

const CLOSED_MEDIA: MediaRequest = { open: false, mode: 'inline-image' };

export function ThoughtWriteView({
  initial,
  emotions,
  onCreateEmotion,
  onCreate,
  onUpdate,
  onDone,
  runChat,
  hasConfiguredModel = false,
  demo = false,
  onOpenSettings,
  hideDesktopHeader = false,
  showFormat: controlledShowFormat,
  onToggleFormat,
  onTitleChange,
  onSaveStateChange,
  finishRef,
}: {
  initial?: Partial<Thought>;
  emotions: JournalEmotion[];
  onCreateEmotion: (label: string) => JournalEmotion;
  onCreate: (draft: ThoughtDraft) => Promise<Thought> | Thought;
  onUpdate: (id: string, patch: Partial<Omit<Thought, 'id' | 'createdAt'>>) => Promise<void> | void;
  onDone: (savedId: string | null, target?: 'read' | 'list') => void;
  runChat?: ThoughtRunChat;
  hasConfiguredModel?: boolean;
  demo?: boolean;
  onOpenSettings?: () => void;
  hideDesktopHeader?: boolean;
  showFormat?: boolean;
  onToggleFormat?: () => void;
  onTitleChange?: (title: string) => void;
  onSaveStateChange?: (state: 'idle' | 'saving' | 'saved') => void;
  finishRef?: React.MutableRefObject<((target?: 'read' | 'list') => Promise<void>) | null>;
}) {
  const reduced = useReducedMotion();
  const [title, setTitle] = useState(initial?.title ?? '');
  const [body, setBody] = useState(() => thoughtBodyToHtml(initial?.body ?? ''));
  const [readWhen, setReadWhen] = useState(initial?.readWhen ?? '');
  const [linkedEmotions, setLinkedEmotions] = useState<string[]>(initial?.linkedEmotions ?? []);
  const [linkedTriggers, setLinkedTriggers] = useState<string[]>(initial?.linkedTriggers ?? []);
  const [topics, setTopics] = useState<string[]>(initial?.topics ?? []);
  const [tinyStep, setTinyStep] = useState(initial?.tinyStep ?? '');

  const [localShowFormat, setLocalShowFormat] = useState(false);
  const showFormat = controlledShowFormat ?? localShowFormat;
  const toggleFormat = onToggleFormat ?? (() => setLocalShowFormat((prev) => !prev));

  const [mediaModal, setMediaModal] = useState<MediaRequest>(CLOSED_MEDIA);
  const [readWhenOpen, setReadWhenOpen] = useState(false);
  const [tinyStepOpen, setTinyStepOpen] = useState(false);
  const [emotionsOpen, setEmotionsOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);

  const { stableId, saveState, updateDraft, handleFinish } = useThoughtDraftSaver({
    initial,
    onCreate,
    onUpdate,
    onDone,
    onTitleChange,
    onSaveStateChange,
    finishRef,
  });

  const { editor, slashMenu } = useJournalEditor(
    body,
    (html) => {
      setBody(html);
      updateDraft({ body: html });
    },
    setMediaModal,
  );

  const emotionByKey = useMemo(() => {
    const map = new Map<string, JournalEmotion>();
    for (const emotion of emotions) map.set(canonicalEmotionKey(emotion.label), emotion);
    return map;
  }, [emotions]);

  const pseudoEntry = useMemo<JournalEntry>(() => {
    const ids = linkedEmotions.map((label) => emotionByKey.get(canonicalEmotionKey(label))?.id ?? `custom:${label}`);
    const now = new Date().toISOString();
    return {
      id: stableId, title, date: now.slice(0, 10), updatedAt: now,
      templateId: 'libre', emotions: ids, contentHtml: body, forReread: false, concepts: [],
    };
  }, [linkedEmotions, emotionByKey, stableId, title, body]);

  const handleApplySuggestion = (suggestion: ThoughtSuggestionResult) => {
    const next = {
      readWhen: suggestion.readWhen ?? readWhen,
      linkedEmotions: [...new Set([...linkedEmotions, ...suggestion.linkedEmotions])].slice(0, 8),
      linkedTriggers: [...new Set([...linkedTriggers, ...suggestion.linkedTriggers])].slice(0, 12),
      topics: [...new Set([...topics, ...suggestion.linkedTriggers])].slice(0, 12),
      tinyStep: suggestion.tinyStep ?? tinyStep,
    };
    setReadWhen(next.readWhen);
    setLinkedEmotions(next.linkedEmotions);
    setLinkedTriggers(next.linkedTriggers);
    setTopics(next.topics);
    setTinyStep(next.tinyStep);
    updateDraft(next);
  };

  return (
    <motion.div
      initial={reduced ? { opacity: 0 } : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={reduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
      transition={springs.gentle}
      className="journal mx-auto w-full max-w-2xl pb-12"
    >
      <header
        className={`mb-5 flex items-center justify-between gap-3 ${
          hideDesktopHeader ? 'md:hidden' : ''
        }`}
      >
        <Button
          type="button"
          variant="quiet"
          onClick={() => void handleFinish('list')}
          className="inline-flex items-center gap-1.5 whitespace-nowrap px-2.5 py-2 text-[13px]"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Escritos</span>
        </Button>

        <div className="flex items-center gap-2">
          <span className="text-xs text-[var(--ink-faint)]" aria-live="polite">
            {saveState === 'saving' ? 'Guardando…' : saveState === 'saved' ? 'Guardado' : ''}
          </span>
          <Chip
            type="button"
            onClick={toggleFormat}
            aria-label="Formato de texto"
            aria-pressed={showFormat}
            className={`inline-flex h-11 min-w-11 cursor-pointer items-center justify-center rounded-full px-2.5 text-xs font-semibold transition-colors sm:h-8 sm:min-w-8 ${
              showFormat
                ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                : 'text-[var(--ink-soft)] hover:bg-[var(--bg-elevated)] hover:text-[var(--ink)]'
            }`}
          >
            Aa
          </Chip>
          <Button
            type="button"
            variant="primary"
            onClick={() => void handleFinish()}
            className="inline-flex items-center whitespace-nowrap"
          >
            Listo
          </Button>
        </div>
      </header>

      <div className="pb-3 pt-1">
        <textarea
          rows={1}
          value={title}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
              e.preventDefault();
              editor?.commands.focus('start');
            }
          }}
          onChange={(event) => {
            const next = event.target.value;
            setTitle(next);
            onTitleChange?.(next);
            updateDraft({ title: next });
          }}
          placeholder="Título del escrito..."
          aria-label="Título del escrito"
          className="block w-full resize-none [field-sizing:content] rounded-lg bg-transparent text-xl font-semibold leading-tight tracking-[-0.025em] text-[var(--ink)] placeholder:text-[var(--ink-faint)] sm:text-2xl"
        />
      </div>

      {editor && <JournalToolbar editor={editor} showFormat={showFormat} setMediaModal={setMediaModal} />}

      <div className="relative min-h-[240px] py-2 text-base leading-[1.72] text-[var(--ink)]">
        <EditorContent editor={editor} />
        <SlashMenu {...slashMenu} />
      </div>

      <ThoughtContextChips
        title={title}
        body={body}
        readWhen={readWhen}
        setReadWhen={setReadWhen}
        readWhenOpen={readWhenOpen}
        setReadWhenOpen={setReadWhenOpen}
        tinyStep={tinyStep}
        setTinyStep={setTinyStep}
        tinyStepOpen={tinyStepOpen}
        setTinyStepOpen={setTinyStepOpen}
        linkedEmotions={linkedEmotions}
        onOpenEmotions={() => setEmotionsOpen(true)}
        aiOpen={aiOpen}
        setAiOpen={setAiOpen}
        availableEmotions={emotions.map((item) => item.label)}
        runChat={runChat}
        hasConfiguredModel={hasConfiguredModel}
        demo={demo}
        onOpenSettings={onOpenSettings}
        onUpdateDraft={updateDraft}
        onApplySuggestion={handleApplySuggestion}
      />

      <MediaPickerModal
        open={mediaModal.open}
        mode={mediaModal.mode}
        defaultTab={mediaModal.defaultTab}
        onClose={() => setMediaModal((prev) => ({ ...prev, open: false }))}
        onSelect={(selection) => {
          if (!editor) return;
          if (mediaModal.mode === 'inline-gif' || mediaModal.mode === 'inline-image') {
            editor.chain().focus().setImage({ src: selection.url, alt: selection.label }).run();
          }
        }}
      />

      {emotionsOpen && (
        <EmotionExplorerPopover
          open={emotionsOpen}
          entry={pseudoEntry}
          emotions={emotions}
          onCreateEmotion={onCreateEmotion}
          onSave={(nextEmotionIds) => {
            const labels = nextEmotionIds
              .map((id) => emotions.find((e) => e.id === id)?.label ?? id.replace(/^custom:/, ''))
              .filter(Boolean);
            setLinkedEmotions(labels);
            updateDraft({ linkedEmotions: labels });
          }}
          onClose={() => setEmotionsOpen(false)}
        />
      )}
    </motion.div>
  );
}
