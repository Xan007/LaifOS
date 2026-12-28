import { afterEach, expect, it, vi } from 'vitest';
import { cancelDeviceVoice, previewDeviceVoice, speakDeviceTts } from './providers';
import { stopActiveVoicePlayback } from './pcm-player';

afterEach(() => {
  cancelDeviceVoice();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function mockDevice() {
  const acquire = vi.fn(async () => {});
  const release = vi.fn(async () => {});
  const speak = vi.fn<(utterance: SpeechSynthesisUtterance) => void>();
  const cancel = vi.fn();
  vi.stubGlobal('SpeechSynthesisUtterance', class {});
  vi.stubGlobal('window', {
    Capacitor: { Plugins: { LaifosAudioFocus: { acquire, release } } },
    speechSynthesis: {
      getVoices: () => [
        { voiceURI: 'remote', localService: false, lang: 'es-CO' },
        { voiceURI: 'local', localService: true, lang: 'es-MX' },
      ],
      speak, cancel,
    },
  });
  return { speak, cancel, acquire, release };
}

it('releases audio focus on stop even when the engine omits end and ignores late errors', () => {
  const { speak, acquire, release } = mockDevice();
  const unavailable = vi.fn();
  speakDeviceTts('Plancha', 1, 1, undefined, undefined, unavailable, 'remote');
  const utterance = speak.mock.calls[0]![0];
  expect(utterance.voice?.voiceURI).toBe('local');
  expect(acquire).toHaveBeenCalledOnce();
  stopActiveVoicePlayback();
  expect(release).toHaveBeenCalledOnce();
  utterance.onerror?.({ error: 'synthesis-failed' } as SpeechSynthesisErrorEvent);
  expect(unavailable).not.toHaveBeenCalled();
  expect(release).toHaveBeenCalledOnce();
});

it('stops a stalled device preview and releases focus', async () => {
  vi.useFakeTimers();
  const { cancel, release } = mockDevice();
  const preview = previewDeviceVoice('Tres', 1, new AbortController().signal);
  cancel.mockClear();
  await vi.advanceTimersByTimeAsync(10000);
  expect((await preview).ok).toBe(false);
  expect(cancel).toHaveBeenCalledOnce();
  expect(release).toHaveBeenCalledOnce();
});
