import { useJournalNavigation } from './useJournalNavigation';
import { z } from "zod";
import { useLayoutEffect, useCallback, useMemo, useState } from 'react';
import {
  DEFAULT_EMOTIONS,
  DEFAULT_TEMPLATES,
  INITIAL_ENTRIES,
  type JournalEmotion,
  type JournalEntry,
  type JournalTemplate,
  getTodayIsoDate,
} from '../journal';
import type { JournalSession } from '../types';

const CUSTOM_TEMPLATES_KEY = 'laifos-dev-journal-templates';
const CUSTOM_EMOTIONS_KEY = 'laifos-dev-journal-emotions';

const templateSchema = z.object({
  id:z.string(), name:z.string(), shortLabel:z.string(), questions:z.array(z.string()), builtin:z.boolean().optional(),
});
const emotionSchema = z.object({id:z.string(), label:z.string(), custom:z.boolean().optional()});

function loadStoredArray<T>(key: string, schema:z.ZodType<T>): T[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    return schema.array().parse(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function useJournal(session?: React.RefObject<JournalSession | null>) {
  const [entries, setEntries] = useState<JournalEntry[]>(() => session?.current?.entries ?? INITIAL_ENTRIES);
  const [selectedId, setSelectedId] = useState<string>(
    () => session?.current?.selectedId ?? INITIAL_ENTRIES[0].id,
  );
  const navigation = useJournalNavigation(setSelectedId, selectedId, session?.current?.mobileScreen);
  const { mobileScreen, setMobileScreen, handleSelectEntry, showNotice } = navigation;
  useLayoutEffect(() => {
    if (session) session.current = { entries, selectedId, mobileScreen };
  }, [entries, selectedId, mobileScreen, session]);
  const [templates, setTemplates] = useState<JournalTemplate[]>(() => [
    ...DEFAULT_TEMPLATES,
    ...loadStoredArray(CUSTOM_TEMPLATES_KEY, templateSchema),
  ]);
  const [emotions, setEmotions] = useState<JournalEmotion[]>(() => [
    ...DEFAULT_EMOTIONS,
    ...loadStoredArray(CUSTOM_EMOTIONS_KEY, emotionSchema).filter(
      (custom) => !DEFAULT_EMOTIONS.some((item) => item.id === custom.id),
    ),
  ]);

  const selectedEntry = useMemo(
    () => entries.find((e) => e.id === selectedId) ?? entries[0] ?? null,
    [entries, selectedId],
  );
  const updateEntry = useCallback((id: string, patch: Partial<JournalEntry>) => {
    setEntries((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, ...patch, updatedAt: new Date().toISOString() } : item,
      ),
    );
  }, []);
  const handleNewEntry = () => {
    const next: JournalEntry = {
      id: `e-${Date.now()}`,
      title: '',
      date: getTodayIsoDate(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      templateId: 'libre',
      emotions: [],
      contentHtml: '<p></p>',
      forReread: false,
      concepts: [],
    };
    setEntries((prev) => [next, ...prev]);
    handleSelectEntry(next.id);
  };

  const handleDeleteCurrentEntry = () => {
    if (!selectedEntry) return;
    const remaining = entries.filter((e) => e.id !== selectedEntry.id);

    if (remaining.length === 0) {
      const fresh: JournalEntry = {
        id: `e-${Date.now()}`,
        title: '',
        date: getTodayIsoDate(),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        templateId: 'libre',
        emotions: [],
        contentHtml: '<p></p>',
        forReread: false,
        concepts: [],
      };
      setEntries([fresh]);
      setSelectedId(fresh.id);
    } else {
      setEntries(remaining);
      setSelectedId(remaining[0].id);
      setMobileScreen('history');
    }
    showNotice('Entrada eliminada');
  };

  const handleSaveCustomTemplate = (template: JournalTemplate) => {
    setTemplates((prev) => {
      const next = [...prev, template];
      const customOnly = next.filter((t) => !t.builtin);
      try {
        window.localStorage.setItem(CUSTOM_TEMPLATES_KEY, JSON.stringify(customOnly));
      } catch {
        // ignore storage errors
      }
      return next;
    });

    showNotice('Plantilla guardada');
  };

  const handleCreateEmotion = useCallback(
    (rawLabel: string): JournalEmotion => {
      const clean = rawLabel.trim();
      const slug = clean
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      const id = slug || `emo-${Date.now()}`;

      const existing = emotions.find((e) => e.id === id || e.label.toLowerCase() === clean.toLowerCase());
      if (existing) return existing;

      const created: JournalEmotion = {
        id,
        label: clean.charAt(0).toUpperCase() + clean.slice(1),
        custom: true,
      };
      setEmotions((prev) => {
        const next = [...prev, created];
        const customOnly = next.filter((e) => e.custom);
        try {
          window.localStorage.setItem(CUSTOM_EMOTIONS_KEY, JSON.stringify(customOnly));
        } catch {
          // ignore storage errors
        }
        return next;
      });
      return created;
    },
    [emotions],
  );

  return {
    ...navigation,
    entries, templates, emotions, selectedEntry, updateEntry, handleNewEntry,
    handleDeleteCurrentEntry, handleSaveCustomTemplate, handleCreateEmotion,
  };
}
