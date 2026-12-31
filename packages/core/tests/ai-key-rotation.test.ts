import { beforeEach, describe, expect, it } from 'vitest';
import { markAiKeyFailure, markAiKeySuccess, orderAiKeys, resetAiKeyRotation } from '../src/ai/key-rotation.ts';

describe('ai key rotation', () => {
  beforeEach(() => resetAiKeyRotation());

  it('starts from a different key on every request', () => {
    const firsts = [1, 2, 3, 4].map(() => orderAiKeys('p', ['a', 'b', 'c'])[0]);
    expect(firsts).toEqual(['a', 'b', 'c', 'a']);
  });

  it('keeps all keys as fallbacks and dedupes', () => {
    expect(orderAiKeys('p', ['a', 'a', 'b']).sort()).toEqual(['a', 'b']);
  });

  it('puts failed keys last and restores them on success', () => {
    markAiKeyFailure('p', 'a', 60_000);
    for (let i = 0; i < 3; i += 1) expect(orderAiKeys('p', ['a', 'b', 'c']).at(-1)).toBe('a');
    markAiKeySuccess('p', 'a');
    resetAiKeyRotation();
    expect(orderAiKeys('p', ['a', 'b'])[0]).toBe('a');
  });

  it('scopes cooldowns per provider', () => {
    markAiKeyFailure('p1', 'a', 60_000);
    expect(orderAiKeys('p2', ['a', 'b'])[0]).toBe('a');
  });
});
