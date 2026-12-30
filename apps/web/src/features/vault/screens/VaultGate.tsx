import { UpdateNotice } from '../../updates/UpdateNotice';
import { nativeActions } from '../../../lib/pending-actions';
import { shouldWelcome } from './accessRouting';
import { usePlatform } from '@laifos/platform';
import { FirstBackup } from './FirstBackup';
import { WelcomeScreen } from './WelcomeScreen';
import { OpeningFrame } from '../../shell/AppFrame';
import { PremiumAtmosphere } from '../../../components/layout/PremiumAtmosphere';
import { Skeleton } from '../../../components/ui/Skeleton';
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { vaultEase } from '../../../lib/motion';
import { useBackHandler } from '../../../lib/navigation-history';
import { useVault } from '../VaultContext';
import { AccessShell } from './AccessShell';
import { UnlockScreen } from './UnlockScreen';
import {
  ACTIVE_WORKOUT_CHANGED_EVENT,
  readActiveWorkoutScratchpad,
  type ActiveWorkoutScratchpad,
} from '../../training/activeWorkoutScratchpad';
import {
  ACTIVE_SHOPPING_CHANGED_EVENT,
  readActiveShoppingScratchpad,
  type ActiveShoppingScratchpad,
} from '../../compras/shoppingScratchpad';

const FolderRestore = lazy(() => import('../../sync/FolderOptions').then((m) => ({ default: m.FolderRestore })));
const ConnectCloudScreen = lazy(() => import('../../sync/ConnectCloudScreen').then((m) => ({ default: m.ConnectCloudScreen })));
const OnboardingScreen = lazy(() => import('./OnboardingScreen').then((m) => ({ default: m.OnboardingScreen })));
const RestoreBackupScreen = lazy(() => import('./RestoreBackupScreen').then((m) => ({ default: m.RestoreBackupScreen })));
const SealedAppShell = lazy(() =>
  import('../../shell/SealedAppShell').then((m) => ({ default: m.SealedAppShell })),
);
const LockedWorkoutShell = lazy(() =>
  import('../../training/LockedWorkoutShell').then((m) => ({ default: m.LockedWorkoutShell })),
);
const LockedShoppingShell = lazy(() =>
  import('../../compras/LockedShoppingShell').then((m) => ({ default: m.LockedShoppingShell })),
);
import { getResolvedDarkSnapshot, updateAppearance } from '../../../lib/appearance';

function readInitialAccessTheme() {
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light';
}

