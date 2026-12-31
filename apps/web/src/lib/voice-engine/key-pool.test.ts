import { beforeEach, describe, expect, it } from 'vitest';
import { VoiceProviderError } from './providers';
import { clearVoiceKeyPool, countReadyVoiceKeys, runWithVoiceKeyRotation } from './key-pool';

describe('voice key pool', () => {
  beforeEach(() => clearVoiceKeyPool());

  it('spreads sequential calls across all keys', async () => {
    const used: string[] = [];
    for (let i = 0; i < 6; i += 1) {
      await runWithVoiceKeyRotation('gemini', ['a', 'b', 'c'], async (k) => { used.push(k); });
    }
    expect(used).toEqual(['a', 'b', 'c', 'a', 'b', 'c']);
  });

  it('prefers the key with fewer in-flight requests', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    const used: string[] = [];
    const first = runWithVoiceKeyRotation('gemini', ['a', 'b'], async (k) => { used.push(k); await gate; });
    await runWithVoiceKeyRotation('gemini', ['a', 'b'], async (k) => { used.push(k); });
    release();
    await first;
    expect(used).toEqual(['a', 'b']);
  });

  it('rotates on 429 and cools the failed key down', async () => {
    const used: string[] = [];
    await runWithVoiceKeyRotation('gemini', ['a', 'b'], async (k) => {
      used.push(k);
      if (k === 'a') throw new VoiceProviderError('limit', 429);
    });
    expect(used).toEqual(['a', 'b']);
    expect(countReadyVoiceKeys('gemini', ['a', 'b'])).toBe(1);
    await runWithVoiceKeyRotation('gemini', ['a', 'b'], async (k) => { used.push(k); });
    expect(used.at(-1)).toBe('b');
  });

  it('does not rotate on request errors', async () => {
    const used: string[] = [];
    await expect(runWithVoiceKeyRotation('gemini', ['a', 'b'], async (k) => {
      used.push(k);
      throw new VoiceProviderError('bad', 400);
    })).rejects.toThrow('bad');
    expect(used).toEqual(['a']);
  });

  it('rotates on 400 errors that signal an invalid key or exhausted quota', async () => {
    const used: string[] = [];
    await runWithVoiceKeyRotation('gemini', ['a', 'b'], async (k) => {
      used.push(k);
      if (k === 'a') throw new VoiceProviderError('RESOURCE_EXHAUSTED: quota exceeded', 400);
    });
    expect(used).toEqual(['a', 'b']);
  });
});
