import { useState } from 'react';
import type { Thought, ThoughtRereadMode } from '@laifos/core';
import type { ThoughtSuggestionResult } from './thoughtAi';
import type { ThoughtDraft } from './useThoughtDraftSaver';

export function useWritingContext(initial: Partial<Thought> | undefined, updateDraft: (patch: Partial<ThoughtDraft>) => void) {
  const [rereadMode, setRereadMode] = useState<ThoughtRereadMode>(initial?.rereadMode ?? 'context');
  const [modeTouched, setModeTouched] = useState(Boolean(initial?.rereadMode));
  const [readWhen, setReadWhen] = useState(initial?.readWhen ?? '');
  const [linkedEmotions, setLinkedEmotions] = useState<string[]>(initial?.linkedEmotions ?? []);
  const [linkedTriggers, setLinkedTriggers] = useState<string[]>(initial?.linkedTriggers ?? []);
  const [topics, setTopics] = useState<string[]>(initial?.topics ?? []);
  const [tinyStep, setTinyStep] = useState(initial?.tinyStep ?? '');

  const handleChangeRereadMode = (next: ThoughtRereadMode) => {
    setRereadMode(next);
    setModeTouched(true);
    updateDraft({ rereadMode: next });
  };

  const handleAddTrigger = (raw: string) => {
    const clean = raw.trim().slice(0, 140);
    if (!clean) return;
    if (linkedTriggers.some((item) => item.toLowerCase() === clean.toLowerCase())) return;
    const next = [...linkedTriggers, clean].slice(0, 24);
    setLinkedTriggers(next);
    updateDraft({ linkedTriggers: next });
  };

  const handleRemoveTrigger = (value: string) => {
    const next = linkedTriggers.filter((item) => item !== value);
    setLinkedTriggers(next);
    updateDraft({ linkedTriggers: next });
  };

  const handleRemoveTopic = (value: string) => {
    const next = topics.filter((item) => item !== value);
    setTopics(next);
    updateDraft({ topics: next });
  };

  const handleApplySuggestion = (suggestion: ThoughtSuggestionResult) => {
    const nextMode = !modeTouched && suggestion.recommendedMode ? suggestion.recommendedMode : rereadMode;
    const next = {
      readWhen: suggestion.readWhen ?? readWhen,
      linkedEmotions: [...new Set([...linkedEmotions, ...suggestion.linkedEmotions])].slice(0, 24),
      linkedTriggers: [...new Set([...linkedTriggers, ...suggestion.linkedTriggers])].slice(0, 24),
      topics: [...new Set([...topics, ...suggestion.topics])].slice(0, 24),
      tinyStep: suggestion.tinyStep ?? tinyStep,
      rereadMode: nextMode,
    };
    setReadWhen(next.readWhen);
    setLinkedEmotions(next.linkedEmotions);
    setLinkedTriggers(next.linkedTriggers);
    setTopics(next.topics);
    setTinyStep(next.tinyStep);
    setRereadMode(nextMode);
    updateDraft(next);
  };

  return {
    rereadMode, readWhen, setReadWhen, linkedEmotions, setLinkedEmotions, linkedTriggers, topics,
    tinyStep, setTinyStep, handleChangeRereadMode, handleAddTrigger, handleRemoveTrigger,
    handleRemoveTopic, handleApplySuggestion,
  };
}
