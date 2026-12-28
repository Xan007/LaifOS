import { useMemo, useState } from 'react';
import {
  canonicalizeEmotionLabel,
  classifyEmotionValence,
  EMOTION_GUIDE,
  isUnsureEmotion,
  type EmotionCheckIn,
} from '@laifos/core';
import { emit } from '../../../lib/events';
import type { EmotionExplorerProps, JournalEmotion } from '../types';
import {
  canonicalEmotionKey,
  findEmotionCheckIn,
  replaceEmotion,
  upsertEmotionCheckIn,
} from '../emotions/emotionCheckIn';

type ExplorerTab = 'explore' | 'list';
const keyOf = (item: JournalEmotion) => canonicalEmotionKey(item.label);

export function useEmotionExplorer({
  entry, entries = [], emotions, onCreateEmotion, onSave, onClose,
}: EmotionExplorerProps) {
  const [tab, setTab] = useState<ExplorerTab>('explore');
  const [draft, setDraft] = useState<JournalEmotion[]>(() =>
    entry.emotions.map((id) => emotions.find((item) => item.id === id) ??
      { id, label: id.replace(/^custom:/, '') })
      .filter((item) => !isUnsureEmotion(item.label) && !isUnsureEmotion(item.id)),
  );
  const [checks, setChecks] = useState<EmotionCheckIn[]>(entry.emotionCheckIns ?? []);
  const [verifying, setVerifying] = useState<JournalEmotion | null>(null);
  const [newEmotionName, setNewEmotionName] = useState('');
  const [showAll, setShowAll] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [lastPick, setLastPick] = useState<string>();

  const historyEntries = useMemo(() => entries.map((item) => ({
    id: item.id, createdAt: item.createdAt ?? new Date(item.date + 'T12:00:00').toISOString(), emotionCheckIns: item.emotionCheckIns,
  })), [entries]);

  const options = useMemo(() => {
    const byKey = new Map<string, JournalEmotion>();
    for (const { id, label } of [...EMOTION_GUIDE, ...emotions, ...draft]) {
      if (isUnsureEmotion(label) || byKey.has(canonicalEmotionKey(label))) continue;
      byKey.set(canonicalEmotionKey(label), { id, label:canonicalizeEmotionLabel(label) });
    }
    return [...byKey.values()];
  }, [emotions, draft]);

  const selected = (label: string) => draft.find((item) => keyOf(item) === canonicalEmotionKey(label));
  const resolve = (label: string) =>
    emotions.find((item) => keyOf(item) === canonicalEmotionKey(label)) ??
    { id: 'draft:' + label, label };

  function add(label: string) {
    const existing = selected(label);
    if (existing) {
      setVerifying(existing);
      return;
    }
    if (draft.length >= 30) return;
    const next = resolve(label);
    setDraft([...draft, next]);
    setLastPick(label);
    setDirty(true);
  }

  function remove(item: JournalEmotion) {
    setDraft(draft.filter((other) => keyOf(other) !== keyOf(item)));
    setDirty(true);
  }

  function handleConfirmVerify(checkIn: EmotionCheckIn) {
    if (!verifying) return;
    const target = selected(checkIn.emotion) ?? resolve(checkIn.emotion);
    setDraft(replaceEmotion(draft, verifying, target));
    setChecks(upsertEmotionCheckIn(checks, { ...checkIn, emotion: target.label }));
    setLastPick(target.label);
    setDirty(true);
    setVerifying(null);
  }

  function handleUnsureTap() {
    const target = emotions.find((item) => isUnsureEmotion(item.label)) ?? onCreateEmotion('Aún no lo sé');
    onSave([target.id], []);
    onClose();
  }

  function handleAddCustom() {
    const label = newEmotionName.trim();
    if (!label) return;
    if (isUnsureEmotion(label)) return handleUnsureTap();
    add(label);
    setNewEmotionName('');
  }

  function save() {
    const stored = draft.map((item) => item.id.startsWith('draft:') ? onCreateEmotion(item.label) : item);
    const next = stored.flatMap((item) => {
      const matching = checks.filter(check => canonicalEmotionKey(check.emotion) === keyOf(item));
      if (matching.length) return matching;
      if (entry.emotions.includes(item.id)) return [];
      return [{ emotion: item.label, signals: [], confirmedAt: new Date().toISOString() }];
    });
    onSave(stored.map((item) => item.id), next);
    const changed = stored.filter((item) =>
      !entry.emotions.includes(item.id) ||
      findEmotionCheckIn(checks, item.label) !== findEmotionCheckIn(entry.emotionCheckIns ?? [], item.label),
    );
    const reaction = changed.find((item) => classifyEmotionValence(item.label) === 'draining') ?? changed.at(-1);
    if (reaction) emit('emotion:checkin', {
      valence: classifyEmotionValence(reaction.label), emotion: reaction.label,
    });
    onClose();
  }

  return {
    draft, selected, add, remove, dirty, save, lastPick, verifying, setVerifying,
    verifyingCheckIn: verifying ? findEmotionCheckIn(checks, verifying.label) : undefined,
    historyEntries, handleConfirmVerify, tab, setTab, options, setShowAll, showAll,
    newEmotionName, setNewEmotionName, handleAddCustom, handleUnsureTap,
    displayLabel: (label: string) => canonicalizeEmotionLabel(label),
  };
}
