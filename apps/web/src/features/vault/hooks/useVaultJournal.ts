import { useCallback, useEffect, useRef, useState } from 'react';
import {
  emotionCatalogItemSchema,
  journalEntrySchema,
  journalTemplateSchema,
  type EmotionCatalogItem,
  type JournalEntry,
  type JournalTemplate,
} from '@laifos/core';
import {
  LOCAL_AUTOSAVE_DEBOUNCE_MS,
  LOCAL_AUTOSAVE_MAX_WAIT_MS,
  useDebouncedEntitySave,
} from '../../../hooks/useDebouncedEntitySave';
import { todayEntry } from '../../journal/todayEntry';
import { useVault } from '../VaultContext';
import { buildDefaultEmotions, buildDefaultTemplates } from '../vaultSeeds';

export function htmlToPlainText(html: string): string {
  if (typeof document === 'undefined') {
    return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  }
  const el = document.createElement('template');
  el.innerHTML = html;
  return (el.content.textContent ?? '').replace(/\s+/g, ' ').trim();
}

export function extractEntryHtml(entry: JournalEntry): string {
  const rawHtml = entry.content.doc.html;
  return typeof rawHtml === 'string'
    ? rawHtml
    : '<p>' + entry.content.plainText.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') + '</p>';
}

export function hasJournalEntryContent(entry: JournalEntry): boolean {
  return Boolean(
    entry.title.trim() ||
    entry.content.plainText.trim() ||
    entry.emotions.length > 0 ||
    entry.cover?.ref ||
    entry.sticker?.ref ||
    (entry.emotionCheckIns?.length ?? 0) > 0,
  );
}

function journalEntryFingerprint(entry: JournalEntry): string {
  return JSON.stringify({
    title: entry.title,
    plainText: entry.content.plainText,
    html: typeof entry.content.doc.html === 'string' ? entry.content.doc.html : '',
    emotions: entry.emotions,
    emotionCheckIns: entry.emotionCheckIns ?? [],
    templateId: entry.templateId ?? '',
    toReread: entry.toReread,
    createdAt: entry.createdAt,
    cover: entry.cover?.ref ?? '',
    sticker: entry.sticker?.ref ?? '',
    aiSummary: entry.aiSummary ?? '',
    aiReflection: entry.aiReflection ?? null,
    daySummary: entry.daySummary ?? '',
    aiOpinion: entry.aiOpinion ?? null,
  });
}

