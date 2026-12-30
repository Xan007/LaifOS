import { useCallback, useEffect, useRef, useState } from 'react';
import type { Thought } from '@laifos/core';
import {
  LOCAL_AUTOSAVE_DEBOUNCE_MS,
  LOCAL_AUTOSAVE_MAX_WAIT_MS,
  useDebouncedEntitySave,
} from '../../../hooks/useDebouncedEntitySave';
import { isThoughtBodyEmpty, thoughtBodyToHtml } from './thoughtContent';

export interface ThoughtDraft {
  id?: string;
  rereadMode?: Thought['rereadMode'];
  title: string;
  body: string;
  readWhen: string;
  linkedEmotions: string[];
  linkedTriggers: string[];
  topics: string[];
  tinyStep: string;
}

function hasThoughtContent(d: ThoughtDraft): boolean {
  return Boolean(d.title.trim() || d.readWhen.trim() || !isThoughtBodyEmpty(d.body));
}

function thoughtFingerprint(d: ThoughtDraft): string {
  return JSON.stringify({
    rereadMode: d.rereadMode,
    title: d.title,
    body: d.body,
    readWhen: d.readWhen,
    linkedEmotions: d.linkedEmotions,
    linkedTriggers: d.linkedTriggers,
    topics: d.topics,
    tinyStep: d.tinyStep,
  });
}

export function useThoughtDraftSaver({
  initial,
  onCreate,
  onUpdate,
  onDone,
  onTitleChange,
  onSaveStateChange,
  finishRef,
}: {
  initial?: Partial<Thought>;
  onCreate: (draft: ThoughtDraft) => Promise<Thought> | Thought;
  onUpdate: (id: string, patch: Partial<Omit<Thought, 'id' | 'createdAt'>>) => Promise<void> | void;
  onDone: (savedId: string | null, target?: 'read' | 'list') => void;
  onTitleChange?: (title: string) => void;
  onSaveStateChange?: (state: 'idle' | 'saving' | 'saved') => void;
  finishRef?: React.MutableRefObject<((target?: 'read' | 'list') => Promise<void>) | null>;
}) {
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>(initial?.id ? 'saved' : 'idle');
  const stableIdRef = useRef<string>(initial?.id ?? `tho-${crypto.randomUUID()}`);
  const persistedRef = useRef<boolean>(Boolean(initial?.id));
  const draftRef = useRef<ThoughtDraft>({
    id: stableIdRef.current,
    rereadMode: initial?.rereadMode,
    title: initial?.title ?? '',
    body: thoughtBodyToHtml(initial?.body ?? ''),
    readWhen: initial?.readWhen ?? '',
    linkedEmotions: initial?.linkedEmotions ?? [],
    linkedTriggers: initial?.linkedTriggers ?? [],
    topics: initial?.topics ?? [],
    tinyStep: initial?.tinyStep ?? '',
  });

  const failed = useRef(false);
  const [saveError, setSaveError] = useState(false);
  const saver = useDebouncedEntitySave<ThoughtDraft>({
    debounceMs: LOCAL_AUTOSAVE_DEBOUNCE_MS,
    maxWaitMs: LOCAL_AUTOSAVE_MAX_WAIT_MS,
    save: async (id, snapshot) => {
      failed.current = false;
      setSaveError(false);
      if (!hasThoughtContent(snapshot) && !persistedRef.current) return;
      if (persistedRef.current) {
        await onUpdate(id, snapshot);
        return;
      }
      const created = await onCreate({ ...snapshot, id });
      stableIdRef.current = created.id;
      persistedRef.current = true;
    },
    onError: () => {
      failed.current = true;
      setSaveError(true);
    },
    onStateChange: (next) => {
      if (failed.current && next === 'saved') next = 'idle';
      setSaveState(next);
      onSaveStateChange?.(next);
    },
  });

  useEffect(() => {
    onTitleChange?.(initial?.title ?? '');
    if (initial?.id) {
      saver.markSaved(initial.id, thoughtFingerprint(draftRef.current));
      onSaveStateChange?.('saved');
    } else if (hasThoughtContent(draftRef.current)) {
      saver.schedule(stableIdRef.current, draftRef.current, thoughtFingerprint(draftRef.current));
    } else {
      onSaveStateChange?.('idle');
    }
    return () => {
      void saver.flush(stableIdRef.current);
    };
  }, [initial?.id, saver]); // eslint-disable-line react-hooks/exhaustive-deps

  const updateDraft = useCallback(
    (patch: Partial<ThoughtDraft>) => {
      const next = { ...draftRef.current, ...patch, id: stableIdRef.current };
      draftRef.current = next;
      if (!persistedRef.current && !hasThoughtContent(next)) {
        saver.cancel(stableIdRef.current);
        setSaveState('idle');
        onSaveStateChange?.('idle');
        return;
      }
      saver.schedule(stableIdRef.current, next, thoughtFingerprint(next));
    },
    [saver, onSaveStateChange],
  );

  const handleFinish = useCallback(async (target: 'read' | 'list' = 'read') => {
    if (failed.current) saver.schedule(stableIdRef.current, draftRef.current, thoughtFingerprint(draftRef.current));
    await saver.flush(stableIdRef.current);
    if (failed.current) return;
    onDone(persistedRef.current ? stableIdRef.current : null, target);
  }, [saver, onDone]);

  useEffect(() => {
    if (!finishRef) return;
    finishRef.current = handleFinish;
    return () => {
      finishRef.current = null;
    };
  }, [finishRef, handleFinish]);

  return { saveError, stableId: stableIdRef.current, saveState, updateDraft, handleFinish };
}
