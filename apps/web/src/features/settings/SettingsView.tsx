import { useState, type ReactNode } from 'react';
import { DevicePanel } from './DevicePanel';
import { Preferences } from '../compras/Preferences';
import { AppearanceStudioPanel } from '../theme/AppearanceStudioPanel';
import { SettingsLayout, type SettingsTab } from './SettingsLayout';
import { SoundPreferenceRow } from './SoundPreferenceRow';

export function SettingsView({ entities }: { entities: ReactNode }) {
  const [tab, select] = useState<SettingsTab>('appearance');
  return (
    <SettingsLayout lab tab={tab} select={select}>
      {tab === 'widgets' || tab === 'reminders' ? <DevicePanel tab={tab}/> : tab === 'appearance' ? (
        <section className="space-y-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold tracking-tight text-[var(--ink)]">Apariencia</h2>
            <p className="text-xs text-[var(--ink-soft)]">
              Tema, dos colores OKLCH libres y tipografía local en vivo.
            </p>
          </div>
          <AppearanceStudioPanel embedded />
        </section>
      ) : (
        <>
          <SoundPreferenceRow />
          {tab === 'entities' ? entities : <Preferences />}
        </>
      )}
    </SettingsLayout>
  );
}
