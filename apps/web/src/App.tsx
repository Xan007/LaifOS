import { UpdateProvider } from './features/updates/UpdateNotice';
import { OpeningFrame } from './features/shell/AppFrame';
import { lazy, Suspense } from 'react';
import { PlatformProvider } from '@laifos/platform';
import { NavigationHistoryProvider } from './lib/navigation-history';
import { VaultProvider } from './features/vault/VaultContext';
import { VaultGate } from './features/vault/screens/VaultGate';

const AccessPreview=lazy(()=>import('./features/vault/screens/AccessPreview').then(m=>({default:m.AccessPreview})));
const DevUI = lazy(() => import('./features/shell/DevUI').then(m => ({ default: m.DevUI })));
const DesktopPetOverlay = lazy(() =>
  import('./features/entities/DesktopPetOverlay').then(m => ({ default: m.DesktopPetOverlay })),
);
const loadShell = () => import('./features/shell/VaultAppShell');
const VaultAppShell = lazy(() => loadShell().then(m => ({ default: m.VaultAppShell })));

const loading = <OpeningFrame />;

function isDevUiRoute(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.pathname.startsWith('/dev/ui');
}

function isDesktopPetRoute(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('mode') === 'desktop-pet' || window.location.hash.startsWith('#/desktop-pet');
}

export function App() {
  if (isDevUiRoute()) {
    return (
      <PlatformProvider>
        <Suspense fallback={loading}>{new URLSearchParams(location.search).has('access')?<AccessPreview/>:<DevUI />}</Suspense>
      </PlatformProvider>
    );
  }

  if (isDesktopPetRoute()) {
    return (
      <PlatformProvider>
        <Suspense fallback={null}><DesktopPetOverlay /></Suspense>
      </PlatformProvider>
    );
  }

  return (
    <PlatformProvider>
      <NavigationHistoryProvider>
        <VaultProvider>
          <UpdateProvider>
            <VaultGate prepare={() => void loadShell().catch(() => undefined)}>
              <Suspense fallback={loading}><VaultAppShell /></Suspense>
            </VaultGate>
          </UpdateProvider>
        </VaultProvider>
      </NavigationHistoryProvider>
    </PlatformProvider>
  );
}
