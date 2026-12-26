import { nativeActions } from '../../../lib/pending-actions';
import { createDailyWellbeing } from '@laifos/core';
import { useEffect, useRef, useLayoutEffect } from 'react';
import { usePlatform } from '@laifos/platform';
import { useWidgetSync, type SyncData } from './useWidgetSync';

interface UseAndroidBridgeOptions extends SyncData {
  open: (action: string) => void;
  onOpenUglyEntry: () => void;
  onOpenGentleReturn: () => void;
}

const DARK_BAR_HEX = '#1c1d22';
const LIGHT_BAR_HEX = '#f3f1ec';

export function useAndroidBridge(options: UseAndroidBridgeOptions): void {
  const platform = usePlatform();
  const {theme,training} = options;
  const callbacks = useRef(options);
  callbacks.current = options;
  useWidgetSync(options);
  useLayoutEffect(() => {
    if (platform.runtime !== 'android' || training.loading) return;
    return nativeActions.subscribe((action) => {
      if (action === 'ugly-entry') callbacks.current.onOpenUglyEntry();
      else if (action === 'gentle-return') callbacks.current.onOpenGentleReturn();
      else {
        if (action === 'rest-day') callbacks.current.training.updateSettings({dailyWellbeing:createDailyWellbeing('rest')});
        callbacks.current.open(action);
      }
    });
  }, [platform.runtime,training.loading]);

  useEffect(() => {
    if (platform.runtime !== 'android') return;
    const bgHex = theme === 'dark' ? DARK_BAR_HEX : LIGHT_BAR_HEX;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', bgHex);
    void platform.windowControl.syncSystemBars(theme, bgHex);
  }, [platform.runtime, platform.windowControl, theme]);

}
