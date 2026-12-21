import { UpdateNotice } from '../../updates/UpdateNotice';
import { nativeActions } from '../../../lib/pending-actions';
import { shouldWelcome } from './accessRouting';
import { usePlatform } from '@laifos/platform';
import { WelcomeScreen } from './WelcomeScreen';
import { OpeningFrame } from '../../shell/AppFrame';
import { Skeleton } from '../../../components/ui/Skeleton';
import { lazy, Suspense, useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { vaultEase } from '../../../lib/motion';
import { useBackHandler } from '../../../lib/navigation-history';
import { useVault } from '../VaultContext';
import { FolderRestore } from '../../sync/FolderOptions';
import { ConnectCloudScreen } from '../../sync/ConnectCloudScreen';
import { AccessShell } from './AccessShell';
import { OnboardingScreen } from './OnboardingScreen';
import { RestoreBackupScreen } from './RestoreBackupScreen';
import { UnlockScreen } from './UnlockScreen';

const SealedAppShell = lazy(() =>
  import('../../shell/SealedAppShell').then((m) => ({ default: m.SealedAppShell })),
);
const ACCESS_THEME_KEY = 'laifos-access-theme';

function readInitialAccessTheme(): 'dark' | 'light' {
  try {
    const stored = window.localStorage.getItem(ACCESS_THEME_KEY);
    if (stored === 'light' || stored === 'dark') return stored;
  } catch {
    // Ignore storage errors (private browsing, etc.).
  }
  return 'dark';
}

export function VaultGate({ children, prepare }: { children: ReactNode; prepare: () => void }) {
  const vault = useVault();
  const reduce = useReducedMotion();
  const [restoreMode, setRestoreMode] = useState(false);
  const [onboardingTab, setOnboardingTab] = useState<'new' | 'existing'>('new');
  const [invite] = useState(() => new URLSearchParams(window.location.search));
  const [cloudMode, setCloudMode] = useState(invite.get('connect') === '1');
  const [accessTheme, setAccessTheme] = useState<'dark' | 'light'>(readInitialAccessTheme);

  const [started, setStarted] = useState(false);
  const platform = usePlatform();
  const welcome = shouldWelcome(platform.runtime, vault.status, invite);
  useEffect(() => {
    if (platform.runtime !== 'android') return;
    return platform.windowControl.onAppAction(nativeActions.offer);
  }, [platform]);
  function enter(tab: 'new' | 'existing') {
    setOnboardingTab(tab);
    setStarted(true);
  }
  useBackHandler(welcome && started, () => setStarted(false), 'welcome');

  const inAccessFlow = vault.status !== 'unlocked' && vault.status !== 'sealed';

  useEffect(() => {
    if (platform.runtime === 'android' && inAccessFlow)
      void platform.windowControl.syncSystemBars(accessTheme, accessTheme === 'dark' ? '#1c1d22' : '#f3f1ec');
  }, [inAccessFlow, platform, accessTheme]);
  useLayoutEffect(() => {
    if (!inAccessFlow) return;
    document.documentElement.classList.toggle('dark', accessTheme === 'dark');
  }, [inAccessFlow, accessTheme, vault.settings.theme]);

  useEffect(() => {
    if (invite.get('connect') === '1')
      window.history.replaceState(window.history.state, '', window.location.pathname);
  }, [invite]);

  useBackHandler(
    !welcome && vault.status === 'onboarding' && onboardingTab === 'existing',
    () => setOnboardingTab('new'),
    'onboarding-existing',
  );
  useBackHandler(inAccessFlow && restoreMode, () => setRestoreMode(false), 'vault-restore');
  useBackHandler(
    inAccessFlow && vault.status === 'onboarding' && cloudMode,
    () => setCloudMode(false),
    'vault-connect-cloud',
  );

  const toggleAccessTheme = () => {
    setAccessTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      try {
        window.localStorage.setItem(ACCESS_THEME_KEY, next);
      } catch {
        // Ignore storage errors.
      }
      return next;
    });
  };

  if (vault.status === 'unlocked') {
    return <>{children}</>;
  }

  if (vault.status === 'sealed') {
    return (
      <Suspense fallback={<OpeningFrame sealed />}>
        <SealedAppShell />
      </Suspense>
    );
  }

  const screenKey =
    vault.status === 'checking'
      ? 'checking'
      : vault.status === 'onboarding' && vault.sync.access.restoring
        ? 'folder-restore'
        : cloudMode && vault.status === 'onboarding'
          ? 'cloud'
          : restoreMode
            ? 'restore'
            : vault.status === 'onboarding'
              ? welcome && !started
                ? 'welcome'
                : 'onboarding'
              : 'unlock';

  return (
    <>
      {vault.opening && <OpeningFrame />}
      <div hidden={vault.opening} onSubmitCapture={prepare} className="relative min-h-svh overflow-x-clip">
        <div className="access-aura" aria-hidden="true" />
        <div className="access-grain" aria-hidden="true" />

        <main className="relative z-10 mx-auto flex min-h-svh w-full max-w-5xl flex-col px-5 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] sm:px-6 md:px-8">
          <AccessShell
            existing={screenKey === 'welcome' ? () => enter('existing') : undefined}
            theme={accessTheme}
            onToggleTheme={toggleAccessTheme}
          >
            {screenKey === 'welcome' && <UpdateNotice />}
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.div
                key={screenKey}
                initial={{ opacity: 0, y: reduce ? 0 : 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: reduce ? 0 : -6 }}
                transition={{ duration: 0.18, ease: vaultEase }}
                className="w-full"
              >
                {screenKey === 'welcome' ? (
                  <WelcomeScreen start={() => enter('new')} />
                ) : screenKey === 'checking' ? (
                  <Skeleton kind="access" />
                ) : screenKey === 'folder-restore' ? (
                  <FolderRestore />
                ) : screenKey === 'cloud' ? (
                  <ConnectCloudScreen
                    initialServer={invite.get('server') ?? undefined}
                    initialAccount={invite.get('account') ?? undefined}
                    onBack={() => setCloudMode(false)}
                    onConnect={async (params) => {
                      await vault.connectCloudVault(params);
                      setCloudMode(false);
                    }}
                  />
                ) : screenKey === 'restore' ? (
                  <RestoreBackupScreen
                    onBack={() => setRestoreMode(false)}
                    onRestore={async (pw, bytes) => {
                      await vault.importBackup(pw, bytes);
                      setRestoreMode(false);
                    }}
                  />
                ) : screenKey === 'onboarding' ? (
                  <OnboardingScreen
                    tab={onboardingTab}
                    onTabChange={setOnboardingTab}
                    onCreate={vault.createVault}
                    onOpenRestore={() => setRestoreMode(true)}
                    onOpenConnectCloud={() => setCloudMode(true)}
                  />
                ) : (
                  <UnlockScreen
                    onUnlock={vault.unlockVault}
                    onUnlockWithPasskey={vault.passkeyEnabled ? vault.unlockWithPasskey : undefined}
                    onEnterSealed={vault.enterSealedMode}
                    onOpenRestore={() => setRestoreMode(true)}
                  />
                )}
              </motion.div>
            </AnimatePresence>
          </AccessShell>
        </main>
      </div>
    </>
  );
}
