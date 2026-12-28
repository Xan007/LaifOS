import { canonicalizeEmotionLabel, findEmotionGuide, type EmotionCheckIn } from '@laifos/core';

export function canonicalEmotionKey(labelOrId: string): string {
  const label = canonicalizeEmotionLabel(labelOrId);
  return findEmotionGuide(label)?.id ?? label.toLowerCase();
}

export function findEmotionCheckIn(
  list: readonly EmotionCheckIn[],
  emotionLabel: string,
): EmotionCheckIn | undefined {
  const target = canonicalEmotionKey(emotionLabel);
  return list.find((item) => canonicalEmotionKey(item.emotion) === target);
}

export function upsertEmotionCheckIn(
  list: readonly EmotionCheckIn[],
  next: EmotionCheckIn,
): EmotionCheckIn[] {
  const target = canonicalEmotionKey(next.emotion);
  const previous = findEmotionCheckIn(list, next.emotion);
  return [...list.filter((item) => canonicalEmotionKey(item.emotion) !== target), {
    helpedBy: previous?.helpedBy,
    helpedNote: previous?.helpedNote,
    triggerNote: previous?.triggerNote,
    ...next,
  }];
}

export function removeEmotionCheckIn(
  list: readonly EmotionCheckIn[],
  emotionLabel: string,
): EmotionCheckIn[] {
  const target = canonicalEmotionKey(emotionLabel);
  return list.filter((item) => canonicalEmotionKey(item.emotion) !== target);
}

export function toggleTag(list: readonly string[], tag: string): string[] {
  const key = tag.trim().toLowerCase();
  return list.some((item) => item.trim().toLowerCase() === key)
    ? list.filter((item) => item.trim().toLowerCase() !== key)
    : list.length >= 8 ? [...list] : [...list, tag.trim()];
}

/** Editing a character replaces it in place. An existing match stays unique. */
export function replaceEmotion<T extends { label: string }>(
  draft: readonly T[], original: T, replacement: T,
): T[] {
  const key = canonicalEmotionKey(replacement.label);
  return draft.flatMap((item) => {
    if (item === original) return [replacement];
    return canonicalEmotionKey(item.label) === key ? [] : [item];
  });
}
