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
import { HomeWidgetSection } from './HomeWidgetSection';
import { IntegrationsSection } from './IntegrationsSection';
import { MyBaseSection } from './MyBaseSection';
import { RemindersSection } from './RemindersSection';
import { SecuritySection } from './SecuritySection';
import { SoundPreferenceRow } from './SoundPreferenceRow';
import { SyncSettingsSection } from './SyncSettingsSection';

export function VaultSettingsView({
  studioLink,
  initialTab,
}: {
  studioLink?: React.ReactNode;
  initialTab?: SettingsTab;
}) {
  const vault = useVault();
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
    if (tab !== 'reminders' && tab !== 'shopping' && tab !== 'entities') {
      current.tab = tab;
    } else {
      delete current.tab;
    }
    return () => {
      delete current.tab;
    };
  }, [current, tab]);

  const handleSelectTab = (next: SettingsTab) => {
    if (next === tab) return;
    if (tab === 'integrations' && integrationsDirty) {
      const ok = window.confirm('Tienes cambios sin guardar en Integraciones. ¿Salir sin guardar?');
      if (!ok) return;
      setIntegrationsDirty(false);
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
      {tab === 'base' && platform.capabilities.homeWidget && <HomeWidgetSection />}
      {tab === 'base' && <NativeAccess />}
      {tab === 'base' ? (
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
      ) : tab === 'integrations' ? (
        <IntegrationsSection
          settings={vault.settings}
          onSave={vault.saveSettings}
          onDirtyChange={setIntegrationsDirty}
        />
      ) : tab === 'sync' ? (
        <SyncSettingsSection />
      ) : tab === 'reminders' ? (
        <RemindersSection />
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
    </SettingsLayout>
  );
}