export function VaultGate({ children, prepare }: { children: ReactNode; prepare: () => void }) {
  const vault = useVault();
  const reduce = useReducedMotion();
  const [firstBackup, setFirstBackup] = useState(false);
  useEffect(() => { if (vault.status === 'locked') setFirstBackup(false); }, [vault.status]);
  const [restoreMode, setRestoreMode] = useState(false);
  const [onboardingTab, setOnboardingTab] = useState<'new' | 'existing'>('new');
  const [invite] = useState(() => new URLSearchParams(window.location.search));
  const [cloudMode, setCloudMode] = useState(invite.get('connect') === '1');
  const [accessTheme, setAccessTheme] = useState<'dark' | 'light'>(readInitialAccessTheme);

  const [started, setStarted] = useState(false);
  const [scratchpad, setScratchpad] = useState<ActiveWorkoutScratchpad | null>(() =>
    readActiveWorkoutScratchpad(),
  );
  const [exitedLockedWorkout, setExitedLockedWorkout] = useState(false);
  const [shoppingScratchpad, setShoppingScratchpad] = useState<ActiveShoppingScratchpad | null>(() =>
    readActiveShoppingScratchpad(),
  );
  const [exitedLockedShopping, setExitedLockedShopping] = useState(false);
  const platform = usePlatform();
  const hasOpened = useRef(false);
  useEffect(() => { if (vault.status === 'unlocked') hasOpened.current = true; }, [vault.status]);

  useEffect(() => {
    const refresh = () => {
      const active = readActiveWorkoutScratchpad();
      // Keep the mounted workout as the owner of live edits. Feeding each persisted
      // snapshot back as new initial props would cause another persistence effect.
      setScratchpad(previous => previous?.status === 'active' && active?.status === 'active' &&
        previous.startedAt === active.startedAt && vault.status === 'locked' ? previous : active);
      if (platform.runtime === 'android' && active?.status === 'active') {
        const item = active.items[active.focusIdx];
        const steps = item?.targetSets ?? 0;
        const step = Math.min(steps, 1 + (item?.sets.filter(set => set.completed).length ?? 0));
        void platform.homeWidget.syncSession?.({step,steps,circuit:active.executionStyle==='circuit'}).catch(()=>undefined);
      } else if (platform.runtime === 'android') {
        void platform.homeWidget.syncSession?.({step:0,steps:0,circuit:false}).catch(()=>undefined);
      }
    };
    setScratchpad(readActiveWorkoutScratchpad());
    refresh();
    if (vault.status === 'locked') setExitedLockedWorkout(false);
    window.addEventListener(ACTIVE_WORKOUT_CHANGED_EVENT, refresh);
    return () => window.removeEventListener(ACTIVE_WORKOUT_CHANGED_EVENT, refresh);
  }, [vault.status, platform]);

  useEffect(() => {
    const refreshShopping = () => {
      const active = readActiveShoppingScratchpad();
      setShoppingScratchpad((prev) =>
        prev?.status === 'active' &&
        active?.status === 'active' &&
        prev.kind === active.kind &&
        prev.startedAt === active.startedAt &&
        vault.status === 'locked'
          ? prev
          : active,
      );
    };
    setShoppingScratchpad(readActiveShoppingScratchpad());
    if (vault.status === 'locked') setExitedLockedShopping(false);
    window.addEventListener(ACTIVE_SHOPPING_CHANGED_EVENT, refreshShopping);
    return () => window.removeEventListener(ACTIVE_SHOPPING_CHANGED_EVENT, refreshShopping);
  }, [vault.status]);
  const welcome = shouldWelcome(platform.runtime, vault.status, invite);
  useEffect(() => {
    if (platform.runtime !== 'android') return;
    return platform.windowControl.onAppAction(action => {
      if (action === 'active-workout' && readActiveWorkoutScratchpad()?.status === 'active') {
        setExitedLockedWorkout(false);
      } else setExitedLockedWorkout(true);
      nativeActions.offer(action);
    });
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
    if (!inAccessFlow) {
      setAccessTheme(getResolvedDarkSnapshot() ? 'dark' : 'light');
      return;
    }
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
    const next = accessTheme === 'dark' ? 'light' : 'dark';
    updateAppearance({mode: next}, false);
    setAccessTheme(next);
  };

  if (vault.status === 'unlocked') {
    if (firstBackup) return <FirstBackup backup={vault.exportBackup} enter={() => setFirstBackup(false)} />;
    return <motion.div initial={{ opacity: 0.75 }} animate={{ opacity: 1 }} transition={{ duration: 0.16 }}>{children}</motion.div>;
  }

  if (vault.status === 'sealed') {
    return (
      <Suspense fallback={<OpeningFrame sealed />}>
        <SealedAppShell />
      </Suspense>
    );
  }

  if (vault.status === 'locked' && scratchpad?.status === 'active' && !exitedLockedWorkout) {
    return (
      <Suspense fallback={<OpeningFrame />}>
        <LockedWorkoutShell
          scratchpad={scratchpad}
          onExitToUnlock={() => setExitedLockedWorkout(true)}
          onFinishedPendingSave={(pending) => {
            setScratchpad(pending);
            setExitedLockedWorkout(true);
          }}
        />
      </Suspense>
    );
  }

  if (vault.status === 'locked' && shoppingScratchpad?.status === 'active' && !exitedLockedShopping) {
    return (
      <Suspense fallback={<OpeningFrame />}>
        <LockedShoppingShell
          scratchpad={shoppingScratchpad}
          onExitToUnlock={() => setExitedLockedShopping(true)}
          onFinishedPendingSave={(pending) => {
            setShoppingScratchpad(pending);
            setExitedLockedShopping(true);
          }}
        />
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
      <div aria-busy={vault.opening} onSubmitCapture={prepare} className="relative isolate min-h-svh overflow-x-clip">
        <PremiumAtmosphere />

        <main className="relative z-10 mx-auto flex min-h-svh w-full max-w-5xl flex-col px-5 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] sm:px-6 md:px-8">
          <AccessShell
            centered={screenKey === 'unlock'}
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
                  <WelcomeScreen native={platform.runtime !== 'web'} existing={() => enter('existing')} start={() => enter('new')} />
                ) : screenKey === 'checking' ? (
                  <Skeleton kind="access" />
                ) : screenKey === 'unlock' ? (
                  <UnlockScreen
                    automatic={!hasOpened.current && vault.automaticBiometrics}
                    onUnlock={vault.unlockVault}
                    onUnlockWithPasskey={vault.passkeyEnabled ? vault.unlockWithPasskey : undefined}
                    onEnterSealed={vault.enterSealedMode}
                    onOpenRestore={() => setRestoreMode(true)}
                    pendingWorkoutName={scratchpad?.status === 'pending_save' ? scratchpad.templateName : null}
                    resumableWorkoutName={scratchpad?.status === 'active' ? scratchpad.templateName : null}
                    onResumeLockedWorkout={scratchpad?.status === 'active' ? () => setExitedLockedWorkout(false) : undefined}
                    pendingShopping={shoppingScratchpad?.kind === 'store' && shoppingScratchpad.status === 'pending_save'}
                    resumableShoppingKind={shoppingScratchpad?.status === 'active' ? shoppingScratchpad.kind : null}
                    onResumeLockedShopping={
                      shoppingScratchpad?.status === 'active' ? () => setExitedLockedShopping(false) : undefined
                    }
                  />
                ) : (
                  <Suspense fallback={<Skeleton kind="access" />}>
                    {screenKey === 'folder-restore' ? (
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
                    ) : (
                      <OnboardingScreen
                        tab={onboardingTab}
                        onTabChange={setOnboardingTab}
                        onCreate={async password => {
                          setFirstBackup(true);
                          try { await vault.createVault(password); }
                          catch (error) { setFirstBackup(false); throw error; }
                        }}
                        onOpenRestore={() => setRestoreMode(true)}
                        onOpenConnectCloud={() => setCloudMode(true)}
                      />
                    )}
                  </Suspense>
                )}
              </motion.div>
            </AnimatePresence>
          </AccessShell>
        </main>
      </div>
    </>
  );
}
