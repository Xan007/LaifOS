/// <reference types="vite/client" />
import { createLaifosEventBus } from '@laifos/entities';

// Vite can serve both timestamped and original module URLs after a hot update.
type HotState = { bus?: ReturnType<typeof createLaifosEventBus> };
const state: HotState = import.meta.hot?.data ?? {};
export const { emit, subscribe } = (state.bus ??= createLaifosEventBus());
