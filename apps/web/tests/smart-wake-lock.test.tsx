import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createWebScreenWake } from '@laifos/platform';
import { WorkoutRingClock } from '../src/features/training/WorkoutRingClock';
import { RestTimerPill } from '../src/features/training/RestTimerPill';

describe('Smart Keep-Awake & Timer Plus UI', () => {
  it('acquires and releases screen wake lock cleanly', async () => {
    const release = vi.fn(async () => undefined);
    const request = vi.fn(async () => ({ released: false, release }));

    vi.stubGlobal('navigator', { wakeLock: { request } });
    vi.stubGlobal('document', {
      visibilityState: 'visible',
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });

    const service = createWebScreenWake();
    await service.keepAwake();
    expect(request).toHaveBeenCalledWith('screen');

    await service.allowSleep();
    expect(release).toHaveBeenCalledTimes(1);

    vi.unstubAllGlobals();
  });

  it('renders WorkoutRingClock and RestTimerPill with phase labels and tabular clock', () => {
    const ringHtml = renderToStaticMarkup(
      <WorkoutRingClock
        phase={{
          index: 1,
          kind: 'work',
          label: 'Flexiones',
          durationSec: 20,
          round: 3,
          totalRounds: 8,
          cycle: 1,
          totalCycles: 1,
        }}
        displayMs={15_000}
        progress={0.25}
        countdownTick={null}
      />,
    );
    expect(ringHtml).toContain('TRABAJO');
    expect(ringHtml).toContain('00:15');
    expect(ringHtml).toContain('3 / 8');
    expect(ringHtml).toContain('Flexiones');

    const pillHtml = renderToStaticMarkup(
      <RestTimerPill end={Date.now()+45000} total={90} onAdjust={vi.fn()} onSkip={vi.fn()} />,
    );
    expect(pillHtml).toContain('Descanso');
    expect(pillHtml).toContain('Saltar');
    expect(pillHtml).toContain('0:45');
    expect(pillHtml).toContain('Sumar 15 segundos');
  });
});
