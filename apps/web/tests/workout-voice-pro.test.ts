// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { acquireVoiceDucking, flushVoiceDucking, releaseVoiceDucking } from '../src/lib/voice-engine/audio-ducking';
import { normalizePcmVoice } from '../src/lib/voice-engine/pcm-player';

function makeAudioFocusBridge() {
  const acquire = vi.fn().mockResolvedValue(undefined);
  const release = vi.fn().mockResolvedValue(undefined);
  (window as unknown as { Capacitor?: unknown }).Capacitor = {
    Plugins: { LaifosAudioFocus: { acquire, release } },
  };
  return { acquire, release };
}

describe('audio-ducking holdover', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    flushVoiceDucking();
  });

  afterEach(() => {
    flushVoiceDucking();
    delete (window as unknown as { Capacitor?: unknown }).Capacitor;
    vi.useRealTimers();
  });

  it('keeps external music ducked across rapid consecutive cues without pumping', () => {
    const bridge = makeAudioFocusBridge();

    acquireVoiceDucking(); // "3"
    expect(bridge.acquire).toHaveBeenCalledTimes(1);
    releaseVoiceDucking();
    vi.advanceTimersByTime(300);
    expect(bridge.release).not.toHaveBeenCalled();

    acquireVoiceDucking(); // "2" within holdover window
    expect(bridge.acquire).toHaveBeenCalledTimes(1);
    releaseVoiceDucking();
    vi.advanceTimersByTime(300);
    expect(bridge.release).not.toHaveBeenCalled();

    acquireVoiceDucking(); // "1"
    releaseVoiceDucking();
    vi.advanceTimersByTime(520);
    expect(bridge.release).toHaveBeenCalledTimes(1);
  });

  it('releases audio focus immediately on flushVoiceDucking', () => {
    const bridge = makeAudioFocusBridge();
    acquireVoiceDucking();
    releaseVoiceDucking();
    expect(bridge.release).not.toHaveBeenCalled();

    flushVoiceDucking();
    expect(bridge.release).toHaveBeenCalledTimes(1);
  });
});

describe('normalizePcmVoice', () => {
  it('lifts quiet speech toward coach loudness without clipping peaks', () => {
    const samples = new Float32Array(new ArrayBuffer(480 * 4));
    for (let i = 0; i < samples.length; i++) {
      samples[i] = Math.sin((2 * Math.PI * i) / 48) * 0.08;
    }
    const beforePeak = Math.max(...Array.from(samples, Math.abs));
    const out = normalizePcmVoice(samples);
    const afterPeak = Math.max(...Array.from(out, Math.abs));
    expect(afterPeak).toBeGreaterThan(beforePeak);
    expect(afterPeak).toBeLessThanOrEqual(0.9201);
  });

  it('leaves near-silent noise untouched', () => {
    const samples = new Float32Array(new ArrayBuffer(480 * 4));
    samples.fill(0.002);
    const out = normalizePcmVoice(samples);
    expect(out[0]).toBeCloseTo(0.002, 5);
  });
});
