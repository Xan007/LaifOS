import {
  createContext,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  type ReactNode,
} from 'react';
import { usePlatform } from '@laifos/platform';
import {
  createNavigationController,
  type NavigationController,
  type LayerBehavior,
} from './navigation-controller';

export {
  createNavigationController,
  isLaifosNavState,
  shouldBypassNavigationHistory,
  type LaifosNavState,
  type NavigationController,
  type NavigationControllerOptions,
  type ViewRestoreListener,
} from './navigation-controller';

const NavigationHistoryContext = createContext<NavigationController | null>(null);

export function NavigationHistoryProvider({ children, labLayers }: { children: ReactNode; labLayers?: boolean }) {
  const platform = usePlatform();
  const nativeBack = platform.capabilities.nativeBackButton;
  const controller = useMemo<NavigationController | null>(() => {
    if (typeof window === 'undefined') return null;
    return createNavigationController(window, { nativeBackMode: nativeBack, labLayers });
  }, [nativeBack, labLayers]);

  useEffect(() => {
    if (!controller) return;
    controller.start();
    return () => controller.stop();
  }, [controller]);

  useEffect(() => {
    if (!controller || !nativeBack) return;
    return platform.windowControl.onNativeBack(() => controller.handleBack());
  }, [controller, nativeBack, platform.windowControl]);

  return (
    <NavigationHistoryContext.Provider value={controller}>
      {children}
    </NavigationHistoryContext.Provider>
  );
}

export function useNavigationHistory(): NavigationController | null {
  return useContext(NavigationHistoryContext);
}

/**
 * Registers a dismissible overlay/layer (modal, drawer, sheet, popover, or focus mode)
 * with the centralized History API stack so Android's Back button closes ONLY the topmost layer.
 * Closing the layer manually (X, Cancel, Escape, backdrop) cleanly removes its history entry.
 */
export function useBackHandler(isOpen: boolean, onClose: () => void, id?: string, behavior: LayerBehavior = 'overlay'): void {
  const controller = useContext(NavigationHistoryContext);
  const autoId = useId();
  const layerId = id ?? autoId;
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!controller || controller.isBypassed || !isOpen) return;
    const registration = controller.registerLayer(layerId, () => closeRef.current(), behavior);
    return () => registration.dismiss();
  }, [controller, isOpen, layerId, behavior]);
}
