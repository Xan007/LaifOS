import { toggleTag } from '../emotions/emotionCheckIn';
import { useMemo, useState } from 'react';
import {
  contextTags,
  findEmotionGuide,
  type EmotionCheckIn,
  getHelpedByHistory,
  getPersonalEmotionHistory,
  type JournalEntry,
} from '@laifos/core';
export interface EmotionVerifyPanelProps {
  emotionLabel: string;
  aiCheckQuestion?: string;
  suggestedTriggerTags?: readonly string[];
  customTriggerTags?: readonly string[];
  initialSignals?: readonly string[];
  initialTriggers?: readonly string[];
  initialNote?: string;
  history?: readonly Pick<JournalEntry, 'id' | 'createdAt' | 'emotionCheckIns'>[];
  entryId: string;
  confirmLabel?: string;
  dismissLabel?: string;
  onCreateTriggerTag?: (tag: string) => void;
  onConfirm: (checkIn: EmotionCheckIn) => void;
  onDismiss: () => void;
}

export function useEmotionVerification({
  emotionLabel,
  aiCheckQuestion,
  suggestedTriggerTags = [],
  customTriggerTags = [],
  initialSignals = [],
  initialTriggers = [],
  initialNote = '',
  history = [],
  entryId,
  confirmLabel = 'Sí, es esta',
  dismissLabel = 'No es esta',
  onCreateTriggerTag,
  onConfirm,
  onDismiss,
}: EmotionVerifyPanelProps) {
  const baseGuide = findEmotionGuide(emotionLabel);
  const similarLabel = baseGuide?.similarTo.emotion;
  const similarGuide = similarLabel ? findEmotionGuide(similarLabel) : undefined;

  const [comparingSimilar, setComparingSimilar] = useState(false);
  const [selectedSignals, setSelectedSignals] = useState<string[]>(() =>
    [...new Set(initialSignals.map((s) => s.trim()).filter(Boolean))].slice(0, 3),
  );
  const [selectedTriggers, setSelectedTriggers] = useState<string[]>(() =>
    [...new Set(initialTriggers.map((t) => t.trim()).filter(Boolean))].slice(0, 4),
  );
  const [detailsOpen, setDetailsOpen] = useState(
    () => initialTriggers.length > 0 || suggestedTriggerTags.length > 0 || Boolean(initialNote.trim()),
  );
  const [addingTrigger, setAddingTrigger] = useState(false);
  const [newTrigger, setNewTrigger] = useState('');
  const [note, setNote] = useState(initialNote);

  function compare(similar: boolean) {
    if (similar === comparingSimilar) return;
    setComparingSimilar(similar);
    setSelectedSignals(similar ? [] : [...initialSignals]);
    setSelectedTriggers(similar ? [] : [...initialTriggers]);
    setNote(similar ? '' : initialNote);
  }

  const activeLabel = comparingSimilar && similarGuide ? similarGuide.label : (baseGuide?.label ?? emotionLabel);
  const activeGuide = comparingSimilar && similarGuide ? similarGuide : baseGuide;

  const signalOptions = useMemo(() => {
    const seen = new Set<string>();
    const combined: string[] = [];
    for (const item of [...(comparingSimilar ? [] : initialSignals), ...contextTags(activeLabel).signals]) {
      const cleaned = item.trim();
      const key = cleaned.toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      combined.push(cleaned);
      if (combined.length >= 3) break;
    }
    return combined;
  }, [activeLabel, comparingSimilar, initialSignals]);

  const triggerOptions = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    const pool = [
      ...(comparingSimilar ? [] : suggestedTriggerTags),
      ...selectedTriggers,
      ...customTriggerTags,
      ...contextTags(activeLabel).triggerTags.slice(0, 4),
      'Sin motivo claro',
    ];
    for (const item of pool) {
      const cleaned = item.trim();
      const key = cleaned.toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      list.push(cleaned);
      if (list.length >= 5) break;
    }
    return list;
  }, [activeLabel, customTriggerTags, comparingSimilar, selectedTriggers, suggestedTriggerTags]);

  const shortAiQuestion = useMemo(() => {
    if (!aiCheckQuestion || comparingSimilar) return '';
    const trimmed = aiCheckQuestion.trim();
    return trimmed.split(/\s+/).filter(Boolean).length <= 10 ? trimmed : '';
  }, [aiCheckQuestion, comparingSimilar]);

  const microLine = shortAiQuestion || activeGuide?.description || 'Tú eliges si encaja';
  const canConfirm =
    selectedSignals.length > 0 || selectedTriggers.length > 0 || note.trim().length >= 2;
  const whisper = useMemo(() => {
    const options = { excludeEntryId: entryId, limit: 2 };
    const help = getHelpedByHistory(history, activeLabel, options);
    if (help.length) return 'Otra vez te ayudó: ' + help.join(', ');
    const [memory] = getPersonalEmotionHistory(history, activeLabel, options);
    return memory ? 'Antes: «' + memory.text + '»' : '';
  }, [history, activeLabel, entryId]);

  const addCustomTrigger = () => {
    const clean = newTrigger.trim();
    if (!clean) return;
    setSelectedTriggers((prev) => toggleTag(prev, clean));
    onCreateTriggerTag?.(clean);
    setNewTrigger('');
    setAddingTrigger(false);
  };

  const handleConfirm = () => {
    if (!canConfirm) return;
    const trimmedNote = note.trim();
    onConfirm({
      emotion: activeLabel,
      signals: selectedSignals,
      ...(selectedTriggers.length > 0 ? { triggerTags: selectedTriggers } : {}),
      ...(trimmedNote ? { note: trimmedNote } : {}),
      confirmedAt: new Date().toISOString(),
    });
  };

  return {
    activeLabel, microLine, similarGuide, baseGuide,
    comparingSimilar, compare, signalOptions, selectedSignals,
    setSelectedSignals, detailsOpen, setDetailsOpen, selectedTriggers,
    triggerOptions, setSelectedTriggers, addingTrigger, setAddingTrigger,
    addCustomTrigger, newTrigger, setNewTrigger, note,
    setNote, canConfirm, handleConfirm, whisper,
    onDismiss, dismissLabel, confirmLabel, emotionLabel,
  };
}
