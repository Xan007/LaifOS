import { AlbumLink } from '../album/Album';
import { useEffect, useState, type ReactNode } from 'react';
import { DEFAULT_USER_SETTINGS, type UserSettings } from '@laifos/core';
import { DevicePanel } from './DevicePanel';
import { Preferences } from '../compras/Preferences';
import { AppearanceStudioPanel } from '../theme/AppearanceStudioPanel';
import { SettingsLayout, type SettingsTab } from './SettingsLayout';
import { SoundPreferenceRow } from './SoundPreferenceRow';
import { VoicePage } from './VoicePage';

export function SettingsView({
  entities,
  initialTab,
}: {
  entities: ReactNode;
  initialTab?: SettingsTab;
}) {
  const [tab, select] = useState<SettingsTab>(initialTab ?? 'appearance');
  const [labSettings, setLabSettings] = useState<UserSettings>(DEFAULT_USER_SETTINGS);

  useEffect(() => {
    if (initialTab) select(initialTab);
  }, [initialTab]);

  return (
    <SettingsLayout lab tab={tab} select={select}>
      {tab === 'base' ? <AlbumLink page="room"/> : tab === 'widgets' || tab === 'reminders' ? (
        <DevicePanel tab={tab} />
      ) : tab === 'voice' ? (
        <VoicePage
          settings={labSettings}
          onSave={async (patch) => setLabSettings((s) => ({ ...s, ...patch }))}
          onDirtyChange={() => {}}
          onIntegrations={() => select('appearance')}
        />
      ) : tab === 'appearance' ? (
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
