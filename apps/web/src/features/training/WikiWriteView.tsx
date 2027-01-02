import { useCallback, useEffect, useRef, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Link from '@tiptap/extension-link';
import Placeholder from '@tiptap/extension-placeholder';
import { ArrowLeft } from 'lucide-react';
import {
  TRAINING_WIKI_CATEGORIES,
  TRAINING_WIKI_CATEGORY_LABELS_ES,
  type TrainingMediaLink,
  type TrainingWikiCategory,
  type TrainingWikiNote,
} from '@laifos/core';
import { Button } from '../../components/ui/Controls';
import { allowedLink } from '../../lib/mediaSafety';
import {
  LOCAL_AUTOSAVE_DEBOUNCE_MS,
  LOCAL_AUTOSAVE_MAX_WAIT_MS,
  useDebouncedEntitySave,
} from '../../hooks/useDebouncedEntitySave';
import { thoughtBodyToHtml } from '../journal/thoughts/thoughtContent';
import { MediaLinksField } from './MediaLinksField';

interface DraftState {
  title: string;
  category: TrainingWikiCategory;
  content: string;
  mediaLinks: TrainingMediaLink[];
}

export function WikiWriteView({
  initial,
  initialMediaLinks = [],
  onSave,
  onDone,
}: {
  initial?: TrainingWikiNote | null;
  initialMediaLinks?: TrainingMediaLink[];
  onSave: (note: TrainingWikiNote) => void;
  onDone: (savedId: string | null) => void;
}) {
  const stableId = useRef(initial?.id ?? crypto.randomUUID());
  const createdAtRef = useRef(initial?.createdAt ?? new Date().toISOString());
  const persistedRef = useRef(Boolean(initial?.id));
  const [title, setTitle] = useState(initial?.title ?? '');
  const [category, setCategory] = useState<TrainingWikiCategory>(initial?.category ?? 'personal');
  const [content, setContent] = useState(() => thoughtBodyToHtml(initial?.content ?? ''));
  const [mediaLinks, setMediaLinks] = useState<TrainingMediaLink[]>(initial?.mediaLinks ?? initialMediaLinks);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>(initial?.id ? 'saved' : 'idle');

  const draftRef = useRef<DraftState>({ title, category, content, mediaLinks });

  const saver = useDebouncedEntitySave<DraftState>({
    debounceMs: LOCAL_AUTOSAVE_DEBOUNCE_MS,
    maxWaitMs: LOCAL_AUTOSAVE_MAX_WAIT_MS,
    save: async (id, snap) => {
      if (!snap.title.trim() && !persistedRef.current) return;
      const now = new Date().toISOString();
      onSave({
        id,
        title: snap.title.trim() || 'Apunte sin título',
        category: snap.category,
        content: snap.content,
        mediaLinks: snap.mediaLinks,
        pinned: Boolean(initial?.pinned),
        createdAt: createdAtRef.current,
        updatedAt: now,
        deletedAt: null,
      });
      persistedRef.current = true;
    },
    onStateChange: setSaveState,
  });

  useEffect(() => {
    if (initial?.id) saver.markSaved(initial.id, JSON.stringify(draftRef.current));
  }, [initial?.id, saver]);

  const schedule = useCallback(
    (patch: Partial<DraftState>) => {
      const next = { ...draftRef.current, ...patch };
      draftRef.current = next;
      saver.schedule(stableId.current, next, JSON.stringify(next));
    },
    [saver],
  );

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ link: false, heading: { levels: [1, 2, 3] } }),
      Link.configure({ openOnClick: false, isAllowedUri: allowedLink }),
      Placeholder.configure({ placeholder: 'Escribe lo que quieras aprender o recordar...' }),
    ],
    content,
    onUpdate: ({ editor: ed }) => {
      const html = ed.getHTML();
      setContent(html);
      schedule({ content: html });
    },
  });

  const handleFinish = async () => {
    await saver.flush(stableId.current);
    onDone(persistedRef.current ? stableId.current : null);
  };

  return (
    <div className="tr-reader mx-auto w-full max-w-2xl space-y-5 pb-12">
      <header className="flex items-center justify-between gap-2">
        <Button type="button" variant="quiet" onClick={() => void handleFinish()} className="inline-flex items-center gap-1.5 px-2.5 py-2 text-[13px]">
          <ArrowLeft size={15} /> Listo
        </Button>
        <span className="text-[11px] text-[var(--ink-faint)]">
          {saveState === 'saving' ? 'Guardando...' : saveState === 'saved' ? 'Guardado' : ''}
        </span>
      </header>

      <input
        type="text"
        value={title}
        onChange={(e) => {
          setTitle(e.target.value);
          schedule({ title: e.target.value });
        }}
        placeholder="Título del apunte"
        className="w-full border-0 bg-transparent px-0 break-words text-2xl font-semibold tracking-[-0.025em] text-[var(--ink)] placeholder:text-[var(--ink-faint)] focus-visible:outline-none sm:text-[26px]"
      />

      <div className="flex flex-wrap gap-1.5">
        {TRAINING_WIKI_CATEGORIES.map((cat) => {
          const active = category === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => {
                setCategory(cat);
                schedule({ category: cat });
              }}
              className={`cursor-pointer rounded-full px-3 py-1 text-xs transition-colors ${
                active
                  ? 'bg-[var(--accent)] font-medium text-[var(--accent-ink)]'
                  : 'bg-[var(--bg-inset)] text-[var(--ink-soft)] hover:text-[var(--ink)]'
              }`}
            >
              {TRAINING_WIKI_CATEGORY_LABELS_ES[cat]}
            </button>
          );
        })}
      </div>

      <div className="journal min-h-[220px] border-t border-[var(--line)] pt-4 text-[16px] leading-[1.72] text-[var(--ink)]">
        <EditorContent editor={editor} />
      </div>

      <div className="border-t border-[var(--line)] pt-4">
        <MediaLinksField
          links={mediaLinks}
          onChange={(next) => {
            setMediaLinks(next);
            schedule({ mediaLinks: next });
          }}
          label="Videos o referencias"
        />
      </div>
    </div>
  );
}
