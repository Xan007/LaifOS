import { ProviderInfo } from '../../components/ui/ProviderInfo';
import { createContext, useContext } from 'react';
export { routeNames } from '../chat/chatConsent';

export const JournalRecipients = createContext('');

export function RecipientNotice() {
  const route = useContext(JournalRecipients);
  return route ? <ProviderInfo route={route} /> : null;
}
