import { describe, expect, it } from 'vitest';
import { stageRecordSchema } from '@laifos/core';
import { moveRange, visibleRange, type StageRange } from './stageSchedule';
import { stageMetrics } from './stageProgress';

const monthly = {
  start: '2028-01-01', end: '2028-01-31', kind: 'countdown',
  repeat: { every: 1, unit: 'month' },
} satisfies StageRange;

const fortnight = {
  start: '2028-02-27', end: '2028-02-29', kind: 'stage',
  repeat: { every: 2, unit: 'week', until: '2028-03-12' },
} satisfies StageRange;

describe('stage dates', () => {
  it('moves both endpoints across leap days without changing duration', () => {
    expect(moveRange(fortnight, '2028-12-31')).toEqual({ start: '2028-12-31', end: '2029-01-02' });
  });

  it('keeps the target through today and restores the original day after February', () => {
    expect(visibleRange(monthly, monthly.end).end).toBe(monthly.end);
    expect(visibleRange(monthly, '2028-02-29')).toEqual({ start: '2028-02-01', end: '2028-02-29' });
    expect(visibleRange(monthly, '2028-03-01')).toEqual({ start: '2028-03-01', end: '2028-03-31' });
    expect(visibleRange(monthly, '2041-02-12').end).toBe('2041-02-28');
  });

  it('recovers leap day for annual countdowns', () => {
    const annual = { ...monthly, end: '2028-02-29', repeat: { every: 1, unit: 'year' } } as const;
    expect(visibleRange(annual, '2029-02-01').end).toBe('2029-02-28');
    expect(visibleRange(annual, '2032-02-01').end).toBe('2032-02-29');
  });

  it('shows the next stage in gaps and lets the last stage finish after its final start', () => {
    expect(visibleRange(fortnight, '2028-02-29').start).toBe(fortnight.start);
    for (const day of ['2028-03-01', '2028-03-12', '2028-04-01']) {
      expect(visibleRange(fortnight, day)).toEqual({ start: '2028-03-12', end: '2028-03-14' });
    }
  });

  it('stops at the last target on or before the limit', () => {
    const limited = { ...monthly, repeat: { every: 3, unit: 'day', until: '2028-02-08' } } as const;
    expect(visibleRange(limited, '2028-02-10')).toEqual({ start: '2028-02-04', end: '2028-02-06' });
  });

  it('marks scheduled countdowns as upcoming', () => {
    expect(stageMetrics(monthly, '2027-12-31').state).toBe('upcoming');
  });

  it('preserves repeat settings through the vault schema and rejects invalid schedules', () => {
    const record = { ...fortnight, id: 'sample', title: 'Viaje', updatedAt: new Date().toISOString() };
    expect(stageRecordSchema.parse(record)).toEqual(record);
    for (const change of [{ every: 0 }, { every: 1.5 }, { until: '2028-02-30' }, { until: '2027-01-01' }]) {
      expect(stageRecordSchema.safeParse({ ...record, repeat: { ...record.repeat, ...change } }).success).toBe(false);
    }
  });
});
