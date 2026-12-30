import { describe, expect, it } from 'vitest';
import { academicTermSchema, stageRecordSchema } from '@laifos/core';
import { getLiveSchedule } from './campusSchedule';
import { divideTerm, describeTerm } from './term';
import { exampleClasses } from './mocks/schedule';

const start = '2028-02-28';
const end = '2028-03-12';
const term = academicTermSchema.parse({
  id: 'academic-term', start, end, updatedAt: new Date().toISOString(), periods: divideTerm(start, end, 2),
});

describe('academic term', () => {
  it('splits consecutive ranges across leap day and includes both endpoints', () => {
    expect(term.periods).toEqual([{ start, end: '2028-03-05' }, { start: '2028-03-06', end }]);
    expect(describeTerm(term, start).index).toBe(0);
    expect(describeTerm(term, '2028-03-06').index).toBe(1);
    expect(describeTerm(term, end).percent).toBe(100);
    expect(divideTerm(start, start, 2)).toEqual([]);
    expect(stageRecordSchema.parse(term)).toEqual(term);
  });
  it('allows breaks but rejects overlapping, inverted and out-of-bounds periods', () => {
    const valid = (first: string, last: string) => academicTermSchema.safeParse({
      ...term, periods: [{ start, end: first }, { start: last, end }],
    }).success;
    expect(valid('2028-03-03', '2028-03-06')).toBe(true);
    expect(valid('2028-03-06', '2028-03-06')).toBe(false);
    expect(valid('2028-02-27', '2028-03-04')).toBe(false);
    expect(valid('2028-03-05', '2028-03-13')).toBe(false);
  });
  it('does not advertise classes outside the semester', () => {
    const schedule = (day: string) => getLiveSchedule(exampleClasses, day, 500, term);
    expect(schedule('2028-02-14').current).toBeNull();
    expect(schedule('2028-02-14').nextUpcoming?.dayOffset).toBe(14);
    expect(schedule(start).current?.slot.title).toBe('Cálculo');
    expect(schedule(end).nextUpcoming).toBeNull();
    expect(schedule('2028-03-13').current).toBeNull();
  });
});
