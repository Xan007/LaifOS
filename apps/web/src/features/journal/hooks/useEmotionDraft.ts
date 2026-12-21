import { useEffect, useMemo, useState } from 'react';
import { cues, suggestEmotionsFromEntry } from '../emotionGuide';
import type { EmotionsModalProps } from '../types';

export function useEmotionDraft({
  open,
  entry,
  emotions,
  onCreateEmotion,
  onSave,
  onClose,
}: EmotionsModalProps) {
  const [draft, setDraft] = useState<string[]>(entry.emotions);
  const [newEmotionName, setNewEmotionName] = useState('');
  const [analysis, setAnalysis] = useState<ReturnType<typeof suggestEmotionsFromEntry> | null>(null);

  const [cue, setCue] = useState<(typeof cues)[number] | null>(null);
  const [explore, setExplore] = useState(false);
  const [allCues, setAllCues] = useState(false);
  const [more, setMore] = useState(false);
  useEffect(() => {
    if (!open) return;
    setDraft(entry.emotions);
    setNewEmotionName('');
    setAnalysis(null);
    setCue(null);
    setMore(false);
    setExplore(false);
    setAllCues(false);
  }, [open, entry.id]);

  const emotionById = useMemo(() => new Map(emotions.map((item) => [item.id, item])), [emotions]);

  const toggleEmotion = (id: string) => {
    setDraft((prev) =>
      prev.includes(id)
        ? prev.filter((item) => item !== id)
        : id === 'unsure'
          ? [id]
          : [...prev.filter((value) => value !== 'unsure'), id],
    );
  };

  const handleAddCustomEmotion = () => {
    const clean = newEmotionName.trim();
    if (!clean) return;
    const created = onCreateEmotion(clean);
    setDraft((prev) =>
      prev.includes(created.id) ? prev : [...prev.filter((value) => value !== 'unsure'), created.id],
    );
    setNewEmotionName('');
  };

  const choices = cue?.ids ?? analysis?.ids ?? [];
  const save = () => {
    const extra = newEmotionName.trim() && !analysis ? onCreateEmotion(newEmotionName).id : null;
    onSave(extra ? [...new Set([...draft.filter((id) => id !== 'unsure'), extra])] : draft);
    onClose();
  };
  const visible = emotions.filter(
    (item, i) => item.id !== 'unsure' && (more || i < 8 || item.custom || draft.includes(item.id)),
  );
  return {
    draft,
    newEmotionName,
    setNewEmotionName,
    analysis,
    setAnalysis,
    cue,
    setCue,
    explore,
    setExplore,
    allCues,
    setAllCues,
    more,
    setMore,
    emotionById,
    toggleEmotion,
    handleAddCustomEmotion,
    choices,
    save,
    visible,
  };
}
