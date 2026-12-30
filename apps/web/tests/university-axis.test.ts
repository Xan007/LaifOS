import { expect, it } from 'vitest';
import { scheduleAxis } from '../src/features/university/scheduleAxis';

it('keeps short classes readable, compresses long idle gaps, and interpolates current time', () => {
  const { y, yAtMinutes, height } = scheduleAxis([
    { start: '07:00', end: '07:15' },
    { start: '07:05', end: '08:30' },
    { start: '18:00', end: '19:30' },
  ]);
  expect(y('07:15')).toBeGreaterThanOrEqual(80);
  expect(y('08:30') - y('07:05')).toBeGreaterThanOrEqual(80);
  expect(y('18:00') - y('08:30')).toBeLessThan(30);
  expect(height).toBeLessThan(300);
  expect(yAtMinutes(6 * 60 + 50)).toBeNull();
  expect(yAtMinutes(20 * 60)).toBeNull();
  const mid = yAtMinutes(18 * 60 + 45);
  expect(mid).not.toBeNull();
  expect(mid!).toBeGreaterThan(y('18:00'));
  expect(mid!).toBeLessThan(y('19:30'));
});
