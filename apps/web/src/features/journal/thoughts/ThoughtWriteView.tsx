import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { EditorContent } from '@tiptap/react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowLeft, Plus } from 'lucide-react';
import type { Thought } from '@laifos/core';
import { Button, Chip, Input } from '../../../components/ui/Controls';
import { MediaPickerModal } from '../../../components/ui/MediaPickerModal';
import { springs, timing } from '../../../lib/motion';
import { useJournalEditor, type MediaRequest } from '../hooks/useJournalEditor';
import {
  LOCAL_AUTOSAVE_DEBOUNCE_MS,
  LOCAL_AUTOSAVE_MAX_WAIT_MS,
  useDebouncedEntitySave,
} from '../../../hooks/useDebouncedEntitySave';
import { JournalToolbar } from '../JournalToolbar';
import { SlashMenu } from '../SlashMenu';
import { EmotionExplorerPopover } from '../emotions/EmotionExplorerPopover';
import { canonicalEmotionKey } from '../emotions/emotionCheckIn';
import type { JournalEmotion, JournalEntry } from '../types';
import { isThoughtBodyEmpty, thoughtBodyToHtml } from './thoughtContent';
import { ThoughtAiSuggestPanel } from './ThoughtAiSuggestPanel';
import type { ThoughtRunChat, ThoughtSuggestionResult } from './thoughtAi';

