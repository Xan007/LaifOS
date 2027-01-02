import { UpdateProvider } from './features/updates/UpdateNotice';
import { OpeningFrame } from './features/shell/AppFrame';
import { AppErrorBoundary } from './components/ui/AppErrorBoundary';
import { lazy, Suspense } from 'react';
import { MotionConfig } from 'motion/react';
import { PlatformProvider } from '@laifos/platform';
import { NavigationHistoryProvider } from './lib/navigation-history';
import { VaultProvider } from './features/vault/VaultContext';
import { VaultGate } from './features/vault/screens/VaultGate';

const AccessPreview=lazy(()=>import('./features/vault/screens/AccessPreview').then(m=>({default:m.AccessPreview})));
const DevUI = lazy(() => import('./features/shell/DevUI').then(m => ({ default: m.DevUI })));
const MotionLabGallery = lazy(() =>
  import('./features/training/motion/MotionLabGallery').then(m => ({ default: m.MotionLabGallery })),
);
const CookLabGallery = lazy(() =>
  import('./features/compras/cook/scene/CookLabGallery').then(m => ({ default: m.CookLabGallery })),
);
const McpConsentScreen = lazy(() =>
  import('./features/settings/McpConsentScreen').then(m => ({ default: m.McpConsentScreen })),
);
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

function isMcpConsentRoute(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.pathname.startsWith('/oauth/mcp-consent');
}

function isDesktopPetRoute(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('mode') === 'desktop-pet' || window.location.hash.startsWith('#/desktop-pet');
}

function AppRoutes() {
  if (isDevUiRoute()) {
    const params = new URLSearchParams(location.search);
    const devView = params.has('access')
      ? <AccessPreview />
      : params.has('motion-lab')
        ? <MotionLabGallery />
        : params.has('cook-lab')
          ? <CookLabGallery />
          : <DevUI />;
    return (
      <MotionConfig reducedMotion="user">
        <PlatformProvider>
          <Suspense fallback={loading}>{devView}</Suspense>
        </PlatformProvider>
      </MotionConfig>
    );
  }

  if (isMcpConsentRoute()) {
    return (
      <MotionConfig reducedMotion="user">
        <PlatformProvider>
          <Suspense fallback={loading}><McpConsentScreen /></Suspense>
        </PlatformProvider>
      </MotionConfig>
    );
  }

  if (isDesktopPetRoute()) {
    return (
      <MotionConfig reducedMotion="user">
        <PlatformProvider>
          <Suspense fallback={null}><DesktopPetOverlay /></Suspense>
        </PlatformProvider>
      </MotionConfig>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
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
    </MotionConfig>
  );
}

export function App() {
  return (
    <AppErrorBoundary>
      <AppRoutes />
    </AppErrorBoundary>
  );
}
