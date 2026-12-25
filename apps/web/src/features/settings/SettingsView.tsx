import { useState, type ReactNode } from 'react';
import { Preferences } from '../compras/Preferences';
import { AppearanceStudioPanel } from '../theme/AppearanceStudioPanel';
import { SettingsLayout, type SettingsTab } from './SettingsLayout';
import { SoundPreferenceRow } from './SoundPreferenceRow';

export function SettingsView({ entities }: { entities: ReactNode }) {
  const [tab, select] = useState<SettingsTab>('appearance');
  return (
    <SettingsLayout lab tab={tab} select={select}>
      {tab === 'appearance' ? (
        <section className="space-y-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold tracking-tight text-[var(--ink)]">Apariencia</h2>
            <p className="text-xs text-[var(--ink-soft)]">
              Estilos curados, tipografías locales y fondos ambientales en vivo.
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
