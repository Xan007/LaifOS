import { describe, expect, it } from 'vitest';
import { EMOTION_GUIDE, findClosestEmotionByCoords } from '@laifos/core';
import {
  replaceEmotion, upsertEmotionCheckIn, toggleTag,
} from '../src/features/journal/emotions/emotionCheckIn';

describe('emotion selection', () => {
  it('reaches each guide and starts at neutral', () => {
    expect(findClosestEmotionByCoords(0, 0).id).toBe('neutral');
    for (const { id, coords } of EMOTION_GUIDE) {
      expect(findClosestEmotionByCoords(coords.x, coords.y).id).toBe(id);
    }
  });

  it('replaces in place, merging aliases without losing other choices', () => {
    const original = { label: 'Alegría' };
    const next = { label: 'Calma' };
    const other = { label: 'Tristeza' };
    const draft = [original, other, { label: 'Tranquilo' }];
    expect(replaceEmotion(draft, original, next)).toEqual([next, other]);
    expect(draft).toHaveLength(3);
  });

  it('retains help and free text when editing an existing character', () => {
    const check = {
      emotion: 'Tranquilo', signals: [], confirmedAt: new Date().toISOString(),
      helpedNote: 'Paseo', triggerNote: 'Sol', helpedBy: ['Caminar'],
    };
    const edit = { emotion: 'Calma', signals: ['Liviano'], confirmedAt: check.confirmedAt };
    expect(upsertEmotionCheckIn([check], edit)).toEqual([{ ...check, ...edit }]);
    expect(toggleTag(['Caminar'], 'caminar')).toEqual([]);
  });
});
