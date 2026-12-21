import { nativeActions } from '../../../lib/pending-actions';
import { useVault } from '../../vault/VaultContext';
import type { EntityProfile } from '@laifos/entities';
import { useEffect, useState, useRef, useLayoutEffect } from 'react';
import { usePlatform } from '@laifos/platform';
import {
  HOME_WIDGET_PREFS_EVENT,
  loadHomeWidgetPrefs,
  type HomeWidgetPrefs,
} from '../../settings/homeWidgetPrefs';

interface UseAndroidBridgeOptions {
  readonly theme: 'dark' | 'light';
  readonly phrase: string | null;
  readonly entity?: EntityProfile;
  readonly onOpenUglyEntry: () => void;
  readonly onOpenGentleReturn: () => void;
}

const DARK_BAR_HEX = '#1c1d22';
const LIGHT_BAR_HEX = '#f3f1ec';
const DARK_ACCENT_HEX = '#8d9bb8';
const LIGHT_ACCENT_HEX = '#5b6680';

export function useAndroidBridge({
  theme,
  phrase,
  entity,
  onOpenUglyEntry,
  onOpenGentleReturn,
}: UseAndroidBridgeOptions): void {
  const platform = usePlatform();
  const { getRepo } = useVault();
  const callbacks = useRef({ onOpenUglyEntry, onOpenGentleReturn });
  callbacks.current = { onOpenUglyEntry, onOpenGentleReturn };
  const [widgetPrefs, setWidgetPrefs] = useState<HomeWidgetPrefs>(() => loadHomeWidgetPrefs());

  useEffect(() => {
    const onChange = () => setWidgetPrefs(loadHomeWidgetPrefs());
    window.addEventListener(HOME_WIDGET_PREFS_EVENT, onChange);
    return () => window.removeEventListener(HOME_WIDGET_PREFS_EVENT, onChange);
  }, []);

  useLayoutEffect(() => {
    if (platform.runtime !== 'android') return;
    return nativeActions.subscribe((action) => {
      if (action === 'ugly-entry') callbacks.current.onOpenUglyEntry();
      else callbacks.current.onOpenGentleReturn();
    });
  }, [platform.runtime]);

  useEffect(() => {
    if (platform.runtime !== 'android') return;
    const bgHex = theme === 'dark' ? DARK_BAR_HEX : LIGHT_BAR_HEX;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', bgHex);
    void platform.windowControl.syncSystemBars(theme, bgHex);
  }, [platform.runtime, platform.windowControl, theme]);

  useEffect(() => {
    if (!platform.capabilities.homeWidget) return;
    if (!widgetPrefs.enabled) {
      void platform.homeWidget.clearHomeWidget().catch(() => undefined);
      return;
    }
    const repo = getRepo();
    let live = true;
    const payload = {
      phrase: widgetPrefs.showPhrase ? phrase : null,
      entityName: entity?.name ?? null,
      accentHex: theme === 'dark' ? DARK_ACCENT_HEX : LIGHT_ACCENT_HEX,
      theme,
    };
    // Replace stale data immediately, even if drawing the preview fails.
    void platform.homeWidget.syncHomeWidget(payload).catch(() => undefined);
    const clip = entity?.clips.idle;
    if (clip)
      void import('./widgetPreview')
        .then(({ widgetPreview }) => widgetPreview(repo, clip))
        .then((png) => {
          const current = loadHomeWidgetPrefs();
          if (
            live &&
            !repo.signal.aborted &&
            current.enabled &&
            current.showPhrase === widgetPrefs.showPhrase
          )
            return platform.homeWidget.syncHomeWidget({ ...payload, entityPreviewPngBase64: png });
        })
        .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [entity, getRepo, phrase, platform, theme, widgetPrefs]);
}
