import { expect, it } from 'vitest';
import { todayEntry } from '../src/features/journal/todayEntry';

it('reuses the first entry from the local day after hydration', () => {
  const now = new Date(2026, 3, 6, 23, 59);
  const earlier = { createdAt: new Date(2026, 3, 6, 0, 1).toISOString() };
  expect(todayEntry([earlier, { createdAt: now.toISOString() }], now)).toBe(earlier);
});

it('starts a new local day at midnight', () => {
  const previous = { createdAt: new Date(2026, 3, 5, 23, 59, 59).toISOString() };
  expect(todayEntry([previous], new Date(2026, 3, 6))).toBeUndefined();
});
