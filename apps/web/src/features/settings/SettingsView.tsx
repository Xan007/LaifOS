import { useState, type ReactNode } from 'react';
import { Preferences } from '../compras/Preferences';
import { SettingsLayout, type SettingsTab } from './SettingsLayout';
import { SoundPreferenceRow } from './SoundPreferenceRow';
export function SettingsView({ entities }: { entities: ReactNode }) {
  const [tab, select] = useState<SettingsTab>('entities');
  return (
    <SettingsLayout lab tab={tab} select={select}>
      <SoundPreferenceRow />
      {tab === 'entities' ? entities : <Preferences />}
    </SettingsLayout>
  );
}
