// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { getAvailableBuds } from '../src/features/habits/treeGeometry';
import { useLeafPlanting } from '../src/features/habits/useLeafPlanting';

vi.mock('../src/lib/sound-haptics', () => ({
  playLeafPickup: vi.fn(), playLeafPlant: vi.fn(), triggerHaptic: vi.fn(),
}));

it('waits for a chosen bud even with reduced motion and allows cancellation', () => {
  const buds = getAvailableBuds(new Set());
  const commit = vi.fn();
  const root = createRoot(document.createElement('div'));
  let api!: ReturnType<typeof useLeafPlanting>;
  function Planting() {
    api = useLeafPlanting({ availableBuds: buds, reducedMotion: true, onCommitPlant: commit });
    return null;
  }
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  try {
    act(() => root.render(<Planting />));
    act(() => api.startPlanting('today', 'full'));
    act(() => api.cancelPlanting());
    act(() => api.startPlanting('today', 'minimal'));
    expect(commit).not.toHaveBeenCalled();
    act(() => api.plantAtBud(buds[1]));
    expect(commit).toHaveBeenCalledExactlyOnceWith('today', 'minimal', buds[1].id);
  } finally {
    act(() => root.unmount());
    vi.unstubAllGlobals();
  }
});
