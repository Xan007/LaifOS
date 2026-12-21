import { createContext } from 'react';
export type Route = {
  view?: string;
  planId?: string;
  stepId?: string;
  habitId?: string;
  tab?: 'base' | 'integrations' | 'sync' | 'security';
  entryId?: string;
  entityId?: string;
};
export const AgentRoute = createContext<{ route: Route; current: Route }>({ route: {}, current: {} });
