export interface HomeWidgetPrefs {
  readonly enabled: boolean;
  readonly showPhrase: boolean;
}

const STORAGE_KEY = 'laifos:android-home-widget:v2';
export const HOME_WIDGET_PREFS_EVENT = 'laifos:widget-prefs-changed';

export function loadHomeWidgetPrefs(): HomeWidgetPrefs {
  if (typeof window === 'undefined') return { enabled: false, showPhrase: false };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { enabled: false, showPhrase: false };
    const parsed = JSON.parse(raw) as Partial<HomeWidgetPrefs>;
    return {
      enabled: parsed.enabled === true,
      showPhrase: parsed.showPhrase === true,
    };
  } catch {
    return { enabled: false, showPhrase: false };
  }
}

export function saveHomeWidgetPrefs(prefs: HomeWidgetPrefs): boolean {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    window.dispatchEvent(new CustomEvent(HOME_WIDGET_PREFS_EVENT, { detail: prefs }));
  } catch { return false; }
  return true;
}