export interface ThoughtDraft {
  id?: string;
  title: string;
  body: string;
  readWhen: string;
  linkedEmotions: string[];
  linkedTriggers: string[];
  topics: string[];
  tinyStep: string;
}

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
}: {
  initial?: Partial<Thought>;
  emotions: JournalEmotion[];
  onCreateEmotion: (label: string) => JournalEmotion;
  onCreate: (draft: ThoughtDraft) => Promise<Thought> | Thought;
  onUpdate: (id: string, patch: Partial<Omit<Thought, 'id' | 'createdAt'>>) => Promise<void> | void;
  onDone: (savedId: string | null) => void;
  runChat?: ThoughtRunChat;
  hasConfiguredModel?: boolean;
  demo?: boolean;
  onOpenSettings?: () => void;
}) {
  const reduced = useReducedMotion();
  const [title, setTitle] = useState(initial?.title ?? '');
  const [body, setBody] = useState(() => thoughtBodyToHtml(initial?.body ?? ''));
  const [readWhen, setReadWhen] = useState(initial?.readWhen ?? '');
  const [linkedEmotions, setLinkedEmotions] = useState<string[]>(initial?.linkedEmotions ?? []);
  const [linkedTriggers, setLinkedTriggers] = useState<string[]>(initial?.linkedTriggers ?? []);
  const [topics, setTopics] = useState<string[]>(initial?.topics ?? []);
  const [tinyStep, setTinyStep] = useState(initial?.tinyStep ?? '');
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>(initial?.id ? 'saved' : 'idle');

  const [showFormat, setShowFormat] = useState(false);
  const [mediaModal, setMediaModal] = useState<MediaRequest>(CLOSED_MEDIA);
  const [readWhenOpen, setReadWhenOpen] = useState(false);
  const [tinyStepOpen, setTinyStepOpen] = useState(false);
  const [emotionsOpen, setEmotionsOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);

  const stableIdRef = useRef<string>(initial?.id ?? `tho-${crypto.randomUUID()}`);
  const persistedRef = useRef<boolean>(Boolean(initial?.id));
  const draftRef = useRef<ThoughtDraft>({
    id: stableIdRef.current,
    title: initial?.title ?? '',
    body: thoughtBodyToHtml(initial?.body ?? ''),
    readWhen: initial?.readWhen ?? '',
    linkedEmotions: initial?.linkedEmotions ?? [],
    linkedTriggers: initial?.linkedTriggers ?? [],
    topics: initial?.topics ?? [],
    tinyStep: initial?.tinyStep ?? '',
  });

  const hasContent = (draft: ThoughtDraft) =>
    Boolean(draft.title.trim() || draft.readWhen.trim() || !isThoughtBodyEmpty(draft.body));

  const thoughtFingerprint = (draft: ThoughtDraft) => JSON.stringify({
    title: draft.title,
    body: draft.body,
    readWhen: draft.readWhen,
    linkedEmotions: draft.linkedEmotions,
    linkedTriggers: draft.linkedTriggers,
    topics: draft.topics,
    tinyStep: draft.tinyStep,
  });

  const saver = useDebouncedEntitySave<ThoughtDraft>({
    debounceMs: LOCAL_AUTOSAVE_DEBOUNCE_MS,
    maxWaitMs: LOCAL_AUTOSAVE_MAX_WAIT_MS,
    save: async (id, snapshot) => {
      if (!hasContent(snapshot) && !persistedRef.current) return;
      if (persistedRef.current) {
        await onUpdate(id, snapshot);
        return;
      }
      const created = await onCreate({ ...snapshot, id });
      stableIdRef.current = created.id;
      persistedRef.current = true;
    },
    onStateChange: (next) => setSaveState(next),
  });

  useEffect(() => {
    if (initial?.id) {
      saver.markSaved(initial.id, thoughtFingerprint(draftRef.current));
    }
  }, [initial?.id, saver]);

  const updateDraft = useCallback((patch: Partial<ThoughtDraft>) => {
    const next = { ...draftRef.current, ...patch, id: stableIdRef.current };
    draftRef.current = next;
    if (!persistedRef.current && !hasContent(next)) {
      setSaveState('idle');
      return;
    }
    saver.schedule(stableIdRef.current, next, thoughtFingerprint(next));
  }, [saver]);

  const { editor, slashMenu } = useJournalEditor(
    body,
    (html) => {
      setBody(html);
      updateDraft({ body: html });
    },
    setMediaModal,
  );

  const handleFinish = async () => {
    await saver.flush(stableIdRef.current);
    onDone(persistedRef.current ? stableIdRef.current : null);
  };

  const emotionByKey = useMemo(() => {
    const map = new Map<string, JournalEmotion>();
    for (const emotion of emotions) map.set(canonicalEmotionKey(emotion.label), emotion);
    return map;
  }, [emotions]);

  const pseudoEntry = useMemo<JournalEntry>(() => {
    const ids = linkedEmotions.map((label) => emotionByKey.get(canonicalEmotionKey(label))?.id ?? `custom:${label}`);
    const now = new Date().toISOString();
    return {
      id: stableIdRef.current,
      title,
      date: now.slice(0, 10),
      updatedAt: now,
      templateId: 'libre',
      emotions: ids,
      contentHtml: body,
      forReread: false,
      concepts: [],
    };
  }, [linkedEmotions, emotionByKey, title, body]);

  const handleApplySuggestion = (suggestion: ThoughtSuggestionResult) => {
    const nextReadWhen = suggestion.readWhen ?? readWhen;
    const nextEmotions = [...new Set([...linkedEmotions, ...suggestion.linkedEmotions])].slice(0, 8);
    const nextTriggers = [...new Set([...linkedTriggers, ...suggestion.linkedTriggers])].slice(0, 12);
    const nextTopics = [...new Set([...topics, ...suggestion.linkedTriggers])].slice(0, 12);
    const nextStep = suggestion.tinyStep ?? tinyStep;
    setReadWhen(nextReadWhen);
    setLinkedEmotions(nextEmotions);
    setLinkedTriggers(nextTriggers);
    setTopics(nextTopics);
    setTinyStep(nextStep);
    updateDraft({
      readWhen: nextReadWhen,
      linkedEmotions: nextEmotions,
      linkedTriggers: nextTriggers,
      topics: nextTopics,
      tinyStep: nextStep,
    });
  };

  return (
    <motion.div
      initial={reduced ? { opacity: 0 } : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={reduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
      transition={springs.gentle}
      className="journal mx-auto w-full max-w-[680px] pb-12"
    >
      <header className="mb-5 flex items-center justify-between gap-3">
        <Button
          type="button"
          variant="quiet"
          onClick={() => void handleFinish()}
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
            onClick={() => setShowFormat((prev) => !prev)}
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

      <input
        value={title}
        onChange={(event) => {
          const next = event.target.value;
          setTitle(next);
          updateDraft({ title: next });
        }}
        placeholder="Título (opcional)"
        aria-label="Título del escrito"
        className="mb-3 w-full bg-transparent text-2xl font-semibold tracking-[-0.025em] text-[var(--ink)] placeholder:text-[var(--ink-faint)] focus-visible:outline-none sm:text-[26px]"
      />

      {editor && <JournalToolbar editor={editor} showFormat={showFormat} setMediaModal={setMediaModal} />}

      <div className="relative min-h-[240px] py-2 text-base leading-[1.72] text-[var(--ink)]">
        <EditorContent editor={editor} />
        <SlashMenu {...slashMenu} />
      </div>

      {/* Subtle single-row context chips (100% optional) */}
      <section className="mt-4 border-t border-[var(--line)] pt-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setReadWhenOpen((prev) => !prev)}
            className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full bg-[var(--bg-elevated)] px-3 py-1.5 text-xs text-[var(--ink-soft)] transition-colors hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
          >
            {!readWhen && <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
            <span className="max-w-[200px] truncate">{readWhen || 'Para cuando...'}</span>
          </button>

          <button
            type="button"
            onClick={() => setEmotionsOpen(true)}
            className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full bg-[var(--bg-elevated)] px-3 py-1.5 text-xs text-[var(--ink-soft)] transition-colors hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
          >
            {linkedEmotions.length === 0 && <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
            <span>
              {linkedEmotions.length > 0 ? linkedEmotions.slice(0, 3).join(', ') : 'Emociones'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setTinyStepOpen((prev) => !prev)}
            className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full bg-[var(--bg-elevated)] px-3 py-1.5 text-xs text-[var(--ink-soft)] transition-colors hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
          >
            {!tinyStep && <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
            <span className="max-w-[200px] truncate">{tinyStep || 'Paso pequeño'}</span>
          </button>

          <button
            type="button"
            onClick={() => setAiOpen((prev) => !prev)}
            className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-medium text-[var(--accent)] transition-colors hover:bg-[var(--bg-elevated)]"
          >
            <span>Categorizar con IA</span>
          </button>
        </div>

        <AnimatePresence initial={false}>
          {readWhenOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={timing.quick}
              className="overflow-hidden"
            >
              <Input
                value={readWhen}
                onChange={(event) => {
                  const next = event.target.value;
                  setReadWhen(next);
                  updateDraft({ readWhen: next });
                }}
                placeholder="Ej. Cuando siento que no avanzo"
                autoFocus
                className="mt-3 w-full rounded-xl border border-[var(--line)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-base text-[var(--ink)] placeholder:text-[var(--ink-faint)] sm:py-2 sm:text-sm"
              />
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence initial={false}>
          {tinyStepOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={timing.quick}
              className="overflow-hidden"
            >
              <Input
                value={tinyStep}
                onChange={(event) => {
                  const next = event.target.value;
                  setTinyStep(next);
                  updateDraft({ tinyStep: next });
                }}
                placeholder="Ej. Toma un vaso de agua y escribe 1 línea"
                autoFocus
                className="mt-3 w-full rounded-xl border border-[var(--line)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-base text-[var(--ink)] placeholder:text-[var(--ink-faint)] sm:py-2 sm:text-sm"
              />
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence initial={false}>
          {aiOpen && (
            <ThoughtAiSuggestPanel
              title={title}
              body={body}
              availableEmotions={emotions.map((item) => item.label)}
              runChat={runChat}
              hasConfiguredModel={hasConfiguredModel}
              demo={demo}
              onOpenSettings={onOpenSettings}
              onApply={handleApplySuggestion}
              onClose={() => setAiOpen(false)}
            />
          )}
        </AnimatePresence>
      </section>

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
