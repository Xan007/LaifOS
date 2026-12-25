import { describe, expect, it, vi } from 'vitest';
import { subscribeAndroidSharedText, type AndroidShareBridge } from '../src/android-share.ts';
import type { SharedTextPayload } from '../src/types.ts';

describe('@laifos/platform android share receiver', () => {
  it('flushes queued share received while locked and delivers live shares', async () => {
    let liveCb: ((event: { text?: string; subject?: string }) => void) | undefined;
    const consumePendingShare = vi
      .fn<AndroidShareBridge['consumePendingShare']>()
      .mockResolvedValueOnce({
        hasShare: true,
        text: 'https://www.instagram.com/reel/C5xDemo123/',
        subject: 'Reel calistenia',
      })
      .mockResolvedValue({ hasShare: false });

    const bridge: AndroidShareBridge = {
      consumePendingShare,
      addListener: async (_evt, cb) => {
        liveCb = cb;
        return { remove: async () => undefined };
      },
    };

    const received: SharedTextPayload[] = [];
    const unsubscribe = subscribeAndroidSharedText(async () => bridge, (payload) => {
      received.push(payload);
    });

    await new Promise((r) => setTimeout(r, 10));
    expect(received).toHaveLength(1);
    expect(received[0]).toEqual({
      text: 'https://www.instagram.com/reel/C5xDemo123/',
      title: 'Reel calistenia',
    });

    liveCb?.({ text: 'https://www.tiktok.com/@coach/video/7312345678901234567', subject: 'Core' });
    expect(received).toHaveLength(2);
    expect(received[1]?.text).toContain('tiktok.com');
    unsubscribe();
  });
});
