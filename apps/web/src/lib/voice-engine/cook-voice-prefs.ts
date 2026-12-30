export interface CookVoicePrefs {
  enabled: boolean;
  narrateSteps: boolean;
  timerAlerts: boolean;
  prefetchNextStep: boolean;
  volume: number;
}

export const COOK_VOICE_PREFS_KEY = 'laifos:cook-voice-prefs';
export const COOK_VOICE_LEGACY_ENABLED_KEY = 'laifos:cook-voice-enabled';
const COOK_VOICE_PREFS_EVENT = 'laifos:cook-voice-prefs-changed';

export const DEFAULT_COOK_VOICE_PREFS: CookVoicePrefs = {
  enabled: true,
  narrateSteps: true,
  timerAlerts: true,
  prefetchNextStep: true,
  volume: 0.95,
};

function clampVolume(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(1, Math.max(0, value));
}

export function normalizeCookVoicePrefs(raw: unknown): CookVoicePrefs {
  const defaults = DEFAULT_COOK_VOICE_PREFS;
  if (!raw || typeof raw !== 'object') return { ...defaults };
  const input = raw as Record<string, unknown>;
  return {
    enabled: input.enabled !== false,
    narrateSteps: input.narrateSteps !== false,
    timerAlerts: input.timerAlerts !== false,
    prefetchNextStep: input.prefetchNextStep !== false,
    volume: clampVolume(input.volume, defaults.volume),
  };
}

export function loadCookVoicePrefs(): CookVoicePrefs {
  if (typeof window === 'undefined') return { ...DEFAULT_COOK_VOICE_PREFS };
  try {
    const raw = window.localStorage.getItem(COOK_VOICE_PREFS_KEY);
    if (raw) {
      return normalizeCookVoicePrefs(JSON.parse(raw));
    }
    const legacy = window.localStorage.getItem(COOK_VOICE_LEGACY_ENABLED_KEY);
    if (legacy === '0' || legacy === '1') {
      return { ...DEFAULT_COOK_VOICE_PREFS, enabled: legacy === '1' };
    }
  } catch {
    // Ignore storage or JSON errors
  }
  return { ...DEFAULT_COOK_VOICE_PREFS };
}

export function saveCookVoicePrefs(next: CookVoicePrefs): void {
  if (typeof window === 'undefined') return;
  const normalized = normalizeCookVoicePrefs(next);
  try {
    window.localStorage.setItem(COOK_VOICE_PREFS_KEY, JSON.stringify(normalized));
    window.localStorage.setItem(COOK_VOICE_LEGACY_ENABLED_KEY, normalized.enabled ? '1' : '0');
  } catch {
    // Ignore storage errors
  }
  window.dispatchEvent(new Event(COOK_VOICE_PREFS_EVENT));
}

export function subscribeCookVoicePrefs(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const onStorage = (event: StorageEvent) => {
    if (event.key === COOK_VOICE_PREFS_KEY || event.key === COOK_VOICE_LEGACY_ENABLED_KEY) {
      listener();
    }
  };
  window.addEventListener(COOK_VOICE_PREFS_EVENT, listener);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(COOK_VOICE_PREFS_EVENT, listener);
    window.removeEventListener('storage', onStorage);
  };
}
