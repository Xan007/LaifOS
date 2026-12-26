import type { PlatformRuntime } from '@laifos/platform';

export function shouldWelcome(runtime: PlatformRuntime, status: string, invite: URLSearchParams) {
  return (
    (runtime === 'web' || runtime === 'android' || runtime === 'desktop') &&
    status === 'onboarding' &&
    !invite.has('code') &&
    !invite.has('error') &&
    invite.get('connect') !== '1' &&
    invite.get('return') !== 'gentle' &&
    invite.get('mode') !== 'desktop-pet'
  );
}
