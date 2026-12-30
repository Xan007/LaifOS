import { createContext, useContext } from 'react';
export { routeNames } from '../chat/chatConsent';

export const JournalRecipients = createContext('');

export function RecipientNotice() {
  const route = useContext(JournalRecipients);
  return route ? <p className="break-words text-xs text-[var(--ink-soft)]">Proveedores en orden de envío: {route}</p> : null;
}
