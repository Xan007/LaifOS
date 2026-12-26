import { expect, it } from 'vitest';
import { nextRestTick } from '../src/features/training/hooks/useActiveWorkoutTimers';

it('aligns the next rest render with the visible second after adjustments and resume', () => {
  expect(nextRestTick(60000, 0)).toBe(1000);
  expect(nextRestTick(75000, 21002)).toBe(998);
  expect(nextRestTick(60000, 59998)).toBe(2);
  expect(nextRestTick(60000, 64000)).toBe(0);
});
