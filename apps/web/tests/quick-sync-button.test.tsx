// @vitest-environment jsdom
import { act, type ComponentProps } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import { QuickSyncButton, SyncControl } from '../src/features/sync/QuickSyncButton';

vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
const host = document.createElement('div');
let root = createRoot(host);
type Sync = ComponentProps<typeof SyncControl>['sync'];
function fixture(minutes = 1): Sync {
  return {
    provider: 'dropbox', syncStatus: 'idle', syncError: null, rateLimitUntil: null,
    pendingCount: 0, syncState: null, checkRemoteSyncStatus: async () => false,
    folder: { provider: 'dropbox', lastSyncedAt: new Date(Date.now() - minutes * 60000).toISOString() },
    syncNow: async () => true,
  };
}
const button = () => host.querySelector('button')!;
const render = (sync: Sync) => act(async () => { root.render(<SyncControl sync={sync}/>); });
afterEach(() => {
  act(() => root.unmount());
  root = createRoot(host);
  vi.restoreAllMocks();
});

it('hides the control without a sync provider', () => {
  act(() => root.render(<QuickSyncButton/>));
  expect(button()).toBeNull();
});

it('shows stale and pending states', async () => {
  await render(fixture(15));
  expect(button().dataset.sync).toBe('stale');
  await render({ ...fixture(), pendingCount: 1 });
  expect(button().dataset.sync).toBe('local_pending');
});

it('detects a newer remote revision and debounces focus checks', async () => {
  const check = vi.fn(async () => true);
  await render({ ...fixture(), checkRemoteSyncStatus: check });
  expect(button().dataset.sync).toBe('remote_newer');
  act(() => { window.dispatchEvent(new Event('focus')); });
  expect(check).toHaveBeenCalledTimes(1);
});

it('uses one flight, allows a retry and handles loss of connectivity', async () => {
  const run = vi.fn(async () => { throw new Error('failed'); });
  await render({ ...fixture(), syncNow: run });
  await act(async () => { button().click(); button().click(); });
  expect(run).toHaveBeenCalledTimes(1);
  expect(button().dataset.sync).toBe('error');
  expect(button().disabled).toBe(false);
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
  act(() => { window.dispatchEvent(new Event('offline')); });
  expect(button().disabled).toBe(true);
  expect(button().title).toBe('Sin conexión');
});

it('disables the button until a successful sync has finished', async () => {
  let finish!: (success: boolean) => void;
  const flight = new Promise<boolean>(resolve => { finish = resolve; });
  const run = vi.fn(() => flight);
  await render({ ...fixture(), syncNow: run });
  act(() => { button().click(); });
  expect(button().dataset.sync).toBe('syncing');
  expect(button().disabled).toBe(true);
  await act(async () => { finish(true); });
  expect(button().dataset.sync).toBe('synced');
  expect(button().querySelector('.lucide-check')).not.toBeNull();
});
