import { UpdateNotice } from '../updates/UpdateNotice';
import { usePetOptions, usePetPreference } from '../entities/useDesktopPet';
import { NativeAccess } from '../vault/screens/NativeDownloadModal';
import { useContext, useEffect, useState } from 'react';
import { usePlatform } from '@laifos/platform';
import { AgentRoute } from '../chat/AgentRoute';
import { Chip, SegmentedControl } from '../../components/ui/Controls';
import { InstallAppButton } from '../pwa/InstallAppButton';
import { useVault } from '../vault/VaultContext';
import { HomeWidgetSection } from './HomeWidgetSection';
import { IntegrationsSection } from './IntegrationsSection';
import { MyBaseSection } from './MyBaseSection';
import { RemindersSection } from './RemindersSection';
import { SecuritySection } from './SecuritySection';
import { SyncSettingsSection } from './SyncSettingsSection';

type SettingsTab = 'base' | 'integrations' | 'sync' | 'reminders' | 'security';

const TABS: readonly { id: SettingsTab; label: string }[] = [
  { id: 'base', label: 'Mi base' },
  { id: 'integrations', label: 'Integraciones' },
  { id: 'sync', label: 'Sincronización' },
  { id: 'reminders', label: 'Recordatorios' },
  { id: 'security', label: 'Seguridad y respaldos' },
];

export function VaultSettingsView({ studioLink }: { studioLink?: React.ReactNode }) {
  const vault = useVault();
  const platform = usePlatform();
  const [tab, setTab] = useState<SettingsTab>('base');
  const [integrationsDirty, setIntegrationsDirty] = useState(false);
  const [options, change] = usePetOptions();
  const [desktopPetVisible, setDesktopPetVisible] = usePetPreference();

  const { route, current } = useContext(AgentRoute);
  useEffect(() => {
    if (route.tab) setTab(route.tab);
  }, [route]);
  useEffect(() => {
    if (tab !== 'reminders') {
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
    <div className="w-full space-y-8">
      <header className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h1 className="workspace-title flex min-h-11 items-center text-[var(--ink)]">Ajustes</h1>
            <p className="text-xs text-[var(--ink-soft)]">Todo se guarda cifrado en tu bóveda local.</p>
          </div>
          {platform.runtime === 'web' && <InstallAppButton />}
        </div>

        <SegmentedControl
          aria-label="Secciones de ajustes"
          className="flex flex-wrap gap-1.5 border-b border-[var(--line)] pb-3"
        >
          {TABS.map((item) => (
            <Chip
              key={item.id}
              type="button"
              aria-pressed={tab === item.id}
              onClick={() => handleSelectTab(item.id)}
              className="cursor-pointer rounded-full px-3.5 py-2 text-xs font-medium text-[var(--ink-soft)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--ink)] aria-pressed:bg-[var(--bg-inset)] aria-pressed:text-[var(--ink)]"
            >
              {item.label}
              {item.id === 'integrations' && integrationsDirty ? ' *' : ''}
            </Chip>
          ))}
        </SegmentedControl>
      </header>

      {tab === 'base' && <UpdateNotice settings />}
      {tab === 'base' && studioLink}
      {tab === 'base' && platform.capabilities.homeWidget && <HomeWidgetSection />}
      {tab === 'base' && <NativeAccess />}
      {tab === 'base' && platform.capabilities.desktopPetOverlay && (
        <section aria-label="Entidades en el escritorio" className="grid gap-3 border-t border-[var(--line)] pt-5">
          <h3>Entidades en el escritorio</h3>
          <p className="text-xs text-[var(--ink-soft)]">Al bloquear la bóveda se cierran todas.</p>
          {(
            [
              ['visible', 'Mostrar entidad sobre el escritorio'],
              ['autoPause', 'Pausar en pantalla completa'],
              ['shelves', 'Repisas de ventanas'],
              ['presence', 'Dormir tras cinco minutos de inactividad'],
              ['reminder', 'Recordarme una pausa después de una hora'],
            ] as const
          ).map(([key, label]) => {
            const checked = key === 'visible' ? desktopPetVisible : options[key];
            return (
              <div key={key} className="flex items-center justify-between gap-4 text-sm">
                {label}
                <button
                  type="button"
                  role="switch"
                  aria-checked={checked}
                  aria-label={label}
                  onClick={() => {
                    const next = !checked;
                    if (key === 'visible') setDesktopPetVisible(next);
                    else change(key, next);
                  }}
                  className="relative inline-flex h-8 w-14 shrink-0 cursor-pointer items-center rounded-full border border-[var(--line)] bg-[var(--bg-inset)] p-1 transition-colors aria-checked:bg-[var(--accent)]"
                >
                  <span
                    className={`size-6 rounded-full bg-[var(--bg-elevated)] transition-transform ${
                      checked ? 'translate-x-6' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            );
          })}
        </section>
      )}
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
      ) : (
        <SecuritySection
          settings={vault.settings}
          onSaveSettings={vault.saveSettings}
          onLockVault={vault.lockVault}
          onChangePassword={vault.changePassword}
          onExportBackup={vault.exportBackup}
          onImportBackup={vault.importBackup}
        />
      )}
    </div>
  );
}
