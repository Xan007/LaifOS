/**
 * Bridges native local TTS synthesis (Android Capacitor `LaifosLocalTts` and
 * Windows Tauri `synthesize_local_tts`) to raw WAV bytes so Web Audio GainNode
 * can genuinely boost local device speech above 100% (up to 200%).
 *
 * Returns `null` when running in a plain browser or older native shell so the
 * caller falls back smoothly to standard Web SpeechSynthesis.
 */

interface LocalTtsBridge {
  synthesize?: (opts: { text: string; speed?: number; voiceUri?: string }) => Promise<{ wavBase64?: string }>;
}

interface WinNativeTts extends Window {
  Capacitor?: { Plugins?: { LaifosLocalTts?: LocalTtsBridge } };
  __TAURI_INTERNALS__?: {
    invoke?: <T>(cmd: string, args?: Record<string, unknown>) => Promise<T>;
  };
}

function base64ToArrayBuffer(b64: string): ArrayBuffer {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

export function hasNativeLocalTts(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as unknown as WinNativeTts;
  return Boolean(w.Capacitor?.Plugins?.LaifosLocalTts?.synthesize || w.__TAURI_INTERNALS__?.invoke);
}

export async function synthesizeNativeLocalWav(
  text: string,
  speed = 1,
  voiceUri?: string,
  signal?: AbortSignal,
): Promise<ArrayBuffer | null> {
  if (typeof window === 'undefined' || signal?.aborted) return null;
  const w = window as unknown as WinNativeTts;

  const capSynth = w.Capacitor?.Plugins?.LaifosLocalTts?.synthesize;
  if (capSynth) {
    try {
      const res = await capSynth({ text, speed, voiceUri });
      if (signal?.aborted || !res?.wavBase64) return null;
      return base64ToArrayBuffer(res.wavBase64);
    } catch {
      return null;
    }
  }

  const tauriInvoke = w.__TAURI_INTERNALS__?.invoke;
  if (tauriInvoke) {
    try {
      const b64 = await tauriInvoke<string>('synthesize_local_tts', { text, speed });
      if (signal?.aborted || !b64) return null;
      return base64ToArrayBuffer(b64);
    } catch {
      return null;
    }
  }

  return null;
}
