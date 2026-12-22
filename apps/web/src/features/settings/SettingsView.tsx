import { useState, type ReactNode } from 'react';
import { Preferences } from '../compras/Preferences';
import { SettingsLayout, type SettingsTab } from './SettingsLayout';
export function SettingsView({ entities }: { entities: ReactNode }) {
  const [tab, select] = useState<SettingsTab>('entities');
  return (
    <SettingsLayout lab tab={tab} select={select}>
      {tab === 'entities' ? entities : <Preferences />}
    </SettingsLayout>
  );
}
