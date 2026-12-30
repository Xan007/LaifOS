import { Sheet } from '../../components/ui/Sheet';
import { Button } from '../../components/ui/Controls';
import { Preferences } from '../compras/Preferences';
import { UpdateNotice } from '../updates/UpdateNotice';
import { PetSettings } from '../entities/PetSettings';
import { NativeAccess } from '../vault/screens/NativeDownloadModal';
import { useContext, useEffect, useState } from 'react';
import { usePlatform } from '@laifos/platform';
import { AgentRoute } from '../chat/AgentRoute';
import { SettingsLayout, type SettingsTab } from './SettingsLayout';
import { InstallAppButton } from '../pwa/InstallAppButton';
import { useVault } from '../vault/VaultContext';
import { DevicePanel } from './DevicePanel';
import { VoicePage } from './VoicePage';
import { IntegrationsSection } from './IntegrationsSection';
import { MorningSettings } from './MorningSettings';
import { MyBaseSection } from './MyBaseSection';
import { ArrivalSettingsSection } from './ArrivalSettingsSection';
import { useVaultAi } from '../vault/useVaultAi';
import { RemindersSection } from './RemindersSection';
import { SecuritySection } from './SecuritySection';
import { SoundPreferenceRow } from './SoundPreferenceRow';
import { SyncSettingsSection } from './SyncSettingsSection';
import { AppearanceStudioPanel } from '../theme/AppearanceStudioPanel';
import { toLegacyVaultFields } from '../../lib/appearance';

export function VaultSettingsView({
  studioLink,
  initialTab,
}: {
  studioLink?: React.ReactNode;
  initialTab?: SettingsTab;
}) {
  const vault = useVault();
  const { hasConfiguredModel } = useVaultAi();
  const platform = usePlatform();
  const [tab, setTab] = useState<SettingsTab>(initialTab ?? 'base');
  const [integrationsDirty, setIntegrationsDirty] = useState(false);

  useEffect(() => {
    if (initialTab) setTab(initialTab);
  }, [initialTab]);

  const { route, current } = useContext(AgentRoute);
  useEffect(() => {
    if (route.tab) setTab(route.tab);
  }, [route]);
  useEffect(() => {
    if (tab !== 'voice' && tab !== 'widgets' && tab !== 'reminders' && tab !== 'shopping' && tab !== 'entities' && tab !== 'appearance') {
      current.tab = tab;
    } else {
      delete current.tab;
    }
    return () => {
      delete current.tab;
    };
  }, [current, tab]);

  const [pending, defer] = useState<SettingsTab | null>(null);
  const handleSelectTab = (next: SettingsTab) => {
    if (next === tab) return;
    if ((tab === 'voice' || tab === 'integrations') && integrationsDirty) {
      defer(next);
      return;
    }
    setTab(next);
  };

  return (
    <SettingsLayout
      tab={tab}
      select={handleSelectTab}
      dirty={integrationsDirty}
      action={platform.runtime === 'web' ? <InstallAppButton /> : null}
    >
      {tab === 'appearance' && (
        <section className="space-y-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold tracking-tight text-[var(--ink)]">Apariencia</h2>
            <p className="text-xs text-[var(--ink-soft)]">
              Ajusta el tema, tus dos colores OKLCH y la tipografía en vivo. Se guarda en tu bóveda.
            </p>
          </div>
          <AppearanceStudioPanel
            embedded
            onChange={(next) => void vault.saveSettings(toLegacyVaultFields(next))}
          />
        </section>
      )}
      {tab === 'shopping' && <Preferences vault={vault} />}

      {tab === 'base' && <UpdateNotice settings />}
      {tab === 'entities' && (
        <PetSettings
          value={vault.settings.petBehavior}
          save={(petBehavior) => vault.saveSettings({ petBehavior })}
          desktop={platform.capabilities.desktopPetOverlay}
        />
      )}
      {tab === 'entities' && studioLink}
      {tab === 'base' && <SoundPreferenceRow />}
      {(tab === 'widgets' || tab === 'reminders') && <DevicePanel tab={tab}/>}
      {tab === 'base' && <NativeAccess />}
      {tab === 'base' ? (
        <div className="space-y-8">
          <MorningSettings />
          <ArrivalSettingsSection
            arrival={vault.settings.arrival}
            hasConfiguredModel={hasConfiguredModel}
            onSave={vault.saveSettings}
          />
          <MyBaseSection
            phrases={vault.phrases}
            boundaries={vault.boundaries}
            onAddPhrase={vault.addPhrase}
            onTogglePhrase={vault.togglePhrase}
            onDeletePhrase={vault.deletePhrase}
            onAddBoundary={vault.addBoundary}
            onToggleBoundary={vault.toggleBoundary}
            onDeleteBoundary={vault.deleteBoundary}
            onMoveBoundary={vault.moveBoundary}
          />
        </div>
      ) : tab === 'voice' ? (
        <VoicePage onIntegrations={() => handleSelectTab('integrations')} settings={vault.settings} onSave={vault.saveSettings} onDirtyChange={setIntegrationsDirty} />
      ) : tab === 'integrations' ? (
        <IntegrationsSection
          settings={vault.settings}
          onSave={vault.saveSettings}
          onDirtyChange={setIntegrationsDirty}
        />
      ) : tab === 'sync' ? (
        <SyncSettingsSection />
      ) : tab === 'reminders' ? (
        platform.runtime !== 'android' && <details><summary>Otros recordatorios</summary><RemindersSection /></details>
      ) : tab === 'security' ? (
        <SecuritySection
          settings={vault.settings}
          onSaveSettings={vault.saveSettings}
          onLockVault={vault.lockVault}
          onChangePassword={vault.changePassword}
          onExportBackup={vault.exportBackup}
          onImportBackup={vault.importBackup}
        />
      ) : null}
      <Sheet
        open={pending !== null}
        label="¿Salir sin guardar?"
        size="sm"
        onClose={() => defer(null)}
        footer={(
          <div className="app-sheet-actions">
            <Button variant="quiet" onClick={() => defer(null)}>Seguir editando</Button>
            <Button variant="primary" onClick={() => {
              if (pending) setTab(pending);
              setIntegrationsDirty(false);
              defer(null);
            }}>Salir sin guardar</Button>
          </div>
        )}
      >
        <p className="text-sm text-[var(--ink-soft)]">
          Tienes cambios sin guardar en {tab === 'voice' ? 'Voz' : 'Integraciones'}.
        </p>
      </Sheet>
    </SettingsLayout>
  );
}
