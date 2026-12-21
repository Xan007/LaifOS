import { usePwaInstall } from '../features/pwa/usePwaInstall';

export function usePwaInstallPrompt() {
  const { installed, canPrompt, install } = usePwaInstall();
  return { isStandalone: installed, canInstallPwa: canPrompt && !installed, promptPwaInstall: install };
}
