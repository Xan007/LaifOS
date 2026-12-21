import { useCallback, useEffect, useRef, useState } from 'react';
import {
  emotionCatalogItemSchema,
  journalEntrySchema,
  journalTemplateSchema,
  type EmotionCatalogItem,
  type JournalEntry,
  type JournalTemplate,
} from '@laifos/core';
import { todayEntry } from '../../journal/todayEntry';
import { useVault } from '../VaultContext';
import { buildDefaultEmotions, buildDefaultTemplates } from '../vaultSeeds';

const AUTOSAVE_DEBOUNCE_MS = 500;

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
  return typeof rawHtml === 'string' ? rawHtml : '<p>' + entry.content.plainText.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') + '</p>';
}

export function useVaultJournal() {
  const { agentRevision,status, getRepo, offlineNotes, dismissOfflineNotes } = useVault();
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [templates, setTemplates] = useState<JournalTemplate[]>([]);
  const [emotions, setEmotions] = useState<EmotionCatalogItem[]>([]);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [offlineBanner, setOfflineBanner] = useState<string | null>(null);
  const timersRef = useRef<Map<string, number>>(new Map());

  useEffect(() => {
    if (status !== 'unlocked') return;
    const { signal } = getRepo();
    const timers = timersRef.current;
    const cancel = () => {
      for (const timer of timers.values()) window.clearTimeout(timer);
      timers.clear();
    };
    signal.addEventListener('abort', cancel);
    return () => {
      signal.removeEventListener('abort', cancel);
      if (signal.aborted) cancel();
    };
  }, [status, getRepo]);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const timer of timers.values()) window.clearTimeout(timer);
      timers.clear();
    };
  }, []);

  useEffect(() => {
    if (status !== 'unlocked') {
      setEntries([]);
      setTemplates([]);
      setEmotions([]);
      setOfflineBanner(null);
      setSaveState('idle');
      return;
    }

    let active = true;
    const repo = getRepo();
    // Keep the editor mounted during background refreshes.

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
      setEntries(current => {
        const saving = timersRef.current;
        const pending = current.filter(entry => saving.has(entry.id));
        return [...pending, ...loadedEntries.filter(entry => !saving.has(entry.id))]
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
  }, [getRepo,status,agentRevision.journal_entry,agentRevision.journal_template,agentRevision.emotion_item]);

  // The vault persists quick notes before acknowledging the sealed queue.
  useEffect(() => {
    if (status !== 'unlocked' || loading || !offlineNotes.length) return;
    setOfflineBanner(offlineNotes.length === 1
      ? 'Se guardó 1 nota rápida en tu Diario.'
      : `Se guardaron ${offlineNotes.length} notas rápidas en tu Diario.`);
    dismissOfflineNotes();
  }, [dismissOfflineNotes, loading, offlineNotes, status]);

  const persistEntry = useCallback(
    (entry: JournalEntry) => {
      const repo = getRepo();
      setSaveState('saving');
      const existingTimer = timersRef.current.get(entry.id);
      if (existingTimer) window.clearTimeout(existingTimer);

      const timer = window.setTimeout(() => {
        timersRef.current.delete(entry.id);
        if (repo.signal.aborted) return;
        void repo
          .put('journal_entry', journalEntrySchema, entry, { updatedAt: entry.updatedAt })
          .then(() => {
            if (!repo.signal.aborted && !timersRef.current.size) setSaveState('saved');
          })
          .catch(() => {
            if (repo.signal.aborted) return;
            setOfflineBanner('No se pudo guardar la entrada. Vuelve a intentarlo.');
            setSaveState('idle');
          });
      }, AUTOSAVE_DEBOUNCE_MS);
      timersRef.current.set(entry.id, timer);
    },
    [getRepo],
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
      persistEntry(entry);
      return entry;
    },
    [persistEntry],
  );

  const openOrCreateTodayEntry = useCallback((): JournalEntry => {
    const existing = todayEntry(entries);
    if (existing) return existing;
    const date = new Date().toLocaleDateString('es', { day: 'numeric', month: 'long' });
    return createEntry({ title: `Hoy, ${date}` });
  }, [createEntry, entries]);

  const updateEntry = useCallback(
    (id: string, patch: Partial<Omit<JournalEntry, 'id' | 'createdAt'>>) => {
      const nowIso = new Date().toISOString();
      setEntries((prev) =>
        prev.map((item) => {
          if (item.id !== id) return item;
          const next: JournalEntry = { ...item, ...patch, updatedAt: nowIso };
          persistEntry(next);
          return next;
        }),
      );
    },
    [persistEntry],
  );

  const deleteEntry = useCallback(
    (id: string) => {
      const timer = timersRef.current.get(id);
      if (timer) window.clearTimeout(timer);
      timersRef.current.delete(id);
      setEntries((prev) => prev.filter((item) => item.id !== id));
      void getRepo().softDelete('journal_entry', journalEntrySchema, id);
    },
    [getRepo],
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
    addEmotion,
    addTemplate,
  };
}