export function useVaultJournal() {
  const { agentRevision, status, getRepo, offlineNotes, dismissOfflineNotes, registerBeforeLock } = useVault();
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [templates, setTemplates] = useState<JournalTemplate[]>([]);
  const [emotions, setEmotions] = useState<EmotionCatalogItem[]>([]);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [offlineBanner, setOfflineBanner] = useState<string | null>(null);
  const persistedIdsRef = useRef<Set<string>>(new Set());

  const saver = useDebouncedEntitySave<JournalEntry>({
    debounceMs: LOCAL_AUTOSAVE_DEBOUNCE_MS,
    maxWaitMs: LOCAL_AUTOSAVE_MAX_WAIT_MS,
    save: async (_id, entry) => {
      const repo = getRepo();
      if (repo.signal.aborted) return;
      await repo.put('journal_entry', journalEntrySchema, entry, { updatedAt: entry.updatedAt });
      persistedIdsRef.current.add(entry.id);
    },
    onStateChange: (next) => {
      if (status === 'unlocked') setSaveState(next);
    },
    onError: () => {
      setOfflineBanner('No se pudo guardar la entrada. Vuelve a intentarlo.');
      setSaveState('idle');
    },
  });

  useEffect(() => {
    if (status !== 'unlocked') return;
    return registerBeforeLock(() => saver.flush());
  }, [registerBeforeLock, saver, status]);

  useEffect(() => {
    if (status !== 'unlocked') return;
    const { signal } = getRepo();
    const cancel = () => saver.cancelAll();
    signal.addEventListener('abort', cancel);
    return () => {
      signal.removeEventListener('abort', cancel);
      if (signal.aborted) cancel();
    };
  }, [status, getRepo, saver]);

  useEffect(() => {
    if (status !== 'unlocked') {
      persistedIdsRef.current.clear();
      setEntries([]);
      setTemplates([]);
      setEmotions([]);
      setOfflineBanner(null);
      setSaveState('idle');
      return;
    }

    let active = true;
    const repo = getRepo();

    Promise.all([
      repo.list('journal_entry', journalEntrySchema),
      repo.list('journal_template', journalTemplateSchema),
      repo.list('emotion_item', emotionCatalogItemSchema),
    ]).then(async ([loadedEntries, loadedTemplates, loadedEmotions]) => {
      if (!active) return;
      const nowIso = new Date().toISOString();

      let nextTemplates = loadedTemplates;
      if (nextTemplates.length === 0) {
        nextTemplates = buildDefaultTemplates(nowIso);
        await Promise.all(
          nextTemplates.map((t) =>
            repo.put('journal_template', journalTemplateSchema, t, { updatedAt: t.updatedAt }),
          ),
        );
      }

      let nextEmotions = loadedEmotions;
      if (nextEmotions.length === 0) {
        nextEmotions = buildDefaultEmotions(nowIso);
        await Promise.all(
          nextEmotions.map((e) =>
            repo.put('emotion_item', emotionCatalogItemSchema, e, { updatedAt: e.createdAt }),
          ),
        );
      }

      if (!active) return;
      for (const loaded of loadedEntries) {
        persistedIdsRef.current.add(loaded.id);
        if (!saver.isDirty(loaded.id)) {
          saver.markSaved(loaded.id, journalEntryFingerprint(loaded));
        }
      }
      setEntries((current) => {
        const keepLocal = current.filter(
          (entry) => saver.isDirty(entry.id) || !persistedIdsRef.current.has(entry.id),
        );
        const keepIds = new Set(keepLocal.map((entry) => entry.id));
        return [...keepLocal, ...loadedEntries.filter((entry) => !keepIds.has(entry.id))]
          .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || a.id.localeCompare(b.id));
      });
      setTemplates(nextTemplates);
      setEmotions(nextEmotions);
      setLoading(false);
      setLoadFailed(false);
    }).catch(() => {
      if (!active || repo.signal.aborted) return;
      setLoadFailed(true);
      setLoading(false);
    });

    return () => {
      active = false;
    };
  }, [getRepo, status, agentRevision.journal_entry, agentRevision.journal_template, agentRevision.emotion_item, saver]);

  useEffect(() => {
    if (status !== 'unlocked' || loading || !offlineNotes.length) return;
    setOfflineBanner(
      offlineNotes.length === 1
        ? 'Se guardó 1 nota rápida en tu Diario.'
        : `Se guardaron ${offlineNotes.length} notas rápidas en tu Diario.`,
    );
    dismissOfflineNotes();
  }, [dismissOfflineNotes, loading, offlineNotes, status]);

  const scheduleEntry = useCallback(
    (entry: JournalEntry) => {
      if (!persistedIdsRef.current.has(entry.id) && !hasJournalEntryContent(entry)) {
        return;
      }
      saver.schedule(entry.id, entry, journalEntryFingerprint(entry));
    },
    [saver],
  );

  const createEntry = useCallback(
    (initial?: Partial<Pick<JournalEntry, 'title' | 'templateId' | 'content'>>): JournalEntry => {
      const nowIso = new Date().toISOString();
      const entry: JournalEntry = {
        id: crypto.randomUUID(),
        title: initial?.title ?? '',
        content: initial?.content ?? { doc: { type: 'doc', html: '' }, plainText: '' },
        emotions: [],
        templateId: initial?.templateId,
        toReread: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      setEntries((prev) => [entry, ...prev]);
      scheduleEntry(entry);
      return entry;
    },
    [scheduleEntry],
  );

  const openOrCreateTodayEntry = useCallback((): JournalEntry => {
    const existing = todayEntry(entries);
    if (existing) return existing;
    const date = new Date().toLocaleDateString('es', { day: 'numeric', month: 'long' });
    return createEntry({ title: `Hoy, ${date}` });
  }, [createEntry, entries]);

  const updateEntry = useCallback(
    (id: string, patch: Partial<Omit<JournalEntry, 'id'>>) => {
      const nowIso = new Date().toISOString();
      setEntries((prev) => {
        const nextList = prev.map((item) => {
          if (item.id !== id) return item;
          const next: JournalEntry = { ...item, ...patch, updatedAt: nowIso };
          scheduleEntry(next);
          return next;
        });
        if (patch.createdAt !== undefined) {
          nextList.sort(
            (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || a.id.localeCompare(b.id),
          );
        }
        return nextList;
      });
    },
    [scheduleEntry],
  );

  const deleteEntry = useCallback(
    (id: string) => {
      saver.cancel(id);
      const wasPersisted = persistedIdsRef.current.delete(id);
      setEntries((prev) => prev.filter((item) => item.id !== id));
      if (wasPersisted) {
        void getRepo().softDelete('journal_entry', journalEntrySchema, id);
      }
    },
    [getRepo, saver],
  );

  const addEmotion = useCallback(
    (label: string): EmotionCatalogItem => {
      const nowIso = new Date().toISOString();
      const item: EmotionCatalogItem = { id: crypto.randomUUID(), label: label.trim(), createdAt: nowIso };
      setEmotions((prev) => [...prev, item]);
      void getRepo().put('emotion_item', emotionCatalogItemSchema, item, { updatedAt: nowIso });
      return item;
    },
    [getRepo],
  );

  const addTemplate = useCallback(
    (name: string, prompts: string[], id: string = crypto.randomUUID()): JournalTemplate => {
      const nowIso = new Date().toISOString();
      const item: JournalTemplate = {
        id,
        name: name.trim(),
        prompts,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      setTemplates((prev) => [...prev, item]);
      void getRepo().put('journal_template', journalTemplateSchema, item, { updatedAt: nowIso });
      return item;
    },
    [getRepo],
  );

  return {
    loadFailed,
    entries,
    templates,
    emotions,
    loading,
    saveState,
    offlineBanner,
    dismissOfflineBanner: () => setOfflineBanner(null),
    createEntry,
    openOrCreateTodayEntry,
    updateEntry,
    deleteEntry,
    flushSaves: saver.flush,
    addEmotion,
    addTemplate,
  };
}
