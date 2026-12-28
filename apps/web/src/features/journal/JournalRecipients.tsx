import { createContext, useContext } from 'react';
import type { UserSettings } from '@laifos/core';
import { recipients } from '../chat/chatConsent';

export const JournalRecipients = createContext('');

export function routeNames(settings: UserSettings) {
  return Array.from(new Set(recipients(settings).map(r =>
    r.provider + (r.viaWorker ? ' vía Worker' : '')))).join(' → ');
}

export function RecipientNotice() {
  const route = useContext(JournalRecipients);
  return route ? <p className="break-words text-xs text-[var(--ink-soft)]">Destino y respaldos: {route}</p> : null;
}
