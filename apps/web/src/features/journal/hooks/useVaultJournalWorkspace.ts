import {AgentRoute} from '../../chat/AgentRoute'
import {useContext,useEffect} from 'react'
import { useMemo } from 'react';
import { canonicalizeEmotionLabel, journalDate, type JournalEntry as VaultEntry } from '@laifos/core';
import { extractEntryHtml, type useVaultJournal } from '../../vault/hooks/useVaultJournal';
import { allowedImage } from '../../../lib/mediaSafety';
import { DEFAULT_EMOTIONS } from '../emotions';
import { stripHtml } from '../format';
import type { JournalEmotion, JournalEntry, JournalTemplate } from '../types';
import { useJournalNavigation } from './useJournalNavigation';

type Journal = ReturnType<typeof useVaultJournal>;

function mapJournal(entries: VaultEntry[], catalog: Journal['emotions']) {
  const emotions = DEFAULT_EMOTIONS.map(item=>({...item,label:canonicalizeEmotionLabel(item.label)}));
  const byLabel = new Map(emotions.map(item => [item.label.toLowerCase(), item]));
  const byId = new Map(emotions.map(item => [item.id, item]));
  const register = (label: string, key?: string) => {
    label = canonicalizeEmotionLabel(label.replace(/^custom:/, ''));
    const item = byLabel.get(label.toLowerCase()) ?? { id: 'custom:' + label, label, custom: true };
    if (!byId.has(item.id)) {
      emotions.push(item);
      byLabel.set(label.toLowerCase(), item);
      byId.set(item.id, item);
    }
    if (key) byId.set(key, item);
    return item;
  };
  for (const item of catalog) register(item.label, item.id);

  const mapped: JournalEntry[] = entries.map(entry => ({
    id: entry.id,
    title: entry.title,
    date: journalDate(entry.createdAt),
    createdAt: entry.createdAt,
    updatedAt: entry.updatedAt,
    contentHtml: extractEntryHtml(entry),
    contentDoc: entry.content.doc,
    coverUrl: entry.cover && allowedImage(entry.cover.ref) ? entry.cover.ref : undefined,
    coverLabel: entry.cover?.label,
    stickerUrl: entry.sticker && allowedImage(entry.sticker.ref) ? entry.sticker.ref : undefined,
    stickerLabel: entry.sticker?.label,
    templateId: entry.templateId ?? 'libre',
    emotions: [...new Set(entry.emotions.map(value => (byId.get(value) ?? register(value)).id))],
    analysis: entry.analysis,
    analysisHash: entry.analysisHash,
    emotionCheckIns: entry.emotionCheckIns,
    forReread: entry.toReread,
    aiSummary: entry.aiSummary,
    aiReflection: entry.aiReflection,
    daySummary: entry.daySummary,
    aiOpinion: entry.aiOpinion,
    concepts: [],
  }));
  return { entries: mapped, emotions, byId, byLabel };
}

export function useVaultJournalWorkspace(
  journal: Journal,
  selectedId: string | null,
  select: (id: string | null) => void,
) {
  const { entries, emotions, byId, byLabel } = useMemo(
    () => mapJournal(journal.entries, journal.emotions),
    [journal.entries, journal.emotions],
  );
  const selectedEntry = entries.find(entry => entry.id === selectedId) ?? entries[0] ?? null;
  const navigation = useJournalNavigation(select, selectedEntry?.id, selectedId ? 'editor' : 'history');
 const {route,current}=useContext(AgentRoute)
 useEffect(()=>{if(route.entryId)navigation.handleSelectEntry(route.entryId)},[route])
 useEffect(()=>{current.entryId=selectedEntry?.id;return ()=>{delete current.entryId}},[current,selectedEntry?.id])
  const templates = useMemo(() => [
    { id: 'libre', name: 'Escritura libre', shortLabel: 'Libre', builtin: true, questions: [] },
    ...journal.templates.map(({ id, name, prompts }) => ({
      id, name, shortLabel: name, questions: prompts,
    })),
  ], [journal.templates]);

  function updateEntry(id: string, patch: Partial<JournalEntry>) {
    const changes: Partial<VaultEntry> = {};
    if (patch.title !== undefined) changes.title = patch.title;
    if (patch.createdAt !== undefined) changes.createdAt = patch.createdAt;
    if (patch.forReread !== undefined) changes.toReread = patch.forReread;
    if (patch.templateId) changes.templateId = patch.templateId;
    if ('aiSummary' in patch) changes.aiSummary = patch.aiSummary;
    if ('aiReflection' in patch) changes.aiReflection = patch.aiReflection;
    if ('analysis' in patch) changes.analysis = patch.analysis;
    if ('analysisHash' in patch) changes.analysisHash = patch.analysisHash;
    if ('emotionCheckIns' in patch) changes.emotionCheckIns = patch.emotionCheckIns;
    if ('daySummary' in patch) changes.daySummary = patch.daySummary;
    if ('aiOpinion' in patch) changes.aiOpinion = patch.aiOpinion;
    if (patch.emotions) {
      changes.emotions = patch.emotions.map(key => byId.get(key)?.label ?? key.replace(/^custom:/, ''));
    }
    if (patch.contentHtml !== undefined) {
      changes.content = {
        doc: { ...patch.contentDoc, html: patch.contentHtml },
        plainText: stripHtml(patch.contentHtml),
      };
    }
    if ('coverUrl' in patch) {
      changes.cover = patch.coverUrl
        ? { ref: patch.coverUrl, label: patch.coverLabel, source: patch.coverSource ?? 'local' }
        : undefined;
    }
    if ('stickerUrl' in patch) {
      changes.sticker = patch.stickerUrl
        ? { ref: patch.stickerUrl, label: patch.stickerLabel, source: patch.stickerSource ?? 'local' }
        : undefined;
    }
    journal.updateEntry(id, changes);
  }

  function handleCreateEmotion(raw: string): JournalEmotion {
    const label = canonicalizeEmotionLabel(raw);
    const existing = byLabel.get(label.toLowerCase());
    if (existing) return existing;
    journal.addEmotion(label);
    return { id: 'custom:' + label, label, custom: true };
  }

  function handleSaveCustomTemplate(template: JournalTemplate) {
    journal.addTemplate(template.name, template.questions, template.id);
    navigation.showNotice('Plantilla guardada');
  }

  function handleDeleteCurrentEntry() {
    if (!selectedEntry) return;
    journal.deleteEntry(selectedEntry.id);
    select(null);
    navigation.setMobileScreen('history');
    navigation.setSidebarOpen(true);
    navigation.showNotice('Entrada eliminada');
  }

  const saving = journal.saveState === 'saving' ? 'Guardando…' : journal.saveState === 'saved' ? 'Guardado' : null;
  return {
    ...navigation,
    setMobileScreen(screen: React.SetStateAction<'history' | 'editor'>) {
      if (screen === 'history') select(null);
      navigation.setMobileScreen(screen);
    },
    notice: navigation.notice ?? saving,
    entries, emotions, templates, selectedEntry, updateEntry, handleCreateEmotion,
    handleSaveCustomTemplate, handleDeleteCurrentEntry,
    handleNewEntry: () => navigation.handleSelectEntry(journal.createEntry().id),
  };
}
