import { expect, it, vi } from 'vitest';
import { shouldWelcome } from '../src/features/vault/screens/accessRouting';
import { createPendingActions } from '../src/lib/pending-actions';

it('shows Welcome only on first ordinary onboarding', () => {
  const empty = new URLSearchParams();
  expect(shouldWelcome('web', 'onboarding', empty)).toBe(true);
  for (const runtime of ['desktop', 'android'] as const)
    expect(shouldWelcome(runtime, 'onboarding', empty)).toBe(true);
  for (const status of ['checking', 'locked', 'unlocked', 'sealed'])
    expect(shouldWelcome('web', status, empty)).toBe(false);
  for (const query of ['?code=x&state=y', '?connect=1', '?return=gentle', '?mode=desktop-pet'])
    expect(shouldWelcome('web', 'onboarding', new URLSearchParams(query))).toBe(false);
});

it.each(['morning', 'ugly-entry', 'gentle-return', 'active-workout', 'pending', 'arboles', 'entreno'] as const)('keeps %s until unlock and consumes it once', (action) => {
  const inbox = createPendingActions();
  const open = vi.fn();
  inbox.offer(action);
  expect(open).not.toHaveBeenCalled();
  const stop = inbox.subscribe(open);
  stop();
  inbox.subscribe(open);
  expect(open.mock.calls).toEqual([[action]]);
});
