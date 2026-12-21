import { toggleEmotionLabel } from '../journalAi';
import { useMemo, useState } from 'react';
import {
  classifyEmotionValence,
  isUnsureEmotion,
  type EmotionCheckIn,
  type JournalAiReflection,
  type JournalAnalysisResult,
  type JournalEntry,
  type JournalSuggestedEmotion,
} from '@laifos/core';
import { emit } from '../../../lib/events';
import {
  canonicalEmotionKey,
  removeEmotionCheckIn,
  upsertEmotionCheckIn,
} from '../emotions/emotionCheckIn';

export interface JournalAiApplyPayload {
  title?: string;
  emotions?: string[];
  emotionCheckIns?: EmotionCheckIn[];
  aiSummary?: string;
  aiReflection?: JournalAiReflection;
  openChat?: boolean;
  initialDraft?: string;
}

export interface VaultJournalAiReviewProps {
  entryId: string;
  currentEmotions: readonly string[];
  currentCheckIns?: readonly EmotionCheckIn[];
  allEntries?: readonly Pick<JournalEntry, 'id' | 'createdAt' | 'emotionCheckIns'>[];
  customTriggerTags?: readonly string[];
  onCreateTriggerTag?: (tag: string) => void;
  result: JournalAnalysisResult;
  onDiscard: () => void;
  onRetry: () => void;
  onApply: (payload: JournalAiApplyPayload) => void;
}

export function useJournalReview({
  currentEmotions,
  currentCheckIns = [],
  result,
  onApply,
}: VaultJournalAiReviewProps) {
  const [selectedTitle, setSelectedTitle] = useState<string | null>(null);
  const [selectedEmotions, setSelectedEmotions] = useState<string[]>(() => [...currentEmotions]);
  const [checkIns, setCheckIns] = useState<EmotionCheckIn[]>(() => [...currentCheckIns]);
  const [dismissedKeys, setDismissedKeys] = useState<string[]>([]);
  const [verifying, setVerifying] = useState<JournalSuggestedEmotion | null>(null);

  const suggestionsByKey = useMemo(() => {
    const map = new Map<string, JournalSuggestedEmotion>();
    for (const item of result.emotionSuggestions) {
      map.set(canonicalEmotionKey(item.label), item);
    }
    return map;
  }, [result.emotionSuggestions]);

  const emotionOptions = useMemo(() => {
    const seen = new Set<string>();
    const combined: JournalSuggestedEmotion[] = [];
    const rawList: JournalSuggestedEmotion[] = [
      ...currentEmotions.map((label) => ({ label })),
      ...result.emotionSuggestions,
      ...selectedEmotions.map((label) => ({ label })),
    ];
    for (const item of rawList) {
      const cleaned = item.label.trim();
      const key = canonicalEmotionKey(cleaned);
      if (!key || seen.has(key) || (dismissedKeys.includes(key) && !selectedEmotions.some((label) => canonicalEmotionKey(label) === key))) continue;
      seen.add(key);
      combined.push(suggestionsByKey.get(key) ?? { label: cleaned });
    }
    return combined;
  }, [currentEmotions, dismissedKeys, result.emotionSuggestions, selectedEmotions, suggestionsByKey]);

  const isSelectedEmotion = (label: string) => {
    const target = canonicalEmotionKey(label);
    return selectedEmotions.some((item) => canonicalEmotionKey(item) === target);
  };

  const showOpinion =
    (result.mode === 'opinion' || result.mode === 'both') &&
    Boolean(result.reflection || result.questions.length);
  const showTitles =
    (result.mode === 'organize' || result.mode === 'both') && result.titles.length > 0;
  const showEmotions =
    (result.mode === 'organize' || result.mode === 'both') && emotionOptions.length > 0;
  const hasNothingUsable = !showOpinion && !showTitles && !showEmotions;

  const handleEmotionChipClick = (option: JournalSuggestedEmotion) => {
    if (isUnsureEmotion(option.label)) {
      setVerifying(null);
      setCheckIns([]);
      setSelectedEmotions((prev) =>
        prev.some((item) => isUnsureEmotion(item)) ? [] : [option.label],
      );
      return;
    }

    if (isSelectedEmotion(option.label)) {
      setSelectedEmotions((prev) => toggleEmotionLabel(prev, option.label));
      setCheckIns((prev) => removeEmotionCheckIn(prev, option.label));
      if (verifying && canonicalEmotionKey(verifying.label) === canonicalEmotionKey(option.label)) {
        setVerifying(null);
      }
      return;
    }

    const active = verifying && canonicalEmotionKey(verifying.label) === canonicalEmotionKey(option.label);
    setVerifying(active ? null : option);
  };

  const handleConfirmEmotion = (checkIn: EmotionCheckIn) => {
    // Respect A vs B toggle when user switches to the similar emotion.
    const label = checkIn.emotion.trim();
    setSelectedEmotions((prev) => {
      const cleaned = prev.filter((item) => !isUnsureEmotion(item));
      return cleaned.some((item) => canonicalEmotionKey(item) === canonicalEmotionKey(label))
        ? cleaned
        : [...cleaned, label];
    });
    setCheckIns((prev) => upsertEmotionCheckIn(prev, { ...checkIn, emotion: label }));
    emit('emotion:checkin', {
      valence: classifyEmotionValence(label),
      emotion: label,
    });
    setVerifying(null);
  };

  const handleDismissEmotion = () => {
    if (!verifying) return;
    const key = canonicalEmotionKey(verifying.label);
    setDismissedKeys((prev) => (prev.includes(key) ? prev : [...prev, key]));
    setVerifying(null);
  };

  const commit = (openChat: boolean, initialDraft?: string) => {
    onApply({
      ...(selectedTitle ? { title: selectedTitle } : {}),
      ...(result.mode === 'organize' || result.mode === 'both'
        ? { emotions: selectedEmotions, emotionCheckIns: checkIns }
        : {}),
      ...(result.memorySummary ? { aiSummary: result.memorySummary } : {}),
      ...(showOpinion && result.reflection
        ? {
            aiReflection: {
              text: result.reflection,
              ...(result.questions.length > 0 ? { questions: [...result.questions] } : {}),
              createdAt: new Date().toISOString(),
            },
          }
        : {}),
      openChat,
      initialDraft,
    });
  };

  return {
    selectedTitle, setSelectedTitle, checkIns, verifying,
    emotionOptions, isSelectedEmotion,
    showOpinion, showTitles, showEmotions, hasNothingUsable,
    handleEmotionChipClick, handleConfirmEmotion, handleDismissEmotion, commit,
  };
}
