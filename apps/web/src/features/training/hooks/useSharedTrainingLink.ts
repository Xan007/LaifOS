import { useEffect } from 'react';
import { extractUrlFromSharedText, parseTrainingMediaUrl } from '@laifos/core';
import { usePlatform } from '@laifos/platform';
import type { SharedTrainingLink } from '../types';

function toSharedLink(rawText: string, rawTitle?: string, rawUrl?: string): SharedTrainingLink | null {
  const combined = [rawUrl, rawText].filter(Boolean).join(' ').trim();
  const candidate = rawUrl?.trim() || extractUrlFromSharedText(combined);
  if (!candidate) return null;
  const parsed = parseTrainingMediaUrl(candidate);
  if (!parsed) return null;
  return {
    url: parsed.url,
    platform: parsed.platform,
    title: rawTitle?.trim() || undefined,
    rawText: combined,
  };
}

export function useSharedTrainingLink(onShare: (link: SharedTrainingLink) => void): void {
  const platform = usePlatform();

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const sharedUrl = params.get('sharedUrl') ?? '';
      const sharedText = params.get('sharedText') ?? '';
      const sharedTitle = params.get('sharedTitle') ?? '';
      if (sharedUrl || sharedText) {
        const parsed = toSharedLink(sharedText, sharedTitle, sharedUrl);
        params.delete('sharedUrl');
        params.delete('sharedText');
        params.delete('sharedTitle');
        const nextQuery = params.toString();
        const nextUrl = `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ''}${window.location.hash}`;
        window.history.replaceState(window.history.state, '', nextUrl);
        if (parsed) onShare(parsed);
      }
    }

    if (!platform.windowControl.onSharedText) return;
    return platform.windowControl.onSharedText((payload) => {
      const parsed = toSharedLink(payload.text, payload.title, payload.url);
      if (parsed) onShare(parsed);
    });
  }, [onShare, platform.windowControl]);
}
