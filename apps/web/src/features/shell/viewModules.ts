import { lazy } from 'react';
import type { ViewId } from './navigation';

const modules = {
  journal: () => import('../journal/VaultJournalView'),
  plans: () => import('../plans/PlansView'),
  chat: () => import('../chat/VaultChatView'),
  habits: () => import('../habits/VaultHabitsView'),
  university: () => import('../university/UniversityView'),
  settings: () => import('../settings/VaultSettingsView'),
};

export const VaultJournalView = lazy(() => modules.journal().then(m => ({ default: m.VaultJournalView })));
export const PlansView = lazy(() => modules.plans().then(m => ({ default: m.PlansView })));
export const VaultChatView = lazy(() => modules.chat().then(m => ({ default: m.VaultChatView })));
export const HabitsView = lazy(() => modules.habits().then(m => ({ default: m.VaultHabitsView })));
export const UniversityView = lazy(() => modules.university().then(m => ({ default: m.UniversityView })));
export const VaultSettingsView = lazy(() => modules.settings().then(m => ({ default: m.VaultSettingsView })));

// Only fetch code on intent. The actual render owns loading and error handling.
export function prepareView(view: ViewId) {
  if (view !== 'today') void modules[view]().catch(() => undefined);
}
