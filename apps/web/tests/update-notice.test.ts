import { afterEach, expect, it, vi } from 'vitest';
import { isWebOtaVersion, newerVersion, snoozed } from '../src/features/updates/versions';

afterEach(() => { vi.unstubAllGlobals(); });

it('compares release versions numerically and refuses malformed versions or downgrades', () => {
  expect(newerVersion('0.1.10', '0.1.9')).toBe(true);
  expect(newerVersion('1.0.0', '0.9.9')).toBe(true);
  expect(isWebOtaVersion('web-20261230193000')).toBe(true);
  expect(newerVersion('web-20261230193000', '0.1.13')).toBe(true);
  expect(isWebOtaVersion('0.1.13')).toBe(false);
  expect(isWebOtaVersion('web-123')).toBe(false);
  for (const bad of ['0.1.3', '0.1.2', '0.1.03', '0.1.4-beta', '1.0', 'https://example.invalid']) {
    expect(newerVersion(bad, '0.1.3')).toBe(false);
  }
});

it('limits deferral to the chosen version and one day', () => {
  vi.stubGlobal('localStorage', { getItem: (key: string) => key.endsWith('0.1.4') ? '2000' : null });
  expect(snoozed('0.1.4', 1000)).toBe(true);
  expect(snoozed('0.1.5', 1000)).toBe(false);
  expect(snoozed('0.1.4', 2000)).toBe(false);
});
